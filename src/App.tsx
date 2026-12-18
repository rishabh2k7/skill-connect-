import { useEffect } from 'react'
import {
  BrowserRouter,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'
import { ThemeProvider } from './lib/ThemeProvider'
import { AuthProvider } from './lib/AuthProvider'
import { Layout } from './components/Layout'
import { LogoReveal } from './components/LogoReveal'
import Home from './pages/Home'
import Search from './pages/Search'
import JobDetail from './pages/JobDetail'
import Workers from './pages/Workers'
import WorkerDetail from './pages/WorkerDetail'
import SignIn from './pages/SignIn'
import Account from './pages/Account'
import Employer from './pages/Employer'
import JobForm from './pages/JobForm'
import Applicants from './pages/Applicants'
import About from './pages/About'
import Reviews from './pages/Reviews'
import NotFound from './pages/NotFound'
import './App.css'

function ScrollToTop() {
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <LogoReveal />
          <ScrollToTop />
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="jobs" element={<Search />} />
              <Route path="jobs/:id" element={<JobDetail />} />
              <Route path="workers" element={<Workers />} />
              <Route path="workers/:id" element={<WorkerDetail />} />
              <Route path="sign-in" element={<SignIn />} />
              <Route path="account" element={<Account />} />
              <Route path="employer" element={<Employer />} />
              <Route path="employer/jobs/new" element={<JobForm />} />
              <Route path="employer/jobs/:id/edit" element={<JobForm />} />
              <Route
                path="employer/jobs/:id/applicants"
                element={<Applicants />}
              />
              <Route path="about" element={<About />} />
              <Route path="reviews" element={<Reviews />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  )
}
