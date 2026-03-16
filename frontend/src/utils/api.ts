import axios from 'axios'

// In Docker: vite proxy handles /api → backend
// Direct: use env var
const BASE = import.meta.env.VITE_API_BASE_URL || ''

export const api = axios.create({
  baseURL: BASE,
  timeout: 60_000,
})

api.interceptors.request.use(cfg => {
  const token = localStorage.getItem('sf_token')
  if (token) cfg.headers.Authorization = `Bearer ${token}`
  return cfg
})

api.interceptors.response.use(
  r => r,
  err => {
    console.error('API error:', err.response?.status, err.config?.url)
    return Promise.reject(err)
  }
)

// ── Health ────────────────────────────────────────────────────
export const getHealth = () => api.get('/health').then(r => r.data)

// ── Analysis ──────────────────────────────────────────────────
export const startAnalysis = (p: {
  region: string; model_name: string; polarization: string
  confidence_threshold: number; loss_function: string; speckle_window: number
}) => api.post('/api/analysis/start', p).then(r => r.data)

export const getJobStatus  = (id: string) => api.get(`/api/analysis/status/${id}`).then(r => r.data)
export const listJobs      = ()           => api.get('/api/analysis/jobs').then(r => r.data)
export const getMetrics    = ()           => api.get('/api/analysis/metrics/summary').then(r => r.data)

// ── Events ────────────────────────────────────────────────────
export const getFloodEvents = (f?: { region?: string; event_type?: string }) =>
  api.get('/api/events/', { params: f }).then(r => r.data)
export const getFloodEvent  = (id: string) => api.get(`/api/events/${id}`).then(r => r.data)
export const getEventStats  = ()           => api.get('/api/events/stats/summary').then(r => r.data)

// ── AI ────────────────────────────────────────────────────────
export const chatWithAI = (message: string, history: any[], context?: any) =>
  api.post('/api/ai/chat', { message, history, context }).then(r => r.data)
export const analyzeEvent = (id: string) =>
  api.post(`/api/ai/analyze-event?event_id=${id}`).then(r => r.data)

// ── Alerts ────────────────────────────────────────────────────
export const getAlerts    = ()           => api.get('/api/alerts/').then(r => r.data)
export const ackAlert     = (id: string) => api.post(`/api/alerts/${id}/acknowledge`).then(r => r.data)

// ── Datasets ─────────────────────────────────────────────────
export const getDatasets  = ()           => api.get('/api/datasets/').then(r => r.data)

// ── Auth ──────────────────────────────────────────────────────
export const login = (username: string, password: string) =>
  api.post('/api/auth/login', { username, password }).then(r => r.data)
