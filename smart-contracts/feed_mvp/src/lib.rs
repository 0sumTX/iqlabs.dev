#![no_std]

use pinocchio::{
    account_info::AccountInfo,
    entrypoint,
    instruction::{AccountMeta, Instruction, Signer},
    program::{invoke, invoke_signed},
    program_error::ProgramError,
    pubkey::find_program_address,
    seeds,
    ProgramResult,
};

entrypoint!(process_instruction);

// =====================================================
// Config
// =====================================================

pub const VERSION: u8 = 1;

pub const OP_INIT_FEED: u8 = 0;
pub const OP_WRITE_VALUE: u8 = 1;

pub const FEED_SEED_PREFIX: &[u8] = b"feed";
pub const FEED_ACCOUNT_LEN: usize = 32;

// Fees
pub const WRITE_FEE_LAMPORTS: u64 = 5_000;
pub const INIT_FEE_LAMPORTS: u64 = 1_700_000;

// Creator fee (disabled for MVP; code is present but commented out)
pub const CREATOR_FEE_LAMPORTS: u64 = 0;

// System program id = 11111111111111111111111111111111
pub const SYSTEM_PROGRAM_ID: [u8; 32] = [0u8; 32];

// Treasury wallet (decoded from chadTsPtdDTGed1CH812Kv4vyf8sZiKewKYcmqpbQbF)
pub const TREASURY_PUBKEY_BYTES: [u8; 32] = [
    9, 37, 54, 72, 218, 156, 77, 101, 159, 124, 129, 197, 3, 86, 116, 180,
    180, 183, 118, 125, 17, 217, 209, 186, 203, 63, 128, 148, 168, 175, 88, 190,
];

// =====================================================
// Boilerplate
// =====================================================

#[inline(always)]
fn require(cond: bool, err: ProgramError) -> Result<(), ProgramError> {
    if cond { Ok(()) } else { Err(err) }
}

#[inline(always)]
fn next_account_info<'a, I>(iter: &mut I) -> Result<&'a AccountInfo, ProgramError>
where
    I: Iterator<Item = &'a AccountInfo>,
{
    iter.next().ok_or(ProgramError::NotEnoughAccountKeys)
}

#[inline(always)]
fn derive_feed_pda(
    program_id: &[u8; 32],
    feed_id: &[u8; 32],
) -> ([u8; 32], u8) {
    // PDA seeds: ["feed", feed_id]
    find_program_address(&[FEED_SEED_PREFIX, feed_id], program_id)
}

// =====================================================
// System Program CPI helpers
// =====================================================

// SystemProgram::Transfer instruction data:
// discriminator (u32 LE) = 2, lamports (u64 LE)
fn system_transfer(
    from: &AccountInfo,
    to: &AccountInfo,
    system_program: &AccountInfo,
    lamports: u64,
) -> ProgramResult {
    let mut data = [0u8; 12];
    data[0..4].copy_from_slice(&2u32.to_le_bytes());
    data[4..12].copy_from_slice(&lamports.to_le_bytes());

    let metas = [
        AccountMeta::new(from.key(), true, true),
        AccountMeta::new(to.key(), true, false),
    ];

    let ix = Instruction {
        program_id: system_program.key(),
        accounts: &metas,
        data: &data,
    };

    invoke(&ix, &[from, to, system_program])
}

// SystemProgram::CreateAccount instruction data:
// discriminator (u32 LE) = 0
// lamports (u64 LE)
// space (u64 LE)
// owner program id ([u8; 32])
fn system_create_account_signed(
    payer: &AccountInfo,
    new_account: &AccountInfo,
    system_program: &AccountInfo,
    lamports: u64,
    space: u64,
    owner_program_id: &[u8; 32],
    signer: Signer, // IMPORTANT: Signer by value (fixes your E0308)
) -> ProgramResult {
    let mut data = [0u8; 52];
    data[0..4].copy_from_slice(&0u32.to_le_bytes()); // CreateAccount = 0
    data[4..12].copy_from_slice(&lamports.to_le_bytes());
    data[12..20].copy_from_slice(&space.to_le_bytes());
    data[20..52].copy_from_slice(owner_program_id);

    // For CreateAccount, both payer and new account are writable, and the new account
    // must be a signer. For PDAs, invoke_signed provides that signer.
    let metas = [
        AccountMeta::new(payer.key(), true, true),
        AccountMeta::new(new_account.key(), true, true),
    ];

    let ix = Instruction {
        program_id: system_program.key(),
        accounts: &metas,
        data: &data,
    };

    invoke_signed(&ix, &[payer, new_account, system_program], &[signer])
}

// =====================================================
// Entrypoint
// =====================================================

pub fn process_instruction(
    program_id: &[u8; 32],
    accounts: &[AccountInfo],
    ix: &[u8],
) -> ProgramResult {
    require(ix.len() >= 2, ProgramError::InvalidInstructionData)?;
    require(ix[0] == VERSION, ProgramError::InvalidInstructionData)?;

    match ix[1] {
        OP_INIT_FEED => process_init_feed(program_id, accounts, ix),
        OP_WRITE_VALUE => process_write_value(program_id, accounts, ix),
        _ => Err(ProgramError::InvalidInstructionData),
    }
}

