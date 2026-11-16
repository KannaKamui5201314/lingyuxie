import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
import { extname, join } from 'node:path'

const ROOT = process.cwd()
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
}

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

await mkdir('shots', { recursive: true })

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })

const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})

await page.goto(`http://127.0.0.1:${port}/preview.html`, { waitUntil: 'load' })
await page.waitForTimeout(1600)
await page.screenshot({ path: 'shots/01-title.png' })

await page.mouse.click(195, 620)
await page.waitForTimeout(900)
await page.screenshot({ path: 'shots/02-chapter.png' })

await page.waitForTimeout(1600)
await page.screenshot({ path: 'shots/03-home.png' })

const homeBtn = await page.evaluate(() => {
  const n = window.__LYX?.btn
  return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
})
if (homeBtn) {
  await page.mouse.click(homeBtn.x, homeBtn.y)
  await page.waitForTimeout(700)
  await page.screenshot({ path: 'shots/04-battle.png' })

  const sk = await page.evaluate(() => {
    const n = window.__BATTLE?.skillCells?.[0]
    return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
  })
  if (sk) {
    await page.mouse.click(sk.x, sk.y)
    await page.waitForTimeout(900)
    await page.screenshot({ path: 'shots/05-battle-acted.png' })
  }
}

await browser.close()
server.close()

if (errors.length) {
  console.log('页面报错：')
  for (const e of errors) console.log('  ' + e)
  process.exitCode = 1
} else {
  console.log('截图完成，无运行时错误')
}
