import { Toaster } from '../ui/sonner'
import { AppHeader } from './app-header'
import { AppFooter } from './app-footer'
import { ClusterChecker } from '../shared/cluster/cluster-ui'
import { AccountChecker } from '../account/account-ui'
import { useLocation } from 'react-router'
import greenCRT from '@/styles/greenCRT.ts'

import {  ThemeProvider } from 'styled-components';

export function AppLayout({
  children,
  links,
}: {
  children: React.ReactNode
  links: { label: string; path: string }[]
}) {
  const location = useLocation()
  const isLandingPage = location.pathname === '/'
  const isDesktopPage = location.pathname === '/desktop'
  const isDashboardPage = location.pathname === '/dashboard'

  return (
    <ThemeProvider theme={greenCRT}>
      <div className="hacker-theme flex-col min-h-screen" style={{ border: 'none' }}>
        {!isLandingPage && !isDesktopPage && !isDashboardPage && <AppHeader links={links} />}
        <main className={isLandingPage || isDesktopPage || isDashboardPage ? "flex-grow border-none" : "flex-grow container mx-auto p-4 border-none"}>
          {!isLandingPage && !isDesktopPage && !isDashboardPage && (
            <ClusterChecker>
              <AccountChecker />
            </ClusterChecker>
          )}
          {children}
        </main>
        {!isLandingPage && !isDesktopPage && !isDashboardPage && <AppFooter />}

        </div>
      <Toaster />
    </ThemeProvider>
  )
}