// =====================================================
// INIT_FEED
// =====================================================
//
// ix layout:
// [0] version
// [1] opcode = OP_INIT_FEED
// [2..34) feed_id [32]
// [34..42) rent_lamports (u64 LE)   <-- getMinimumBalanceForRentExemption(32) off-chain
//
// accounts:
// [0] owner (signer, payer)
// [1] feed PDA (writable; will be created)
// [2] treasury (writable; must match TREASURY_PUBKEY_BYTES)
// [3] system_program
//
fn process_init_feed(
    program_id: &[u8; 32],
    accounts: &[AccountInfo],
    ix: &[u8],
) -> ProgramResult {
    require(ix.len() == 42, ProgramError::InvalidInstructionData)?;

    let mut feed_id = [0u8; 32];
    feed_id.copy_from_slice(&ix[2..34]);

    let rent_lamports = u64::from_le_bytes(
        ix[34..42]
            .try_into()
            .map_err(|_| ProgramError::InvalidInstructionData)?,
    );

    let mut it = accounts.iter();
    let owner = next_account_info(&mut it)?;
    let feed = next_account_info(&mut it)?;
    let treasury = next_account_info(&mut it)?;
    let system_program = next_account_info(&mut it)?;

    require(owner.is_signer(), ProgramError::MissingRequiredSignature)?;
    require(feed.is_writable(), ProgramError::InvalidAccountData)?;
    require(treasury.is_writable(), ProgramError::InvalidAccountData)?;

    require(system_program.key() == &SYSTEM_PROGRAM_ID, ProgramError::InvalidAccountData)?;
    require(treasury.key() == &TREASURY_PUBKEY_BYTES, ProgramError::InvalidAccountData)?;

    // Enforce canonical feed PDA: ["feed", feed_id]
    let (expected, bump) = derive_feed_pda(program_id, &feed_id);
    require(feed.key() == &expected, ProgramError::InvalidAccountData)?;

    // Prevent double-charging INIT fee if account already exists/owned.
    require(feed.owner() == &SYSTEM_PROGRAM_ID, ProgramError::InvalidAccountData)?;

    // Charge INIT fee to treasury (revenue).
    if INIT_FEE_LAMPORTS > 0 {
        system_transfer(owner, treasury, system_program, INIT_FEE_LAMPORTS)?;
    }

    // Create PDA with rent-exempt lamports (NOT revenue).
    let bump_ref: &[u8] = &[bump];
    let pda_seeds = seeds!(FEED_SEED_PREFIX, &feed_id, bump_ref);
    let pda_signer = Signer::from(&pda_seeds);

    system_create_account_signed(
        owner,
        feed,
        system_program,
        rent_lamports,
        FEED_ACCOUNT_LEN as u64,
        program_id,
        pda_signer,
    )?;

    // Zero init
    let mut data = feed.try_borrow_mut_data()?;
    require(data.len() == FEED_ACCOUNT_LEN, ProgramError::InvalidAccountData)?;
    data.fill(0);

    Ok(())
}

// =====================================================
// WRITE_VALUE
// =====================================================
//
// ix layout:
// [0] version
// [1] opcode = OP_WRITE_VALUE
// [2..34) feed_id [32]
// [34..66) value [32]
//
// accounts:
// [0] owner (signer)
// [1] feed PDA (writable)
// [2] treasury (writable; must match TREASURY_PUBKEY_BYTES)
// [3] system_program
//
fn process_write_value(
    program_id: &[u8; 32],
    accounts: &[AccountInfo],
    ix: &[u8],
) -> ProgramResult {
    require(ix.len() == 66, ProgramError::InvalidInstructionData)?;

    let mut feed_id = [0u8; 32];
    feed_id.copy_from_slice(&ix[2..34]);

    let mut value = [0u8; 32];
    value.copy_from_slice(&ix[34..66]);

    let mut it = accounts.iter();
    let owner = next_account_info(&mut it)?;
    let feed = next_account_info(&mut it)?;
    let treasury = next_account_info(&mut it)?;
    let system_program = next_account_info(&mut it)?;

    require(owner.is_signer(), ProgramError::MissingRequiredSignature)?;
    require(feed.is_writable(), ProgramError::InvalidAccountData)?;
    require(treasury.is_writable(), ProgramError::InvalidAccountData)?;

    require(system_program.key() == &SYSTEM_PROGRAM_ID, ProgramError::InvalidAccountData)?;
    require(treasury.key() == &TREASURY_PUBKEY_BYTES, ProgramError::InvalidAccountData)?;

    // Feed must be owned by this program and must be the canonical PDA for feed_id.
    require(feed.owner() == program_id, ProgramError::IncorrectProgramId)?;
    let (expected, _bump) = derive_feed_pda(program_id, &feed_id);
    require(feed.key() == &expected, ProgramError::InvalidAccountData)?;

    // Charge WRITE fee to treasury (revenue).
    if WRITE_FEE_LAMPORTS > 0 {
        system_transfer(owner, treasury, system_program, WRITE_FEE_LAMPORTS)?;
    }

    // Overwrite the 32-byte payload.
    let mut data = feed.try_borrow_mut_data()?;
    require(data.len() == FEED_ACCOUNT_LEN, ProgramError::InvalidAccountData)?;
    data.copy_from_slice(&value);

    Ok(())
}
