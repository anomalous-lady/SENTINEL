import { Outlet, NavLink, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useStore } from '../store/useStore'
import SystemLog from './SystemLog'
import SpaceBackground from './SpaceBackground'
import { LayoutDashboard, Globe, Cpu, Bot, Bell, Database } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { getAlerts, getHealth } from '../utils/api'
import clsx from 'clsx'

const NAV = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'DASHBOARD' },
  { to: '/events',    icon: Globe,           label: 'FLOOD EVENTS' },
  { to: '/models',    icon: Cpu,             label: 'MODELS' },
  { to: '/ai',        icon: Bot,             label: 'AI ASSISTANT' },
  { to: '/alerts',    icon: Bell,            label: 'ALERTS', badge: true },
  { to: '/datasets',  icon: Database,        label: 'DATASETS' },
]

export default function Layout() {
  const location = useLocation()
  const { data: alertsData } = useQuery({ queryKey: ['alerts'], queryFn: getAlerts, refetchInterval: 30_000 })
  const { data: health } = useQuery({ queryKey: ['health'], queryFn: getHealth, refetchInterval: 15_000 })
  const alertCount = alertsData?.total ?? 0
  const isOnline = !!health

  return (
    <div className="relative min-h-screen bg-void flex flex-col">
      <SpaceBackground />
      <div className="fixed inset-0 z-0 pointer-events-none"
           style={{
             backgroundImage: 'linear-gradient(rgba(0,229,255,0.04) 1px,transparent 1px),linear-gradient(90deg,rgba(0,229,255,0.04) 1px,transparent 1px)',
             backgroundSize: '60px 60px',
           }} />
      <div className="fixed inset-0 z-0 pointer-events-none"
           style={{ background: 'repeating-linear-gradient(0deg,transparent,transparent 2px,rgba(0,0,0,0.07) 2px,rgba(0,0,0,0.07) 4px)' }} />

      {/* Sidebar */}
      <aside className="fixed left-0 top-0 bottom-0 w-16 z-20 flex flex-col items-center py-4 gap-1"
             style={{ background: 'rgba(3,5,8,0.97)', borderRight: '1px solid rgba(0,229,255,0.12)' }}>
        {/* Logo */}
        <div className="w-10 h-10 rounded-full border-2 border-cyan flex items-center justify-center mb-4 flex-shrink-0"
             style={{ boxShadow: '0 0 16px rgba(0,229,255,0.35)', animation: 'spin 14s linear infinite' }}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#00e5ff" strokeWidth="2">
            <polygon points="12,2 22,8.5 22,15.5 12,22 2,15.5 2,8.5"/>
            <circle cx="12" cy="12" r="3"/>
          </svg>
        </div>

        {NAV.map(({ to, icon: Icon, label, badge }) => (
          <NavLink key={to} to={to}
            className={({ isActive }) => clsx(
              'relative w-12 h-12 flex items-center justify-center transition-all duration-200 group',
              isActive ? 'text-cyan' : 'text-silver-dim hover:text-silver'
            )}>
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.div layoutId="nav-pill"
                    className="absolute inset-0"
                    style={{ background: 'rgba(0,229,255,0.08)', borderLeft: '2px solid #00e5ff' }}
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }} />
                )}
                <Icon size={17} className="relative z-10" />
                {badge && alertCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-3.5 h-3.5 rounded-full bg-danger flex items-center justify-center text-white"
                        style={{ fontSize: '8px' }}>{alertCount}</span>
                )}
                <span className="absolute left-14 font-mono text-xs text-cyan whitespace-nowrap px-2 py-1 z-50 opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-150"
                      style={{ background: 'rgba(3,5,8,0.97)', border: '1px solid rgba(0,229,255,0.3)' }}>
                  {label}
                </span>
              </>
            )}
          </NavLink>
        ))}

        <div className="mt-auto font-mono text-silver-deep" style={{ fontSize: '8px', writingMode: 'vertical-rl', letterSpacing: '0.1em' }}>
          v4.7.2
        </div>
      </aside>

      {/* Header */}
      <header className="fixed top-0 left-16 right-0 h-14 z-20 flex items-center justify-between px-5"
              style={{ background: 'rgba(3,5,8,0.97)', borderBottom: '1px solid rgba(0,229,255,0.12)' }}>
        <div className="flex items-center gap-3">
          <h1 className="font-display font-black text-silver-bright tracking-widest text-sm">SENTINEL-FLOOD</h1>
          <span className="font-mono text-cyan/50 text-xs tracking-widest hidden md:block">
            SAR DEEP LEARNING FLOOD DETECTION PLATFORM
          </span>
        </div>
        <div className="flex items-center gap-4">
          {[['94.3%','ACCURACY'],['82.7%','IoU'],['~15min','PROC TIME']].map(([v, l]) => (
            <div key={l} className="flex flex-col items-center px-3 py-1 hidden md:flex"
                 style={{ borderLeft: '1px solid rgba(192,192,192,0.08)' }}>
              <span className="font-display text-cyan font-bold text-sm leading-none">{v}</span>
              <span className="font-mono text-silver-dim text-xs tracking-widest mt-0.5" style={{ fontSize: '9px' }}>{l}</span>
            </div>
          ))}
          <div className="flex items-center gap-2 font-mono text-xs tracking-widest"
               style={{ color: isOnline ? '#00e676' : '#f44336' }}>
            <div className="w-2 h-2 rounded-full"
                 style={{ background: isOnline ? '#00e676' : '#f44336',
                          boxShadow: isOnline ? '0 0 8px #00e676' : '0 0 8px #f44336',
                          animation: 'pulse-dot 1.5s ease-in-out infinite' }} />
            {isOnline ? 'SENTINEL-1 ONLINE' : 'CONNECTING...'}
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="relative z-10 ml-16 mt-14 mb-28 min-h-screen">
        <motion.div key={location.pathname}
          initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }} className="p-4">
          <Outlet />
        </motion.div>
      </main>

      <SystemLog />

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes pulse-dot { 0%,100%{transform:scale(1);opacity:1} 50%{transform:scale(1.5);opacity:0.6} }
      `}</style>
    </div>
  )
}
