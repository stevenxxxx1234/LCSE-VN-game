#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
PORT=5173
URL="http://localhost:${PORT}/"
if ! command -v node >/dev/null 2>&1; then echo "Node.js 18+ is required."; exit 1; fi
if [ ! -d node_modules/vite ]; then npm install; fi
node -e "const net=require('net');const s=net.createServer();s.once('error',()=>process.exit(1));s.listen(${PORT},()=>s.close(()=>process.exit(0)))" || { echo "Port ${PORT} is occupied; refusing to open another version or switch ports. Stop the running VN Simulator server and retry."; exit 1; }
echo "Starting VN Simulator V20.52.0 at ${URL} (original save-preserving origin)"
npm run dev -- --host --port "${PORT}" --strictPort
