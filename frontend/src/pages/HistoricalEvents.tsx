import { useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import { MapContainer, TileLayer, Rectangle } from 'react-leaflet'
import { getFloodEvents, getFloodEvent, analyzeEvent, getEventStats } from '../utils/api'
import { useStore } from '../store/useStore'
import { Bot, AlertTriangle, Users, Map, Activity } from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import 'leaflet/dist/leaflet.css'

const EVT_COLORS = ['#00e5ff','#00bfa5','#4fc3f7','#ff6f00','#f44336','#80cbc4','#b0bec5']

export default function HistoricalEvents() {
  const { addLog } = useStore()
  const [selectedId, setSelectedId] = useState<string>('harvey_2017')
  const [aiAnalysis, setAiAnalysis] = useState<string|null>(null)
  const [filterRegion, setFilterRegion] = useState('')

  const { data: eventsData } = useQuery({ queryKey:['events', filterRegion], queryFn:() => getFloodEvents(filterRegion ? { region:filterRegion } : undefined) })
  const { data: statsData } = useQuery({ queryKey:['event-stats'], queryFn:getEventStats })
  const { data: ev } = useQuery({ queryKey:['event', selectedId], queryFn:() => getFloodEvent(selectedId), enabled:!!selectedId })

  const aiMut = useMutation({
    mutationFn: () => analyzeEvent(selectedId),
    onSuccess: d => { setAiAnalysis(d.analysis); addLog('SUCCESS', `AI analysis: ${selectedId}`) },
    onError: () => toast.error('AI analysis failed — check GEMINI_API_KEY in .env'),
  })

  const events = eventsData?.events ?? []
  const bbox: [[number,number],[number,number]] | null = ev?.bbox
    ? [[ev.bbox[1], ev.bbox[0]], [ev.bbox[3], ev.bbox[2]]] : null

  return (
    <div className="grid gap-4" style={{ gridTemplateColumns:'268px 1fr' }}>

      {/* Event list */}
      <div className="flex flex-col gap-3">
        {statsData && (
          <div className="panel">
            <div className="p-3 grid grid-cols-2 gap-2">
              {[
                { icon:Activity, val:statsData.total_events, lbl:'EVENTS' },
                { icon:Map, val:`${(statsData.total_affected_area_km2/1000).toFixed(0)}K`, lbl:'KM²' },
                { icon:Users, val:`${(statsData.total_affected_population/1e6).toFixed(0)}M`, lbl:'AFFECTED' },
                { icon:AlertTriangle, val:statsData.total_deaths?.toLocaleString(), lbl:'DEATHS' },
              ].map(({ icon:Icon, val, lbl }) => (
                <div key={lbl} className="flex items-center gap-2 p-2" style={{ background:'rgba(0,0,0,0.3)' }}>
                  <Icon size={11} className="text-cyan flex-shrink-0" />
                  <div>
                    <div className="font-display text-cyan text-sm font-bold leading-none">{val}</div>
                    <div className="font-mono text-silver-deep" style={{ fontSize:'9px', letterSpacing:'0.1em' }}>{lbl}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <select className="sci-select" value={filterRegion} onChange={e => setFilterRegion(e.target.value)}>
          <option value="">ALL REGIONS</option>
          <option value="south_asia">South Asia</option>
          <option value="north_america">North America</option>
          <option value="europe">Europe</option>
          <option value="africa">Africa</option>
        </select>

        <div className="panel flex-1 overflow-y-auto" style={{ maxHeight:'calc(100vh - 300px)' }}>
          {events.map((e:any, i:number) => {
            const col = EVT_COLORS[i % EVT_COLORS.length]
            const isSelected = selectedId === e.id
            return (
              <div key={e.id} onClick={() => { setSelectedId(e.id); setAiAnalysis(null); addLog('INFO', `Event: ${e.name}`) }}
                className="p-3 cursor-pointer transition-all duration-150"
                style={{
                  borderBottom:'1px solid rgba(255,255,255,0.04)',
                  borderLeft: isSelected ? `2px solid ${col}` : '2px solid transparent',
                  background: isSelected ? `${col}09` : 'transparent',
                }}>
                <div className="flex items-start justify-between gap-1 mb-1">
                  <div className="font-display font-bold text-silver-bright" style={{ fontSize:'10px', lineHeight:'1.3' }}>
                    {e.name.split('—')[0].trim()}
                  </div>
                  <span className="font-mono px-1.5 py-0.5 flex-shrink-0" style={{ color:col, border:`1px solid ${col}44`, background:`${col}11`, fontSize:'8px' }}>
                    {e.event_type?.toUpperCase()}
                  </span>
                </div>
                <div className="font-mono text-silver-dim mb-1.5" style={{ fontSize:'9px' }}>{e.country} · {e.start_date}</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="p-1.5" style={{ background:'rgba(0,0,0,0.3)' }}>
                    <div className="font-display font-bold" style={{ color:col, fontSize:'11px' }}>{(e.affected_area_km2/1000).toFixed(0)}K km²</div>
                    <div className="font-mono text-silver-deep" style={{ fontSize:'8px' }}>AREA</div>
                  </div>
                  <div className="p-1.5" style={{ background:'rgba(0,0,0,0.3)' }}>
                    <div className="font-display font-bold" style={{ color:col, fontSize:'11px' }}>{e.iou_score}%</div>
                    <div className="font-mono text-silver-deep" style={{ fontSize:'8px' }}>IoU</div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Detail */}
      {ev ? (
        <div className="flex flex-col gap-4 min-w-0">
          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">{ev.name?.toUpperCase()}</span>
              <div className="flex gap-2">
                <span className="badge badge-cyan">{ev.source_dataset}</span>
                <span className="badge badge-warning">{ev.event_type?.toUpperCase()}</span>
              </div>
            </div>
            <div className="p-4 grid grid-cols-4 gap-3">
              {[
                { v:`${(ev.affected_area_km2/1000).toFixed(0)}K km²`, l:'FLOODED AREA',  c:'#00e5ff' },
                { v:`${(ev.affected_population/1e6).toFixed(1)}M`,    l:'POPULATION',    c:'#ff6f00' },
                { v:`$${(ev.economic_loss_usd/1e9).toFixed(0)}B`,     l:'ECONOMIC LOSS', c:'#f44336' },
                { v:ev.deaths?.toLocaleString(),                      l:'FATALITIES',    c:'#f44336' },
              ].map(({ v,l,c }) => (
                <div key={l} className="p-3 text-center" style={{ background:'rgba(0,0,0,0.4)', borderBottom:`2px solid ${c}44` }}>
                  <div className="font-display font-bold text-xl leading-none" style={{ color:c }}>{v}</div>
                  <div className="font-mono text-silver-dim mt-1" style={{ fontSize:'9px', letterSpacing:'0.1em' }}>{l}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4" style={{ gridTemplateColumns:'1fr 1fr' }}>
            <div className="panel">
              <div className="panel-header"><span className="panel-title">SENTINEL-1 COVERAGE</span></div>
              <div style={{ height:'240px' }}>
                <MapContainer center={[ev.lat, ev.lon]} zoom={5} className="w-full h-full" zoomControl={false}>
                  <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" attribution="© CARTO" />
                  {bbox && <Rectangle bounds={bbox} pathOptions={{ color:'#00e5ff', weight:2, fillColor:'#00e5ff', fillOpacity:0.12 }} />}
                </MapContainer>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header"><span className="panel-title">SAR DETECTION</span></div>
              <div className="p-4">
                {[['IoU SCORE', ev.iou_score, '#00e5ff'], ['F1 SCORE', ev.f1_score*100, '#00bfa5']].map(([l,v,c]) => (
                  <div key={String(l)} className="mb-4">
                    <div className="flex justify-between mb-1">
                      <span className="font-mono text-silver-dim" style={{ fontSize:'10px' }}>{l}</span>
                      <span className="font-display font-bold text-xs" style={{ color:String(c) }}>{Number(v).toFixed(1)}%</span>
                    </div>
                    <div className="h-1.5" style={{ background:'rgba(255,255,255,0.06)' }}>
                      <motion.div className="h-full" style={{ background:String(c) }}
                        initial={{ width:0 }} animate={{ width:`${v}%` }} transition={{ duration:1 }} />
                    </div>
                  </div>
                ))}
                <div className="font-mono text-silver-dim mb-2" style={{ fontSize:'9px', letterSpacing:'0.12em' }}>SAR CHALLENGES</div>
                {ev.key_challenges?.map((ch:string) => (
                  <div key={ch} className="flex gap-2 py-0.5 font-mono text-silver" style={{ fontSize:'10px', borderBottom:'1px solid rgba(255,255,255,0.04)' }}>
                    <span className="text-warning">▸</span>{ch}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">EVENT BRIEFING</span>
              <button className="btn-secondary py-1.5 px-3 flex items-center gap-1.5" style={{ fontSize:'11px' }}
                      onClick={() => aiMut.mutate()} disabled={aiMut.isPending}>
                <Bot size={11} />{aiMut.isPending ? 'ANALYZING...' : 'AI ANALYSIS'}
              </button>
            </div>
            <div className="p-4">
              <p className="font-body text-silver text-sm leading-relaxed mb-4">{ev.description}</p>
              <div className="font-mono text-silver-dim mb-1" style={{ fontSize:'9px', letterSpacing:'0.12em' }}>SENTINEL-1 SCENE IDs</div>
              {ev.sentinel1_scene_ids?.map((sid:string) => (
                <div key={sid} className="font-mono text-cyan py-0.5" style={{ fontSize:'10px', borderBottom:'1px solid rgba(255,255,255,0.04)' }}>{sid}</div>
              ))}
              <AnimatePresence>
                {aiAnalysis && (
                  <motion.div initial={{ opacity:0, y:8 }} animate={{ opacity:1, y:0 }}
                    className="mt-4 p-4" style={{ background:'rgba(0,229,255,0.04)', border:'1px solid rgba(0,229,255,0.2)' }}>
                    <div className="flex items-center gap-2 mb-3">
                      <Bot size={12} className="text-cyan" />
                      <span className="font-display text-cyan" style={{ fontSize:'9px', letterSpacing:'0.15em' }}>ARIA AI ANALYSIS</span>
                    </div>
                    <p className="font-body text-silver text-sm leading-relaxed whitespace-pre-wrap">{aiAnalysis}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center font-mono text-silver-dim text-sm">SELECT AN EVENT →</div>
      )}
    </div>
  )
}
