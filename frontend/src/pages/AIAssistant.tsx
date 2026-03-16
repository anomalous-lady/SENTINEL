import { useState, useRef, useEffect } from 'react'
import { useMutation } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import { Bot, Send, Trash2, Zap } from 'lucide-react'
import { chatWithAI } from '../utils/api'
import { useStore, ChatMessage } from '../store/useStore'
import clsx from 'clsx'

const PROMPTS = [
  "Why does SAR work through clouds when optical satellites fail?",
  "Explain the Lee speckle filter and why it matters",
  "Why did Pakistan 2022 flood score lower IoU than Hurricane Harvey?",
  "What is DeepLabv3+ and why does it beat U-Net here?",
  "How does focal loss fix class imbalance in flood datasets?",
  "What are the main SAR failure modes in urban areas?",
  "Explain cross-regional generalization challenges",
  "How long does end-to-end processing take per tile?",
  "What's the difference between IoU and F1 score?",
  "How should I deploy this for a disaster agency?",
]

function Bubble({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === 'user'
  return (
    <motion.div initial={{ opacity:0, y:8 }} animate={{ opacity:1, y:0 }}
      className={clsx('flex gap-3 mb-4', isUser ? 'flex-row-reverse' : 'flex-row')}>
      <div className={clsx('w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center border',
        isUser ? 'border-silver-dim bg-silver-deep text-silver-bright'
               : 'border-cyan/40 bg-cyan/8')}
           style={!isUser ? { boxShadow:'0 0 10px rgba(0,229,255,0.18)' } : {}}>
        {isUser ? <span className="font-display text-xs">OP</span> : <Bot size={13} className="text-cyan" />}
      </div>
      <div className={clsx('max-w-[78%] px-4 py-3 font-body text-sm leading-relaxed', isUser ? 'text-silver-bright' : 'text-silver')}
           style={{
             background: isUser ? 'rgba(192,192,192,0.07)' : 'rgba(0,229,255,0.04)',
             border: isUser ? '1px solid rgba(192,192,192,0.14)' : '1px solid rgba(0,229,255,0.18)',
           }}>
        {!isUser && (
          <div className="flex items-center gap-2 mb-2 pb-2" style={{ borderBottom:'1px solid rgba(0,229,255,0.1)' }}>
            <Bot size={9} className="text-cyan" />
            <span className="font-display text-cyan" style={{ fontSize:'9px', letterSpacing:'0.15em' }}>ARIA</span>
            <span className="font-mono text-silver-deep ml-auto" style={{ fontSize:'9px' }}>
              {msg.timestamp.toLocaleTimeString()}
            </span>
          </div>
        )}
        <div className="whitespace-pre-wrap">{msg.content}</div>
      </div>
    </motion.div>
  )
}

function Typing() {
  return (
    <div className="flex gap-3 mb-4">
      <div className="w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center border border-cyan/40 bg-cyan/8">
        <Bot size={13} className="text-cyan" />
      </div>
      <div className="px-4 py-3" style={{ background:'rgba(0,229,255,0.04)', border:'1px solid rgba(0,229,255,0.18)' }}>
        <div className="flex gap-1 items-center h-4">
          {[0,1,2].map(i => (
            <motion.div key={i} className="w-1.5 h-1.5 rounded-full bg-cyan"
              animate={{ opacity:[0.3,1,0.3], scale:[0.8,1.2,0.8] }}
              transition={{ duration:1, delay:i*0.2, repeat:Infinity }} />
          ))}
        </div>
      </div>
    </div>
  )
}

export default function AIAssistant() {
  const { chatMessages, addChatMessage, clearChat, selectedRegion, selectedModel } = useStore()
  const [input, setInput] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior:'smooth' })
  }, [chatMessages, isTyping])

  const mut = useMutation({
    mutationFn: ({ msg }: { msg:string }) => {
      const history = chatMessages.map(m => ({ role:m.role, content:m.content }))
      return chatWithAI(msg, history, { region:selectedRegion, model:selectedModel })
    },
    onMutate: ({ msg }) => {
      addChatMessage({ role:'user', content:msg, timestamp:new Date() })
      setIsTyping(true)
    },
    onSuccess: (data) => {
      setIsTyping(false)
      addChatMessage({ role:'assistant', content:data.response, timestamp:new Date() })
    },
    onError: () => {
      setIsTyping(false)
      addChatMessage({ role:'assistant', content:'Connection error — make sure the backend is running at localhost:8000', timestamp:new Date() })
    },
  })

  const send = (text?: string) => {
    const m = (text ?? input).trim()
    if (!m || mut.isPending) return
    setInput('')
    mut.mutate({ msg: m })
  }

  return (
    <div className="flex gap-4" style={{ height:'calc(100vh - 128px)' }}>

      {/* Sidebar */}
      <div className="w-68 flex flex-col gap-3 flex-shrink-0" style={{ width:'268px' }}>
        <div className="panel">
          <div className="panel-header">
            <div className="flex items-center gap-2">
              <Bot size={13} className="text-cyan" />
              <span className="panel-title">ARIA</span>
            </div>
          </div>
          <div className="p-4">
            <p className="font-body text-silver-dim text-sm leading-relaxed mb-3">
              Advanced Remote-sensing Intelligence Assistant. Expert in SAR flood detection,
              deep learning architectures, and disaster response.
            </p>
            <div className="flex items-center gap-2 font-mono text-success" style={{ fontSize:'11px' }}>
              <div className="w-2 h-2 rounded-full bg-success" style={{ boxShadow:'0 0 6px #00e676', animation:'pulse-dot 1.5s ease-in-out infinite' }} />
              gemini-1.5-flash ONLINE
            </div>
          </div>
        </div>

        <div className="panel flex-1 overflow-hidden flex flex-col">
          <div className="panel-header flex-shrink-0"><span className="panel-title">QUICK QUERIES</span></div>
          <div className="overflow-y-auto flex-1 p-1">
            {PROMPTS.map(p => (
              <button key={p} onClick={() => send(p)} disabled={mut.isPending}
                className="w-full text-left p-2.5 font-mono transition-all duration-150 hover:text-cyan hover:bg-cyan/5"
                style={{ fontSize:'10px', color:'#7a7a7a', borderBottom:'1px solid rgba(255,255,255,0.03)' }}>
                <Zap size={8} className="inline mr-1.5 text-cyan/50" />{p}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chat */}
      <div className="flex-1 flex flex-col panel min-w-0">
        <div className="panel-header flex-shrink-0">
          <div className="flex items-center gap-2">
            <Bot size={13} className="text-cyan" />
            <span className="panel-title">ARIA — FLOOD INTELLIGENCE</span>
          </div>
          <button onClick={clearChat} className="btn-secondary py-1 px-2 text-xs flex items-center gap-1">
            <Trash2 size={10} /> CLEAR
          </button>
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4">
          {chatMessages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
              <div className="w-16 h-16 rounded-full border-2 flex items-center justify-center"
                   style={{ borderColor:'rgba(0,229,255,0.4)', boxShadow:'0 0 24px rgba(0,229,255,0.18)' }}>
                <Bot size={26} className="text-cyan" />
              </div>
              <div>
                <div className="font-display text-cyan text-sm tracking-widest mb-2">ARIA ONLINE</div>
                <p className="font-body text-silver-dim text-sm max-w-sm">
                  Ask me about SAR flood detection, model performance, real flood events, or disaster response strategy.
                </p>
              </div>
            </div>
          )}
          <AnimatePresence>
            {chatMessages.map((m, i) => <Bubble key={i} msg={m} />)}
          </AnimatePresence>
          {isTyping && <Typing />}
        </div>

        <div className="flex-shrink-0 p-3 border-t" style={{ borderColor:'rgba(60,80,100,0.3)' }}>
          <div className="flex gap-2">
            <textarea value={input} onChange={e => setInput(e.target.value)} rows={2}
              onKeyDown={e => { if (e.key==='Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
              placeholder="Ask ARIA about SAR flood detection, models, events..."
              disabled={mut.isPending}
              className="flex-1 sci-input resize-none font-body text-sm"
              style={{ lineHeight:'1.5' }} />
            <button onClick={() => send()} disabled={!input.trim() || mut.isPending}
              className="btn-primary px-4 flex-shrink-0" style={{ minWidth:'48px' }}>
              <Send size={13} />
            </button>
          </div>
          <div className="font-mono text-silver-deep mt-1" style={{ fontSize:'9px' }}>
            ENTER to send · SHIFT+ENTER for newline · Powered by Gemini 1.5 Flash (free tier)
          </div>
        </div>
      </div>

      <style>{`@keyframes pulse-dot{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.5);opacity:0.6}}`}</style>
    </div>
  )
}
