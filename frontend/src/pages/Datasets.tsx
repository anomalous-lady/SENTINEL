import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { getDatasets } from '../utils/api'
import { Database, Download, ExternalLink } from 'lucide-react'

const DETAILS = [
  { name:"Sen1Floods11", chips:4831, area:"120,000 km²", events:11, color:"#00e5ff", license:"CC BY 4.0", size_gb:4.2, cmd:"python ml/datasets.py --download", url:"https://github.com/cloudtostreet/Sen1Floods11", splits:{train:3380,val:726,test:725}, regions:["South Asia","North America","Africa","Europe","South America","SE Asia"], desc:"Primary benchmark. 4,831 hand-labeled 512×512 Sentinel-1 chips across 11 global flood events. Used to train and evaluate all SENTINEL-FLOOD models." },
  { name:"Copernicus EMS", chips:null, area:"Variable", events:"500+", color:"#00bfa5", license:"CC BY 4.0", size_gb:null, cmd:"python ml/datasets.py --download --source copernicus_ems", url:"https://emergency.copernicus.eu/mapping/list-of-activations-rapid", splits:null, regions:["Global"], desc:"ESA Emergency Management Service. Rapid mapping products for all major global disasters. Includes Harvey, European floods 2021, Pakistan 2022." },
  { name:"ISRO NRSC Atlas", chips:null, area:"India", events:"20+", color:"#4fc3f7", license:"Gov India Open Data", size_gb:null, cmd:"python ml/datasets.py --download --source isro_nrsc", url:"https://bhuvan.nrsc.gov.in/", splits:null, regions:["South Asia"], desc:"Indian Space Research Organisation flood products. Kerala 2018, Assam/Bihar annual floods. Resourcesat-2 + Sentinel-1." },
  { name:"UNOSAT Footprint", chips:null, area:"Global", events:"200+", color:"#80cbc4", license:"CC BY-IGO 3.0", size_gb:null, cmd:"python ml/datasets.py --download --source unosat", url:"https://unosat.org/products/", splits:null, regions:["Global"], desc:"UN Satellite Centre flood analysis for humanitarian response. High-quality validated flood maps for ground truth." },
]

const COVERAGE = [
  { event:"Hurricane Harvey (USA 2017)",         source:"Sen1Floods11", q:98 },
  { event:"Brahmaputra Floods (Bangladesh 2020)", source:"Sen1Floods11", q:95 },
  { event:"Cyclone Idai (Mozambique 2019)",       source:"Sen1Floods11 + Copernicus EMS", q:92 },
  { event:"W. European Floods (2021)",           source:"Copernicus EMS EMSR517", q:96 },
  { event:"Kerala Floods (India 2018)",           source:"ISRO NRSC", q:89 },
  { event:"Pakistan Mega-Floods (2022)",          source:"Copernicus EMS EMSR615", q:94 },
  { event:"Nigeria Floods (2022)",               source:"Sen1Floods11", q:87 },
]

