import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import App from './App'
import './styles/globals.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
      <Toaster
        position="bottom-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: '#0b1520',
            color: '#c0c0c0',
            border: '1px solid rgba(0,229,255,0.3)',
            fontFamily: '"Share Tech Mono", monospace',
            fontSize: '0.72rem',
            borderRadius: '0',
          },
          success: { iconTheme: { primary: '#00e676', secondary: '#030508' } },
          error:   { iconTheme: { primary: '#f44336', secondary: '#030508' } },
        }}
      />
    </QueryClientProvider>
  </React.StrictMode>
)
