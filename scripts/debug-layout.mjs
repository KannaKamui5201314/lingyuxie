import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'

const ROOT = process.cwd()
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json' }

const server = createServer(async (req, res) => {
  const rel = decodeURIComponent((req.url || '/').split('?')[0])
  try {
    const buf = await readFile(join(ROOT, rel))
    res.writeHead(200, { 'Content-Type': MIME[extname(rel)] || 'application/octet-stream' })
    res.end(buf)
  } catch {
    res.writeHead(404)
    res.end('not found')
  }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const port = server.address().port

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
await page.goto(`http://127.0.0.1:${port}/preview.html`, { waitUntil: 'load' })
await page.waitForTimeout(1200)
await page.mouse.click(195, 620)
await page.waitForTimeout(2600)

const dump = await page.evaluate(() => {
  const c = document.querySelector('canvas')
  const L = window.__LYX
  const pick = (n) =>
    Array.isArray(n) ? n.map((x) => ({ x: Math.round(x.x), y: Math.round(x.y), w: Math.round(x.w), h: Math.round(x.h) })) : { x: Math.round(n.x), y: Math.round(n.y), w: Math.round(n.w), h: Math.round(n.h) }
  const out = { innerW: window.innerWidth, innerH: window.innerHeight, canvasW: c?.width, canvasH: c?.height, cssW: c?.clientWidth, cssH: c?.clientHeight }
  if (L) for (const k of Object.keys(L)) out[k] = k === 'statRows' ? L[k].map((r) => pick(r.row)) : pick(L[k])
  return out
})

console.log(JSON.stringify(dump, null, 2))

await browser.close()
server.close()
