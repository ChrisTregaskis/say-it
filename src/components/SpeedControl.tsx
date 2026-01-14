interface SpeedControlProps {
  speed: number
  onChange: (speed: number) => void
  disabled?: boolean
}

export function SpeedControl({ speed, onChange, disabled }: SpeedControlProps) {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(parseFloat(e.target.value))
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="speed-slider" className="text-sm text-gray-400">
        Speed: {speed.toFixed(1)}x
      </label>
      <div className="flex items-center gap-3">
        <span className="text-xs text-gray-500">0.5x</span>
        <input
          id="speed-slider"
          type="range"
          min="0.5"
          max="2"
          step="0.1"
          value={speed}
          onChange={handleChange}
          disabled={disabled}
          className={`
            w-32 h-2 rounded-lg appearance-none cursor-pointer
            bg-[#0f3460]
            disabled:opacity-50 disabled:cursor-not-allowed
            [&::-webkit-slider-thumb]:appearance-none
            [&::-webkit-slider-thumb]:w-4
            [&::-webkit-slider-thumb]:h-4
            [&::-webkit-slider-thumb]:rounded-full
            [&::-webkit-slider-thumb]:bg-primary-500
            [&::-webkit-slider-thumb]:cursor-pointer
            [&::-webkit-slider-thumb]:transition-transform
            [&::-webkit-slider-thumb]:hover:scale-110
          `}
        />
        <span className="text-xs text-gray-500">2x</span>
      </div>
    </div>
  )
}
