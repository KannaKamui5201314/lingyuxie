import { build, context } from 'esbuild'
import { mkdir, writeFile, readFile, stat, cp } from 'node:fs/promises'
import { existsSync } from 'node:fs'

const APPID = process.env.WX_APPID || 'touristappid'
const OUT = 'dist'
const watch = process.argv.includes('--watch')

const gameJson = {
  deviceOrientation: 'portrait',
  showStatusBar: false,
  networkTimeout: { request: 10000, downloadFile: 10000 },
}

const projectConfig = {
  appid: APPID,
  projectname: 'lingyuxie',
  compileType: 'game',
  libVersion: 'latest',
  setting: {
    es6: true,
    enhance: true,
    minify: true,
    urlCheck: false,
    ignoreUploadUnusedFiles: true,
  },
}

const options = {
  entryPoints: ['src/main.ts'],
  outfile: `${OUT}/game.js`,
  bundle: true,
  format: 'iife',
  target: 'es2017',
  minify: !watch,
  sourcemap: false,
  charset: 'utf8',
  logLevel: 'info',
}

async function writeManifests() {
  await mkdir(OUT, { recursive: true })
  await writeFile(`${OUT}/game.json`, JSON.stringify(gameJson, null, 2))

  // 保留开发者工具写入的真实 AppID，避免每次构建把它冲回 touristappid
  let appid = APPID
  const cfgPath = `${OUT}/project.config.json`
  if (existsSync(cfgPath)) {
    try {
      const prev = JSON.parse(await readFile(cfgPath, 'utf8'))
      if (typeof prev.appid === 'string' && prev.appid && prev.appid !== 'touristappid') {
        appid = prev.appid
      }
    } catch {
      /* 配置损坏就按默认写 */
    }
  }
  await writeFile(cfgPath, JSON.stringify({ ...projectConfig, appid }, null, 2))

  if (existsSync('assets')) {
    await cp('assets', OUT, { recursive: true })
  }
}

async function report() {
  const f = `${OUT}/game.js`
  if (!existsSync(f)) return
  const s = await stat(f)
  const kb = (s.size / 1024).toFixed(1)
  const pct = ((s.size / (4 * 1024 * 1024)) * 100).toFixed(1)
  console.log(`\n  主包 game.js  ${kb} KB  (占 4MB 上限 ${pct}%)`)
  const g = await readFile(`${OUT}/game.json`, 'utf8')
  console.log(`  game.json    ${g.length} B`)
}

await writeManifests()

if (watch) {
  const ctx = await context(options)
  await ctx.watch()
  console.log('  监听中，改 src/ 自动重打包 → dist/game.js')
} else {
  await build(options)
  await report()
}
