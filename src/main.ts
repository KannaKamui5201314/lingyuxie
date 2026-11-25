import { createPlatform } from './core/platform'
import { Renderer } from './core/renderer'
import { Loop } from './core/loop'
import { Input } from './core/input'
import { Audio } from './core/audio'
import { Assets } from './core/assets'
import { Ads } from './core/ads'
import { THEME, scaleFor } from './ui/theme'
import { press } from './ui/motion'
import { renderTitle, renderChapter } from './game/title'
import { createHomeScene } from './game/home'
import { createBattleScene } from './game/battle/scene'
import { createTdScene } from './game/td/scene'
import {
  createSect,
  makeEnemyUnit,
  makePlayerUnit,
  rewardForStage,
  computeOffline,
  gainProgress,
  towerPowerBonus,
  Disciple,
  Stage,
  OfflineGain,
} from './game/sect'
import { loadSect, saveSect } from './game/save'

const p = createPlatform()
const r = new Renderer(p.ctx, p.width, p.height)
const s = scaleFor(p.width)
const input = new Input(p.isWechat, p.canvas)
const audio = new Audio(p.isWechat, p.assetBase)
const assets = new Assets(p.isWechat, p.assetBase)
const ads = new Ads(p.isWechat)
/** 激励视频广告位 ID：微信后台「流量主 → 广告位管理」创建后填在这里，留空则真机不展示 */
const AD_UNIT_ID = ''
ads.setUnitId(AD_UNIT_ID)

// 右上角“转发”菜单，标题就是玩家在聊天里看到的卡片文案
p.enableShareMenu('昆仑山门已开，来与我一同推演因果')
assets.load('monk', 'art/monk.jpg')
assets.load('foe0', 'art/foe.jpg')
assets.load('foe1', 'art/foe1.jpg')
assets.load('foe2', 'art/foe2.jpg')
assets.load('foe3', 'art/foe3.jpg')
assets.load('foe4', 'art/foe4.jpg')
assets.load('foe5', 'art/foe5.jpg')
assets.load('foe6', 'art/foe6.jpg')
assets.load('foe7', 'art/foe7.jpg')
assets.load('foe8', 'art/foe8.jpg')
assets.load('foe9', 'art/foe9.jpg')
assets.load('scene0', 'art/scene0.jpg')
assets.load('scene1', 'art/scene1.jpg')
assets.load('scene2', 'art/scene2.jpg')
assets.load('home-bg', 'art/home-bg.jpg')

// 回合制战斗保留备用，塔防手感不佳时可切回
// eslint-disable-next-line @typescript-eslint/no-unused-vars
type Phase = 'title' | 'chapter' | 'home' | 'battle' | 'td'

const USE_TD = true
let phase: Phase = 'title'
let elapsed = 0
let chapterAt = 0
let homeAt = 0

const loaded = loadSect(p)
const sect = loaded.sect || createSect()
let pendingToast = loaded.note ?? ''
let pendingOffline: OfflineGain | null = null

if (!loaded.fresh && loaded.savedAt > 0) {
  const gain = computeOffline(sect, Date.now() - loaded.savedAt)
  if (gain.insight > 0) {
    sect.insight += gain.insight
    sect.stones += gain.stones
    saveSect(p, sect)
    pendingOffline = gain
  }
}

if (!p.isWechat) {
  ;(globalThis as any).__SECT = sect
}

// 新档立刻落盘，否则玩家进来什么都没做就退出，下次又是新档
if (loaded.fresh) saveSect(p, sect)

p.onHide(() => {
  saveSect(p, sect)
})

const home = createHomeScene(
  p,
  r,
  s,
  sect,
  // 塔防为默认玩法；改回 false 可切回回合制战斗
  USE_TD ? startTd : startBattle,
  () => {
    saveSect(p, sect)
  },
  audio,
  assets,
  ads,
)
const battle = createBattleScene(p, r, s, audio, assets, ads)
const tdScenes = [0, 1, 2].map((i) => createTdScene(p, r, s, audio, assets, buildWaves(), i))
/** 幕与地图对应：一幕山门、二幕矿脉、三幕虚空 */
const MAP_BY_STAGE = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2]
let td = tdScenes[0]
;(globalThis as any).__TD = td
if (!p.isWechat) {
  ;(globalThis as any).__PHASE = () => phase
}