export default function Datasets() {
  const { data } = useQuery({ queryKey:['datasets'], queryFn:getDatasets })

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-4 gap-3">
        {[['4,831','LABELED CHIPS','#00e5ff'],['120K','KM² COVERAGE','#00bfa5'],['11','FLOOD EVENTS','#4fc3f7'],['4','DATA SOURCES','#80cbc4']].map(([v,l,c]) => (
          <div key={String(l)} className="panel p-4 text-center">
            <div className="font-display font-bold text-3xl mb-1" style={{ color:String(c) }}>{v}</div>
            <div className="font-mono text-silver-dim" style={{ fontSize:'9px', letterSpacing:'0.12em' }}>{l}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4" style={{ gridTemplateColumns:'1fr 300px' }}>
        <div className="flex flex-col gap-4">
          {DETAILS.map((ds, i) => (
            <motion.div key={ds.name} className="panel"
              initial={{ opacity:0, y:8 }} animate={{ opacity:1, y:0 }} transition={{ delay:i*0.07 }}>
              <div className="panel-header" style={{ borderLeft:`2px solid ${ds.color}` }}>
                <div className="flex items-center gap-2">
                  <Database size={13} style={{ color:ds.color }} />
                  <span className="panel-title">{ds.name}</span>
                </div>
                <div className="flex gap-2">
                  <span className="badge" style={{ color:ds.color, borderColor:`${ds.color}44`, background:`${ds.color}11`, fontSize:'9px' }}>{ds.license}</span>
                  <a href={ds.url} target="_blank" rel="noopener noreferrer" className="btn-secondary py-1 px-2 flex items-center gap-1" style={{ fontSize:'11px' }}>
                    <ExternalLink size={9} /> VISIT
                  </a>
                </div>
              </div>
              <div className="p-4">
                <p className="font-body text-silver-dim text-sm mb-4 leading-relaxed">{ds.desc}</p>
                <div className="grid grid-cols-3 gap-3 mb-4">
                  {[['CHIPS',String(ds.chips?.toLocaleString()??'Variable')],['AREA',ds.area],['EVENTS',String(ds.events)]].map(([l,v]) => (
                    <div key={l} className="p-2 text-center" style={{ background:'rgba(0,0,0,0.3)', borderBottom:`1px solid ${ds.color}33` }}>
                      <div className="font-display font-bold text-sm" style={{ color:ds.color }}>{v}</div>
                      <div className="font-mono text-silver-deep" style={{ fontSize:'8px', letterSpacing:'0.1em', marginTop:2 }}>{l}</div>
                    </div>
                  ))}
                </div>
                {ds.splits && (
                  <div className="mb-4">
                    <div className="font-mono text-silver-dim mb-1.5" style={{ fontSize:'9px', letterSpacing:'0.12em' }}>TRAIN/VAL/TEST SPLIT</div>
                    <div className="flex h-2 w-full overflow-hidden rounded-sm">
                      <div style={{ width:`${(ds.splits.train/ds.chips!)*100}%`, background:ds.color }} />
                      <div style={{ width:`${(ds.splits.val/ds.chips!)*100}%`, background:`${ds.color}88` }} />
                      <div style={{ width:`${(ds.splits.test/ds.chips!)*100}%`, background:`${ds.color}44` }} />
                    </div>
                    <div className="flex gap-4 mt-1 font-mono" style={{ fontSize:'9px' }}>
                      <span style={{ color:ds.color }}>■ TRAIN {ds.splits.train}</span>
                      <span style={{ color:`${ds.color}88` }}>■ VAL {ds.splits.val}</span>
                      <span style={{ color:`${ds.color}44` }}>■ TEST {ds.splits.test}</span>
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5 mb-4">
                  {ds.regions.map(r => (
                    <span key={r} className="font-mono text-silver-dim px-2 py-0.5"
                          style={{ background:'rgba(0,0,0,0.4)', border:'1px solid rgba(192,192,192,0.1)', fontSize:'9px' }}>{r}</span>
                  ))}
                </div>
                <div className="flex items-center gap-2 p-2.5" style={{ background:'rgba(0,0,0,0.5)', border:'1px solid rgba(192,192,192,0.1)' }}>
                  <Download size={11} style={{ color:ds.color, flexShrink:0 }} />
                  <code className="font-mono text-silver flex-1 select-all" style={{ fontSize:'10px' }}>{ds.cmd}</code>
                  {ds.size_gb && <span className="font-mono text-silver-dim" style={{ fontSize:'9px' }}>{ds.size_gb} GB</span>}
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        <div className="flex flex-col gap-3">
          <div className="panel">
            <div className="panel-header"><span className="panel-title">EVENT COVERAGE QUALITY</span></div>
            <div className="p-3">
              {COVERAGE.map((c, i) => (
                <div key={i} className="py-2.5 border-b border-white/[0.04] last:border-0">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <span className="font-mono text-silver" style={{ fontSize:'10px', lineHeight:'1.3' }}>{c.event}</span>
                    <span className="font-mono text-cyan flex-shrink-0" style={{ fontSize:'10px' }}>{c.q}%</span>
                  </div>
                  <div className="font-mono text-silver-deep mb-1.5" style={{ fontSize:'9px' }}>{c.source}</div>
                  <div className="h-1" style={{ background:'rgba(255,255,255,0.06)' }}>
                    <motion.div className="h-full bg-cyan" style={{ background:'#00e5ff' }}
                      initial={{ width:0 }} animate={{ width:`${c.q}%` }} transition={{ duration:1, delay:i*0.1 }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="panel">
            <div className="panel-header"><span className="panel-title">QUICK SETUP</span></div>
            <div className="p-4 font-mono space-y-3" style={{ fontSize:'10px', color:'#7a7a7a' }}>
              {[
                ['1','Register free at dataspace.copernicus.eu'],
                ['2','Add COPERNICUS_USER + PASSWORD to .env'],
                ['3','python ml/datasets.py --download'],
                ['4','Get Sen1Floods11 from GitHub (GEE account)'],
                ['5','python ml/train.py --model deeplabv3_r101'],
              ].map(([n,t]) => (
                <div key={n} className="flex gap-2.5">
                  <span className="text-cyan font-display font-bold flex-shrink-0">{n}.</span>
                  <span>{t}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
