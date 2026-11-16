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
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))

await page.goto(`http://127.0.0.1:${port}/preview.html`, { waitUntil: 'load' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'load' })
await page.waitForTimeout(1500)
await page.mouse.click(195, 620)
await page.waitForTimeout(2500)

const act = await page.evaluate(() => {
  const n = window.__LYX?.actionBtn
  return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
})
await page.mouse.click(act.x, act.y)
await page.waitForTimeout(400)

const st0 = await page.evaluate(() => {
  const n = window.__LYX?.stageNodes?.[0]
  return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
})
await page.mouse.click(st0.x, st0.y)
await page.waitForTimeout(800)

// 打两个回合：先灵盾再剑气，让画面上同时有护盾、掉血和多条战斗记录
for (const idx of [1, 0]) {
  const cell = await page.evaluate((i) => {
    const n = window.__BATTLE?.skillCells?.[i]
    return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
  }, idx)
  if (cell) {
    await page.mouse.click(cell.x, cell.y)
    await page.waitForTimeout(1100)
  }
}

await page.screenshot({ path: 'shots/09-battle-mid.png' })
const state = await page.evaluate(() => ({
  turn: window.__BATTLE?.phase,
  hp: window.__SECT ? 'ok' : 'no',
}))
console.log('战斗中期截图完成', JSON.stringify(state), errors.length ? 'err:' + errors[0] : '')

await browser.close()
server.close()
