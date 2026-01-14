import { app, BrowserWindow, ipcMain, globalShortcut } from 'electron'
import { spawn, ChildProcess } from 'child_process'
import * as path from 'path'
import * as fs from 'fs'
import * as os from 'os'

let mainWindow: BrowserWindow | null = null
let piperProcess: ChildProcess | null = null
let audioProcess: ChildProcess | null = null
let isPaused = false
let currentChunks: string[] = []
let currentChunkIndex = 0
let currentVoiceId = ''
let currentSpeed = 1.0
let tempFiles: string[] = []

const isDev = process.env.NODE_ENV === 'development'

function getVoicesPath(): string {
  if (isDev) {
    // __dirname is electron/dist/, so go up two levels to reach project root
    return path.join(__dirname, '..', '..', 'voices')
  }
  return path.join(process.resourcesPath, 'voices')
}

function getPiperPath(): string {
  if (isDev) {
    // __dirname is electron/dist/, so go up two levels to reach project root
    return path.join(__dirname, '..', '..', '.venv', 'bin', 'piper')
  }
  return path.join(process.resourcesPath, '.venv', 'bin', 'piper')
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 800,
    height: 700,
    minWidth: 600,
    minHeight: 500,
    title: 'Say It',
    backgroundColor: '#1a1a2e',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  // Register global shortcuts
  globalShortcut.register('CommandOrControl+Enter', () => {
    mainWindow?.webContents.send('shortcut-speak')
  })

  globalShortcut.register('CommandOrControl+.', () => {
    stopSpeaking()
  })
}

app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  globalShortcut.unregisterAll()
  cleanupTempFiles()
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
  cleanupTempFiles()
})

function cleanupTempFiles(): void {
  for (const file of tempFiles) {
    try {
      if (fs.existsSync(file)) {
        fs.unlinkSync(file)
      }
    } catch {
      // Ignore cleanup errors
    }
  }
  tempFiles = []
}

function checkPiperInstalled(): boolean {
  const piperPath = getPiperPath()
  return fs.existsSync(piperPath)
}

function getVoices(): { id: string; name: string; locale: string; modelPath: string; configPath: string }[] {
  const voicesPath = getVoicesPath()
  const voices: { id: string; name: string; locale: string; modelPath: string; configPath: string }[] = []

  if (!fs.existsSync(voicesPath)) {
    return voices
  }

  const files = fs.readdirSync(voicesPath)
  const onnxFiles = files.filter(f => f.endsWith('.onnx'))

  for (const onnxFile of onnxFiles) {
    const baseName = onnxFile.replace('.onnx', '')
    const configFile = `${baseName}.onnx.json`

    if (files.includes(configFile)) {
      // Parse voice name from filename (e.g., en_GB-cori-high -> Cori)
      const parts = baseName.split('-')
      const name = parts.length > 1 ? parts[1].charAt(0).toUpperCase() + parts[1].slice(1) : baseName
      const locale = parts[0].replace('_', ' ').toUpperCase()

      voices.push({
        id: baseName,
        name: `${name} (${locale})`,
        locale: parts[0],
        modelPath: path.join(voicesPath, onnxFile),
        configPath: path.join(voicesPath, configFile),
      })
    }
  }

  return voices
}

function chunkText(text: string): string[] {
  // Split by sentences, keeping punctuation
  const sentences = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [text]

  const chunks: string[] = []
  let currentChunk = ''

  for (const sentence of sentences) {
    const trimmedSentence = sentence.trim()
    if (!trimmedSentence) continue

    // If adding this sentence would make chunk too long, save current and start new
    if (currentChunk.length + trimmedSentence.length > 500 && currentChunk.length > 0) {
      chunks.push(currentChunk.trim())
      currentChunk = trimmedSentence
    } else {
      currentChunk += (currentChunk ? ' ' : '') + trimmedSentence
    }
  }

  if (currentChunk.trim()) {
    chunks.push(currentChunk.trim())
  }

  return chunks.length > 0 ? chunks : [text]
}

