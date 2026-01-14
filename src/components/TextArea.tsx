import { forwardRef } from 'react'
import type { SpeechStatus } from '../types'

interface TextAreaProps {
  value: string
  onChange: (value: string) => void
  currentChunk: number
  totalChunks: number
  status: SpeechStatus
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(
  ({ value, onChange, status }, ref) => {
    const isSpeaking = status === 'speaking' || status === 'paused'

    return (
      <div className="relative flex-1 min-h-[200px]">
        <textarea
          ref={ref}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Paste your text here..."
          className={`
            w-full h-full min-h-[200px] p-4 rounded-lg
            bg-[#16213e] text-white placeholder-gray-500
            border-2 transition-colors resize-none
            focus:outline-none focus:ring-2 focus:ring-primary-500
            ${isSpeaking ? 'border-primary-500' : 'border-[#0f3460]'}
          `}
          disabled={isSpeaking}
        />
        {isSpeaking && (
          <div className="absolute top-2 right-2">
            <div className="flex items-center gap-2 bg-primary-600 text-white text-xs px-2 py-1 rounded">
              <span className="animate-pulse">●</span>
              {status === 'paused' ? 'Paused' : 'Speaking'}
            </div>
          </div>
        )}
      </div>
    )
  }
)

TextArea.displayName = 'TextArea'
