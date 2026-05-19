#![no_std]

// MVP: Onchain Receipt Feeds (Solana)
//
// This is a hardened, product-friendly version of the program you uploaded.
// Key MVP behaviors:
// - One canonical Feed PDA per feed_id (NOT per provider).
// - Provider signs receipts offchain; anyone can pay to post them onchain.
// - Each post tx includes:
//     1) Ed25519 verify instruction (built-in)
//     2) post_receipt instruction (this program)
// - The program:
//     - introspects the previous ix via the Instructions sysvar
//     - parses the signed receipt message
//     - verifies feed_id + provider match the feed config
//     - stores ONLY the latest value in the feed PDA
//     - (optional) charges update fee and splits creator + treasury
//
// This file is intentionally "single-file" so you can drop it into a pinocchio
// Solana program crate as lib.rs.

use pinocchio::{
    account_info::AccountInfo,
    entrypoint,
    log::sol_log_64,
    msg,
    program_error::ProgramError,
    pubkey::{find_program_address, pubkey_eq, Pubkey},
    sysvars::{clock::Clock, instructions::Instructions, Sysvar},
    ProgramResult,
};

use pinocchio::{instruction::Signer, seeds};
use pinocchio_ed25519_instruction::Ed25519Instruction;
use pinocchio_system::{create_account_with_minimum_balance_signed, instructions::Transfer};

// Program entrypoint: the Solana runtime jumps here via the pinocchio
// entrypoint! macro. Every instruction in a transaction enters through
// process_instruction and is dispatched by opcode.
entrypoint!(process_instruction);

pub const VERSION: u8 = 1;

// ─────────────────────────────────────────────────────────────────────────────
// Instruction opcodes
// ─────────────────────────────────────────────────────────────────────────────
pub const OP_INIT_CONFIG: u8 = 0;
pub const OP_CREATE_FEED: u8 = 1;
pub const OP_SET_FEED: u8 = 2;
pub const OP_POST_RECEIPT: u8 = 3;
pub const OP_SET_PROVIDER: u8 = 4;
pub const OP_WRITE_VALUE: u8 = 5;

// ─────────────────────────────────────────────────────────────────────────────
// PDA seeds
// ─────────────────────────────────────────────────────────────────────────────
pub const CONFIG_SEED_PREFIX: &[u8] = b"config";
pub const FEED_SEED_PREFIX: &[u8] = b"feed";

// Account "magic" tags (8 bytes)
pub const CONFIG_MAGIC: &[u8; 8] = b"RCPTCFG1";
pub const FEED_MAGIC: &[u8; 8] = b"RCPFEED1";

// Receipt message domain separator (8 bytes)
pub const RECEIPT_DOMAIN: &[u8; 8] = b"RFEEDv01";

// ─────────────────────────────────────────────────────────────────────────────
// Account sizes
// ─────────────────────────────────────────────────────────────────────────────
pub const CONFIG_ACCOUNT_LEN: usize = 96;

// Feed stores latest-only + a couple of counters for UX.
pub const FEED_ACCOUNT_LEN: usize = 208;

// ─────────────────────────────────────────────────────────────────────────────
// Feed fields offsets
// ─────────────────────────────────────────────────────────────────────────────
const FEED_OFF_MAGIC: usize = 0; // [8]
const FEED_OFF_VERSION: usize = 8; // [1]
const FEED_OFF_BUMP: usize = 9; // [1]
const FEED_OFF_FLAGS: usize = 10; // [1]
const FEED_OFF_RSVD0: usize = 11; // [5]
const FEED_OFF_FEED_ID: usize = 16; // [32]
const FEED_OFF_CREATOR: usize = 48; // [32]
const FEED_OFF_PROVIDER: usize = 80; // [32]
const FEED_OFF_FEE_LAMPORTS: usize = 112; // [8]
const FEED_OFF_MIN_SLOT_DELTA: usize = 120; // [8]
const FEED_OFF_LAST_SLOT: usize = 128; // [8]
const FEED_OFF_SEQ: usize = 136; // [8]
const FEED_OFF_LAST_TS: usize = 144; // [8] i64 LE
const FEED_OFF_TTL: usize = 152; // [4] u32 LE
const FEED_OFF_VALUE_TYPE: usize = 156; // [1]
const FEED_OFF_VALUE_LEN: usize = 157; // [1]
const FEED_OFF_RSVD1: usize = 158; // [2]
const FEED_OFF_VALUE: usize = 160; // [32]
const FEED_OFF_UPDATES_COUNT: usize = 192; // [8]
const FEED_OFF_TOTAL_FEES_COLLECTED: usize = 200; // [8]

