import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { getAlerts, ackAlert } from '../utils/api'
import { AlertTriangle, Bell, CheckCircle, Activity } from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { useStore } from '../store/useStore'

const SEV: Record<string, { color:string; bg:string; icon:string }> = {
  CRITICAL: { color:'#f44336', bg:'rgba(244,67,54,0.08)',  icon:'🔴' },
  HIGH:     { color:'#ff6f00', bg:'rgba(255,111,0,0.08)',  icon:'🟠' },
  MEDIUM:   { color:'#ffd740', bg:'rgba(255,215,64,0.08)', icon:'🟡' },
  LOW:      { color:'#00e5ff', bg:'rgba(0,229,255,0.08)',  icon:'🔵' },
}

export default function Alerts() {
  const { addLog } = useStore()
  const qc = useQueryClient()
  const { data, isLoading } = useQuery({ queryKey:['alerts'], queryFn:getAlerts, refetchInterval:15_000 })
  const alerts = data?.alerts ?? []

  const ackMut = useMutation({
    mutationFn: (id:string) => ackAlert(id),
    onSuccess: (_,id) => {
      qc.invalidateQueries({ queryKey:['alerts'] })
      addLog('SUCCESS', `Alert ${id.slice(0,8)} acknowledged`)
      toast.success('Alert acknowledged')
    }
  })

  const sevCounts = ['CRITICAL','HIGH','MEDIUM','LOW'].map(s => ({
    sev: s, count: alerts.filter((a:any) => a.severity === s).length, ...SEV[s]
  }))

  return (
    <div className="flex flex-col gap-4">
      {/* Summary row */}
      <div className="grid grid-cols-4 gap-3">
        {sevCounts.map(({ sev, count, color, icon }) => (
          <motion.div key={sev} className="panel p-4 flex items-center gap-3"
            initial={{ opacity:0, y:8 }} animate={{ opacity:1, y:0 }}>
            <span className="text-2xl">{icon}</span>
            <div>
              <div className="font-display font-bold text-2xl leading-none" style={{ color }}>{count}</div>
              <div className="font-mono text-silver-dim" style={{ fontSize:'10px', letterSpacing:'0.12em' }}>{sev}</div>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">ACTIVE FLOOD ALERTS</span>
          <div className="flex items-center gap-2 font-mono text-success" style={{ fontSize:'11px' }}>
            <div className="w-2 h-2 rounded-full bg-success" style={{ boxShadow:'0 0 6px #00e676', animation:'pulse-dot 1.5s ease-in-out infinite' }} />
            {alerts.length} ACTIVE
          </div>
        </div>

        {isLoading && (
          <div className="text-center py-10 font-mono text-silver-dim text-sm">LOADING ALERTS...</div>
        )}

        {!isLoading && alerts.length === 0 && (
          <div className="text-center py-16 text-silver-dim">
            <Bell size={28} className="mx-auto mb-3 opacity-25" />
            <div className="font-mono text-sm">NO ACTIVE ALERTS</div>
          </div>
        )}

        <div>
          {alerts.map((alert: any, i: number) => {
            const s = SEV[alert.severity] ?? { color:'#c0c0c0', bg:'rgba(192,192,192,0.08)', icon:'⚪' }
            return (
              <motion.div key={alert.id ?? i}
                initial={{ opacity:0, x:-10 }} animate={{ opacity:1, x:0 }} transition={{ delay:i*0.08 }}
                className={clsx('flex items-start gap-4 p-4 border-b transition-colors',
                  alert.is_acknowledged ? 'opacity-40' : 'hover:bg-cyan/[0.03]')}
                style={{ borderColor:'rgba(255,255,255,0.04)', background: alert.is_acknowledged ? 'transparent' : s.bg }}>
                <span className="text-xl flex-shrink-0">{s.icon}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className="font-display text-silver-bright font-bold" style={{ fontSize:'11px' }}>
                      {alert.region?.toUpperCase()}
                    </span>
                    <span className="font-mono px-1.5 py-0.5"
                          style={{ color:s.color, border:`1px solid ${s.color}44`, background:`${s.color}11`, fontSize:'9px' }}>
                      {alert.severity}
                    </span>
                    {alert.is_acknowledged && (
                      <span className="font-mono text-silver-deep" style={{ fontSize:'9px' }}>ACKNOWLEDGED</span>
                    )}
                  </div>
                  <div className="font-display text-silver-bright text-sm mb-1">{alert.title}</div>
                  <p className="font-body text-silver text-sm leading-relaxed">{alert.description}</p>
                  <div className="font-mono text-silver-dim mt-1" style={{ fontSize:'10px' }}>
                    Flood area: {alert.area_km2?.toLocaleString()} km²
                    {alert.created_at && ` · ${new Date(alert.created_at).toLocaleString()}`}
                  </div>
                </div>
                {!alert.is_acknowledged && (
                  <button className="btn-secondary py-1 px-3 flex items-center gap-1 flex-shrink-0"
                          style={{ fontSize:'11px' }}
                          onClick={() => ackMut.mutate(alert.id)}>
                    <CheckCircle size={11} /> ACK
                  </button>
                )}
              </motion.div>
            )
          })}
        </div>
      </div>
      <style>{`@keyframes pulse-dot{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.5);opacity:0.6}}`}</style>
    </div>
  )
}
