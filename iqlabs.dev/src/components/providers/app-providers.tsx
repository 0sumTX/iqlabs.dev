import { ThemeProvider } from './theme-provider'
import { ReactQueryProvider } from './react-query-provider'
import { SolanaProvider } from './solana/solana-provider'
import { SolanaWalletProvider } from './solana/solana-wallet-provider'
import { AuthProvider } from './auth-provider'
import React from 'react'

export function AppProviders({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <ReactQueryProvider>
      <AuthProvider>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <SolanaProvider>
            <SolanaWalletProvider>
              {children}
            </SolanaWalletProvider>
          </SolanaProvider>
        </ThemeProvider>
      </AuthProvider>
    </ReactQueryProvider>
  )
}
