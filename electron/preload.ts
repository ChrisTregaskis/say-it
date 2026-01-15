import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  speak: (request: { text: string; voiceId: string; speed: number }) =>
    ipcRenderer.invoke('speak', request),

  stop: () => ipcRenderer.invoke('stop'),

  pause: () => ipcRenderer.invoke('pause'),

  resume: () => ipcRenderer.invoke('resume'),

  checkPiperInstalled: () => ipcRenderer.invoke('check-piper-installed'),

  getVoices: () => ipcRenderer.invoke('get-voices'),

  onSpeechGenerating: (callback: (data: { chunkIndex: number; totalChunks: number }) => void) => {
    ipcRenderer.on('speech-generating', (_event, data) => callback(data))
  },

  onSpeechProgress: (callback: (data: { chunkIndex: number; totalChunks: number }) => void) => {
    ipcRenderer.on('speech-progress', (_event, data) => callback(data))
  },

  onSpeechComplete: (callback: () => void) => {
    ipcRenderer.on('speech-complete', () => callback())
  },

  onSpeechError: (callback: (error: string) => void) => {
    ipcRenderer.on('speech-error', (_event, error) => callback(error))
  },

  onSpeechPaused: (callback: () => void) => {
    ipcRenderer.on('speech-paused', () => callback())
  },

  onSpeechResumed: (callback: () => void) => {
    ipcRenderer.on('speech-resumed', () => callback())
  },

  onShortcutSpeak: (callback: () => void) => {
    ipcRenderer.on('shortcut-speak', () => callback())
  },

  removeAllListeners: () => {
    ipcRenderer.removeAllListeners('speech-generating')
    ipcRenderer.removeAllListeners('speech-progress')
    ipcRenderer.removeAllListeners('speech-complete')
    ipcRenderer.removeAllListeners('speech-error')
    ipcRenderer.removeAllListeners('speech-paused')
    ipcRenderer.removeAllListeners('speech-resumed')
    ipcRenderer.removeAllListeners('shortcut-speak')
  },
})
