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
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
const errors = []

async function boot(page) {
  await page.waitForTimeout(1200)
  await page.mouse.click(195, 620)
  await page.waitForTimeout(2400)
}

/** 新建页面，可选在页面脚本执行前注入存档修改，避开 onHide 自动保存的覆盖 */
async function open(init) {
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(String(e)))
  if (init) await page.addInitScript(init)
  await page.goto(url, { waitUntil: 'load' })
  await boot(page)
  return page
}

const snap = (page) =>
  page.evaluate(() => ({
    insight: window.__SECT.insight,
    stones: window.__SECT.stones,
    cores: window.__SECT.cores,
    learned: window.__SECT.arts.filter((a) => a.learned).length,
    built: window.__SECT.machines.filter((m) => m.built).length,
  }))

// 场景一：全新建档 → 研习 → 重开验证
const p1 = await open(() => localStorage.clear())
const s0 = await snap(p1)
const nav = await p1.evaluate(() => window.__LYX.navCells.map((n) => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 })))
await p1.mouse.click(nav[2].x, nav[2].y)
await p1.waitForTimeout(300)
const card = await p1.evaluate(() => {
  const n = window.__LYX.cardNodes[2]
  return { x: n.x + n.w / 2, y: n.y + n.h / 2 }
})
await p1.mouse.click(card.x, card.y)
await p1.waitForTimeout(400)
const s1 = await snap(p1)
await p1.close()

const p2 = await open()
const s2 = await snap(p2)
await p2.close()

console.log('首次进入    ', JSON.stringify(s0))
console.log('研习回春法  ', JSON.stringify(s1))
console.log('重开后      ', JSON.stringify(s2))
const okSave = s1.insight === 46 && s1.learned === 3 && s2.insight === 46 && s2.learned === 3
console.log(okSave ? 'PASS 存档有效' : 'FAIL 存档未生效')

// 场景二：v0 旧档（无 v、无 cores），应迁移并保住进度
const p3 = await open(() => {
  const raw = localStorage.getItem('lyx_save')
  if (!raw) return
  const d = JSON.parse(raw)
  delete d.v
  delete d.sect.cores
  localStorage.setItem('lyx_save', JSON.stringify(d))
})
const s3 = await snap(p3)
await p3.close()
console.log('旧版存档迁移', JSON.stringify(s3))
const okMigrate = s3.insight === 46 && s3.cores === 0 && s3.learned === 3
console.log(okMigrate ? 'PASS 迁移成功' : 'FAIL 迁移失败')

// 场景三：存档被写坏，不能崩，要能开新档
const p4 = await open(() => localStorage.setItem('lyx_save', '{not-valid-json'))
const s4 = await snap(p4)
await p4.close()
console.log('损坏存档    ', JSON.stringify(s4))
const okBroken = s4.insight === 86 && s4.learned === 2 && errors.length === 0
console.log(okBroken ? 'PASS 损坏兜底' : 'FAIL 损坏兜底')

if (errors.length) {
  console.log('页面报错:')
  for (const e of errors) console.log('  ' + e)
}

await browser.close()
server.close()
process.exitCode = okSave && okMigrate && okBroken ? 0 : 1
