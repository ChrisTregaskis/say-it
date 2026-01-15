import { z } from 'zod'

export const VoiceSchema = z.object({
  id: z.string(),
  name: z.string(),
  locale: z.string(),
  modelPath: z.string(),
  configPath: z.string(),
})

export type Voice = z.infer<typeof VoiceSchema>

export const SpeechRequestSchema = z.object({
  text: z.string().min(1),
  voiceId: z.string(),
  speed: z.number().min(0.5).max(2.0),
})

export type SpeechRequest = z.infer<typeof SpeechRequestSchema>

export const SpeechStatusSchema = z.enum([
  'idle',
  'preparing',
  'generating',
  'speaking',
  'paused',
  'error',
])

export type SpeechStatus = z.infer<typeof SpeechStatusSchema>

export const ChunkSchema = z.object({
  id: z.number(),
  text: z.string(),
  startIndex: z.number(),
  endIndex: z.number(),
})

export type Chunk = z.infer<typeof ChunkSchema>

export const AppStateSchema = z.object({
  status: SpeechStatusSchema,
  currentChunkIndex: z.number().nullable(),
  totalChunks: z.number(),
  error: z.string().nullable(),
})

export type AppState = z.infer<typeof AppStateSchema>

export interface ElectronAPI {
  speak: (request: SpeechRequest) => Promise<void>
  stop: () => Promise<void>
  pause: () => Promise<void>
  resume: () => Promise<void>
  checkPiperInstalled: () => Promise<boolean>
  getVoices: () => Promise<Voice[]>
  onSpeechGenerating: (callback: (data: { chunkIndex: number; totalChunks: number }) => void) => void
  onSpeechProgress: (callback: (data: { chunkIndex: number; totalChunks: number }) => void) => void
  onSpeechComplete: (callback: () => void) => void
  onSpeechError: (callback: (error: string) => void) => void
  onSpeechPaused: (callback: () => void) => void
  onSpeechResumed: (callback: () => void) => void
  onShortcutSpeak: (callback: () => void) => void
  removeAllListeners: () => void
}

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}
