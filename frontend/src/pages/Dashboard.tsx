import { useState, useEffect, useRef } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import toast from 'react-hot-toast'
import { Play, Download, RefreshCw } from 'lucide-react'
import { MapContainer, TileLayer, GeoJSON, Rectangle } from 'react-leaflet'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { useStore } from '../store/useStore'
import { startAnalysis, getJobStatus, getMetrics, listJobs } from '../utils/api'
import clsx from 'clsx'
import 'leaflet/dist/leaflet.css'

const REGIONS = [
  { key:'south_asia',    label:'South Asia (Monsoon)',       lat:23.5,  lon:90.2,   zoom:5 },
  { key:'north_america', label:'North America (Harvey, TX)', lat:29.8,  lon:-95.4,  zoom:6 },
  { key:'europe',        label:'Europe (Coastal)',           lat:50.6,  lon:7.1,    zoom:5 },
  { key:'africa',        label:'Africa (Pluvial)',           lat:-19.8, lon:34.9,   zoom:6 },
]

const REGION_BBOX: Record<string, [[number,number],[number,number]]> = {
  south_asia:    [[22.0, 88.0], [26.5, 93.0]],
  north_america: [[29.0, -96.5],[30.5, -94.5]],
  europe:        [[49.5, 5.5],  [52.0,  8.5]],
  africa:        [[-21.0, 33.5],[-17.5, 36.5]],
}

const COLORS = ['#00e5ff','#00bfa5','#4fc3f7','#80cbc4','#b0bec5','#ff6f00','#f44336']

function MetricCard({ label, value, color, pct }: { label:string; value:string; color:string; pct:number }) {
  return (
    <div className="p-3" style={{ background:'rgba(0,0,0,0.4)', borderBottom:`2px solid ${color}55` }}>
      <div className="font-mono text-xs mb-1" style={{ color:'#7a7a7a', letterSpacing:'0.1em' }}>{label}</div>
      <div className="font-display font-bold text-xl leading-none" style={{ color }}>{value}</div>
      <div className="h-0.5 mt-2" style={{ background:'rgba(255,255,255,0.06)' }}>
        <motion.div className="h-full" style={{ background:color }}
          initial={{ width:0 }} animate={{ width:`${pct}%` }} transition={{ duration:1.2, ease:'easeOut' }} />
      </div>
    </div>
  )
}

function ProcessingModal({ jobId, onDone }: { jobId:string; onDone:(r:any)=>void }) {
  const [pct, setPct] = useState(0)
  const [step, setStep] = useState(0)
  const { addLog } = useStore()
  const intervalRef = useRef<ReturnType<typeof setInterval>>()
  const pollRef = useRef<ReturnType<typeof setInterval>>()

  const STEPS = [
    'Fetching Sentinel-1 scene from Copernicus Hub',
    'Radiometric calibration → sigma-naught (σ⁰ dB)',
    'Lee speckle filtering (5×5 window)',
    'Range-Doppler terrain correction (SRTM-30)',
    'Z-score normalization + patch extraction',
    'DeepLabv3+ inference (sliding window 512×512)',
    'Morphological post-processing + vectorization',
    'Generating GeoJSON flood extent report',
  ]

  useEffect(() => {
    let localPct = 0
    intervalRef.current = setInterval(() => {
      localPct = Math.min(localPct + 0.7, 98)
      setPct(Math.floor(localPct))
      const s = Math.min(Math.floor((localPct / 100) * STEPS.length), STEPS.length - 1)
      setStep(s)
    }, 180)

    pollRef.current = setInterval(async () => {
      try {
        const data = await getJobStatus(jobId)
        if (data.status === 'done') {
          clearInterval(intervalRef.current!)
          clearInterval(pollRef.current!)
          setPct(100); setStep(STEPS.length - 1)
          addLog('SUCCESS', `Analysis complete — flood area: ${data.results?.flood_area_km2} km²`)
          toast.success(`✅ Flood analysis complete!`)
          setTimeout(() => onDone(data.results), 600)
        }
        if (data.status === 'failed') {
          clearInterval(intervalRef.current!)
          clearInterval(pollRef.current!)
          addLog('ERROR', `Job failed: ${data.error}`)
          toast.error('Analysis failed')
          onDone(null)
        }
      } catch {}
    }, 2500)

    return () => {
      clearInterval(intervalRef.current!)
      clearInterval(pollRef.current!)
    }
  }, [jobId])

  const C = 2 * Math.PI * 54
  return (
    <motion.div initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6"
      style={{ background:'rgba(3,5,8,0.93)', backdropFilter:'blur(6px)' }}>
      <p className="font-display text-xs tracking-widest text-cyan">PROCESSING SAR IMAGERY</p>
      <div className="relative w-32 h-32">
        <svg className="-rotate-90" viewBox="0 0 120 120" width="128" height="128">
          <circle cx="60" cy="60" r="54" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="4"/>
          <motion.circle cx="60" cy="60" r="54" fill="none"
            stroke="#00e5ff" strokeWidth="4" strokeLinecap="round"
            strokeDasharray={C} animate={{ strokeDashoffset: C*(1-pct/100) }}
            transition={{ duration:0.25 }}
            style={{ filter:'drop-shadow(0 0 6px #00e5ff)' }} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-xl font-bold text-cyan">{pct}%</span>
          <span className="font-mono text-silver-dim" style={{ fontSize:'9px' }}>COMPLETE</span>
        </div>
      </div>
      <div className="w-96 max-w-[90vw]">
        {STEPS.map((s, i) => (
          <div key={i} className={clsx('flex items-center gap-3 py-1.5 border-b font-mono text-xs transition-all',
            'border-white/[0.04]',
            i < step ? 'text-success' : i === step ? 'text-silver-bright' : 'text-silver-dim')}>
            <span className="w-4 flex-shrink-0 text-center">
              {i < step ? '✓' : i === step ? '▶' : '○'}
            </span>
            {s}
          </div>
        ))}
      </div>
      <button className="btn-secondary py-2 px-6 text-xs" onClick={() => onDone(null)}>ABORT</button>
    </motion.div>
  )
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null
  return (
    <div className="font-mono text-xs px-3 py-2"
         style={{ background:'rgba(3,5,8,0.97)', border:'1px solid rgba(0,229,255,0.3)' }}>
      <div className="text-silver-dim mb-1">{label}</div>
      <div className="text-cyan">{payload[0]?.value?.toFixed(1)}%</div>
    </div>
  )
}

