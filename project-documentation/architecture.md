# Say It - Architecture Guide

This document explains how the Electron + React application is structured and how the pieces fit together.

## High-Level Overview

```
┌──────────────────────────────────────────────────────────────────┐
│                        Electron App                              │
│                                                                  │
│  ┌──────────────────┐         ┌──────────────────────────────┐   │
│  │   Main Process   │   IPC   │      Renderer Process        │   │
│  │   (Node.js)      │◄───────►│      (Chromium/React)        │   │
│  │                  │         │                              │   │
│  │  - Piper TTS     │         │  - React UI                  │   │
│  │  - File system   │         │  - User interactions         │   │
│  │  - Audio playback│         │  - State management          │   │
│  │  - OS access     │         │                              │   │
│  └──────────────────┘         └──────────────────────────────┘   │
│           │                              │                       │
│           │                              │                       │
│           ▼                              ▼                       │
│    electron/main.ts              src/ (React app)                │
│    electron/preload.ts                                           │
└──────────────────────────────────────────────────────────────────┘
```

## What is Electron?

Electron combines:

- **Chromium** (the browser engine) - renders your UI
- **Node.js** - provides system-level access (files, processes, etc.)

This lets you build desktop apps using web technologies (HTML, CSS, JavaScript/TypeScript, React).

## The Two-Process Model

Electron apps have two types of processes that communicate via IPC (Inter-Process Communication):

### 1. Main Process (`electron/main.ts`)

- **One per app** - the "backend" of your desktop app
- **Runs Node.js** - full access to file system, child processes, OS APIs
- **Creates windows** - spawns BrowserWindow instances
- **Cannot render UI directly** - sends data to renderer

In Say It, the main process handles:

```
electron/main.ts
├── Window creation (BrowserWindow)
├── Piper TTS execution (spawn child process)
├── Audio playback (afplay command)
├── Voice model discovery (file system)
├── IPC handlers (responding to renderer requests)
└── Global keyboard shortcuts
```

### 2. Renderer Process (`src/`)

- **One per window** - runs inside Chromium
- **Your React app lives here** - standard web development
- **Sandboxed** - no direct Node.js access (security)
- **Communicates via IPC** - requests things from main process

In Say It, the renderer handles:

```
src/
├── App.tsx (main component, state management)
├── components/
│   ├── TextArea.tsx (text input)
│   ├── VoiceSelector.tsx (voice dropdown)
│   ├── SpeedControl.tsx (speed slider)
│   ├── ControlButtons.tsx (play/pause/stop)
│   ├── StatusBar.tsx (progress display)
│   └── SetupCheck.tsx (shown if piper missing)
└── types/index.ts (TypeScript types)
```

## The Preload Script Bridge

```
┌─────────────┐      ┌──────────────┐      ┌─────────────┐
│   Renderer  │      │   Preload    │      │    Main     │
│   (React)   │─────►│   Script     │─────►│  Process    │
│             │      │              │      │             │
│ window.api. │      │ contextBridge│      │ ipcMain.    │
│ speak()     │      │ exposes API  │      │ handle()    │
└─────────────┘      └──────────────┘      └─────────────┘
```

### Why Preload Scripts?

For security, the renderer can't directly access Node.js. The preload script (`electron/preload.ts`) acts as a controlled bridge:

```typescript
// electron/preload.ts
contextBridge.exposeInMainWorld("api", {
  // Only these specific functions are exposed to the renderer
  speak: (request) => ipcRenderer.invoke("speak", request),
  stop: () => ipcRenderer.invoke("stop"),
  pause: () => ipcRenderer.invoke("pause"),
  resume: () => ipcRenderer.invoke("resume"),
  checkPiperInstalled: () => ipcRenderer.invoke("check-piper-installed"),
  getVoices: () => ipcRenderer.invoke("get-voices"),

  // Event listeners for main → renderer communication
  onProgress: (callback) => ipcRenderer.on("speech-progress", callback),
  onComplete: (callback) => ipcRenderer.on("speech-complete", callback),
  // ...
});
```

The React app accesses this via `window.api`:

```typescript
// In React component
await window.api.speak({ text, voiceId, speed });
```

## IPC Communication Patterns

### Request/Response (Renderer → Main)

```typescript
// Renderer (React) - sends request
const voices = await window.api.getVoices();

// Preload - bridges the call
getVoices: () => ipcRenderer.invoke("get-voices");

// Main - handles and responds
ipcMain.handle("get-voices", () => {
  return getVoices(); // Returns array of voice objects
});
```

### Events (Main → Renderer)

```typescript
// Main - sends event
mainWindow.webContents.send("speech-progress", { chunkIndex, totalChunks });

// Preload - exposes listener
onProgress: (callback) => ipcRenderer.on("speech-progress", callback);

// Renderer (React) - subscribes
useEffect(() => {
  window.api.onProgress((event, data) => {
    setProgress(data.chunkIndex / data.totalChunks);
  });
}, []);
```

## Build Process

### Development Mode (`npm run dev`)

