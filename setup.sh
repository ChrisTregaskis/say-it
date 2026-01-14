#!/bin/bash

# Say It - Setup Script
# This script installs all dependencies needed to run Say It

set -e  # Exit on any error

echo "==================================="
echo "  Say It - Setup Script"
echo "==================================="
echo ""

# Check for Homebrew
if ! command -v brew &> /dev/null; then
    echo "Homebrew not found. Installing..."
    /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
else
    echo "✓ Homebrew found"
fi

# Install Python 3.12 if not present
if ! brew list python@3.12 &> /dev/null; then
    echo "Installing Python 3.12..."
    brew install python@3.12
else
    echo "✓ Python 3.12 found"
fi

# Create virtual environment if it doesn't exist
if [ ! -d ".venv" ]; then
    echo "Creating Python virtual environment..."
    /usr/local/opt/python@3.12/bin/python3.12 -m venv .venv
else
    echo "✓ Virtual environment exists"
fi

# Install piper-tts
echo "Installing piper-tts..."
source .venv/bin/activate
pip install --quiet piper-tts

# Verify piper installation
if [ -f ".venv/bin/piper" ]; then
    echo "✓ Piper TTS installed"
else
    echo "✗ Piper TTS installation failed"
    exit 1
fi

# Install Node.js dependencies
if [ ! -d "node_modules" ]; then
    echo "Installing Node.js dependencies..."
    npm install
else
    echo "✓ Node modules exist"
fi

# Download voice models if not present
if [ ! -f "voices/en_GB-cori-high.onnx" ]; then
    echo "Downloading voice models (~230MB)..."
    npm run download:voices
else
    echo "✓ Voice models found"
fi

echo ""
echo "==================================="
echo "  Setup complete!"
echo "==================================="
echo ""
echo "Run the app with:"
echo "  npm run dev"
echo ""
