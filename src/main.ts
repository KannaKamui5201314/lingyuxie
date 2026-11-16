import { createPlatform } from './core/platform'
import { Renderer } from './core/renderer'
import { Loop } from './core/loop'
import { Input } from './core/input'
import { THEME, scaleFor } from './ui/theme'
import { renderTitle, renderChapter } from './game/title'
import { createHomeScene } from './game/home'
import { createBattleScene } from './game/battle/scene'
import { createSect, makeEnemyUnit, makePlayerUnit, rewardFor, Disciple } from './game/sect'

const p = createPlatform()
const r = new Renderer(p.ctx, p.width, p.height)
const s = scaleFor(p.width)
const input = new Input(p.isWechat, p.canvas)

type Phase = 'title' | 'chapter' | 'home' | 'battle'
let phase: Phase = 'title'
let elapsed = 0
let chapterAt = 0
let homeAt = 0

const sect = createSect()
const home = createHomeScene(p, r, s, sect, startBattle)
const battle = createBattleScene(p, r, s)

function startBattle(d: Disciple) {
  const player = makePlayerUnit(d, sect, sect.insight)
  const enemy = makeEnemyUnit(d.power)
  const seed = (Date.now() & 0xffff) || 7
  battle.setup(
    player,
    enemy,
    (win, turns) => {
      const rw = rewardFor(win, turns)
      sect.insight += rw.insight
      sect.stones += rw.stones
      sect.cores += rw.cores
      home.refresh()
      home.toast(
        win
          ? `胜 · 修为 +${rw.insight} 灵石 +${rw.stones}${rw.cores ? ' 机关核 +' + rw.cores : ''}`
          : `败 · 修为 +${rw.insight} 灵石 +${rw.stones}`,
      )
      phase = 'home'
    },
    seed,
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

function drawStarfield(time: number) {
  r.clear(THEME.bg.deep)
  for (const st of stars) {
    const a = 0.18 + 0.32 * (0.5 + 0.5 * Math.sin(time * 0.001 * st.speed + st.phase))
    r.circle(st.x, st.y, st.r, `rgba(190,214,240,${a.toFixed(3)})`)
  }
}

input.onTap((e) => {
  if (phase === 'title') {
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
  if (phase === 'battle') {
    battle.tap(e.x, e.y)
  }
})

function update(_dt: number, now: number) {
  elapsed = now
}

function render() {
  const time = elapsed
  if (phase === 'chapter' && time > homeAt) phase = 'home'

  if (phase === 'battle') {
    battle.render(time)
    return
  }
  if (phase === 'home') {
    home.render(time)
    return
  }

  drawStarfield(time)
  if (phase === 'title') renderTitle(r, p, s, time)
  else renderChapter(r, p, s, Math.min(1, (time - chapterAt) / 800))
}

new Loop(1000 / 30, update, render, p.requestFrame).start()
