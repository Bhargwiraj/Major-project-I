import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppProvider } from './context/AppContext'
import Layout from './components/Layout'
import LandingPage from './pages/LandingPage'
import DashboardPage from './pages/DashboardPage'
import GestureRecognitionPage from './pages/GestureRecognitionPage'
import TranslationPage from './pages/TranslationPage'
import VideoMeetingPage from './pages/VideoMeetingPage'
import HistoryPage from './pages/HistoryPage'
import AboutPage from './pages/AboutPage'

export function AppRoutes() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/recognize" element={<GestureRecognitionPage />} />
        <Route path="/translate" element={<TranslationPage />} />
        <Route path="/meeting" element={<VideoMeetingPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppProvider>
  )
}
