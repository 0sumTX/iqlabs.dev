import { AppProviders } from '@/components/providers/app-providers.tsx'
import { AppLayout } from '@/components/layout/app-layout.tsx'
import { AppRoutes } from '@/app-routes.tsx'
import { CursorInitializer } from '@/components/CursorInitializer.tsx'
import { WalletDialogProvider } from '@/components/providers/wallet-dialog-provider'
import { AccessGate } from '@/components/security/AccessGate'
const links: { label: string; path: string }[] = [
  //
  { label: 'Home', path: '/' },
  { label: 'Account', path: '/account' },
]

export function App() {
  return (
    <AppProviders>
      <CursorInitializer />
      <AccessGate>
        <AppLayout links={links}>
          <WalletDialogProvider>
            <AppRoutes />
          </WalletDialogProvider>
        </AppLayout>
      </AccessGate>
    </AppProviders>
  )
}
