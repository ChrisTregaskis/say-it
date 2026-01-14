interface SetupCheckProps {
  piperInstalled: boolean
  voicesFound: boolean
}

export function SetupCheck({ piperInstalled, voicesFound }: SetupCheckProps) {
  return (
    <div className="min-h-screen bg-[#1a1a2e] p-6 flex items-center justify-center">
      <div className="max-w-lg bg-[#16213e] rounded-xl p-8 border border-[#0f3460]">
        <h1 className="text-2xl font-bold text-white mb-6 flex items-center gap-3">
          <span className="text-3xl">⚙️</span>
          Setup Required
        </h1>

        <div className="space-y-6">
          {!piperInstalled && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-red-500 text-xl">✗</span>
                <span className="text-white font-medium">
                  Piper TTS not installed
                </span>
              </div>
              <div className="bg-[#0f3460] rounded-lg p-4 text-sm">
                <p className="text-gray-300 mb-3">
                  Install Piper TTS using Homebrew:
                </p>
                <code className="block bg-black/30 rounded px-3 py-2 text-primary-400 font-mono">
                  brew install piper-tts
                </code>
              </div>
            </div>
          )}

          {piperInstalled && !voicesFound && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-green-500 text-xl">✓</span>
                <span className="text-white font-medium">
                  Piper TTS installed
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-red-500 text-xl">✗</span>
                <span className="text-white font-medium">
                  No voice models found
                </span>
              </div>
              <div className="bg-[#0f3460] rounded-lg p-4 text-sm">
                <p className="text-gray-300 mb-3">
                  Download voice models to the <code className="text-primary-400">voices/</code> directory:
                </p>
                <div className="space-y-2">
                  <p className="text-gray-400 text-xs">Cori (British English):</p>
                  <code className="block bg-black/30 rounded px-3 py-2 text-primary-400 font-mono text-xs break-all">
                    curl -L -o voices/en_GB-cori-high.onnx https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_GB/cori/high/en_GB-cori-high.onnx
                  </code>
                  <code className="block bg-black/30 rounded px-3 py-2 text-primary-400 font-mono text-xs break-all">
                    curl -L -o voices/en_GB-cori-high.onnx.json https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_GB/cori/high/en_GB-cori-high.onnx.json
                  </code>
                </div>
                <div className="space-y-2 mt-4">
                  <p className="text-gray-400 text-xs">Ryan (American English):</p>
                  <code className="block bg-black/30 rounded px-3 py-2 text-primary-400 font-mono text-xs break-all">
                    curl -L -o voices/en_US-ryan-high.onnx https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/ryan/high/en_US-ryan-high.onnx
                  </code>
                  <code className="block bg-black/30 rounded px-3 py-2 text-primary-400 font-mono text-xs break-all">
                    curl -L -o voices/en_US-ryan-high.onnx.json https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/ryan/high/en_US-ryan-high.onnx.json
                  </code>
                </div>
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-[#0f3460]">
            <p className="text-gray-400 text-sm">
              After completing the setup, restart the application.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
