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
  if (m.type() === 'error' && !m.text().includes('404')) errors.push(m.text())
})

await page.goto(`http://127.0.0.1:${port}/preview.html`, { waitUntil: 'load' })
await page.waitForTimeout(1600)
await page.screenshot({ path: 'shots/01-title.png' })

await page.mouse.click(195, 620)
await page.waitForTimeout(900)
await page.screenshot({ path: 'shots/02-chapter.png' })
await page.waitForTimeout(1600)
await page.screenshot({ path: 'shots/03-home-sect.png' })

const nav = await page.evaluate(() => window.__LYX.navCells.map((n) => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 })))
const clickNav = async (i) => {
  await page.mouse.click(nav[i].x, nav[i].y)
  await page.waitForTimeout(320)
}

await clickNav(1)
await page.screenshot({ path: 'shots/04-home-disciples.png' })

await clickNav(2)
await page.screenshot({ path: 'shots/05-home-arts.png' })

const artCard = await page.evaluate(() => {
  const n = window.__LYX?.cardNodes?.[2]
  return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
})
if (artCard) {
  await page.mouse.click(artCard.x, artCard.y)
  await page.waitForTimeout(450)
  await page.screenshot({ path: 'shots/05b-arts-learned.png' })
}

await clickNav(3)
await page.screenshot({ path: 'shots/06-home-machines.png' })

// 回弟子面板，让第一个弟子上阵
await clickNav(1)
const d0 = await page.evaluate(() => {
  const n = window.__LYX?.cardNodes?.[0]
  return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
})
if (d0) {
  await page.mouse.click(d0.x, d0.y)
  await page.waitForTimeout(750)
  await page.screenshot({ path: 'shots/07-battle.png' })

  const sk = await page.evaluate(() => {
    const cells = window.__BATTLE?.skillCells || []
    return cells.map((n) => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 }))
  })
  if (sk.length) {
    await page.mouse.click(sk[2].x, sk[2].y)
    await page.waitForTimeout(900)
    await page.screenshot({ path: 'shots/08-battle-acted.png' })
  }

  await page.evaluate(() => window.__BATTLE.win())
  await page.waitForTimeout(600)
  await page.screenshot({ path: 'shots/09-battle-win.png' })

  const exit = await page.evaluate(() => {
    const n = window.__BATTLE?.exitBtn
    return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
  })
  if (exit) {
    await page.mouse.click(exit.x, exit.y)
    await page.waitForTimeout(500)
    await page.screenshot({ path: 'shots/10-home-reward.png' })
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
