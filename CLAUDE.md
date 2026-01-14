# CLAUDE.md - AI Assistant Context for Say It

This file provides context for AI assistants (like Claude Code) working on this project.

## Project Overview

Say It is a desktop text-to-speech application that uses Piper TTS to convert text to speech locally. It's built for macOS and designed to help users listen to long text passages (particularly responses from AI assistants).

## Tech Stack

| Technology       | Purpose          | Why Chosen                                                                                   |
| ---------------- | ---------------- | -------------------------------------------------------------------------------------------- |
| **Electron**     | Desktop wrapper  | Provides native app experience, window management, and system-level access for running Piper |
| **React 19**     | UI framework     | Modern, component-based UI with hooks                                                        |
| **TypeScript**   | Type safety      | Catches errors at compile time, better IDE support                                           |
| **Vite**         | Build tool       | Fast HMR in development, optimised production builds                                         |
| **Tailwind CSS** | Styling          | Utility-first approach, quick UI development                                                 |
| **Zod**          | Validation       | Runtime type validation for IPC messages                                                     |
| **Piper TTS**    | Speech synthesis | High-quality, fast, local TTS with no cloud dependency                                       |

## Architecture

```
say-it/
├── electron/              # Electron main process
│   ├── main.ts           # Main process entry, IPC handlers, Piper integration
│   └── preload.ts        # Context bridge for secure renderer communication
├── src/                   # React application (renderer process)
│   ├── components/       # UI components
│   │   ├── TextArea.tsx
│   │   ├── VoiceSelector.tsx
│   │   ├── SpeedControl.tsx
│   │   ├── ControlButtons.tsx
│   │   ├── StatusBar.tsx
│   │   └── SetupCheck.tsx
│   ├── types/            # TypeScript types and Zod schemas
│   │   └── index.ts
│   ├── App.tsx           # Main application component
│   ├── main.tsx          # React entry point
│   └── index.css         # Global styles with Tailwind
├── voices/               # Piper voice models (.onnx files)
├── assets/               # Static assets (icons)
└── project-documentation/ # TODO list and handover docs
```

## Key Design Decisions

### 1. Electron Architecture

- **Main process** (`electron/main.ts`): Handles Piper TTS execution, audio playback, and file operations
- **Preload script** (`electron/preload.ts`): Secure bridge between main and renderer using `contextBridge`
- **Renderer** (`src/`): React UI, completely isolated from Node.js for security

### 2. Piper Integration

- Piper is executed as a child process via `spawn()`
- Text is piped to Piper's stdin, audio is written to temp files
- Audio playback uses macOS `afplay` command
- Temp files are cleaned up after playback

### 3. Text Chunking

Long text is split into chunks (~500 characters) at sentence boundaries. This:

- Prevents memory issues with very long text
- Allows for progress indication
- Enables pause/resume functionality

### 4. IPC Communication

```
Renderer → Main:
  - speak(text, voiceId, speed)
  - stop()
  - pause()
  - resume()
  - checkPiperInstalled()
  - getVoices()

Main → Renderer:
  - speech-progress(chunkIndex, totalChunks)
  - speech-complete
  - speech-error(message)
  - speech-paused
  - speech-resumed
```

## How to Add a New Voice

1. Download the `.onnx` and `.onnx.json` files from [Piper Voices](https://huggingface.co/rhasspy/piper-voices)
2. Place both files in the `voices/` directory
3. The voice will be automatically detected on next app launch

Voice naming convention: `{locale}-{name}-{quality}.onnx`
Example: `en_GB-cori-high.onnx`

## Piper TTS Setup

Piper TTS is installed via a Python virtual environment (not Homebrew - there is no Homebrew formula for Piper).

### Why a Virtual Environment?

- Piper requires `onnxruntime` which only has wheels for Python 3.10-3.12
- macOS system Python is often too new (3.13+)
- The venv is stored in `.venv/` at the project root
- The app looks for the piper binary at `.venv/bin/piper`

### Setup Commands

```bash
# Install Python 3.12 via Homebrew
brew install python@3.12

# Create virtual environment
/usr/local/opt/python@3.12/bin/python3.12 -m venv .venv

# Install piper-tts
source .venv/bin/activate
pip install piper-tts

# Verify installation
.venv/bin/piper --help
```

### How Piper is Invoked

In `electron/main.ts`, the `getPiperPath()` function returns:
- Development: `path.join(__dirname, '..', '.venv', 'bin', 'piper')`
- Production: `path.join(process.resourcesPath, '.venv', 'bin', 'piper')`

## Common Development Tasks

### Run in Development

```bash
npm run dev
```

### Build for Production

```bash
npm run build
```

### Package as App

```bash
npm run package:mac
```

### Clean Build Artefacts

```bash
npm run clean
```

### Download Voice Models

```bash
npm run download:voices
```

## Code Conventions

- **Indentation**: 2 spaces
- **Spelling**: British English (colour, behaviour, etc.)
- **Components**: Functional components with hooks
- **Types**: Explicit typing, use Zod for runtime validation
- **File naming**: PascalCase for components, camelCase for utilities

## Known Limitations

1. **macOS only**: Uses `afplay` for audio playback, would need `aplay` or similar for Linux
2. **No text highlighting**: Current speech position isn't visually highlighted in the textarea
3. **Pause uses SIGSTOP**: Not all audio players handle this gracefully
4. **Large voice models**: ~115MB each, not included in git

## Potential Improvements

1. **Visual text highlighting**: Show which sentence is currently being spoken
2. **Multiple queued texts**: Queue up multiple texts to speak sequentially
3. **Export to audio**: Save speech as MP3/WAV file
4. **Voice preview**: Short sample when selecting voice
5. **Linux/Windows support**: Cross-platform audio playback
6. **Custom text chunking**: Let user choose chunk size
7. **SSML support**: For more control over speech patterns
8. **Phoneme dictionary**: Custom pronunciations for technical terms

## Debugging Tips

### Electron DevTools

In development, DevTools open automatically. In production, press ⌘+⌥+I.

### Check Piper Output

Piper errors go to stderr. Add logging in `electron/main.ts`:

```typescript
piperProcess.stderr?.on("data", (data) => {
  console.error("Piper stderr:", data.toString());
});
```

### IPC Debugging

Add logging to preload.ts callbacks to trace IPC issues.

### Temp File Issues

Temp audio files are created in `os.tmpdir()` (usually `/var/folders/...` on macOS). Check this directory if audio isn't playing.

## Dependencies Overview

### Production

- `react`, `react-dom`: UI framework

### Development

- `typescript`: Type checking
- `vite`, `@vitejs/plugin-react`: Build tooling
- `electron`, `electron-builder`: Desktop app
- `tailwindcss`, `postcss`, `autoprefixer`: Styling
- `zod`: Runtime validation
- `concurrently`, `wait-on`: Dev server orchestration
