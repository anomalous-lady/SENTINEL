import { create } from 'zustand'

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

interface State {
  selectedRegion: string
  selectedModel: string
  polarization: string
  confidenceThreshold: number
  lossFunction: string
  speckleWindow: number
  setConfig: (c: Partial<Omit<State, 'setConfig'|'addLog'|'clearLogs'|'addChatMessage'|'clearChat'|'logs'|'chatMessages'>>) => void

  chatMessages: ChatMessage[]
  addChatMessage: (m: ChatMessage) => void
  clearChat: () => void

  logs: { time: string; level: string; msg: string }[]
  addLog: (level: string, msg: string) => void
  clearLogs: () => void
}

export const useStore = create<State>((set) => ({
  selectedRegion: 'south_asia',
  selectedModel: 'deeplabv3_r101',
  polarization: 'VV+VH',
  confidenceThreshold: 0.5,
  lossFunction: 'focal',
  speckleWindow: 5,
  setConfig: (c) => set(c as any),

  chatMessages: [],
  addChatMessage: (m) => set(s => ({ chatMessages: [...s.chatMessages, m] })),
  clearChat: () => set({ chatMessages: [] }),

  logs: [],
  addLog: (level, msg) => {
    const t = new Date()
    const time = `${String(t.getHours()).padStart(2,'0')}:${String(t.getMinutes()).padStart(2,'0')}:${String(t.getSeconds()).padStart(2,'0')}`
    set(s => ({ logs: [...s.logs.slice(-299), { time, level, msg }] }))
  },
  clearLogs: () => set({ logs: [] }),
}))