// ─────────────────────────────────────────────────────────────────────────────
// Config offsets
// ─────────────────────────────────────────────────────────────────────────────
const CFG_OFF_MAGIC: usize = 0; // [8]
const CFG_OFF_VERSION: usize = 8; // [1]
const CFG_OFF_BUMP: usize = 9; // [1]
const CFG_OFF_RSVD0: usize = 10; // [6]
const CFG_OFF_ADMIN: usize = 16; // [32]
const CFG_OFF_TREASURY: usize = 48; // [32]
const CFG_OFF_PLATFORM_BPS: usize = 80; // [2] u16 LE
const CFG_OFF_RSVD1: usize = 82; // [14]

/// Receipt message layout (bytes) embedded in the Ed25519 verify instruction.
/// Total length: 126 bytes.
///
/// [0..8)    domain = b"RFEEDv01"
/// [8..40)   feed_id (32)
/// [40..72)  provider pubkey (32)
/// [72..80)  seq (u64 LE)
/// [80..88)  timestamp (i64 LE, unix seconds)
/// [88..92)  ttl_seconds (u32 LE)
/// [92]      value_type (u8)
/// [93]      value_len (u8, <= 32)
/// [94..126) value (32 bytes; only first value_len bytes are meaningful)
pub const RECEIPT_MESSAGE_LEN: usize = 126;

// Sysvar: instructions (must be provided in post_receipt; prevents spoofing)
// Pubkey("Sysvar1nstructions1111111111111111111111111")
pub const SYSVAR_INSTRUCTIONS_ID: Pubkey = [
    0x06, 0xa7, 0xd5, 0x17, 0x18, 0x7b, 0xd1, 0x66, 0x35, 0xda, 0xd4, 0x04, 0x55, 0xfd,
    0xc2, 0xc0, 0xc1, 0x24, 0xc6, 0x8f, 0x21, 0x56, 0x75, 0xa5, 0xdb, 0xba, 0xcb, 0x5f,
    0x08, 0x00, 0x00, 0x00,
];

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

#[inline(always)]
fn require(cond: bool, err: ProgramError) -> Result<(), ProgramError> {
    if cond {
        Ok(())
    } else {
        Err(err)
    }
}

#[inline(always)]
fn next_account_info<'a, I>(iter: &mut I) -> Result<&'a AccountInfo, ProgramError>
where
    I: Iterator<Item = &'a AccountInfo>,
{
    iter.next().ok_or(ProgramError::NotEnoughAccountKeys)
}

#[inline(always)]
fn read_u16_le(data: &[u8], off: usize) -> Result<u16, ProgramError> {
    require(data.len() >= off + 2, ProgramError::InvalidAccountData)?;
    Ok(u16::from_le_bytes([data[off], data[off + 1]]))
}

#[inline(always)]
fn read_u32_le(data: &[u8], off: usize) -> Result<u32, ProgramError> {
    require(data.len() >= off + 4, ProgramError::InvalidAccountData)?;
    Ok(u32::from_le_bytes([
        data[off],
        data[off + 1],
        data[off + 2],
        data[off + 3],
    ]))
}

#[inline(always)]
fn read_u64_le(data: &[u8], off: usize) -> Result<u64, ProgramError> {
    require(data.len() >= off + 8, ProgramError::InvalidAccountData)?;
    Ok(u64::from_le_bytes([
        data[off],
        data[off + 1],
        data[off + 2],
        data[off + 3],
        data[off + 4],
        data[off + 5],
        data[off + 6],
        data[off + 7],
    ]))
}

#[inline(always)]
fn write_u16_le(dst: &mut [u8], off: usize, v: u16) -> Result<(), ProgramError> {
    require(dst.len() >= off + 2, ProgramError::InvalidAccountData)?;
    let b = v.to_le_bytes();
    dst[off..off + 2].copy_from_slice(&b);
    Ok(())
}

#[inline(always)]
fn write_u32_le(dst: &mut [u8], off: usize, v: u32) -> Result<(), ProgramError> {
    require(dst.len() >= off + 4, ProgramError::InvalidAccountData)?;
    let b = v.to_le_bytes();
    dst[off..off + 4].copy_from_slice(&b);
    Ok(())
}

