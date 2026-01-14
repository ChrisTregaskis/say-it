# Piper TTS Installation Debug Summary

**Date:** 2026-01-14
**Status:** FULLY RESOLVED

## The Problem

The Say-It app was fully built but would not run because Piper TTS could not be installed on macOS.

## Failed Attempts (from previous session)

### 1. Homebrew Installation

```bash
brew install piper-tts
```

**Result:** Failed - "No available formula with the name piper-tts"

Piper TTS is **not available in Homebrew**. The original assumption that it could be installed via Homebrew was incorrect.

### 2. Pre-built Binary Download

Downloaded macOS x64 binary from GitHub releases and extracted to `bin/piper/`.

**Result:** Failed with missing dynamic libraries:

```
dyld: Library not loaded: @rpath/libespeak-ng.1.dylib
dyld: Library not loaded: @rpath/libpiper_phonemize.1.dylib
```

The pre-built binary release is incomplete - missing required `.dylib` files that weren't bundled with the release.

### 3. pip Install

```bash
pip3 install piper-tts
```

**Result:** Failed - "externally-managed-environment" error

macOS protects its system Python from direct pip modifications. This is the expected behaviour on modern macOS.

### 4. pipx Install

```bash
brew install pipx
pipx install piper-tts
```

**Result:** Failed with dependency resolution errors:

```
piper-tts 1.3.0 depends on onnxruntime<2 and >=1
```

The issue: pipx was using the system Python 3.14.2, but `onnxruntime` doesn't have wheels for Python 3.13+.

## Root Cause Analysis

The core issue was a **Python version incompatibility**:

1. macOS had Python 3.14.2 as the system Python
2. `onnxruntime` (a Piper dependency) only provides pre-built wheels for Python 3.10-3.12
3. Without `onnxruntime`, Piper cannot be installed via pip

## The Solution

Install Python 3.12 via Homebrew and create a dedicated virtual environment:

```bash
# Install Python 3.12
brew install python@3.12

# Create virtual environment
/usr/local/opt/python@3.12/bin/python3.12 -m venv .venv

# Install piper-tts
source .venv/bin/activate
pip install piper-tts
```

This works because:

- Python 3.12 has `onnxruntime` wheels available
- A venv isolates dependencies from the system
- The piper binary is accessible at `.venv/bin/piper`

## Code Changes

### electron/main.ts

1. Added `getPiperPath()` function to return the venv piper path:

```typescript
function getPiperPath(): string {
  if (isDev) {
    return path.join(__dirname, "..", ".venv", "bin", "piper");
  }
  return path.join(process.resourcesPath, ".venv", "bin", "piper");
}
```

2. Updated `checkPiperInstalled()` to use filesystem check instead of `which`:

```typescript
function checkPiperInstalled(): boolean {
  const piperPath = getPiperPath();
  return fs.existsSync(piperPath);
}
```

3. Updated `speakChunk()` to use the full piper path:

```typescript
const piperPath = getPiperPath()
piperProcess = spawn(piperPath, [...])
```

4. Removed unused `execSync` import

### Second Bug: Path Resolution

The initial fix still didn't work because the path resolution was wrong.

**Problem:** `__dirname` in compiled Electron code points to `electron/dist/`, not the project root.

```typescript
// WRONG - only goes up one level to electron/
path.join(__dirname, '..', '.venv', 'bin', 'piper')

// CORRECT - goes up two levels to project root
path.join(__dirname, '..', '..', '.venv', 'bin', 'piper')
```

**Fixed both functions:**
- `getVoicesPath()` - changed `'..'` to `'..', '..'`
- `getPiperPath()` - changed `'..'` to `'..', '..'`

## Verification

Tested the complete TTS pipeline:

```bash
# Generate audio
echo "Hello" | .venv/bin/piper --model voices/en_GB-cori-high.onnx --output_file /tmp/test.wav

# Play audio
afplay /tmp/test.wav
```

Both steps succeeded - audio was generated and played correctly.

## Lessons Learned

1. **Don't assume Homebrew has everything** - Always verify package availability before documenting installation steps
2. **Check Python version requirements** - Many ML/AI packages have strict Python version requirements due to their native dependencies
3. **Pre-built binaries can be incomplete** - GitHub releases may not include all required dynamic libraries
4. **Virtual environments solve version conflicts** - Using a venv with a specific Python version is often the most reliable solution

## Files Updated

- `electron/main.ts` - Piper path logic
- `README.md` - Correct installation instructions
- `CLAUDE.md` - Added Piper TTS setup section
- `project-documentation/DEBUG-SUMMARY.md` - This file
