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
page.on('pageerror', (e) => { errors.push(String(e)); console.log('PAGEERR', String(e)) })
page.on('console', (m) => { if (m.text().includes('REVIVE') || m.text().includes('CHK')) console.log(m.text()) })

await page.goto(`http://127.0.0.1:${port}/preview.html`, { waitUntil: 'load' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'load' })
await page.waitForTimeout(1400)
await page.mouse.click(195, 620)
await page.waitForTimeout(2400)

const act = await page.evaluate(() => { const n = window.__LYX?.actionBtn; return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null })
await page.mouse.click(act.x, act.y)
await page.waitForTimeout(350)
const st = await page.evaluate(() => { const n = window.__LYX?.stageNodes?.[0]; return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null })
await page.mouse.click(st.x, st.y)
await page.waitForTimeout(800)

// 直接构造战败：玩家血量打空，判定胜负
await page.evaluate(() => {
  const b = window.__BATTLE.battle
  const ally = b.units.find((u) => u.side === 'ling')
  ally.hp = 0
  b.over = true
  b.winner = 'xie'
})
await page.waitForTimeout(900)
await page.screenshot({ path: 'shots/12-lose.png' })

const before = await page.evaluate(() => {
  const b = window.__BATTLE.battle
  return { over: b.over, winner: b.winner, hp: b.units.find((u) => u.side === 'ling').hp, phase: window.__BATTLE.phase }
})
console.log('战败态', JSON.stringify(before))

const rv = await page.evaluate(() => {
  const n = window.__BATTLE?.reviveBtn
  return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
})
console.log('复活按钮坐标', JSON.stringify(rv))

// 绕过输入层，直接调用 tap，并打印按钮矩形
const dbg = await page.evaluate((p) => {
  const b = window.__BATTLE
  const n = b.reviveBtn
  const rect = { x: n.x, y: n.y, w: n.w, h: n.h }
  b.tap(p.x, p.y)
  return { rect, px: p.x, py: p.y, winner: b.battle.winner, over: b.battle.over }
}, rv)
console.log('调试', JSON.stringify(dbg))
await page.waitForTimeout(1000)
await page.screenshot({ path: 'shots/12-revived.png' })

const after = await page.evaluate(() => {
  const b = window.__BATTLE.battle
  return { over: b.over, winner: b.winner, hp: b.units.find((u) => u.side === 'ling').hp, phase: window.__BATTLE.phase }
})
console.log('复活后', JSON.stringify(after))
console.log(after.over === false && after.hp > 0 ? 'PASS 复活生效' : 'FAIL 复活未生效')

if (errors.length) console.log('错误:', errors[0])
await browser.close()
server.close()
