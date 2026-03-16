import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { getMetrics } from '../utils/api'
import { RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer,
         BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from 'recharts'

const INFO: Record<string, any> = {
  deeplabv3_r101: { color:'#00e5ff', ref:'Chen et al., ECCV 2018',
    desc:'Best model. Dilated convolutions + ASPP for multi-scale context. ResNet101 pretrained on ImageNet, fine-tuned on Sen1Floods11.',
    pros:['94.3% accuracy (best)','82.7% IoU (best)','Strong urban delineation','Multi-scale context'],
    cons:['89ms inference','58.2M parameters','Needs GPU for real-time'] },
  hrnet: { color:'#00bfa5', ref:'Wang et al., TPAMI 2021',
    desc:'High-Resolution Network. Maintains high-res feature maps in parallel streams. Best spatial boundary precision.',
    pros:['Best boundary delineation','Strong spatial precision','Good for narrow channels'],
    cons:['Most expensive (65.9M params)','Slowest overall','Does not beat DeepLab'] },
  deeplabv3_r50: { color:'#4fc3f7', ref:'Chen et al., ECCV 2018',
    desc:'Lighter DeepLabv3+ with ResNet50. Best efficiency/accuracy trade-off for resource-limited deployments.',
    pros:['Good balance','39.8M params','68ms inference'],
    cons:['1.6% IoU gap vs R101','Less deep feature extraction'] },
  attn_unet: { color:'#80cbc4', ref:'Oktay et al., 2018',
    desc:'Attention gates on skip connections suppress irrelevant activations. Better in cluttered flood scenes.',
    pros:['Efficient (32.8M)','Attention helps focus','Good for cluttered scenes'],
    cons:['Small improvement over U-Net','Attention adds overhead'] },
  unet: { color:'#b0bec5', ref:'Ronneberger et al., MICCAI 2015',
    desc:'Classic symmetric encoder-decoder. Fastest and lightest. Best accuracy-per-millisecond — ideal for edge deployment.',
    pros:['Fastest (47ms)','Lightest (31M)','Edge/CPU deployment possible'],
    cons:['Lowest DL accuracy','Less multi-scale context'] },
}

const TooltipCustom = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null
  return (
    <div className="font-mono text-xs px-3 py-2" style={{ background:'rgba(3,5,8,0.97)', border:'1px solid rgba(0,229,255,0.3)' }}>
      <div className="text-silver-dim mb-1">{label}</div>
      <div className="text-cyan">{payload[0]?.value?.toFixed(1)}{payload[0]?.name==='f1_pct'?'' : '%'}</div>
    </div>
  )
}

