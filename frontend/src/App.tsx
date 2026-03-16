import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import HistoricalEvents from './pages/HistoricalEvents'
import Models from './pages/Models'
import AIAssistant from './pages/AIAssistant'
import Alerts from './pages/Alerts'
import Datasets from './pages/Datasets'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="events"    element={<HistoricalEvents />} />
          <Route path="models"    element={<Models />} />
          <Route path="ai"        element={<AIAssistant />} />
          <Route path="alerts"    element={<Alerts />} />
          <Route path="datasets"  element={<Datasets />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
