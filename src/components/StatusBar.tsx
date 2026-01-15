import type { SpeechStatus } from '../types'

interface StatusBarProps {
  status: SpeechStatus
  currentChunk: number
  totalChunks: number
  characterCount: number
  error: string | null
  onDismissError: () => void
}

export function StatusBar({
  status,
  currentChunk,
  totalChunks,
  characterCount,
  error,
  onDismissError,
}: StatusBarProps) {
  const formatCharCount = (count: number): string => {
    if (count >= 1000) {
      return `${(count / 1000).toFixed(1)}k`
    }
    return count.toString()
  }

  return (
    <div className="flex flex-col gap-2">
      {error && (
        <div className="flex items-center justify-between bg-red-900/50 border border-red-700 text-red-200 px-4 py-2 rounded-lg">
          <span className="text-sm">{error}</span>
          <button
            onClick={onDismissError}
            className="text-red-200 hover:text-white ml-4"
          >
            ✕
          </button>
        </div>
      )}

      <div className="flex items-center justify-between text-sm text-gray-400">
        <div className="flex items-center gap-4">
          <span>{formatCharCount(characterCount)} characters</span>
          {status === 'generating' && (
            <span className="text-yellow-400">
              Generating audio {currentChunk + 1} of {totalChunks}...
            </span>
          )}
          {totalChunks > 1 && (status === 'speaking' || status === 'paused') && (
            <span>
              Playing {currentChunk + 1} of {totalChunks}
            </span>
          )}
        </div>

        {status === 'generating' && (
          <div className="flex items-center gap-2">
            <div className="w-32 h-1 bg-[#0f3460] rounded-full overflow-hidden">
              <div
                className="h-full bg-yellow-500 transition-all duration-300"
                style={{
                  width: `${((currentChunk + 1) / totalChunks) * 100}%`,
                }}
              />
            </div>
            <span className="text-xs text-yellow-400">
              {Math.round(((currentChunk + 1) / totalChunks) * 100)}%
            </span>
          </div>
        )}

        {totalChunks > 1 && (status === 'speaking' || status === 'paused') && (
          <div className="flex items-center gap-2">
            <div className="w-32 h-1 bg-[#0f3460] rounded-full overflow-hidden">
              <div
                className="h-full bg-primary-500 transition-all duration-300"
                style={{
                  width: `${((currentChunk + 1) / totalChunks) * 100}%`,
                }}
              />
            </div>
            <span className="text-xs">
              {Math.round(((currentChunk + 1) / totalChunks) * 100)}%
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
