#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/.."

echo "=== Veyra Installer ==="

if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: Node.js is not installed. Install Node.js >= 18.18 from https://nodejs.org and re-run this script."
  exit 1
fi

NODE_VERSION=$(node -v | sed 's/^v//')
NODE_MAJOR=$(echo "$NODE_VERSION" | cut -d. -f1)
NODE_MINOR=$(echo "$NODE_VERSION" | cut -d. -f2)
if [ "$NODE_MAJOR" -lt 18 ] || { [ "$NODE_MAJOR" -eq 18 ] && [ "$NODE_MINOR" -lt 18 ]; }; then
  echo "ERROR: Node.js $NODE_VERSION found, but Veyra requires >= 18.18. Please upgrade Node.js."
  exit 1
fi
echo "Node.js $NODE_VERSION detected."

if ! command -v npm >/dev/null 2>&1; then
  echo "ERROR: npm is not installed (it should ship with Node.js)."
  exit 1
fi
echo "npm $(npm -v) detected."

echo "Installing dependencies (this may take a few minutes)..."
npm install

echo "Creating required directories..."
mkdir -p projects reports logs data

if [ ! -f config/local.json ]; then
  echo "Creating local configuration (config/local.json)..."
  cp config/default.json config/local.json
fi

echo ""
echo "=== Veyra installed successfully ==="
echo "Run 'run/run.sh' to start Veyra."
echo "To change ports without editing config/local.json, copy .env.example to .env and edit it."