```
┌─────────────────────────────────────────────────────────────┐
│  npm run dev                                                │
│  └── concurrently runs:                                     │
│                                                             │
│      1. Vite dev server (port 5173)                         │
│         └── Hot-reloads React changes                       │
│                                                             │
│      2. TypeScript compiler                                 │
│         └── Compiles electron/*.ts → electron/dist/*.js     │
│                                                             │
│      3. Electron                                            │
│         └── Loads http://localhost:5173 in BrowserWindow    │
└─────────────────────────────────────────────────────────────┘
```

### Production Build (`npm run build`)

```
┌──────────────────────────────────────────────────────────────┐
│  npm run build                                               │
│                                                              │
│  1. vite build                                               │
│     └── src/ → dist/                                         │
│         - Bundles React app                                  │
│         - Minifies JavaScript                                │
│         - Processes Tailwind CSS                             │
│         - Outputs: dist/index.html, dist/assets/*            │
│                                                              │
│  2. tsc -p tsconfig.electron.json                            │
│     └── electron/*.ts → electron/dist/*.js                   │
│         - Compiles TypeScript                                │
│         - Outputs: electron/dist/main.js, preload.js         │
└──────────────────────────────────────────────────────────────┘
```

## Directory Structure Explained

```
say-it/
├── electron/                 # Main process code
│   ├── main.ts              # Entry point, window creation, IPC handlers
│   ├── preload.ts           # Security bridge to renderer
│   └── dist/                # Compiled JS (gitignored)
│
├── src/                      # Renderer process (React app)
│   ├── main.tsx             # React entry point
│   ├── App.tsx              # Root component, state management
│   ├── components/          # UI components
│   ├── types/               # TypeScript types & Zod schemas
│   └── index.css            # Tailwind CSS
│
├── dist/                     # Vite build output (gitignored)
│
├── voices/                   # Piper voice models (gitignored except .gitkeep)
│
├── .venv/                    # Python venv with piper-tts (gitignored)
│
├── project-documentation/    # Docs like this file
│
├── index.html                # HTML template for Vite
├── vite.config.ts           # Vite configuration
├── tsconfig.json            # TypeScript config (renderer)
├── tsconfig.electron.json   # TypeScript config (main process)
├── tailwind.config.js       # Tailwind CSS config
└── package.json             # Dependencies & scripts
```

## Data Flow: Speaking Text

Here's what happens when you click "Speak":

```
1. User clicks Speak button
   └── ControlButtons.tsx calls onSpeak()

2. App.tsx handles the action
   └── Calls window.api.speak({ text, voiceId, speed })

3. Preload script bridges to main
   └── ipcRenderer.invoke('speak', request)

4. Main process receives request
   └── ipcMain.handle('speak', ...) in main.ts

5. Text is chunked into sentences
   └── chunkText() splits at ~500 chars

6. For each chunk:
   ├── Spawn piper process
   │   └── spawn(piperPath, ['--model', ...])
   │
   ├── Pipe text to piper's stdin
   │   └── piperProcess.stdin.write(text)
   │
   ├── Piper outputs .wav file
   │   └── Written to os.tmpdir()
   │
   ├── Play audio with afplay
   │   └── spawn('afplay', [tempFile])
   │
   ├── Send progress to renderer
   │   └── mainWindow.webContents.send('speech-progress', ...)
   │
   └── Clean up temp file

7. Renderer updates UI
   └── Progress bar, status text
```

## Key Patterns Used

### 1. Context Isolation

The renderer has no direct Node.js access. All system operations go through the preload script's explicit API.

### 2. Async IPC with Promises

Using `ipcRenderer.invoke()` and `ipcMain.handle()` provides clean async/await patterns instead of callback-based `send/on`.

### 3. Text Chunking

Long text is split into manageable chunks (~500 chars at sentence boundaries). This:

- Prevents memory issues
- Enables progress tracking
- Allows pause/resume

### 4. Temp File Workflow

Audio goes: Text → Piper → temp .wav file → afplay → delete file

This avoids streaming complexity and works reliably across different audio lengths.

## TypeScript Configuration

Two separate configs because main and renderer have different environments:

### `tsconfig.json` (Renderer/React)

- Target: ESNext (modern browsers)
- JSX: React
- Module: ESNext with bundler resolution
- DOM types included

### `tsconfig.electron.json` (Main Process)

- Target: ES2020 (Node.js)
- Module: CommonJS (Node.js native)
- Node types included
- No JSX needed

## Security Considerations

1. **Context Isolation** - Renderer can't access Node.js directly
2. **Explicit API** - Only specific functions exposed via preload
3. **No Remote Content** - App doesn't load external URLs
4. **Input Validation** - Zod schemas validate IPC messages

## Common Modifications

### Adding a new IPC call

1. Add handler in `electron/main.ts`:

   ```typescript
   ipcMain.handle("my-action", async (event, data) => {
     // Do something
     return result;
   });
   ```

2. Expose in `electron/preload.ts`:

   ```typescript
   myAction: (data) => ipcRenderer.invoke("my-action", data);
   ```

3. Add TypeScript types in `src/types/index.ts`

4. Call from React:
   ```typescript
   const result = await window.api.myAction(data);
   ```

### Adding a new component

1. Create `src/components/MyComponent.tsx`
2. Import and use in `App.tsx`
3. Style with Tailwind classes

### Adding a new voice

1. Download `.onnx` and `.onnx.json` from Piper Voices
2. Place in `voices/` directory
3. Restart app - automatically detected by `getVoices()`