async function speakChunk(text: string, voiceId: string, speed: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const voices = getVoices()
    const voice = voices.find(v => v.id === voiceId)

    if (!voice) {
      reject(new Error(`Voice not found: ${voiceId}`))
      return
    }

    const tempFile = path.join(os.tmpdir(), `say-it-${Date.now()}.wav`)
    tempFiles.push(tempFile)

    // Calculate length_scale (inverse of speed - lower value = faster)
    const lengthScale = 1 / speed

    const piperPath = getPiperPath()
    piperProcess = spawn(piperPath, [
      '--model', voice.modelPath,
      '--config', voice.configPath,
      '--output_file', tempFile,
      '--length_scale', lengthScale.toString(),
    ])

    piperProcess.stdin?.write(text)
    piperProcess.stdin?.end()

    let errorOutput = ''
    piperProcess.stderr?.on('data', (data) => {
      errorOutput += data.toString()
    })

    piperProcess.on('close', (code) => {
      piperProcess = null

      if (code !== 0) {
        reject(new Error(`Piper exited with code ${code}: ${errorOutput}`))
        return
      }

      if (!fs.existsSync(tempFile)) {
        reject(new Error('Audio file was not created'))
        return
      }

      // Play the audio file using afplay (macOS)
      audioProcess = spawn('afplay', [tempFile])

      audioProcess.on('close', (audioCode) => {
        audioProcess = null

        // Clean up temp file
        try {
          if (fs.existsSync(tempFile)) {
            fs.unlinkSync(tempFile)
          }
          tempFiles = tempFiles.filter(f => f !== tempFile)
        } catch {
          // Ignore cleanup errors
        }

        if (audioCode === 0 || audioCode === null) {
          resolve()
        } else {
          reject(new Error(`Audio playback failed with code ${audioCode}`))
        }
      })

      audioProcess.on('error', (err) => {
        audioProcess = null
        reject(err)
      })
    })

    piperProcess.on('error', (err) => {
      piperProcess = null
      reject(err)
    })
  })
}

async function processQueue(): Promise<void> {
  while (currentChunkIndex < currentChunks.length) {
    if (isPaused) {
      return
    }

    mainWindow?.webContents.send('speech-progress', {
      chunkIndex: currentChunkIndex,
      totalChunks: currentChunks.length,
    })

    try {
      await speakChunk(currentChunks[currentChunkIndex], currentVoiceId, currentSpeed)
      currentChunkIndex++
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      mainWindow?.webContents.send('speech-error', errorMessage)
      stopSpeaking()
      return
    }
  }

  // All chunks completed
  mainWindow?.webContents.send('speech-complete')
  currentChunks = []
  currentChunkIndex = 0
}

function stopSpeaking(): void {
  isPaused = false
  currentChunks = []
  currentChunkIndex = 0

  if (piperProcess) {
    piperProcess.kill()
    piperProcess = null
  }

  if (audioProcess) {
    audioProcess.kill()
    audioProcess = null
  }

  cleanupTempFiles()
  mainWindow?.webContents.send('speech-complete')
}

function pauseSpeaking(): void {
  if (audioProcess) {
    audioProcess.kill('SIGSTOP')
    isPaused = true
    mainWindow?.webContents.send('speech-paused')
  }
}

function resumeSpeaking(): void {
  if (isPaused) {
    if (audioProcess) {
      audioProcess.kill('SIGCONT')
    }
    isPaused = false
    mainWindow?.webContents.send('speech-resumed')

    // If audio process was killed, continue with next chunk
    if (!audioProcess) {
      processQueue()
    }
  }
}

// IPC Handlers
ipcMain.handle('check-piper-installed', () => {
  return checkPiperInstalled()
})

ipcMain.handle('get-voices', () => {
  return getVoices()
})

ipcMain.handle('speak', async (_event, request: { text: string; voiceId: string; speed: number }) => {
  stopSpeaking() // Stop any current speech

  currentChunks = chunkText(request.text)
  currentChunkIndex = 0
  currentVoiceId = request.voiceId
  currentSpeed = request.speed
  isPaused = false

  processQueue()
})

ipcMain.handle('stop', () => {
  stopSpeaking()
})

ipcMain.handle('pause', () => {
  pauseSpeaking()
})

ipcMain.handle('resume', () => {
  resumeSpeaking()
})
