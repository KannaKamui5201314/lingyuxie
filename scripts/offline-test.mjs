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
const url = `http://127.0.0.1:${port}/preview.html`

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
const errors = []

async function boot(page) {
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForTimeout(1200)
  await page.mouse.click(195, 620)
  await page.waitForTimeout(2400)
}

// 一号页：建档
const page1 = await context.newPage()
await page1.goto(url, { waitUntil: 'load' })
await page1.evaluate(() => localStorage.clear())
await page1.reload({ waitUntil: 'load' })
await boot(page1)
const before = await page1.evaluate(() => ({ insight: window.__SECT.insight, stones: window.__SECT.stones }))
await page1.close()

// 二号页：在脚本执行前把「上次保存时间」改到两小时前
const page2 = await context.newPage()
await page2.addInitScript(() => {
  const raw = localStorage.getItem('lyx_save')
  if (raw) {
    const s = JSON.parse(raw)
    s.at = Date.now() - 2 * 3600 * 1000
    localStorage.setItem('lyx_save', JSON.stringify(s))
  }
})
await page2.goto(url, { waitUntil: 'load' })
await boot(page2)
await page2.screenshot({ path: 'shots/11-offline.png' })

const after = await page2.evaluate(() => ({ insight: window.__SECT.insight, stones: window.__SECT.stones }))
console.log('离线前 ', JSON.stringify(before))
console.log('离线后 ', JSON.stringify(after))
console.log('增量    修为 +' + (after.insight - before.insight) + ' 灵石 +' + (after.stones - before.stones))

await page2.mouse.click(195, 465)
await page2.waitForTimeout(400)
await page2.screenshot({ path: 'shots/12-after-collect.png' })

const ok = after.insight - before.insight === 28 && after.stones - before.stones === 57
console.log(ok ? 'PASS 离线收益正确（2h × 4弟子）' : 'FAIL 离线收益不符预期')

if (errors.length) {
  console.log('页面报错:')
  for (const e of errors) console.log('  ' + e)
}

await browser.close()
server.close()
process.exitCode = ok && errors.length === 0 ? 0 : 1
