import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const frontendRoot = path.resolve(__dirname, '..')
const srcDir = path.join(frontendRoot, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm')
const destDir = path.join(frontendRoot, 'public', 'mediapipe-wasm')

if (!existsSync(srcDir)) {
  console.log('[copy-mediapipe-wasm] @mediapipe/tasks-vision/wasm not found; skipping.')
  process.exit(0)
}

mkdirSync(destDir, { recursive: true })

for (const file of readdirSync(srcDir)) {
  if (!file.startsWith('vision_wasm')) continue
  copyFileSync(path.join(srcDir, file), path.join(destDir, file))
}
