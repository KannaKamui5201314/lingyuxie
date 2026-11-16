import { mkdirSync, writeFileSync, statSync } from 'node:fs'

const SR = 22050
const OUT = 'assets/audio'

function tone(freq, dur, opts = {}) {
  const n = Math.max(1, Math.floor(SR * dur))
  const out = new Float32Array(n)
  const type = opts.type ?? 'sine'
  const vol = opts.vol ?? 0.5
  const decay = opts.decay ?? 2
  const attack = opts.attack ?? 0.008

  for (let i = 0; i < n; i++) {
    const t = i / SR
    const p = t / dur
    const env = Math.min(1, t / attack) * Math.pow(1 - p, decay)
    const f = opts.sweep ? freq + (opts.sweep - freq) * p : freq
    let s
    if (type === 'noise') {
      s = Math.sin(i * 12.9898) * 43758.5453
      s = (s - Math.floor(s)) * 2 - 1
    } else if (type === 'square') {
      s = Math.sin(2 * Math.PI * f * t) >= 0 ? 1 : -1
    } else if (type === 'tri') {
      const ph = (f * t) % 1
      s = 4 * Math.abs(ph - 0.5) - 1
    } else {
      s = Math.sin(2 * Math.PI * f * t)
    }
    out[i] = s * env * vol
  }
  return out
}

function mix(...tracks) {
  const len = Math.max(...tracks.map((t) => t.length))
  const out = new Float32Array(len)
  for (const tr of tracks) for (let i = 0; i < tr.length; i++) out[i] += tr[i]
  return out
}

function seq(...tracks) {
  const total = tracks.reduce((a, t) => a + t.length, 0)
  const out = new Float32Array(total)
  let off = 0
  for (const tr of tracks) {
    out.set(tr, off)
    off += tr.length
  }
  return out
}

function fadeTail(buf, ms = 12) {
  const k = Math.min(buf.length, Math.floor((SR * ms) / 1000))
  for (let i = 0; i < k; i++) buf[buf.length - 1 - i] *= i / k
  return buf
}

function writeWav(name, samples) {
  const s = fadeTail(samples)
  const n = s.length
  const buf = Buffer.alloc(44 + n * 2)
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + n * 2, 4)
  buf.write('WAVE', 8)
  buf.write('fmt ', 12)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(SR, 24)
  buf.writeUInt32LE(SR * 2, 28)
  buf.writeUInt16LE(2, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36)
  buf.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, s[i]))
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2)
  }
  writeFileSync(`${OUT}/${name}.wav`, buf)
  return buf.length
}

mkdirSync(OUT, { recursive: true })

const clips = {
  tap: tone(1320, 0.055, { decay: 3, vol: 0.3 }),
  hit: mix(tone(92, 0.19, { type: 'square', decay: 2.2, vol: 0.42 }), tone(0, 0.13, { type: 'noise', decay: 3, vol: 0.26 })),
  heal: seq(tone(523, 0.11, { vol: 0.3 }), tone(659, 0.11, { vol: 0.3 }), tone(784, 0.18, { vol: 0.32 })),
  shield: mix(tone(320, 0.2, { type: 'tri', sweep: 210, decay: 1.8, vol: 0.32 }), tone(0, 0.14, { type: 'noise', decay: 3.4, vol: 0.18 })),
  charge: tone(180, 0.32, { type: 'tri', sweep: 720, decay: 1.2, vol: 0.28 }),
  win: seq(tone(523, 0.11, { vol: 0.3 }), tone(659, 0.11, { vol: 0.3 }), tone(784, 0.11, { vol: 0.3 }), tone(1046, 0.3, { vol: 0.34 })),
  lose: seq(tone(392, 0.17, { type: 'tri', vol: 0.28 }), tone(294, 0.36, { type: 'tri', vol: 0.3 })),
}

let total = 0
for (const [name, samples] of Object.entries(clips)) {
  const size = writeWav(name, samples)
  total += size
  console.log(`  ${name.padEnd(7)} ${(size / 1024).toFixed(1)} KB`)
}
console.log(`合计 ${(total / 1024).toFixed(1)} KB`)
void statSync
