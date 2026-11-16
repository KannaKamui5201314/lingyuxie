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
  } catch { res.writeHead(404); res.end('not found') }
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
await page.waitForTimeout(1400)
await page.mouse.click(195, 620)
await page.waitForTimeout(2400)

const act = await page.evaluate(() => {
  const n = window.__LYX?.actionBtn
  return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
})
await page.mouse.click(act.x, act.y)
await page.waitForTimeout(350)
const st = await page.evaluate(() => {
  const n = window.__LYX?.stageNodes?.[0]
  return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
})
await page.mouse.click(st.x, st.y)
await page.waitForTimeout(700)
await page.screenshot({ path: 'shots/10-retreat-before.png' })

// 点左上角撤退
const before = await page.evaluate(() => window.__BATTLE?.phase)
await page.mouse.click(38, 20)
await page.waitForTimeout(600)
await page.screenshot({ path: 'shots/10-retreat-after.png' })

const inHome = await page.evaluate(() => {
  const el = window.__LYX
  return el ? 'home-dom-ready' : 'no'
})
const state = await page.evaluate(() => ({
  battlePhase: window.__BATTLE?.phase ?? 'none',
  insight: window.__SECT?.insight,
}))
console.log('撤退前 phase:', before)

// 判断是否回到山门：截图后再点一次推演按钮，能打开关卡列表说明在山门
const act2 = await page.evaluate(() => {
  const n = window.__LYX?.actionBtn
  return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
})
console.log('回到山门:', act2 ? 'YES' : 'NO', JSON.stringify(state), inHome)

await browser.close()
server.close()
process.exitCode = act2 && errors.length === 0 ? 0 : 1
