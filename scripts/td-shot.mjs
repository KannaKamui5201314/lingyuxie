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
page.on('pageerror', (e) => { errors.push(String(e)); console.log('PAGEERR', String(e).slice(0, 200)) })

await page.goto(`http://127.0.0.1:${port}/preview.html`, { waitUntil: 'load' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'load' })
await page.waitForTimeout(1400)
await page.mouse.click(195, 620)
await page.waitForTimeout(2400)

const act = await page.evaluate(() => { const n = window.__LYX?.actionBtn; return n ? { x: n.x + n.w/2, y: n.y + n.h/2 } : null })
await page.mouse.click(act.x, act.y)
await page.waitForTimeout(400)
const st = await page.evaluate(() => { const n = window.__LYX?.stageNodes?.[0]; return n ? { x: n.x + n.w/2, y: n.y + n.h/2 } : null })
await page.mouse.click(st.x, st.y)
await page.waitForTimeout(900)
await page.screenshot({ path: 'shots/15-td-place.png' })

// 建两个塔：点塔位再点底部卡片
const slots = [[150, 150], [236, 236]]
for (const [sx, sy] of slots) {
  await page.mouse.click(sx, sy)
  await page.waitForTimeout(300)
  await page.mouse.click(70, 780)
  await page.waitForTimeout(300)
}
await page.screenshot({ path: 'shots/15-td-towers.png' })

// 开战
await page.mouse.click(340, 24)
await page.waitForTimeout(4000)
await page.screenshot({ path: 'shots/15-td-run.png' })

console.log('塔防截图完成', errors.length ? 'err:' + errors[0].slice(0, 120) : '无运行时错误')
await browser.close()
server.close()