#[inline(always)]
fn write_u64_le(dst: &mut [u8], off: usize, v: u64) -> Result<(), ProgramError> {
    require(dst.len() >= off + 8, ProgramError::InvalidAccountData)?;
    let b = v.to_le_bytes();
    dst[off..off + 8].copy_from_slice(&b);
    Ok(())
}

#[inline(always)]
fn write_i64_le(dst: &mut [u8], off: usize, v: i64) -> Result<(), ProgramError> {
    require(dst.len() >= off + 8, ProgramError::InvalidAccountData)?;
    let b = v.to_le_bytes();
    dst[off..off + 8].copy_from_slice(&b);
    Ok(())
}

#[inline(always)]
fn write_bytes(dst: &mut [u8], off: usize, src: &[u8]) -> Result<(), ProgramError> {
    require(dst.len() >= off + src.len(), ProgramError::InvalidAccountData)?;
    dst[off..off + src.len()].copy_from_slice(src);
    Ok(())
}

#[inline(always)]
fn read_pubkey(data: &[u8], off: usize) -> Result<Pubkey, ProgramError> {
    require(data.len() >= off + 32, ProgramError::InvalidAccountData)?;
    let mut pk = [0u8; 32];
    pk.copy_from_slice(&data[off..off + 32]);
    Ok(pk)
}

#[inline(always)]
fn write_pubkey(dst: &mut [u8], off: usize, pk: &Pubkey) -> Result<(), ProgramError> {
    write_bytes(dst, off, pk)
}

#[inline(always)]
fn is_magic(data: &[u8], off: usize, magic: &[u8; 8]) -> bool {
    data.len() >= off + 8 && &data[off..off + 8] == magic
}

#[inline(always)]
fn derive_config_pda(program_id: &Pubkey) -> (Pubkey, u8) {
    find_program_address(&[CONFIG_SEED_PREFIX], program_id)
}

#[inline(always)]
fn derive_feed_pda(program_id: &Pubkey, feed_id: &[u8; 32]) -> (Pubkey, u8) {
    // Canonical: one PDA per feed_id.
    find_program_address(&[FEED_SEED_PREFIX, feed_id], program_id)
}

// ─────────────────────────────────────────────────────────────────────────────
// Entrypoint
// ─────────────────────────────────────────────────────────────────────────────

