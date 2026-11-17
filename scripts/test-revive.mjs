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

const act = await page.evaluate(() => { const n = window.__LYX?.actionBtn; return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null })
await page.mouse.click(act.x, act.y)
await page.waitForTimeout(350)
const st = await page.evaluate(() => { const n = window.__LYX?.stageNodes?.[0]; return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null })
await page.mouse.click(st.x, st.y)
await page.waitForTimeout(800)

// 把玩家压到 1 血，蓄力一回合让敌方打死
await page.evaluate(() => {
  const b = window.__BATTLE.battle
  const ally = b.units.find((u) => u.side === 'ling')
  ally.hp = 1
})
await page.waitForTimeout(300)

// 反复行动直到分出胜负（敌方有时会选择加攻而非攻击）
for (let round = 0; round < 8; round++) {
  const done = await page.evaluate(() => window.__BATTLE.battle.over)
  if (done) break
  const charge = await page.evaluate(() => {
    const n = window.__BATTLE?.skillCells?.[0] ?? window.__BATTLE?.chargeBtn
    return n
      ? { x: n.x + n.w / 2, y: n.y + n.h / 2, w: n.w, h: n.h, n: n.x.toFixed(0) + ',' + n.y.toFixed(0) }
      : null
  })
  if (!charge) break
  if (round === 0) console.log('点击目标', JSON.stringify(charge))
  await page.mouse.click(charge.x, charge.y)
  await page.waitForTimeout(2000)
  const st2 = await page.evaluate(() => {
    const b = window.__BATTLE.battle
    return {
      turn: b.turn,
      over: b.over,
      winner: b.winner,
      units: b.units.map((u) => `${u.name}:${u.hp}/${u.maxHp}`),
      phase: window.__BATTLE.phase,
    }
  })
  console.log('round', round, JSON.stringify(st2))
}
await page.screenshot({ path: 'shots/12-lose.png' })

const overState = await page.evaluate(() => ({
  over: window.__BATTLE.battle.over,
  winner: window.__BATTLE.battle.winner,
}))
console.log('战败状态', JSON.stringify(overState))

// 点复活按钮（结算后出现在中上方）
const revive = await page.evaluate(() => {
  const n = window.__BATTLE?.reviveBtn
  return n ? { x: n.x + n.w / 2, y: n.y + n.h / 2 } : null
})
console.log('复活按钮存在:', revive ? 'YES' : 'NO')
if (revive) {
  await page.mouse.click(revive.x, revive.y)
  await page.waitForTimeout(1200)
  await page.screenshot({ path: 'shots/12-revived.png' })
  const after = await page.evaluate(() => {
    const b = window.__BATTLE.battle
    const ally = b.units.find((u) => u.side === 'ling')
    return { over: b.over, hp: ally.hp, max: ally.maxHp }
  })
  console.log('复活后', JSON.stringify(after))
}

if (errors.length) console.log('错误:', errors[0])
await browser.close()
server.close()
