import { useState, useEffect, useCallback, useRef } from 'react'
import type { Voice, SpeechStatus } from './types'
import { TextArea } from './components/TextArea'
import { VoiceSelector } from './components/VoiceSelector'
import { SpeedControl } from './components/SpeedControl'
import { ControlButtons } from './components/ControlButtons'
import { StatusBar } from './components/StatusBar'
import { SetupCheck } from './components/SetupCheck'

const STORAGE_KEY_VOICE = 'say-it-voice'
const STORAGE_KEY_SPEED = 'say-it-speed'

function App() {
  const [text, setText] = useState('')
  const [voices, setVoices] = useState<Voice[]>([])
  const [selectedVoice, setSelectedVoice] = useState<string>('')
  const [speed, setSpeed] = useState(1.0)
  const [status, setStatus] = useState<SpeechStatus>('idle')
  const [currentChunk, setCurrentChunk] = useState<number>(0)
  const [totalChunks, setTotalChunks] = useState<number>(0)
  const [error, setError] = useState<string | null>(null)
  const [piperInstalled, setPiperInstalled] = useState<boolean | null>(null)
  const textAreaRef = useRef<HTMLTextAreaElement>(null)

  // Load voices and check Piper installation
  useEffect(() => {
    const init = async () => {
      try {
        const installed = await window.electronAPI.checkPiperInstalled()
        setPiperInstalled(installed)

        if (installed) {
          const availableVoices = await window.electronAPI.getVoices()
          setVoices(availableVoices)

          // Load saved preferences
          const savedVoice = localStorage.getItem(STORAGE_KEY_VOICE)
          const savedSpeed = localStorage.getItem(STORAGE_KEY_SPEED)

          if (savedVoice && availableVoices.some(v => v.id === savedVoice)) {
            setSelectedVoice(savedVoice)
          } else if (availableVoices.length > 0) {
            setSelectedVoice(availableVoices[0].id)
          }

          if (savedSpeed) {
            const parsedSpeed = parseFloat(savedSpeed)
            if (parsedSpeed >= 0.5 && parsedSpeed <= 2.0) {
              setSpeed(parsedSpeed)
            }
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to initialise')
      }
    }

    init()
  }, [])

  // Set up IPC listeners
  useEffect(() => {
    window.electronAPI.onSpeechGenerating(({ chunkIndex, totalChunks: total }) => {
      setCurrentChunk(chunkIndex)
      setTotalChunks(total)
      setStatus('generating')
    })

    window.electronAPI.onSpeechProgress(({ chunkIndex, totalChunks: total }) => {
      setCurrentChunk(chunkIndex)
      setTotalChunks(total)
      setStatus('speaking')
    })

    window.electronAPI.onSpeechComplete(() => {
      setStatus('idle')
      setCurrentChunk(0)
      setTotalChunks(0)
    })

    window.electronAPI.onSpeechError((errorMsg) => {
      setError(errorMsg)
      setStatus('error')
    })

    window.electronAPI.onSpeechPaused(() => {
      setStatus('paused')
    })

    window.electronAPI.onSpeechResumed(() => {
      setStatus('speaking')
    })

    window.electronAPI.onShortcutSpeak(() => {
      handleSpeak()
    })

    return () => {
      window.electronAPI.removeAllListeners()
    }
  }, [text, selectedVoice, speed])

  // Save preferences
  useEffect(() => {
    if (selectedVoice) {
      localStorage.setItem(STORAGE_KEY_VOICE, selectedVoice)
    }
  }, [selectedVoice])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_SPEED, speed.toString())
  }, [speed])

  const handleSpeak = useCallback(async () => {
    if (!text.trim() || !selectedVoice) return

    setError(null)
    setStatus('preparing')

    try {
      await window.electronAPI.speak({
        text: text.trim(),
        voiceId: selectedVoice,
        speed,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start speech')
      setStatus('error')
    }
  }, [text, selectedVoice, speed])

  const handleStop = useCallback(async () => {
    try {
      await window.electronAPI.stop()
      setStatus('idle')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to stop')
    }
  }, [])

  const handlePause = useCallback(async () => {
    try {
      await window.electronAPI.pause()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to pause')
    }
  }, [])

  const handleResume = useCallback(async () => {
    try {
      await window.electronAPI.resume()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resume')
    }
  }, [])

  // Show setup screen if Piper not installed or no voices
  if (piperInstalled === null) {
    return (
      <div className="min-h-screen bg-[#1a1a2e] flex items-center justify-center">
        <div className="text-white text-lg">Loading...</div>
      </div>
    )
  }

  if (!piperInstalled || voices.length === 0) {
    return <SetupCheck piperInstalled={piperInstalled} voicesFound={voices.length > 0} />
  }

  return (
    <div className="h-screen bg-[#1a1a2e] p-6 flex flex-col">
      <header className="mb-4 shrink-0">
        <h1 className="text-2xl font-bold text-white flex items-center gap-3">
          <span className="text-3xl">🔊</span>
          Say It
        </h1>
        <p className="text-gray-400 text-sm mt-1">
          Text-to-Speech powered by Piper
        </p>
      </header>

      <main className="flex-1 flex flex-col gap-4 min-h-0">
        <TextArea
          ref={textAreaRef}
          value={text}
          onChange={setText}
          currentChunk={currentChunk}
          totalChunks={totalChunks}
          status={status}
        />

        <div className="flex flex-wrap gap-4 items-end">
          <VoiceSelector
            voices={voices}
            selectedVoice={selectedVoice}
            onChange={setSelectedVoice}
            disabled={status === 'speaking' || status === 'paused' || status === 'generating'}
          />

          <SpeedControl
            speed={speed}
            onChange={setSpeed}
            disabled={status === 'speaking' || status === 'paused' || status === 'generating'}
          />
        </div>

        <ControlButtons
          status={status}
          onSpeak={handleSpeak}
          onStop={handleStop}
          onPause={handlePause}
          onResume={handleResume}
          disabled={!text.trim() || !selectedVoice}
        />

        <StatusBar
          status={status}
          currentChunk={currentChunk}
          totalChunks={totalChunks}
          characterCount={text.length}
          error={error}
          onDismissError={() => setError(null)}
        />
      </main>

      <footer className="mt-4 shrink-0 text-center text-gray-500 text-xs">
        <p>⌘+Enter to speak • ⌘+. to stop</p>
      </footer>
    </div>
  )
}

export default App
