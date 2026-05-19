import { Navigate, useNavigate, useRoutes } from 'react-router'
import { lazy } from 'react'

const LandingFeature = lazy(() => import('@/components/landing/landing-feature'))
const DashboardFeature = lazy(() => import('@/components/dashboard/dashboard-feature'))
const HowItWorksFeature = lazy(() => import('@/components/how-it-works/how-it-works-feature'))
const AccountDetailFeature = lazy(() => import('@/components/account/account-feature-detail.tsx'))
const AccountIndexFeature = lazy(() => import('@/components/account/account-feature-index.tsx'))

export function AppRoutes() {
  const navigate = useNavigate()
  return useRoutes([
    { index: true, element: <LandingFeature /> },
    { path: 'docs/*', element: <Navigate to="/" replace /> },
    { path: 'dashboard', element: <DashboardFeature /> },
    { path: 'how-it-works', element: <HowItWorksFeature /> },
    {
      path: 'account',
      children: [
        {
          index: true,
          element: (
            <AccountIndexFeature
              redirect={(path: string) => {
                navigate(path)
                return null
              }}
            />
          ),
        },
        { path: ':address', element: <AccountDetailFeature /> },
      ],
    },
    { path: '*', element: <Navigate to="/" replace /> },
  ])
}