function buildWaves(mul = 1) {
  const m = (v: number) => Math.round(v * mul)
  return [
    { name: '杂兵', hp: m(212), speed: 34, count: 6, gap: 1.0 },
    { name: '疾行者', hp: m(174), speed: 54, count: 8, gap: 0.78 },
    { name: '重甲', hp: m(531), speed: 26, count: 4, gap: 1.5 },
    { name: '首领', hp: m(2150), speed: 22, count: 1, gap: 0, boss: true },
  ]
}

/** 已通关的关卡重刷只给三成奖励，避免无限重刷白颟资源 */
function stageReward(stage: Stage, win: boolean, turns: number) {
  const rw = rewardForStage(stage, win, turns)
  if (win && stage.cleared) {
    rw.insight = Math.round(rw.insight * 0.3)
    rw.stones = Math.round(rw.stones * 0.3)
    rw.cores = 0
  }
  return rw
}

function startTd(d: Disciple, stage: Stage) {
  const idx = Math.max(0, sect.stages.indexOf(stage))
  td = tdScenes[MAP_BY_STAGE[Math.min(MAP_BY_STAGE.length - 1, idx)]]
  td.setWaves(buildWaves((0.7 + (idx / 17) * 2.3) * (idx >= 12 ? 0.88 : 1)))
  // 弟子越强，塔越强：把局外养成（关卡强度、功法、器械）都接进塔防
  td.setPower((1 + (stage.power - 30) / 150) * towerPowerBonus(sect))
  ;(globalThis as any).__TD = td
  td.setup(
    (win) => {
    const turns = 12
    const rw = stageReward(stage, win, turns)
    sect.insight += rw.insight
    sect.stones += rw.stones
    sect.cores += rw.cores
    let guideHint = false
    if (win) {
      stage.cleared = true
      gainProgress(d, 12 + Math.floor(stage.power / 12))
      if (sect.guide < 2) {
        sect.guide = 2
        guideHint = true
      }
    } else {
      gainProgress(d, 3)
    }
    saveSect(p, sect)
    home.refresh()
    // 引导提示并进结算提示，否则先写的那条会被后写的盖掉
    home.toast(
      win
        ? `守住 · ${stage.name}｜修为 +${rw.insight} 灵石 +${rw.stones}${guideHint ? '｜可去「弟子」突破' : ''}`
        : `失守 · 修为 +${rw.insight} 灵石 +${rw.stones}`,
    )
    phase = 'home'
    },
    () => {
      // 撤退：不结算、不发奖励，避免把"失守"奖当补偿刷
      saveSect(p, sect)
      home.goHome()
      home.toast('已退回山门 · 本局未结算')
      phase = 'home'
    },
  )
  phase = 'td'
  p.vibrate(12)
}

function startBattle(d: Disciple, stage: Stage) {
  void 0
  const player = makePlayerUnit(d, sect, sect.insight)
  const enemy = makeEnemyUnit(stage.power, Math.max(0, sect.stages.indexOf(stage)))
  const seed = (Date.now() & 0xffff) || 7
  const firstBattle = sect.guide === 0
  if (firstBattle) sect.guide = 1
  battle.setup(
    player,
    enemy,
    (win, turns) => {
      const rw = stageReward(stage, win, turns)
      sect.insight += rw.insight
      sect.stones += rw.stones
      sect.cores += rw.cores
      let guideHint = false
      if (win) {
        stage.cleared = true
        gainProgress(d, 12 + Math.floor(stage.power / 12))
        if (sect.guide < 2) {
          sect.guide = 2
          guideHint = true
        }
      } else {
        gainProgress(d, 3)
      }
      saveSect(p, sect)
      home.refresh()
      home.toast(
        win
          ? `胜 · ${stage.name}｜修为 +${rw.insight} 灵石 +${rw.stones}${rw.cores ? ' 机关核 +' + rw.cores : ''}${guideHint ? '｜可去「弟子」突破' : ''}`
          : `败 · 修为 +${rw.insight} 灵石 +${rw.stones}`,
      )
      phase = 'home'
    },
    seed,
    Math.max(0, sect.stages.indexOf(stage)),
    () => {
      home.goHome()
      home.toast('已退回山门')
      phase = 'home'
    },
    firstBattle,
  )
  phase = 'battle'
  p.vibrate(12)
}