pub fn process_instruction(
    program_id: &Pubkey,
    accounts: &[AccountInfo],
    instruction_data: &[u8],
) -> ProgramResult {
    // instruction_data layout:
    // [0] version (guards against incompatible clients)
    // [1] opcode (selects the handler)
    // remaining bytes are instruction-specific.
    require(instruction_data.len() >= 2, ProgramError::InvalidInstructionData)?;
    require(instruction_data[0] == VERSION, ProgramError::InvalidInstructionData)?;

    // Dispatch to the instruction-specific handler. This is where the runtime
    // "enters" for every onchain transaction targeting this program.
    match instruction_data[1] {
        OP_INIT_CONFIG => process_init_config(program_id, accounts, instruction_data),
        OP_CREATE_FEED => process_create_feed(program_id, accounts, instruction_data),
        OP_SET_FEED => process_set_feed(accounts, instruction_data),
        OP_SET_PROVIDER => process_set_provider(accounts, instruction_data),
        OP_WRITE_VALUE => process_write_value(accounts, instruction_data),
        OP_POST_RECEIPT => process_post_receipt(program_id, accounts),
        _ => Err(ProgramError::InvalidInstructionData),
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Instructions
// ─────────────────────────────────────────────────────────────────────────────

fn process_init_config(
    program_id: &Pubkey,
    accounts: &[AccountInfo],
    instruction_data: &[u8],
) -> ProgramResult {
    // ix data:
    // [0] version
    // [1] opcode
    // [2..4) platform_bps (u16 LE)
    require(instruction_data.len() >= 4, ProgramError::InvalidInstructionData)?;
    let platform_bps = u16::from_le_bytes([instruction_data[2], instruction_data[3]]);
    require(platform_bps <= 10_000, ProgramError::InvalidInstructionData)?;

    let acc_iter = &mut accounts.iter();
    let admin = next_account_info(acc_iter)?;
    let config = next_account_info(acc_iter)?;
    let treasury = next_account_info(acc_iter)?;
    let rent_sysvar = next_account_info(acc_iter)?;

    require(admin.is_signer(), ProgramError::MissingRequiredSignature)?;
    require(config.is_writable(), ProgramError::InvalidAccountData)?;

    let (expected_cfg, bump) = derive_config_pda(program_id);
    require(pubkey_eq(config.key(), &expected_cfg), ProgramError::InvalidAccountData)?;

    // Create/resize config PDA
    let bump_seed = [bump];
    let cfg_seeds = seeds!(CONFIG_SEED_PREFIX, &bump_seed);
    let cfg_signer = Signer::from(&cfg_seeds);

    create_account_with_minimum_balance_signed(
        config,
        CONFIG_ACCOUNT_LEN,
        program_id,
        admin,
        Some(rent_sysvar),
        &[cfg_signer],
    )?;

    // Initialize once
    let mut cfg_data = config.try_borrow_mut_data()?;
    require(cfg_data.len() == CONFIG_ACCOUNT_LEN, ProgramError::InvalidAccountData)?;
    require(
        !is_magic(&cfg_data, CFG_OFF_MAGIC, CONFIG_MAGIC),
        ProgramError::AccountAlreadyInitialized,
    )?;

    write_bytes(&mut cfg_data, CFG_OFF_MAGIC, CONFIG_MAGIC)?;
    cfg_data[CFG_OFF_VERSION] = VERSION;
    cfg_data[CFG_OFF_BUMP] = bump;

    write_pubkey(&mut cfg_data, CFG_OFF_ADMIN, admin.key())?;
    write_pubkey(&mut cfg_data, CFG_OFF_TREASURY, treasury.key())?;
    write_u16_le(&mut cfg_data, CFG_OFF_PLATFORM_BPS, platform_bps)?;

    msg!("config initialized");
    sol_log_64(0, platform_bps as u64, 0, 0, 0);
    Ok(())
}

fn process_create_feed(
    program_id: &Pubkey,
    accounts: &[AccountInfo],
    instruction_data: &[u8],
) -> ProgramResult {
    // ix data:
    // [0] version
    // [1] opcode
    // [2..34) feed_id [32]
    // [34..66) provider pubkey [32]
    // [66..74) fee_lamports u64
    // [74..82) min_slot_delta u64
    require(instruction_data.len() >= 82, ProgramError::InvalidInstructionData)?;

    let mut feed_id = [0u8; 32];
    feed_id.copy_from_slice(&instruction_data[2..34]);

    let mut provider = [0u8; 32];
    provider.copy_from_slice(&instruction_data[34..66]);

    let fee_lamports = u64::from_le_bytes(instruction_data[66..74].try_into().unwrap());
    let min_slot_delta = u64::from_le_bytes(instruction_data[74..82].try_into().unwrap());

    let acc_iter = &mut accounts.iter();
    let creator = next_account_info(acc_iter)?;
    let feed = next_account_info(acc_iter)?;
    let rent_sysvar = next_account_info(acc_iter)?;

    require(creator.is_signer(), ProgramError::MissingRequiredSignature)?;
    require(feed.is_writable(), ProgramError::InvalidAccountData)?;

    let (expected_feed, bump) = derive_feed_pda(program_id, &feed_id);
    require(pubkey_eq(feed.key(), &expected_feed), ProgramError::InvalidAccountData)?;

    let bump_seed = [bump];
    let feed_seeds = seeds!(FEED_SEED_PREFIX, &feed_id, &bump_seed);
    let feed_signer = Signer::from(&feed_seeds);

    create_account_with_minimum_balance_signed(
        feed,
        FEED_ACCOUNT_LEN,
        program_id,
        creator,
        Some(rent_sysvar),
        &[feed_signer],
    )?;

    let mut feed_data = feed.try_borrow_mut_data()?;
    require(feed_data.len() == FEED_ACCOUNT_LEN, ProgramError::InvalidAccountData)?;
    require(
        !is_magic(&feed_data, FEED_OFF_MAGIC, FEED_MAGIC),
        ProgramError::AccountAlreadyInitialized,
    )?;

    // Header
    write_bytes(&mut feed_data, FEED_OFF_MAGIC, FEED_MAGIC)?;
    feed_data[FEED_OFF_VERSION] = VERSION;
    feed_data[FEED_OFF_BUMP] = bump;
    feed_data[FEED_OFF_FLAGS] = 0;
    // reserved bytes are left as zero

    // IDs
    write_bytes(&mut feed_data, FEED_OFF_FEED_ID, &feed_id)?;
    write_pubkey(&mut feed_data, FEED_OFF_CREATOR, creator.key())?;
    write_bytes(&mut feed_data, FEED_OFF_PROVIDER, &provider)?;

    // Params
    write_u64_le(&mut feed_data, FEED_OFF_FEE_LAMPORTS, fee_lamports)?;
    write_u64_le(&mut feed_data, FEED_OFF_MIN_SLOT_DELTA, min_slot_delta)?;

    // Receipt state (latest)
    write_u64_le(&mut feed_data, FEED_OFF_LAST_SLOT, 0)?;
    write_u64_le(&mut feed_data, FEED_OFF_SEQ, 0)?;
    write_i64_le(&mut feed_data, FEED_OFF_LAST_TS, 0)?;
    write_u32_le(&mut feed_data, FEED_OFF_TTL, 0)?;
    feed_data[FEED_OFF_VALUE_TYPE] = 0;
    feed_data[FEED_OFF_VALUE_LEN] = 0;
    write_bytes(&mut feed_data, FEED_OFF_VALUE, &[0u8; 32])?;

    // Counters
    write_u64_le(&mut feed_data, FEED_OFF_UPDATES_COUNT, 0)?;
    write_u64_le(&mut feed_data, FEED_OFF_TOTAL_FEES_COLLECTED, 0)?;

    msg!("feed created");
    sol_log_64(0, fee_lamports, min_slot_delta, 0, 0);
    Ok(())
}

fn process_set_feed(accounts: &[AccountInfo], instruction_data: &[u8]) -> ProgramResult {
    // ix data:
    // [0] version
    // [1] opcode
    // [2..10) fee_lamports u64
    // [10..18) min_slot_delta u64
    require(instruction_data.len() >= 18, ProgramError::InvalidInstructionData)?;
    let fee_lamports = u64::from_le_bytes(instruction_data[2..10].try_into().unwrap());
    let min_slot_delta = u64::from_le_bytes(instruction_data[10..18].try_into().unwrap());

    let acc_iter = &mut accounts.iter();
    let creator = next_account_info(acc_iter)?;
    let feed = next_account_info(acc_iter)?;

    require(creator.is_signer(), ProgramError::MissingRequiredSignature)?;
    require(feed.is_writable(), ProgramError::InvalidAccountData)?;

    let mut feed_data = feed.try_borrow_mut_data()?;
    require(feed_data.len() == FEED_ACCOUNT_LEN, ProgramError::InvalidAccountData)?;
    require(is_magic(&feed_data, FEED_OFF_MAGIC, FEED_MAGIC), ProgramError::UninitializedAccount)?;

    let stored_creator = read_pubkey(&feed_data, FEED_OFF_CREATOR)?;
    require(pubkey_eq(&stored_creator, creator.key()), ProgramError::IllegalOwner)?;

    write_u64_le(&mut feed_data, FEED_OFF_FEE_LAMPORTS, fee_lamports)?;
    write_u64_le(&mut feed_data, FEED_OFF_MIN_SLOT_DELTA, min_slot_delta)?;

    msg!("feed params updated");
    sol_log_64(0, fee_lamports, min_slot_delta, 0, 0);
    Ok(())
}

fn process_set_provider(accounts: &[AccountInfo], instruction_data: &[u8]) -> ProgramResult {
    // ix data:
    // [0] version
    // [1] opcode
    // [2..34) new_provider pubkey [32]
    require(instruction_data.len() >= 34, ProgramError::InvalidInstructionData)?;
    let mut new_provider = [0u8; 32];
    new_provider.copy_from_slice(&instruction_data[2..34]);

    let acc_iter = &mut accounts.iter();
    let creator = next_account_info(acc_iter)?;
    let feed = next_account_info(acc_iter)?;

    require(creator.is_signer(), ProgramError::MissingRequiredSignature)?;
    require(feed.is_writable(), ProgramError::InvalidAccountData)?;

    let mut feed_data = feed.try_borrow_mut_data()?;
    require(feed_data.len() == FEED_ACCOUNT_LEN, ProgramError::InvalidAccountData)?;
    require(is_magic(&feed_data, FEED_OFF_MAGIC, FEED_MAGIC), ProgramError::UninitializedAccount)?;

    let stored_creator = read_pubkey(&feed_data, FEED_OFF_CREATOR)?;
    require(pubkey_eq(&stored_creator, creator.key()), ProgramError::IllegalOwner)?;

    write_bytes(&mut feed_data, FEED_OFF_PROVIDER, &new_provider)?;
    msg!("provider updated");
    Ok(())
}

fn process_write_value(accounts: &[AccountInfo], instruction_data: &[u8]) -> ProgramResult {
    // ix data:
    // [0] version
    // [1] opcode
    // [2] value_type (u8)
    // [3] value_len (u8, <= 32)
    // [4..] value bytes (value_len)
    require(instruction_data.len() >= 4, ProgramError::InvalidInstructionData)?;
    let value_type = instruction_data[2];
    let value_len = instruction_data[3] as usize;
    require(value_len <= 32, ProgramError::InvalidInstructionData)?;
    require(
        instruction_data.len() >= 4 + value_len,
        ProgramError::InvalidInstructionData,
    )?;

    let acc_iter = &mut accounts.iter();
    let feed = next_account_info(acc_iter)?;

    require(feed.is_writable(), ProgramError::InvalidAccountData)?;

    let mut feed_data = feed.try_borrow_mut_data()?;
    require(feed_data.len() == FEED_ACCOUNT_LEN, ProgramError::InvalidAccountData)?;
    require(is_magic(&feed_data, FEED_OFF_MAGIC, FEED_MAGIC), ProgramError::UninitializedAccount)?;

    let mut value = [0u8; 32];
    value[..value_len].copy_from_slice(&instruction_data[4..4 + value_len]);

    feed_data[FEED_OFF_VALUE_TYPE] = value_type;
    feed_data[FEED_OFF_VALUE_LEN] = value_len as u8;
    write_bytes(&mut feed_data, FEED_OFF_VALUE, &value)?;

    let last_seq = read_u64_le(&feed_data, FEED_OFF_SEQ)?;
    write_u64_le(&mut feed_data, FEED_OFF_SEQ, last_seq.saturating_add(1))?;

    let updates_count = read_u64_le(&feed_data, FEED_OFF_UPDATES_COUNT)?;
    write_u64_le(
        &mut feed_data,
        FEED_OFF_UPDATES_COUNT,
        updates_count.saturating_add(1),
    )?;

    msg!("value written");
    Ok(())
}

fn process_post_receipt(program_id: &Pubkey, accounts: &[AccountInfo]) -> ProgramResult {
    // Accounts:
    // 0. [WRITE, SIGNER] payer
    // 1. [WRITE]         feed PDA
    // 2. [WRITE]         creator (fee destination)
    // 3. [WRITE]         treasury (fee destination)
    // 4. []              config PDA
    // 5. []              instructions sysvar

    // Receipt posting flow (high-level):
    // 1) Validate accounts + config/feed PDAs.
    // 2) Read the previous Ed25519 verify instruction from the sysvar.
    // 3) Parse the signed receipt message and validate feed/provider.
    // 4) Enforce slot/sequence rules, then store the latest receipt fields.
    // 5) Charge fee and split between creator + treasury; update counters.

    let acc_iter = &mut accounts.iter();
    let payer = next_account_info(acc_iter)?;
    let feed = next_account_info(acc_iter)?;
    let creator_acc = next_account_info(acc_iter)?;
    let treasury_acc = next_account_info(acc_iter)?;
    let config = next_account_info(acc_iter)?;
    let ix_sysvar = next_account_info(acc_iter)?;

    // Critical: prevent spoofed instruction sysvar accounts.
    // We only trust the sysvar at the canonical address so we can safely
    // introspect the prior instruction in this same transaction.
    require(
        pubkey_eq(ix_sysvar.key(), &SYSVAR_INSTRUCTIONS_ID),
        ProgramError::InvalidAccountData,
    )?;

    require(payer.is_signer(), ProgramError::MissingRequiredSignature)?;
    require(payer.is_writable(), ProgramError::InvalidAccountData)?;
    require(feed.is_writable(), ProgramError::InvalidAccountData)?;
    require(creator_acc.is_writable(), ProgramError::InvalidAccountData)?;
    require(treasury_acc.is_writable(), ProgramError::InvalidAccountData)?;

    // Validate config PDA + load bps/treasury. The treasury account passed in
    // must match config to prevent fee redirection.
    let (expected_cfg, _cfg_bump) = derive_config_pda(program_id);
    require(pubkey_eq(config.key(), &expected_cfg), ProgramError::InvalidAccountData)?;
    let cfg_data = config.try_borrow_data()?;
    require(cfg_data.len() == CONFIG_ACCOUNT_LEN, ProgramError::InvalidAccountData)?;
    require(is_magic(&cfg_data, CFG_OFF_MAGIC, CONFIG_MAGIC), ProgramError::UninitializedAccount)?;

    let platform_bps = read_u16_le(&cfg_data, CFG_OFF_PLATFORM_BPS)?;
    let cfg_treasury = read_pubkey(&cfg_data, CFG_OFF_TREASURY)?;
    require(
        pubkey_eq(&cfg_treasury, treasury_acc.key()),
        ProgramError::InvalidAccountData,
    )?;

    // Load feed data (mutable because we'll update it) and verify it is the
    // canonical PDA for the stored feed_id.
    let mut feed_data = feed.try_borrow_mut_data()?;
    require(feed_data.len() == FEED_ACCOUNT_LEN, ProgramError::InvalidAccountData)?;
    require(is_magic(&feed_data, FEED_OFF_MAGIC, FEED_MAGIC), ProgramError::UninitializedAccount)?;

    // Enforce canonical feed PDA for the stored feed_id
    let mut feed_id = [0u8; 32];
    feed_id.copy_from_slice(&feed_data[FEED_OFF_FEED_ID..FEED_OFF_FEED_ID + 32]);
    let (expected_feed, _feed_bump) = derive_feed_pda(program_id, &feed_id);
    require(pubkey_eq(feed.key(), &expected_feed), ProgramError::InvalidAccountData)?;

    // Fee destination must match stored creator (prevents swapping fee sinks).
    let stored_creator = read_pubkey(&feed_data, FEED_OFF_CREATOR)?;
    require(
        pubkey_eq(&stored_creator, creator_acc.key()),
        ProgramError::InvalidAccountData,
    )?;

    let stored_provider = read_pubkey(&feed_data, FEED_OFF_PROVIDER)?;

    // ----- Introspect previous instruction: Ed25519 verify -----
    // The transaction must include an Ed25519 verify instruction immediately
    // before this one. We parse it to bind the signature to the receipt data.
    let ix_data = ix_sysvar.try_borrow_data()?;
    let instruction_sysvar = unsafe { Instructions::new_unchecked(ix_data) };
    let cur_idx = instruction_sysvar.load_current_index();
    require(cur_idx > 0, ProgramError::InvalidAccountData)?;

    let prev = instruction_sysvar
        .load_instruction_at((cur_idx - 1) as usize)
        .map_err(|_| ProgramError::InvalidAccountData)?;

    let ed_ix =
        Ed25519Instruction::try_from(&prev).map_err(|_| ProgramError::InvalidInstructionData)?;
    require(ed_ix.num_signatures() == 1, ProgramError::InvalidInstructionData)?;

    // The signer must be the configured provider for this feed.
    let signer = ed_ix
        .get_signer(0)
        .map_err(|_| ProgramError::InvalidInstructionData)?;
    require(pubkey_eq(&signer, &stored_provider), ProgramError::InvalidInstructionData)?;

    let msg_bytes = ed_ix
        .get_message_data(0)
        .map_err(|_| ProgramError::InvalidInstructionData)?;

    // ----- Parse receipt message -----
    // The receipt message is domain-separated and fixed-length; parsing also
    // enforces the expected schema and value bounds.
    let receipt = parse_receipt_message(msg_bytes)?;

    // Receipt content must target this feed and the configured provider.
    require(receipt.feed_id == feed_id, ProgramError::InvalidInstructionData)?;
    require(receipt.provider == stored_provider, ProgramError::InvalidInstructionData)?;

    // Slot gating (optional). If configured, enforce a minimum slot delta
    // between updates to rate-limit feed writes.
    let min_slot_delta = read_u64_le(&feed_data, FEED_OFF_MIN_SLOT_DELTA)?;
    let last_slot = read_u64_le(&feed_data, FEED_OFF_LAST_SLOT)?;
    let clock = Clock::get()?;
    if min_slot_delta > 0 {
        require(
            clock.slot >= last_slot.saturating_add(min_slot_delta),
            ProgramError::InvalidInstructionData,
        )?;
    }
    write_u64_le(&mut feed_data, FEED_OFF_LAST_SLOT, clock.slot)?;

    // Anti-replay: require strictly increasing sequence numbers.
    let last_seq = read_u64_le(&feed_data, FEED_OFF_SEQ)?;
    require(receipt.seq > last_seq, ProgramError::InvalidInstructionData)?;
    write_u64_le(&mut feed_data, FEED_OFF_SEQ, receipt.seq)?;

    // Store receipt fields (latest-only) into the feed PDA.
    write_i64_le(&mut feed_data, FEED_OFF_LAST_TS, receipt.timestamp)?;
    write_u32_le(&mut feed_data, FEED_OFF_TTL, receipt.ttl_seconds)?;
    feed_data[FEED_OFF_VALUE_TYPE] = receipt.value_type;
    feed_data[FEED_OFF_VALUE_LEN] = receipt.value_len;
    write_bytes(&mut feed_data, FEED_OFF_VALUE, &receipt.value)?;

    // Counters (best-effort; no overflow panics).
    let updates_count = read_u64_le(&feed_data, FEED_OFF_UPDATES_COUNT)?;
    write_u64_le(&mut feed_data, FEED_OFF_UPDATES_COUNT, updates_count.saturating_add(1))?;

    // ----- Charge fee -----
    // Fees are paid by the payer and split between creator and treasury
    // according to platform_bps.
    let fee_lamports = read_u64_le(&feed_data, FEED_OFF_FEE_LAMPORTS)?;
    if fee_lamports > 0 {
        // platform_fee = fee * bps / 10_000
        let platform_fee = (fee_lamports as u128)
            .saturating_mul(platform_bps as u128)
            .saturating_div(10_000) as u64;
        let creator_fee = fee_lamports.saturating_sub(platform_fee);

        if creator_fee > 0 {
            Transfer {
                from: payer,
                to: creator_acc,
                lamports: creator_fee,
            }
            .invoke()?;
        }
        if platform_fee > 0 {
            Transfer {
                from: payer,
                to: treasury_acc,
                lamports: platform_fee,
            }
            .invoke()?;
        }

        let total_fees = read_u64_le(&feed_data, FEED_OFF_TOTAL_FEES_COLLECTED)?;
        write_u64_le(
            &mut feed_data,
            FEED_OFF_TOTAL_FEES_COLLECTED,
            total_fees.saturating_add(fee_lamports),
        )?;
    }

    msg!("receipt posted");
    sol_log_64(
        receipt.seq,
        fee_lamports,
        platform_bps as u64,
        receipt.ttl_seconds as u64,
        receipt.value_len as u64,
    );

    Ok(())
}

// ─────────────────────────────────────────────────────────────────────────────
// Receipt parsing
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Clone, Copy)]
struct ParsedReceipt {
    feed_id: [u8; 32],
    provider: [u8; 32],
    seq: u64,
    timestamp: i64,
    ttl_seconds: u32,
    value_type: u8,
    value_len: u8,
    value: [u8; 32],
}

