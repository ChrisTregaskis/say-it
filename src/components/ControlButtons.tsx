import type { SpeechStatus } from '../types'

interface ControlButtonsProps {
  status: SpeechStatus
  onSpeak: () => void
  onStop: () => void
  onPause: () => void
  onResume: () => void
  disabled: boolean
}

export function ControlButtons({
  status,
  onSpeak,
  onStop,
  onPause,
  onResume,
  disabled,
}: ControlButtonsProps) {
  const isSpeaking = status === 'speaking'
  const isPaused = status === 'paused'
  const isPreparing = status === 'preparing'
  const isGenerating = status === 'generating'
  const isActive = isSpeaking || isPaused || isPreparing || isGenerating

  return (
    <div className="flex gap-3">
      {!isActive ? (
        <button
          onClick={onSpeak}
          disabled={disabled || isPreparing}
          className={`
            flex items-center gap-2 px-6 py-3 rounded-lg
            bg-primary-600 text-white font-medium
            transition-all hover:bg-primary-700
            disabled:opacity-50 disabled:cursor-not-allowed
            disabled:hover:bg-primary-600
          `}
        >
          <span>▶</span>
          Speak
        </button>
      ) : (
        <>
          {isGenerating ? (
            <button
              disabled
              className={`
                flex items-center gap-2 px-6 py-3 rounded-lg
                bg-yellow-600 text-white font-medium opacity-75
              `}
            >
              <span className="animate-pulse">⏳</span>
              Generating...
            </button>
          ) : isSpeaking ? (
            <button
              onClick={onPause}
              className={`
                flex items-center gap-2 px-6 py-3 rounded-lg
                bg-yellow-600 text-white font-medium
                transition-all hover:bg-yellow-700
              `}
            >
              <span>⏸</span>
              Pause
            </button>
          ) : isPaused ? (
            <button
              onClick={onResume}
              className={`
                flex items-center gap-2 px-6 py-3 rounded-lg
                bg-green-600 text-white font-medium
                transition-all hover:bg-green-700
              `}
            >
              <span>▶</span>
              Resume
            </button>
          ) : (
            <button
              disabled
              className={`
                flex items-center gap-2 px-6 py-3 rounded-lg
                bg-gray-600 text-white font-medium opacity-50
              `}
            >
              <span className="animate-spin">⏳</span>
              Preparing...
            </button>
          )}

          <button
            onClick={onStop}
            className={`
              flex items-center gap-2 px-6 py-3 rounded-lg
              bg-red-600 text-white font-medium
              transition-all hover:bg-red-700
            `}
          >
            <span>⏹</span>
            Stop
          </button>
        </>
      )}
    </div>
  )
}
