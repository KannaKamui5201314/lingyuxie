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

const center = (n) => (n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null)

await page.goto(`http://127.0.0.1:${port}/preview.html`, { waitUntil: 'load' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'load' })
await page.waitForTimeout(1500)
await page.screenshot({ path: 'shots/01-title.png' })

await page.mouse.click(195, 620)
await page.waitForTimeout(900)
await page.screenshot({ path: 'shots/02-chapter.png' })
await page.waitForTimeout(1600)
await page.screenshot({ path: 'shots/03-home-sect.png' })

// 签到
const ckEntry = await page.evaluate(() => {
  const n = window.__LYX?.checkinEntry
  return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
})
if (ckEntry) {
  await page.mouse.click(ckEntry.x, ckEntry.y)
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'shots/03b-checkin.png' })
  const ckBtn = await page.evaluate(() => {
    const n = window.__LYX?.checkinBtn
    return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
  })
  if (ckBtn) {
    await page.mouse.click(ckBtn.x, ckBtn.y)
    await page.waitForTimeout(500)
    await page.screenshot({ path: 'shots/03c-checkin-done.png' })
  }
  const ckState = await page.evaluate(() => ({
    insight: window.__SECT.insight,
    stones: window.__SECT.stones,
    lastDate: window.__SECT.checkin.lastDate,
    streak: window.__SECT.checkin.streak,
  }))
  console.log('签到后', JSON.stringify(ckState))
}

const nav = await page.evaluate(() => window.__LYX.navCells.map((n) => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 })))
const clickNav = async (i) => {
  await page.mouse.click(nav[i].x, nav[i].y)
  await page.waitForTimeout(320)
}

await clickNav(1)
await page.screenshot({ path: 'shots/04-home-disciples.png' })

// 点阿箬的「突破」按钮（卡片右下角）
const brk = await page.evaluate(() => {
  const n = window.__LYX.cardNodes[1]
  const sc = Math.min(window.innerWidth / 375, 1.35)
  return { x: n.x + n.w - 14 * sc - 29 * sc, y: n.y + 81 * sc }
})
await page.mouse.click(brk.x, brk.y)
await page.waitForTimeout(450)
await page.screenshot({ path: 'shots/04b-breakthrough.png' })
const brkState = await page.evaluate(() => ({
  stones: window.__SECT.stones,
  realmIndex: window.__SECT.disciples[1].realmIndex,
  progress: window.__SECT.disciples[1].progress,
}))
console.log('突破后', JSON.stringify(brkState))

await clickNav(2)
await page.screenshot({ path: 'shots/05-home-arts.png' })

const artCard = await page.evaluate(() => {
  const n = window.__LYX?.cardNodes?.[2]
  return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
})
if (artCard) {
  await page.mouse.click(artCard.x, artCard.y)
  await page.waitForTimeout(400)
}

await clickNav(3)
await page.screenshot({ path: 'shots/06-home-machines.png' })

// 山门 → 因果推演
await clickNav(0)
const act = await page.evaluate(() => {
  const n = window.__LYX?.actionBtn
  return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
})
if (!act) throw new Error('找不到推演因果按钮')
await page.mouse.click(act.x, act.y)
await page.waitForTimeout(400)
await page.screenshot({ path: 'shots/07-stages.png' })

// 打第一关
const st0 = await page.evaluate(() => {
  const n = window.__LYX?.stageNodes?.[0]
  return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
})
if (!st0) throw new Error('找不到关卡节点')
await page.mouse.click(st0.x, st0.y)
await page.waitForTimeout(750)
await page.screenshot({ path: 'shots/08-battle.png' })

const sk0 = await page.evaluate(() => {
  const n = window.__BATTLE?.skillCells?.[0]
  return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
})
if (sk0) {
  await page.mouse.click(sk0.x, sk0.y)
  await page.waitForTimeout(130)
  await page.screenshot({ path: 'shots/08b-hit.png' })
  await page.waitForTimeout(700)
}

await page.evaluate(() => window.__BATTLE.win())
await page.waitForTimeout(550)
await page.screenshot({ path: 'shots/09-win.png' })

const exit = await page.evaluate(() => {
  const n = window.__BATTLE?.exitBtn
  return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
})
if (exit) {
  await page.mouse.click(exit.x, exit.y)
  await page.waitForTimeout(650)
}
// 从关卡进的战斗，返回后应停在关卡列表并已刷新
await page.screenshot({ path: 'shots/10-stages-after.png' })

const state = await page.evaluate(() => ({
  insight: window.__SECT.insight,
  cleared: window.__SECT.stages.filter((s) => s.cleared).length,
}))
console.log('通关后状态', JSON.stringify(state))

await browser.close()
server.close()

if (errors.length) {
  console.log('页面报错：')
  for (const e of errors) console.log('  ' + e)
  process.exitCode = 1
} else {
  console.log('截图完成，无运行时错误')
}
