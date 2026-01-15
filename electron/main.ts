import { app, BrowserWindow, ipcMain, globalShortcut, screen } from 'electron'
import { spawn, ChildProcess } from 'child_process'
import * as path from 'path'
import * as fs from 'fs'
import * as os from 'os'

let mainWindow: BrowserWindow | null = null
let piperProcess: ChildProcess | null = null
let audioProcess: ChildProcess | null = null
let isPaused = false
let isGenerating = false
let isStopped = false
let currentChunks: string[] = []
let currentChunkIndex = 0
let currentVoiceId = ''
let currentSpeed = 1.0
let tempFiles: string[] = []
let generatedAudioFiles: string[] = []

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
  const { workAreaSize } = screen.getPrimaryDisplay()

  mainWindow = new BrowserWindow({
    width: 800,
    height: workAreaSize.height,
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
  // Clean up any orphaned temp files from previous sessions
  cleanupOrphanedTempFiles()

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

/**
 * Clean up any orphaned say-it temp files from previous sessions.
 * This handles cases where the app crashed without proper cleanup.
 */
function cleanupOrphanedTempFiles(): void {
  try {
    const tmpDir = os.tmpdir()
    const files = fs.readdirSync(tmpDir)
    for (const file of files) {
      if (file.startsWith('say-it-') && file.endsWith('.wav')) {
        try {
          fs.unlinkSync(path.join(tmpDir, file))
        } catch {
          // Ignore individual file cleanup errors
        }
      }
    }
  } catch {
    // Ignore directory read errors
  }
}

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
  // Clean all tracked temp files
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

  // Also clean any generated audio files not yet in tempFiles
  for (const file of generatedAudioFiles) {
    try {
      if (fs.existsSync(file)) {
        fs.unlinkSync(file)
      }
    } catch {
      // Ignore cleanup errors
    }
  }
  generatedAudioFiles = []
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

/**
 * Check if a line is part of a pipe-based markdown table.
 */
function isPipeTableLine(line: string): boolean {
  const trimmed = line.trim()
  // Table rows: | content | content |
  // Separator rows: |---|---| or | --- | --- |
  return trimmed.startsWith('|') && trimmed.endsWith('|')
}

/**
 * Check if a line is part of an ASCII box table.
 */
function isAsciiBoxTableLine(line: string): boolean {
  // Box drawing characters: ┌ ┐ └ ┘ ├ ┤ ┬ ┴ ┼ │ ─
  return /[┌┐└┘├┤┬┴┼│─]/.test(line)
}

/**
 * Check if a line is part of a file tree structure.
 */
function isFileTreeLine(line: string): boolean {
  // Tree characters: ├── └── │
  return /[├└│]/.test(line) && /[─\s]/.test(line)
}

/**
 * Extract a title from a heading line.
 */
function extractTitle(line: string): string | null {
  const trimmed = line.trim()

  // Markdown heading: ### Title or ## Title (handle optional leading whitespace)
  const headingMatch = trimmed.match(/^#{1,6}\s+(.+)$/)
  if (headingMatch) return headingMatch[1].trim()

  // Bold text as title: **Title**
  const boldMatch = trimmed.match(/^\*\*(.+?)\*\*\s*$/)
  if (boldMatch) return boldMatch[1].trim()

  // Plain text title (non-empty line that's not a list item or other markdown)
  if (trimmed && !trimmed.startsWith('-') && !trimmed.startsWith('*') &&
      !trimmed.startsWith('|') && !trimmed.startsWith('#') &&
      !trimmed.match(/^\d+\./) && trimmed.length < 100) {
    return trimmed
  }

  return null
}

/**
 * Replace tables and file structures with pause instructions.
 */
function replaceTablesAndFileStructures(text: string): string {
  const lines = text.split('\n')
  const result: string[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    // Check for pipe table
    if (isPipeTableLine(line)) {
      // Find the title from preceding lines
      let title = 'the following'
      for (let j = result.length - 1; j >= Math.max(0, result.length - 3); j--) {
        const extracted = extractTitle(result[j])
        if (extracted) {
          title = extracted
          result.splice(j, result.length - j) // Remove title line and any blank lines after
          break
        }
        if (result[j].trim() !== '') break // Stop at non-blank, non-title line
      }

      // Skip all table lines
      while (i < lines.length && (isPipeTableLine(lines[i]) || lines[i].trim() === '')) {
        i++
      }

      result.push(`Pause here to review the ${title} table.`)
      result.push('')
      continue
    }

    // Check for ASCII box table
    if (isAsciiBoxTableLine(line)) {
      let title = 'the following'
      for (let j = result.length - 1; j >= Math.max(0, result.length - 3); j--) {
        const extracted = extractTitle(result[j])
        if (extracted) {
          title = extracted
          result.splice(j, result.length - j)
          break
        }
        if (result[j].trim() !== '') break
      }

      while (i < lines.length && (isAsciiBoxTableLine(lines[i]) || lines[i].trim() === '')) {
        i++
      }

      result.push(`Pause here to review the ${title} table.`)
      result.push('')
      continue
    }

    // Check for file tree structure
    if (isFileTreeLine(line)) {
      let title = 'the following'
      for (let j = result.length - 1; j >= Math.max(0, result.length - 3); j--) {
        const extracted = extractTitle(result[j])
        if (extracted) {
          title = extracted
          result.splice(j, result.length - j)
          break
        }
        if (result[j].trim() !== '') break
      }

      while (i < lines.length && (isFileTreeLine(lines[i]) || lines[i].trim() === '')) {
        i++
      }

      result.push(`Pause here to review the ${title} file structure.`)
      result.push('')
      continue
    }

    result.push(line)
    i++
  }

  return result.join('\n')
}

/**
 * Preprocess markdown text to make it suitable for text-to-speech.
 * Strips markdown syntax while preserving the readable content.
 * Tables and file structures are replaced with pause instructions.
 */
function preprocessMarkdown(text: string): string {
  let result = text

  // Remove code blocks first (``` ... ```) - replace with "code block" or skip entirely
  result = result.replace(/```[\s\S]*?```/g, '')

  // Handle tables and file structures BEFORE other processing
  result = replaceTablesAndFileStructures(result)

  // Remove inline code backticks but keep the content
  result = result.replace(/`([^`]+)`/g, '$1')

  // Simplify file paths to just the filename
  // Matches paths like: shared/templates/file.html, ./src/index.ts, /absolute/path/file.js
  // Keeps just the filename with extension: file.html, index.ts, file.js
  result = result.replace(
    /(?:\.?\/)?(?:[\w.-]+\/)+([a-zA-Z0-9_.-]+\.[a-zA-Z0-9]+)/g,
    '$1'
  )

  // Simplify folder paths to just the folder name
  // Matches paths like: project-docs/plans/screenshots/ or ./src/components/
  // Keeps just the folder name: screenshots, components
  result = result.replace(
    /(?:\.?\/)?(?:[\w.-]+\/)+([a-zA-Z0-9_.-]+)\//g,
    '$1'
  )

  // Convert links [text](url) to just text
  result = result.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')

  // Convert reference-style links [text][ref] to just text
  result = result.replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')

  // Remove link reference definitions [ref]: url
  result = result.replace(/^\s*\[[^\]]+\]:\s*\S+.*$/gm, '')

  // Convert images ![alt](url) to "image: alt" or skip
  result = result.replace(/!\[([^\]]*)\]\([^)]+\)/g, (_, alt) => alt ? `image: ${alt}` : '')

  // Remove HTML tags
  result = result.replace(/<[^>]+>/g, '')

  // Handle headers - remove # symbols and add pause after for natural speech break
  result = result.replace(/^#{1,6}\s+(.+)$/gm, '$1. ...')

  // Handle bold text used as titles/headers - add pause after
  // Bold: **text** or __text__
  result = result.replace(/\*\*([^*]+)\*\*/g, '$1. ...')
  result = result.replace(/__([^_]+)__/g, '$1. ...')

  // Italic: *text* or _text_ (be careful not to match mid-word underscores)
  result = result.replace(/\*([^*]+)\*/g, '$1')
  result = result.replace(/(?<![a-zA-Z])_([^_]+)_(?![a-zA-Z])/g, '$1')

  // Handle strikethrough ~~text~~
  result = result.replace(/~~([^~]+)~~/g, '$1')

  // Handle blockquotes - remove > at start of lines
  result = result.replace(/^>\s*/gm, '')

  // Handle horizontal rules (---, ***, ___) - replace with blank line for natural pause
  result = result.replace(/^[-*_]{3,}\s*$/gm, '')

  // Handle unordered list markers (-, *, +) - keep content, add slight pause
  result = result.replace(/^[\s]*[-*+]\s+/gm, '')

  // Handle ordered list markers (1., 2., etc.) - keep number with pause
  // e.g., "1. Visual fixes" becomes "1. ... Visual fixes"
  result = result.replace(/^[\s]*(\d+)\.\s+/gm, '$1. ... ')

  // Handle task list markers [ ] or [x]
  result = result.replace(/\[[ x]\]\s*/gi, '')

  // Add a pause after colons (but not in URLs like https:// or time like 10:30)
  // This helps with list-like content "Key Point: some explanation"
  result = result.replace(/:\s*(?!\/\/|\d)/g, '. ')

  // Add pause for dash separators (alphanumeric followed by " - ")
  // e.g., "filename - description" becomes "filename. ... description"
  result = result.replace(/([a-zA-Z0-9])\s+-\s+/g, '$1. ... ')

  // Clean up extra whitespace
  // Replace 3+ newlines with double newline
  result = result.replace(/\n{3,}/g, '\n\n')

  // Replace multiple spaces with single space
  result = result.replace(/ {2,}/g, ' ')

  // Trim lines
  result = result.split('\n').map(line => line.trim()).join('\n')

  // Add spoken pause for paragraph breaks (double newlines)
  // This creates a natural pause between paragraphs in speech
  result = result.replace(/\n\n+/g, '. ... ')

  // Clean up any double periods that might have been created
  result = result.replace(/\.+\s*\.\.\./g, '. ...')

  // Final trim
  result = result.trim()

  return result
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

/**
 * Generate audio file from text using Piper TTS.
 * Returns the path to the generated WAV file.
 */
async function generateAudio(text: string, voiceId: string, speed: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const voices = getVoices()
    const voice = voices.find(v => v.id === voiceId)

    if (!voice) {
      reject(new Error(`Voice not found: ${voiceId}`))
      return
    }

    const tempFile = path.join(os.tmpdir(), `say-it-${Date.now()}-${Math.random().toString(36).slice(2)}.wav`)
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

      resolve(tempFile)
    })

    piperProcess.on('error', (err) => {
      piperProcess = null
      reject(err)
    })
  })
}

/**
 * Play an audio file using afplay (macOS).
 */
async function playAudio(filePath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    audioProcess = spawn('afplay', [filePath])

    audioProcess.on('close', (audioCode) => {
      audioProcess = null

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
}

async function processQueue(): Promise<void> {
  // Phase 1: Generate all audio files first
  isGenerating = true
  isStopped = false
  generatedAudioFiles = []

  for (let i = 0; i < currentChunks.length; i++) {
    if (isStopped) {
      cleanupTempFiles()
      return
    }

    mainWindow?.webContents.send('speech-generating', {
      chunkIndex: i,
      totalChunks: currentChunks.length,
    })

    try {
      const audioFile = await generateAudio(currentChunks[i], currentVoiceId, currentSpeed)
      generatedAudioFiles.push(audioFile)
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      mainWindow?.webContents.send('speech-error', errorMessage)
      stopSpeaking()
      return
    }
  }

  isGenerating = false

  // Phase 2: Play all generated audio files
  for (let i = 0; i < generatedAudioFiles.length; i++) {
    if (isStopped) {
      cleanupTempFiles()
      return
    }

    if (isPaused) {
      currentChunkIndex = i
      return
    }

    mainWindow?.webContents.send('speech-progress', {
      chunkIndex: i,
      totalChunks: generatedAudioFiles.length,
    })

    try {
      await playAudio(generatedAudioFiles[i])

      // Clean up this audio file after playing
      try {
        if (fs.existsSync(generatedAudioFiles[i])) {
          fs.unlinkSync(generatedAudioFiles[i])
        }
        tempFiles = tempFiles.filter(f => f !== generatedAudioFiles[i])
      } catch {
        // Ignore cleanup errors
      }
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
  generatedAudioFiles = []
}

function stopSpeaking(): void {
  isStopped = true
  isPaused = false
  isGenerating = false
  currentChunks = []
  currentChunkIndex = 0
  generatedAudioFiles = []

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
  // Can't pause during generation phase, only during playback
  if (isGenerating) return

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

    // If audio process was killed, continue playing from where we left off
    if (!audioProcess && generatedAudioFiles.length > 0) {
      playRemainingAudio()
    }
  }
}

/**
 * Continue playing remaining audio files after resume.
 */
async function playRemainingAudio(): Promise<void> {
  for (let i = currentChunkIndex; i < generatedAudioFiles.length; i++) {
    if (isStopped) {
      cleanupTempFiles()
      return
    }

    if (isPaused) {
      currentChunkIndex = i
      return
    }

    mainWindow?.webContents.send('speech-progress', {
      chunkIndex: i,
      totalChunks: generatedAudioFiles.length,
    })

    try {
      await playAudio(generatedAudioFiles[i])

      // Clean up this audio file after playing
      try {
        if (fs.existsSync(generatedAudioFiles[i])) {
          fs.unlinkSync(generatedAudioFiles[i])
        }
        tempFiles = tempFiles.filter(f => f !== generatedAudioFiles[i])
      } catch {
        // Ignore cleanup errors
      }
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
  generatedAudioFiles = []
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

  // Preprocess markdown to strip syntax before chunking
  const processedText = preprocessMarkdown(request.text)
  currentChunks = chunkText(processedText)

  // Log preprocessed output for debugging
  console.log('\n=== PREPROCESSED TEXT ===')
  console.log(processedText)
  console.log('\n=== CHUNKS ===')
  currentChunks.forEach((chunk, i) => {
    console.log(`[Chunk ${i + 1}/${currentChunks.length}]: ${chunk}`)
  })
  console.log('=========================\n')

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