export default function Models() {
  const { data } = useQuery({ queryKey:['metrics'], queryFn:getMetrics })
  const models = data?.models ?? []

  const radarData = ['Accuracy','IoU','F1','Precision','Recall'].map(metric => {
    const row: any = { metric }
    models.slice(0,5).forEach((m:any) => {
      row[m.key] = metric==='Accuracy' ? m.oa : metric==='IoU' ? m.iou : metric==='F1' ? m.f1*100 : metric==='Precision' ? m.precision : m.recall
    })
    return row
  })

  const barData = models.map((m:any) => ({
    name: m.name.replace('DeepLabv3+','DLv3+').replace(' ResNet','R'),
    iou: m.iou, f1_pct: m.f1*100,
  }))

  const COLS = ['#00e5ff','#00bfa5','#4fc3f7','#80cbc4','#b0bec5','#ff6f00','#f44336']

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4" style={{ gridTemplateColumns:'1fr 1fr' }}>
        {/* Radar */}
        <div className="panel">
          <div className="panel-header"><span className="panel-title">PERFORMANCE RADAR — TOP 2</span></div>
          <div className="p-4">
            <ResponsiveContainer width="100%" height={240}>
              <RadarChart data={radarData}>
                <PolarGrid stroke="rgba(192,192,192,0.1)" />
                <PolarAngleAxis dataKey="metric" tick={{ fill:'#7a7a7a', fontSize:10, fontFamily:'Share Tech Mono' }} />
                <Radar name="DeepLabv3+ R101" dataKey="deeplabv3_r101" stroke="#00e5ff" fill="#00e5ff" fillOpacity={0.12} strokeWidth={2} />
                <Radar name="U-Net" dataKey="unet" stroke="#b0bec5" fill="#b0bec5" fillOpacity={0.08} strokeWidth={1.5} />
              </RadarChart>
            </ResponsiveContainer>
            <div className="flex gap-4 justify-center font-mono mt-1" style={{ fontSize:'10px' }}>
              <span style={{ color:'#00e5ff' }}>■ DeepLabv3+ R101</span>
              <span style={{ color:'#b0bec5' }}>■ U-Net</span>
            </div>
          </div>
        </div>

        {/* Bar chart */}
        <div className="panel">
          <div className="panel-header"><span className="panel-title">IoU COMPARISON — ALL MODELS</span></div>
          <div className="p-4">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={barData} margin={{ top:4, right:4, left:-20, bottom:4 }}>
                <XAxis dataKey="name" tick={{ fill:'#555', fontSize:7, fontFamily:'Share Tech Mono' }} />
                <YAxis domain={[40,96]} tick={{ fill:'#555', fontSize:8, fontFamily:'Share Tech Mono' }} />
                <Tooltip content={<TooltipCustom />} />
                <Bar dataKey="iou" radius={[2,2,0,0]}>
                  {barData.map((_:any, i:number) => <Cell key={i} fill={COLS[i]||'#555'} opacity={0.88} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Full table */}
      <div className="panel">
        <div className="panel-header"><span className="panel-title">FULL PERFORMANCE TABLE</span></div>
        <div className="overflow-x-auto">
          <table className="w-full font-mono" style={{ fontSize:'11px' }}>
            <thead>
              <tr style={{ borderBottom:'1px solid rgba(192,192,192,0.1)' }}>
                {['MODEL','OA %','IoU %','F1','PREC %','REC %','KAPPA','PARAMS','GFLOPs','LAT (ms)','TRAIN (h)'].map(h => (
                  <th key={h} className="text-left px-3 py-2 font-normal tracking-wide" style={{ color:'#7a7a7a' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {models.map((m:any, i:number) => {
                const c = COLS[i] || '#c0c0c0'
                return (
                  <motion.tr key={m.key}
                    initial={{ opacity:0, x:-8 }} animate={{ opacity:1, x:0 }} transition={{ delay:i*0.06 }}
                    className="border-b hover:bg-cyan/[0.03] transition-colors"
                    style={{ borderColor:'rgba(255,255,255,0.04)' }}>
                    <td className="px-3 py-2.5 font-display font-bold" style={{ color:c, fontSize:'10px' }}>{m.name}</td>
                    <td className="px-3 py-2.5" style={{ color:'#00e5ff' }}>{m.oa}</td>
                    <td className="px-3 py-2.5" style={{ color:'#00bfa5' }}>{m.iou}</td>
                    <td className="px-3 py-2.5 text-silver">{m.f1}</td>
                    <td className="px-3 py-2.5 text-silver-dim">{m.precision}</td>
                    <td className="px-3 py-2.5 text-silver-dim">{m.recall}</td>
                    <td className="px-3 py-2.5 text-silver-dim">{m.kappa}</td>
                    <td className="px-3 py-2.5 text-silver-dim">{m.params_m ? `${m.params_m}M` : '—'}</td>
                    <td className="px-3 py-2.5 text-silver-dim">{m.gflops ? `${m.gflops}G` : '—'}</td>
                    <td className="px-3 py-2.5 text-silver-dim">{m.inference_ms ?? '<5'}</td>
                    <td className="px-3 py-2.5 text-silver-dim">{m.training_h}h</td>
                  </motion.tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Model cards */}
      <div className="grid gap-4" style={{ gridTemplateColumns:'repeat(3,1fr)' }}>
        {Object.entries(INFO).slice(0,3).map(([key, info]) => {
          const m = models.find((x:any) => x.key === key)
          return (
            <div key={key} className="panel">
              <div className="panel-header" style={{ borderLeft:`2px solid ${info.color}` }}>
                <span className="panel-title" style={{ color:info.color }}>{key.replace('_',' ').toUpperCase()}</span>
                {m && <span className="font-display font-bold text-xs" style={{ color:info.color }}>{m.iou}% IoU</span>}
              </div>
              <div className="p-4">
                <p className="font-body text-silver-dim text-sm mb-3 leading-relaxed">{info.desc}</p>
                <div className="mb-2">
                  <div className="font-mono mb-1" style={{ color:'#00e676', fontSize:'9px', letterSpacing:'0.12em' }}>STRENGTHS</div>
                  {info.pros.map((p:string) => (
                    <div key={p} className="font-mono text-silver flex gap-1.5 py-0.5" style={{ fontSize:'10px' }}>
                      <span style={{ color:'#00e676' }}>+</span>{p}
                    </div>
                  ))}
                </div>
                <div>
                  <div className="font-mono mb-1" style={{ color:'#ff6f00', fontSize:'9px', letterSpacing:'0.12em' }}>LIMITATIONS</div>
                  {info.cons.map((c:string) => (
                    <div key={c} className="font-mono text-silver flex gap-1.5 py-0.5" style={{ fontSize:'10px' }}>
                      <span style={{ color:'#ff6f00' }}>−</span>{c}
                    </div>
                  ))}
                </div>
                <div className="font-mono text-silver-deep mt-3" style={{ fontSize:'9px' }}>REF: {info.ref}</div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