const stars = Array.from({ length: 72 }, (_, i) => ({
  x: Renderer.rand(i * 3.17) * p.width,
  y: Renderer.rand(i * 7.31) * p.height,
  r: 0.5 + Renderer.rand(i * 11.3) * 1.2,
  phase: Renderer.rand(i * 13.7) * Math.PI * 2,
  speed: 0.5 + Renderer.rand(i * 17.1) * 0.9,
}))

/** 点击涟漪：任何界面都有一圈即时的视觉回应 */
const ripples: { x: number; y: number; at: number }[] = []

input.onDown((e) => press.begin(e.x, e.y))
input.onUp(() => press.end())

function drawStarfield(time: number) {
  r.clear(THEME.bg.deep)
  for (const st of stars) {
    const a = 0.18 + 0.32 * (0.5 + 0.5 * Math.sin(time * 0.001 * st.speed + st.phase))
    r.circle(st.x, st.y, st.r, `rgba(190,214,240,${a.toFixed(3)})`)
  }
}

input.onTap((e) => {
  press.tap(e.x, e.y)
  ripples.push({ x: e.x, y: e.y, at: Date.now() })

  if (phase === 'title') {
    audio.play('tap', 0.55)
    phase = 'chapter'
    chapterAt = elapsed
    homeAt = elapsed + 1900
    p.vibrate(10)
    return
  }
  if (phase === 'home') {
    home.tap(e.x, e.y)
    return
  }
  if (phase === 'td') {
    td.tapped(e.x, e.y)
  } else if (phase === 'battle') {
    battle.tap(e.x, e.y)
  }
})

let lastSaveAt = 0
function update(dt: number, now: number) {
  elapsed = now
  // 用主循环的固定步长，不再按墙钟算：切回前台不会一下子跳很多秒
  if (phase === 'td') td.tick(Math.min(50, dt))
  // 每 20 秒自动落盘，意外退出最多丢一小段进度
  if (now - lastSaveAt > 20000) {
    lastSaveAt = now
    saveSect(p, sect)
  }
}

function drawPhase(time: number) {
  if (phase === 'home') {
    if (pendingToast) {
      home.toast(pendingToast)
      pendingToast = ''
    }
    if (pendingOffline) {
      home.showOffline(pendingOffline)
      pendingOffline = null
    }
    home.render(time)
    return
  }
  if (phase === 'td') {
    td.draw()
    return
  }
  if (phase === 'battle') {
    battle.render(time)
    return
  }

  drawStarfield(time)
  if (phase === 'title') {
    renderTitle(r, p, s, time, {
      cleared: sect.stages.filter((st) => st.cleared).length,
      total: sect.stages.length,
    })
  }
  else renderChapter(r, p, s, Math.min(1, (time - chapterAt) / 800))
}

let lastPhase: Phase = phase
let phaseAt = 0

/** 全局叠加层：点击涟漪 + 场景切换淡入 */
function drawOverlay(time: number) {
  const ctx = r.ctx
  const now = Date.now()

  for (let i = ripples.length - 1; i >= 0; i--) {
    const rp = ripples[i]
    const age = now - rp.at
    if (age > 380) {
      ripples.splice(i, 1)
      continue
    }
    const t = age / 380
    const a = (1 - t) * 0.42
    ctx.save()
    ctx.strokeStyle = `rgba(226,244,255,${a.toFixed(3)})`
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(rp.x, rp.y, 5 + 24 * (1 - Math.pow(1 - t, 3)), 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  // 切换场景时从黑场淡入，避免硬切
  const fade = 1 - Math.min(1, Math.max(0, (time - phaseAt) / 240))
  if (fade > 0.005) {
    ctx.save()
    ctx.globalAlpha = fade
    ctx.fillStyle = THEME.bg.deep
    ctx.fillRect(0, 0, p.width, p.height)
    ctx.restore()
  }
}

function render() {
  const time = elapsed
  if (phase === 'chapter' && time > homeAt) phase = 'home'

  if (phase !== lastPhase) {
    lastPhase = phase
    phaseAt = time
  }
  drawPhase(time)
  drawOverlay(time)
}

new Loop(1000 / 30, update, render, p.requestFrame).start()
