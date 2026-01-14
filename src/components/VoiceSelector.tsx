import type { Voice } from '../types'

interface VoiceSelectorProps {
  voices: Voice[]
  selectedVoice: string
  onChange: (voiceId: string) => void
  disabled?: boolean
}

export function VoiceSelector({
  voices,
  selectedVoice,
  onChange,
  disabled,
}: VoiceSelectorProps) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="voice-select" className="text-sm text-gray-400">
        Voice
      </label>
      <select
        id="voice-select"
        value={selectedVoice}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className={`
          px-4 py-2 rounded-lg bg-[#16213e] text-white
          border-2 border-[#0f3460]
          focus:outline-none focus:ring-2 focus:ring-primary-500
          disabled:opacity-50 disabled:cursor-not-allowed
          min-w-[200px]
        `}
      >
        {voices.map((voice) => (
          <option key={voice.id} value={voice.id}>
            {voice.name}
          </option>
        ))}
      </select>
    </div>
  )
}
