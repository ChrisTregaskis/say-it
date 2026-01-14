# Say It

A local text-to-speech desktop application powered by [Piper TTS](https://github.com/rhasspy/piper). Perfect for listening to long text responses from Claude Code or any other text you want to hear read aloud.

## Features

- Large textarea for pasting text of any length
- Two high-quality voices: Cori (British English) and Ryan (American English)
- Adjustable speech speed (0.5x to 2x)
- Play, Pause, Resume, and Stop controls
- Automatic text chunking for long passages
- Keyboard shortcuts (⌘+Enter to speak, ⌘+. to stop)
- Remembers your voice and speed preferences
- Fully local - no cloud services, no API keys

## Requirements

- macOS (uses `afplay` for audio playback)
- [Homebrew](https://brew.sh/)
- Node.js 18+

## Quick Start

```bash
# Clone the repository
git clone https://github.com/yourusername/say-it.git
cd say-it

# Run the setup script (installs everything)
./setup.sh

# Start the app
npm run dev
```

The setup script will:
1. Install Python 3.12 via Homebrew (required for Piper)
2. Create a Python virtual environment with piper-tts
3. Install Node.js dependencies
4. Download voice models (~230MB)

## Manual Installation

If you prefer to install manually or the setup script fails:

### 1. Install Python 3.12

```bash
brew install python@3.12
```

### 2. Set up Piper TTS

```bash
/usr/local/opt/python@3.12/bin/python3.12 -m venv .venv
source .venv/bin/activate
pip install piper-tts
```

### 3. Install Node.js dependencies

```bash
npm install
```

### 4. Download voice models

```bash
npm run download:voices
```

### 5. Run the app

```bash
npm run dev
```

## Usage

1. **Paste your text** into the textarea
2. **Select a voice** (Cori or Ryan)
3. **Adjust speed** if desired (0.5x to 2x)
4. **Click "Speak"** or press ⌘+Enter
5. Use **Pause/Resume/Stop** to control playback

## Keyboard Shortcuts

| Shortcut  | Action         |
| --------- | -------------- |
| ⌘ + Enter | Start speaking |
| ⌘ + .     | Stop speaking  |

## Adding More Voices

1. Download `.onnx` and `.onnx.json` files from [Piper Voices](https://huggingface.co/rhasspy/piper-voices)
2. Place both files in the `voices/` directory
3. Restart the app - new voices appear automatically

## Troubleshooting

### "Piper TTS not installed"

Re-run the setup script or manually recreate the venv:

```bash
/usr/local/opt/python@3.12/bin/python3.12 -m venv .venv
source .venv/bin/activate
pip install piper-tts
```

### "No voice models found"

```bash
npm run download:voices
```

### Audio not playing

Test the TTS pipeline directly:

```bash
echo "Hello" | .venv/bin/piper --model voices/en_GB-cori-high.onnx --output_file test.wav
afplay test.wav
rm test.wav
```

## Building for Distribution

```bash
# Build production assets
npm run build

# Package as macOS app
npm run package:mac
```

## Tech Stack

- **Electron** - Desktop wrapper
- **React 19** - UI framework
- **TypeScript** - Type safety
- **Vite** - Build tool
- **Tailwind CSS** - Styling
- **Piper TTS** - Local speech synthesis

## Licence

MIT