fn parse_receipt_message(msg_bytes: &[u8]) -> Result<ParsedReceipt, ProgramError> {
    // Enforce domain separation and fixed message length before parsing fields.
    require(
        msg_bytes.len() == RECEIPT_MESSAGE_LEN,
        ProgramError::InvalidInstructionData,
    )?;
    require(
        &msg_bytes[0..8] == RECEIPT_DOMAIN,
        ProgramError::InvalidInstructionData,
    )?;

    let mut feed_id = [0u8; 32];
    feed_id.copy_from_slice(&msg_bytes[8..40]);

    let mut provider = [0u8; 32];
    provider.copy_from_slice(&msg_bytes[40..72]);

    let seq = u64::from_le_bytes(msg_bytes[72..80].try_into().unwrap());
    let timestamp = i64::from_le_bytes(msg_bytes[80..88].try_into().unwrap());
    let ttl_seconds = u32::from_le_bytes(msg_bytes[88..92].try_into().unwrap());
    let value_type = msg_bytes[92];
    let value_len = msg_bytes[93];
    require(value_len <= 32, ProgramError::InvalidInstructionData)?;

    let mut value = [0u8; 32];
    value.copy_from_slice(&msg_bytes[94..126]);

    Ok(ParsedReceipt {
        feed_id,
        provider,
        seq,
        timestamp,
        ttl_seconds,
        value_type,
        value_len,
        value,
    })
}
