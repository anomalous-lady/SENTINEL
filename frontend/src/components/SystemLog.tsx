import { useRef, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useStore } from '../store/useStore'
import { Terminal, Trash2, ChevronDown, ChevronUp } from 'lucide-react'
import clsx from 'clsx'

const LEVEL_COLOR: Record<string, string> = {
  INFO:    '#00e5ff',
  SUCCESS: '#00e676',
  WARN:    '#ff6f00',
  ERROR:   '#f44336',
}

export default function SystemLog() {
  const { logs, addLog, clearLogs } = useStore()
  const scrollRef = useRef<HTMLDivElement>(null)
  const [collapsed, setCollapsed] = useState(false)
  const booted = useRef(false)

  useEffect(() => {
    if (booted.current) return
    booted.current = true
    const msgs: [string,string][] = [
      ['INFO',    'SENTINEL-FLOOD v4.7.2 — INITIALIZING'],
      ['INFO',    'Loading DeepLabv3+ ResNet101 weights...'],
      ['SUCCESS', 'Sentinel-1A telemetry link established (693km LEO)'],
      ['SUCCESS', 'Sentinel-1B telemetry link established (693km LEO)'],
      ['INFO',    'Sen1Floods11: 4,831 chips · 120,000 km² · 11 events loaded'],
      ['INFO',    'PostgreSQL + PostGIS database connected'],
      ['INFO',    'Celery worker pool ready (2 concurrent jobs)'],
      ['SUCCESS', 'SYSTEM READY — all services operational'],
      ['WARN',    'ACTIVE ALERT: South Asia monsoon flooding in progress'],
    ]
    msgs.forEach(([level, msg], i) =>
      setTimeout(() => addLog(level, msg), i * 280 + 400)
    )
  }, [])

  useEffect(() => {
    if (!collapsed) {
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
      })
    }
  }, [logs, collapsed])

  return (
    <div className="fixed bottom-0 left-16 right-0 z-20"
         style={{
           background: 'rgba(3,5,8,0.97)',
           borderTop: '1px solid rgba(0,229,255,0.15)',
           height: collapsed ? '36px' : '116px',
           transition: 'height 0.2s ease',
         }}>
      {/* Header bar */}
      <div className="flex items-center gap-3 px-4 h-9 flex-shrink-0"
           style={{ borderBottom: collapsed ? 'none' : '1px solid rgba(192,192,192,0.06)',
                    background: 'rgba(0,229,255,0.03)' }}>
        <Terminal size={11} className="text-cyan flex-shrink-0" />
        <span className="font-display text-xs tracking-widest text-cyan">SYSTEM LOG</span>
        <span className="font-mono text-silver-dim" style={{ fontSize:'9px' }}>{logs.length} ENTRIES</span>

        {/* Traffic lights */}
        <div className="flex gap-1.5 ml-1">
          <div className="w-3 h-3 rounded-full bg-danger cursor-pointer hover:opacity-80"
               onClick={clearLogs} title="Clear log" />
          <div className="w-3 h-3 rounded-full bg-warning" />
          <div className="w-3 h-3 rounded-full bg-success" />
        </div>

        <button onClick={() => setCollapsed(c => !c)}
                className="ml-auto text-silver-dim hover:text-silver transition-colors p-1">
          {collapsed ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        </button>
      </div>

      {/* Entries */}
      {!collapsed && (
        <div ref={scrollRef}
             className="overflow-y-auto px-4 py-1"
             style={{ height: '80px' }}>
          {logs.map((entry, i) => (
            <motion.div key={i}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.15 }}
              className="flex gap-3 font-mono"
              style={{ fontSize: '11px', lineHeight: '1.9' }}>
              <span className="text-silver-deep flex-shrink-0">[{entry.time}]</span>
              <span className="flex-shrink-0 w-14" style={{ color: LEVEL_COLOR[entry.level] ?? '#c0c0c0' }}>
                {entry.level}
              </span>
              <span className="text-silver truncate">{entry.msg}</span>
            </motion.div>
          ))}
          {logs.length === 0 && (
            <div className="font-mono text-silver-deep py-2" style={{ fontSize:'11px' }}>// No entries</div>
          )}
        </div>
      )}
    </div>
  )
}
