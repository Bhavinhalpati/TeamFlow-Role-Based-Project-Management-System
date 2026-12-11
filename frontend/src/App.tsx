import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Button, ErrorBanner, Loading } from './components/ui'
import { useAuth } from './contexts/useAuth'
import { hasPermission, normalizeRole } from './lib/permissions'
import { AppLayout } from './layouts/AppLayout'
import { HomePage } from './pages/HomePage'
import type { CustomPermission } from './types'

const LoginPage = lazy(() => import('./pages/AuthPages').then((module) => ({ default: module.LoginPage })))
const RegisterPage = lazy(() => import('./pages/AuthPages').then((module) => ({ default: module.RegisterPage })))
const ForgotPasswordPage = lazy(() => import('./pages/AuthPages').then((module) => ({ default: module.ForgotPasswordPage })))
const ResetPasswordPage = lazy(() => import('./pages/AuthPages').then((module) => ({ default: module.ResetPasswordPage })))
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })))
const ProjectsPage = lazy(() => import('./pages/ProjectsPage').then((module) => ({ default: module.ProjectsPage })))
const TasksPage = lazy(() => import('./pages/TasksPage').then((module) => ({ default: module.TasksPage })))
const CalendarPage = lazy(() => import('./pages/CalendarPage').then((module) => ({ default: module.CalendarPage })))
const WorkloadPage = lazy(() => import('./pages/WorkloadPage').then((module) => ({ default: module.WorkloadPage })))
const AiAssistantPage = lazy(() => import('./pages/AiAssistantPage').then((module) => ({ default: module.AiAssistantPage })))
const ChatPage = lazy(() => import('./pages/ChatPage').then((module) => ({ default: module.ChatPage })))
const UsersPage = lazy(() => import('./pages/UsersPage').then((module) => ({ default: module.UsersPage })))
const RolesPage = lazy(() => import('./pages/RolesPage').then((module) => ({ default: module.RolesPage })))
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((module) => ({ default: module.ProfilePage })))

function Protected({ children, adminOnly = false, permissions = [] }: { children: React.ReactNode; adminOnly?: boolean; permissions?: CustomPermission[] }) {
  const { user, profile, loading, signOut } = useAuth()
  if (loading) return <Loading />
  if (!user) return <Navigate to="/login" replace />
  if (!profile) return <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-4 p-6"><ErrorBanner message="Your account is signed in, but its TeamFlow profile could not be loaded. Confirm the database migration is installed, then contact your administrator." /><Button variant="secondary" onClick={signOut}>Sign out</Button></div>
  if (adminOnly && normalizeRole(profile.role) !== 'admin') return <Navigate to="/" replace />
  if (permissions.some((permission) => !hasPermission(profile, permission))) return <Navigate to="/" replace />
  return children
}

function HomeRoute() {
  const { user, profile, loading } = useAuth()
  if (loading) return <Loading />
  if (!user) return <HomePage />
  if (!profile) return <Protected><AppLayout><DashboardPage /></AppLayout></Protected>
  return <AppLayout><DashboardPage /></AppLayout>
}

function App() {
  return <>
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route index element={<HomeRoute />} />
        <Route element={<Protected><AppLayout /></Protected>}>
          <Route path="projects" element={<Protected permissions={['projects.view']}><ProjectsPage /></Protected>} />
          <Route path="tasks" element={<Protected permissions={['tasks.view']}><TasksPage /></Protected>} />
          <Route path="assistant" element={<AiAssistantPage />} />
          <Route path="chat" element={<ChatPage />} />
          <Route path="calendar" element={<Protected permissions={['projects.view']}><CalendarPage /></Protected>} />
          <Route path="workload" element={<Protected permissions={['tasks.manage', 'team.view']}><WorkloadPage /></Protected>} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="users" element={<Protected adminOnly><UsersPage /></Protected>} />
          <Route path="roles" element={<Protected adminOnly><RolesPage /></Protected>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  </>
}

export default App
