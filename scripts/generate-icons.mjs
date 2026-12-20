// Generates the Bookmark Later extension icons (PNG) with no dependencies.
// Run: node scripts/generate-icons.mjs
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const outDir = resolve(here, '../extension/icons')

const BG = [99, 102, 241] // #6366f1, same as the app accent
const FG = [255, 255, 255]
const RIBBON = [
  [0.31, 0.2],
  [0.69, 0.2],
  [0.69, 0.8],
  [0.5, 0.64],
  [0.31, 0.8],
]

function insideRoundedSquare(x, y, radius) {
  // x, y in 0..1
  if (x < 0 || x > 1 || y < 0 || y > 1) return false
  const cx = Math.min(Math.max(x, radius), 1 - radius)
  const cy = Math.min(Math.max(y, radius), 1 - radius)
  const dx = x - cx
  const dy = y - cy
  return dx * dx + dy * dy <= radius * radius
}

function insidePolygon(x, y, points) {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i]
    const [xj, yj] = points[j]
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi
    if (intersect) inside = !inside
  }
  return inside
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4)
  const samples = 4 // supersampling for smooth edges
  const radius = 0.22

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let bgCoverage = 0
      let fgCoverage = 0
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const x = (px + (sx + 0.5) / samples) / size
          const y = (py + (sy + 0.5) / samples) / size
          if (!insideRoundedSquare(x, y, radius)) continue
          bgCoverage++
          // Inset the ribbon slightly on small sizes so it stays readable.
          if (insidePolygon(x, y, RIBBON)) fgCoverage++
        }
      }
      const total = samples * samples
      const alpha = bgCoverage / total
      const i = (py * size + px) * 4
      if (alpha === 0) continue
      const fg = fgCoverage / bgCoverage
      rgba[i] = Math.round(BG[0] * (1 - fg) + FG[0] * fg)
      rgba[i + 1] = Math.round(BG[1] * (1 - fg) + FG[1] * fg)
      rgba[i + 2] = Math.round(BG[2] * (1 - fg) + FG[2] * fg)
      rgba[i + 3] = Math.round(alpha * 255)
    }
  }
  return rgba
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buffer) {
  let crc = 0xffffffff
  for (let i = 0; i < buffer.length; i++) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([length, typeBuf, data, crc])
}

function encodePng(size, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0 // filter: none
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  const idat = deflateSync(raw, { level: 9 })
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync(outDir, { recursive: true })
for (const size of [16, 48, 128]) {
  const file = resolve(outDir, `icon${size}.png`)
  writeFileSync(file, encodePng(size, renderIcon(size)))
  console.log(`wrote ${file}`)
}