export default function Dashboard() {
  const { selectedRegion, selectedModel, polarization, confidenceThreshold,
          lossFunction, speckleWindow, setConfig, addLog } = useStore()

  const [processingJobId, setProcessingJobId] = useState<string|null>(null)
  const [results, setResults] = useState<any>(null)
  const [geoJsonData, setGeoJsonData] = useState<any>(null)

  const { data: metricsData } = useQuery({ queryKey:['metrics'], queryFn:getMetrics })
  const { data: jobsData, refetch: refetchJobs } = useQuery({ queryKey:['jobs'], queryFn:listJobs, refetchInterval:10_000 })
  const models = metricsData?.models ?? []
  const crossRegional = metricsData?.cross_regional ?? []
  const activeModel = models.find((m:any) => m.key === selectedModel)
  const region = REGIONS.find(r => r.key === selectedRegion)!

  const startMut = useMutation({
    mutationFn: () => startAnalysis({ region:selectedRegion, model_name:selectedModel,
      polarization, confidence_threshold:confidenceThreshold, loss_function:lossFunction, speckle_window:speckleWindow }),
    onSuccess: (data) => {
      addLog('INFO', `Job ${data.job_id} queued | model: ${selectedModel} | region: ${selectedRegion}`)
      setProcessingJobId(data.job_id)
      setResults(null); setGeoJsonData(null)
    },
    onError: (e:any) => {
      addLog('ERROR', `Failed to start: ${e.message}`)
      toast.error('Failed to start analysis — is the backend running?')
    }
  })

  function handleDone(res: any) {
    setProcessingJobId(null)
    if (res) {
      setResults(res)
      if (res.geojson) setGeoJsonData(res.geojson)
      refetchJobs()
    }
  }

  const chartData = models.slice(0,7).map((m:any) => ({
    name: m.name.replace('DeepLabv3+','DLv3+').replace(' ResNet','R'),
    iou: m.iou,
  }))

  return (
    <div className="grid gap-4" style={{ gridTemplateColumns:'300px 1fr 260px' }}>

      {/* ── LEFT CONTROLS ── */}
      <div className="flex flex-col gap-3">
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">MISSION CONTROL</span>
            <span className="badge badge-cyan">READY</span>
          </div>
          <div className="p-4 flex flex-col gap-3">
            <div>
              <label className="block font-mono text-xs text-silver-dim tracking-wide mb-1.5">REGION OF INTEREST</label>
              <select className="sci-select" value={selectedRegion}
                onChange={e => { setConfig({ selectedRegion:e.target.value }); addLog('INFO',`Region → ${e.target.value}`) }}>
                {REGIONS.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-mono text-xs text-silver-dim tracking-wide mb-1.5">ARCHITECTURE</label>
              <select className="sci-select" value={selectedModel}
                onChange={e => { setConfig({ selectedModel:e.target.value }); addLog('INFO',`Model → ${e.target.value}`) }}>
                <option value="deeplabv3_r101">DeepLabv3+ ResNet101 ★</option>
                <option value="deeplabv3_r50">DeepLabv3+ ResNet50</option>
                <option value="hrnet">HRNet</option>
                <option value="attn_unet">Attention U-Net</option>
                <option value="unet">U-Net</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-mono text-xs text-silver-dim tracking-wide mb-1.5">POLARIZATION</label>
                <select className="sci-select" value={polarization}
                  onChange={e => setConfig({ polarization:e.target.value })}>
                  <option>VV+VH</option><option>VV</option><option>VH</option>
                </select>
              </div>
              <div>
                <label className="block font-mono text-xs text-silver-dim tracking-wide mb-1.5">LOSS FN</label>
                <select className="sci-select" value={lossFunction}
                  onChange={e => setConfig({ lossFunction:e.target.value })}>
                  <option value="focal">Focal Loss</option>
                  <option value="wce">Weighted BCE</option>
                  <option value="dice">Dice</option>
                </select>
              </div>
            </div>
            <div>
              <div className="flex justify-between font-mono text-xs text-silver-dim mb-1.5">
                <span>CONFIDENCE</span><span className="text-cyan">{Math.round(confidenceThreshold*100)}%</span>
              </div>
              <input type="range" min="10" max="90" value={confidenceThreshold*100} className="w-full accent-cyan"
                onChange={e => setConfig({ confidenceThreshold:+e.target.value/100 })} />
            </div>
            <div>
              <div className="flex justify-between font-mono text-xs text-silver-dim mb-1.5">
                <span>SPECKLE WINDOW</span><span className="text-cyan">{speckleWindow}px</span>
              </div>
              <input type="range" min="3" max="11" step="2" value={speckleWindow} className="w-full accent-cyan"
                onChange={e => setConfig({ speckleWindow:+e.target.value })} />
            </div>
            <button className="btn-primary mt-1" onClick={() => startMut.mutate()} disabled={!!processingJobId || startMut.isPending}>
              <Play size={11} className="inline mr-2" />
              {processingJobId ? 'PROCESSING...' : 'ANALYZE FLOOD EXTENT'}
            </button>
          </div>
        </div>

        {/* Active model stats */}
        {activeModel && (
          <div className="panel">
            <div className="panel-header"><span className="panel-title">ACTIVE MODEL</span></div>
            <div className="p-3">
              <div className="font-display text-cyan text-sm font-bold mb-1">{activeModel.name}</div>
              <div className="font-mono text-silver-dim text-xs mb-3">
                {activeModel.params_m}M params · {activeModel.inference_ms}ms/img
              </div>
              {[['ACCURACY', activeModel.oa, '#00e5ff'],
                ['IoU', activeModel.iou, '#00bfa5'],
                ['F1', (activeModel.f1*100).toFixed(1), '#4fc3f7']].map(([l,v,c]) => (
                <div key={String(l)} className="mb-2">
                  <div className="flex justify-between mb-0.5">
                    <span className="font-mono text-silver-dim" style={{ fontSize:'10px' }}>{l}</span>
                    <span className="font-display text-xs font-bold" style={{ color:String(c) }}>{v}%</span>
                  </div>
                  <div className="h-1" style={{ background:'rgba(255,255,255,0.06)' }}>
                    <motion.div className="h-full" style={{ background:String(c) }}
                      initial={{ width:0 }} animate={{ width:`${v}%` }} transition={{ duration:1 }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recent jobs */}
        {jobsData?.jobs?.length > 0 && (
          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">RECENT JOBS</span>
              <button onClick={() => refetchJobs()} className="text-silver-dim hover:text-cyan">
                <RefreshCw size={11} />
              </button>
            </div>
            <div className="divide-y divide-white/[0.04]">
              {jobsData.jobs.slice(0,4).map((j:any) => (
                <div key={j.id} className="flex items-center justify-between px-3 py-2">
                  <div>
                    <div className="font-mono text-silver text-xs">{j.region}</div>
                    <div className="font-mono text-silver-deep" style={{ fontSize:'9px' }}>{j.model?.replace('deeplabv3_','dlv3+')}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {j.flood_area_km2 && <span className="font-mono text-cyan" style={{ fontSize:'9px' }}>{j.flood_area_km2.toFixed(0)}km²</span>}
                    <span className={clsx('font-mono px-1.5 py-0.5 rounded-sm', { fontSize:'8px' })}
                          style={{ fontSize:'8px',
                            color: j.status==='done' ? '#00e676' : j.status==='failed' ? '#f44336' : '#ff6f00',
                            background: j.status==='done' ? 'rgba(0,230,118,0.1)' : j.status==='failed' ? 'rgba(244,67,54,0.1)' : 'rgba(255,111,0,0.1)',
                          }}>
                      {j.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── CENTER MAP ── */}
      <div className="flex flex-col gap-3">
        <div className="panel" style={{ minHeight:'440px' }}>
          <div className="panel-header">
            <span className="panel-title">FLOOD EXTENT MAP</span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-silver-dim text-xs">{region?.label.toUpperCase()}</span>
              <span className="badge badge-cyan">SAR VIEW</span>
            </div>
          </div>
          <div className="relative" style={{ height:'400px' }}>
            <MapContainer center={[region.lat, region.lon]} zoom={region.zoom}
              className="w-full h-full" key={selectedRegion} zoomControl={true}>
              <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                attribution="© OpenStreetMap © CARTO" />
              {/* Show region bbox always */}
              <Rectangle
                bounds={REGION_BBOX[selectedRegion]}
                pathOptions={{ color:'#00e5ff', weight:1.5, fillColor:'#00e5ff', fillOpacity:0.06, dashArray:'6,4' }} />
              {/* Flood result overlay */}
              {geoJsonData && (
                <GeoJSON key={JSON.stringify(geoJsonData).slice(0,50)} data={geoJsonData}
                  style={{ color:'#00e5ff', weight:2, fillColor:'#00e5ff', fillOpacity:0.4 }} />
              )}
            </MapContainer>

            {/* Scan line */}
            <div className="absolute top-0 left-0 right-0 pointer-events-none z-10"
                 style={{ height:'2px', background:'linear-gradient(90deg,transparent,#00e5ff,transparent)',
                          animation:'scandown 4s linear infinite', position:'absolute' }} />

            {/* Corner brackets */}
            {[['2px','2px','br'],['2px','auto','bl'],['auto','2px','tr'],['auto','auto','tl']].map(([t,r,k]) => (
              <div key={k} className="absolute w-5 h-5 pointer-events-none z-10"
                   style={{ top:t==='auto'?undefined:'8px', bottom:t==='auto'?'8px':undefined,
                            left:r==='auto'?undefined:'8px', right:r==='auto'?'8px':undefined,
                            borderTop: k.startsWith('t') ? '2px solid rgba(0,229,255,0.5)' : undefined,
                            borderBottom: k.startsWith('b') ? '2px solid rgba(0,229,255,0.5)' : undefined,
                            borderLeft: k.endsWith('l') ? '2px solid rgba(0,229,255,0.5)' : undefined,
                            borderRight: k.endsWith('r') ? '2px solid rgba(0,229,255,0.5)' : undefined,
                          }} />
            ))}

            {/* Legend */}
            <div className="absolute bottom-3 left-3 z-10 p-2 font-mono text-xs"
                 style={{ background:'rgba(3,5,8,0.88)', border:'1px solid rgba(192,192,192,0.15)' }}>
              {[['#00e5ff','FLOOD DETECTED'],['rgba(0,229,255,0.15)','MONITORING ZONE'],['#0d47a1','WATER BODY']].map(([c,l]) => (
                <div key={String(l)} className="flex items-center gap-2 py-0.5 text-silver-dim">
                  <div className="w-3 h-2 rounded-sm" style={{ background:String(c) }} />{l}
                </div>
              ))}
            </div>

            {/* Results overlay on map */}
            {results && (
              <motion.div initial={{ opacity:0, x:10 }} animate={{ opacity:1, x:0 }}
                className="absolute top-3 right-3 z-10 p-3"
                style={{ background:'rgba(3,5,8,0.92)', border:'1px solid rgba(0,229,255,0.35)' }}>
                <div className="font-mono text-silver-dim text-xs mb-1">FLOOD EXTENT</div>
                <div className="font-display text-cyan text-2xl font-bold leading-none">{results.flood_area_km2?.toLocaleString()}</div>
                <div className="font-mono text-silver-dim text-xs">km²</div>
                <div className="mt-2 space-y-0.5 font-mono text-xs text-silver-dim">
                  <div>IoU <span className="text-cyan">{results.iou_score?.toFixed(1)}%</span></div>
                  <div>F1 <span className="text-cyan">{results.f1_score?.toFixed(3)}</span></div>
                  <div>OA <span className="text-cyan">{results.overall_accuracy?.toFixed(1)}%</span></div>
                </div>
              </motion.div>
            )}
          </div>
        </div>

        {/* Results detail bar */}
        <AnimatePresence>
          {results && (
            <motion.div initial={{ opacity:0, y:10 }} animate={{ opacity:1, y:0 }} className="panel">
              <div className="panel-header">
                <span className="panel-title">ANALYSIS RESULTS</span>
                <div className="flex gap-2">
                  <span className="font-mono text-silver-dim text-xs">
                    ⏱ {results.processing_time_seconds?.toFixed(0)}s
                  </span>
                  <button className="btn-secondary py-1 px-2 text-xs flex items-center gap-1">
                    <Download size={10} /> EXPORT GeoJSON
                  </button>
                </div>
              </div>
              <div className="p-3 grid grid-cols-5 gap-2">
                {[
                  { l:'ACCURACY', v:`${results.overall_accuracy?.toFixed(1)}%`, c:'#00e5ff', p:results.overall_accuracy },
                  { l:'IoU',      v:`${results.iou_score?.toFixed(1)}%`,       c:'#00bfa5', p:results.iou_score },
                  { l:'F1 SCORE', v:results.f1_score?.toFixed(3),              c:'#4fc3f7', p:results.f1_score*100 },
                  { l:'PRECISION',v:`${results.precision?.toFixed(1)}%`,       c:'#80cbc4', p:results.precision },
                  { l:'RECALL',   v:`${results.recall?.toFixed(1)}%`,          c:'#b0bec5', p:results.recall },
                ].map(({ l,v,c,p }) => (
                  <MetricCard key={l} label={l} value={v} color={c} pct={p} />
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── RIGHT PANEL ── */}
      <div className="flex flex-col gap-3">
        <div className="panel">
          <div className="panel-header"><span className="panel-title">MODEL COMPARISON</span></div>
          <div className="p-3">
            <div className="font-mono text-silver-dim mb-2" style={{ fontSize:'10px' }}>IoU SCORE (%)</div>
            <ResponsiveContainer width="100%" height={165}>
              <BarChart data={chartData} margin={{ top:4, right:4, left:-24, bottom:4 }}>
                <XAxis dataKey="name" tick={{ fill:'#555', fontSize:7, fontFamily:'Share Tech Mono' }} />
                <YAxis domain={[40,95]} tick={{ fill:'#555', fontSize:7, fontFamily:'Share Tech Mono' }} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="iou" radius={[2,2,0,0]}>
                  {chartData.map((_:any, i:number) => <Cell key={i} fill={COLORS[i] || '#555'} opacity={0.85} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header"><span className="panel-title">CROSS-REGIONAL</span></div>
          <div className="p-3">
            {crossRegional.map((r:any) => (
              <div key={r.region} className="mb-3">
                <div className="flex justify-between mb-1">
                  <span className="font-mono text-silver-dim" style={{ fontSize:'10px' }}>
                    {r.region.split(' ')[0].toUpperCase()}
                  </span>
                  <span className="font-mono text-cyan" style={{ fontSize:'10px' }}>{r.iou}%</span>
                </div>
                <div className="h-1" style={{ background:'rgba(255,255,255,0.06)' }}>
                  <motion.div className="h-full bg-cyan"
                    initial={{ width:0 }} animate={{ width:`${r.iou}%` }} transition={{ duration:1.2, delay:0.3 }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header"><span className="panel-title">GLOBAL STATS</span></div>
          <div className="p-3 grid grid-cols-2 gap-2">
            {[
              { v:'7',    l:'EVENTS',  c:'#00e5ff' },
              { v:'120K', l:'KM² DATA',c:'#00bfa5' },
              { v:'4,831',l:'CHIPS',   c:'#4fc3f7' },
              { v:'58M',  l:'DISPLACED',c:'#ff6f00'},
            ].map(({ v,l,c }) => (
              <div key={l} className="p-2 text-center" style={{ background:'rgba(0,0,0,0.35)', borderBottom:`1px solid ${c}33` }}>
                <div className="font-display font-bold text-base leading-none" style={{ color:c }}>{v}</div>
                <div className="font-mono text-silver-deep mt-1" style={{ fontSize:'8px', letterSpacing:'0.1em' }}>{l}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Processing modal */}
      <AnimatePresence>
        {processingJobId && <ProcessingModal jobId={processingJobId} onDone={handleDone} />}
      </AnimatePresence>

      <style>{`
        @keyframes scandown { 0%{top:0} 100%{top:100%} }
      `}</style>
    </div>
  )
}
