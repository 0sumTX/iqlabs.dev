import { ReactNode } from 'react'
import {
  createSolanaMainnet,
  createSolanaDevnet,
  createSolanaLocalnet,
  createWalletUiConfig,
  WalletUi,
  WalletUiClusterDropdown,
  WalletUiDropdown,
} from '@wallet-ui/react'
import { createStorageCluster } from '@wallet-ui/core'

export { WalletUiDropdown as WalletButton, WalletUiClusterDropdown as ClusterButton }

const config = createWalletUiConfig({
  clusters: [createSolanaMainnet(), createSolanaDevnet(), createSolanaLocalnet()],
  clusterStorage: createStorageCluster({ initial: 'solana:mainnet' }),
})

// Log config for debugging
console.log('🔧 Solana Provider Config:', config)

export function SolanaProvider({ children }: { children: ReactNode }) {
  return <WalletUi config={config}>{children}</WalletUi>
}
