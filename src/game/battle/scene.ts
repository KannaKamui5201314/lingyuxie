import { Platform } from '../../core/platform'
import { Renderer } from '../../core/renderer'
import { LayoutNode, layout, node } from '../../core/layout'
import { THEME, FONT } from '../../ui/theme'
import { Audio } from '../../core/audio'
import { Assets } from '../../core/assets'
import { Ads } from '../../core/ads'
import { act, canUse, createBattle, currentActor } from './rules'
import { chooseAction } from './ai'
import { SKILLS, makeUnit } from './data'
import { Action, BattleState, LogEntry, Side, Skill, Unit } from './types'

type FxKind = 'slash' | 'ring' | 'spark' | 'burst'

interface Fx {
  kind: FxKind
  x: number
  y: number
  life: number
  max: number
  color: string
}

interface FloatText {
  x: number
  y: number
  vy: number
  text: string
  color: string
  life: number
  max: number
}

function hit(n: LayoutNode, x: number, y: number): boolean {
  return x >= n.x && x <= n.x + n.w && y >= n.y && y <= n.y + n.h
}

function clipRound(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
  ctx.clip()
}

function hpColor(ratio: number, side: Side): string {
  if (ratio < 0.2) return THEME.state.hp
  if (ratio < 0.45) return THEME.state.warning
  return side === 'ling' ? THEME.ling.base : THEME.xie.base
}

function cloneUnit(u: Unit): Unit {
  return { ...u, cd: { ...u.cd }, skills: [...u.skills] }
}

export function createBattleScene(p: Platform, r: Renderer, s: number, audio: Audio, assets: Assets, ads: Ads) {
  const W = p.width
  const H = p.height

  let playerUnit: Unit = makeUnit('monk', 'ling')
  let enemyUnit: Unit = makeUnit('golem', 'xie')
  let onEnd: ((win: boolean, turns: number) => void) | null = null
  let onRetreat: (() => void) | null = null
  /** 本场是否已用过复活，每场限一次 */
  let revived = false

  let battleSeed = (Date.now() & 0xffff) || 7
  let battleStage = 0
  let showSkillHint = false
  let battle: BattleState = createBattle(battleSeed, cloneUnit(playerUnit), cloneUnit(enemyUnit))
  let floats: FloatText[] = []
  let phase: 'input' | 'enemy' | 'over' = 'input'
  let timer = 0
  let shake = 0
  let lastT = 0
  let endSoundPlayed = false
  const shown = new Map<string, { hp: number; shield: number }>()
  const flash = new Map<string, number>()
  /** 出招冲撞：1 → 0 衰减，驱动卡片位移 */
  const lunge = new Map<string, number>()
  let hitFlash = 0
  let fx: Fx[] = []

  const root = node({ dir: 'column' })
  const topBar = node({ dir: 'row', h: 44 * s, pad: [0, 18 * s], align: 'center', justify: 'between' })
  const backBtn = node({ w: 56 * s, h: 26 * s })
  const turnCell = node({ h: 20 * s })
  const orderCell = node({ h: 20 * s })
  topBar.children = [backBtn, turnCell, orderCell]

  const stage = node({ dir: 'column', grow: 1, pad: [14 * s, 16 * s], gap: 10 * s })
  const enemyCard = node({ dir: 'column', h: 152 * s })
  const powerCell = node({ h: 50 * s })
  const logCell = node({ dir: 'column', grow: 1 })
  const allyCard = node({ dir: 'column', h: 152 * s })
  stage.children = [enemyCard, powerCell, logCell, allyCard]

  const actionBar = node({ dir: 'column', h: 134 * s, pad: [0, 16 * s, 8 * s], gap: 8 * s })
  const skillRow = node({ dir: 'row', h: 74 * s, gap: 8 * s })
  const chargeBtn = node({ h: 44 * s })
  const skillCells = [0, 1, 2].map(() => node({ grow: 1 }))
  skillRow.children = skillCells
  actionBar.children = [skillRow, chargeBtn]

  const endPanel = node({ dir: 'column', h: 120 * s })
  const reviveBtn = node({ h: 46 * s })
  const retryBtn = node({ h: 48 * s })
  const exitBtn = node({ h: 48 * s })
  void endPanel

  root.children = [topBar, stage, actionBar]
  layout(root, 0, p.safeTop, W, H - p.safeTop - p.safeBottom)
  const endBtnW = 146 * s
  const endBtnGap = 12 * s
  layout(reviveBtn, W / 2 - endBtnW - endBtnGap / 2, H / 2 - 32 * s, endBtnW * 2 + endBtnGap, 46 * s)
  layout(retryBtn, W / 2 - endBtnW - endBtnGap / 2, H / 2 + 30 * s, endBtnW, 48 * s)
  layout(exitBtn, W / 2 + endBtnGap / 2, H / 2 + 30 * s, endBtnW, 48 * s)

  function syncShown() {
    for (const u of battle.units) {
      if (!shown.has(u.id)) shown.set(u.id, { hp: u.hp, shield: u.shield })
    }
  }

  function reset(nextSeed?: number) {
    // 再战时换 seed，否则确定性战斗会完全重演
    battleSeed = nextSeed !== undefined ? (nextSeed >>> 0) || 1 : (Math.imul(battleSeed, 1103515245) + 12345) >>> 0
    battle = createBattle(battleSeed, cloneUnit(playerUnit), cloneUnit(enemyUnit))
    shown.clear()
    flash.clear()
    lunge.clear()
    hitFlash = 0
    fx = []
    floats = []
    shake = 0
    timer = 0
    endSoundPlayed = false
    revived = false
    phase = 'input'
    syncShown()
    afterAction()
  }

  function setup(
    player: Unit,
    enemy: Unit,
    cb: (win: boolean, turns: number) => void,
    seed: number,
    stageIndex = 0,
    retreatCb?: () => void,
    firstBattle = false,
  ) {
    playerUnit = cloneUnit(player)
    enemyUnit = cloneUnit(enemy)
    onEnd = cb
    onRetreat = retreatCb ?? null
    battleStage = stageIndex
    showSkillHint = firstBattle
    reset(seed)
  }

  function spawnFloat(u: Unit, text: string, color: string) {
    const card = u.side === 'xie' ? enemyCard : allyCard
    // 从卡片中部向上飘出，居中显示不与右侧血量数字冲突，也不会撞上中间的势条
    floats.push({
      x: card.x + card.w / 2,
      y: card.y + card.h * 0.46,
      vy: -1,
      text,
      color,
      life: 780,
      max: 780,
    })
  }

  function doRevive() {
    const ally = battle.units.find((u) => u.side === 'ling')
    if (!ally) return
    ally.hp = Math.max(1, Math.round(ally.maxHp * 0.5))
    ally.shield = 0
    battle.over = false
    battle.winner = null
    revived = true
    endSoundPlayed = false
    shown.set(ally.id, { hp: ally.hp, shield: 0 })
    spawnFloat(ally, '重整旗鼓', THEME.ling.bright)
    audio.play('heal', 0.8)
    p.vibrate(20)
    phase = 'input'
  }

  function afterAction() {
    if (battle.over) {
      phase = 'over'
      if (!endSoundPlayed) {
        audio.play(battle.winner === 'ling' ? 'win' : 'lose', 0.75)
        endSoundPlayed = true
      }
      return
    }
    const next = currentActor(battle)
    if (next && next.side === 'xie') {
      phase = 'enemy'
      timer = 620
    } else {
      phase = 'input'
      timer = 0
    }
  }

  function doAction(action: Action) {
    const actor = currentActor(battle)
    if (!actor) return
    const before = new Map(battle.units.map((u) => [u.id, { hp: u.hp, shield: u.shield }]))
    act(battle, action)

    const skNow = action.type === 'skill' ? SKILLS[action.skillId] : null
    const allyCenter = { x: allyCard.x + allyCard.w * 0.5, y: allyCard.y + allyCard.h * 0.42 }
    const foeCenter = { x: enemyCard.x + enemyCard.w * 0.5, y: enemyCard.y + enemyCard.h * 0.42 }

    if (action.type === 'charge') {
      audio.play('charge', 0.6)
      spawnFx('ring', allyCenter.x, allyCenter.y, 'rgba(232,193,112,0.9)', 420)
    } else if (skNow?.kind === 'attack') {
      audio.play('hit', 0.8)
      const atFoe = actor.side === 'ling'
      const c = atFoe ? foeCenter : allyCenter
      if (skNow.drain) spawnFx('burst', c.x, c.y, 'rgba(178,123,255,0.95)', 520)
      else spawnFx('slash', c.x, c.y, 'rgba(232,244,255,0.95)', 300)
    } else if (skNow?.kind === 'heal') {
      audio.play('heal', 0.65)
      spawnFx('spark', allyCenter.x, allyCenter.y + 10 * s, 'rgba(123,240,208,0.95)', 640)
    } else if (skNow?.kind === 'shield') {
      audio.play('shield', 0.65)
      spawnFx('ring', allyCenter.x, allyCenter.y, 'rgba(74,158,232,0.95)', 520)
    } else {
      audio.play('tap', 0.55)
    }

    lunge.set(actor.id, 1)
    for (const u of battle.units) {
      const b = before.get(u.id)!
      const dmg = b.hp - u.hp
      if (dmg > 0) {
        spawnFloat(u, `-${dmg}`, THEME.state.hp)
        flash.set(u.id, 1)
        hitFlash = 1
        if (u.side === 'ling') shake = 7
      } else if (dmg < 0) {
        spawnFloat(u, `+${-dmg}`, THEME.ling.bright)
      }
      if (u.shield > b.shield) spawnFloat(u, `盾 +${u.shield - b.shield}`, THEME.xie.bright)
    }
    afterAction()
  }

  function tap(x: number, y: number) {
    // 撤退：战斗未结束时才生效，不结算奖励
    if (!battle.over && phase !== 'over' && hit(backBtn, x, y)) {
      p.vibrate(10)
      audio.play('tap', 0.5)
      onRetreat?.()
      return
    }
    if (battle.over || phase === 'over') {
      if (battle.winner === 'xie' && !revived && hit(reviveBtn, x, y)) {
        audio.play('tap', 0.5)
        ads.showRewarded().then((outcome) => {
          if (outcome === 'rewarded') doRevive()
        })
        return
      }
      if (hit(retryBtn, x, y)) {
        reset()
      } else if (hit(exitBtn, x, y)) {
        onEnd?.(battle.winner === 'ling', battle.turn)
      }
      return
    }
    if (phase !== 'input') return
    const actor = currentActor(battle)
    if (!actor || actor.side !== 'ling') return

    if (hit(chargeBtn, x, y)) {
      doAction({ type: 'charge' })
      return
    }

    const skills = actor.skills.map((id) => SKILLS[id])
    for (let i = 0; i < skillCells.length; i++) {
      const sk = skills[i]
      if (!sk || !hit(skillCells[i], x, y)) continue
      if (!canUse(actor, sk)) return
      const enemy = battle.units.find((u) => u.side !== actor.side && u.hp > 0)
      if (enemy) doAction({ type: 'skill', skillId: sk.id, targetId: enemy.id })
      return
    }
  }

  function tick(dt: number) {
    if (battle.over) {
      phase = 'over'
      return
    }
    if (phase !== 'enemy') return
    timer -= dt
    if (timer > 0) return
    const actor = currentActor(battle)
    if (!actor) return
    doAction(chooseAction(battle, actor))
  }

  function drawCard(u: Unit, card: LayoutNode, side: Side) {
    const st = shown.get(u.id)!
    const accent = side === 'ling' ? THEME.ling : THEME.xie
    // 冲撞位移：灵方往右、械方往左，速度曲线用平方让它起步快、回落慢
    const lg = lunge.get(u.id) ?? 0
    const push = lg * 13 * s * (side === 'ling' ? 1 : -1)
    const x = card.x + push
    const y = card.y
    const w = card.w
    const h = card.h
    const pad = 14 * s
    const artW = 86 * s

    r.roundRect(x, y, w, h, 12 * s, THEME.bg.surface)

    const img = assets.get(u.art ?? (side === 'ling' ? 'monk' : 'foe0'))
    const ctx = r.ctx
    ctx.save()
    clipRound(ctx, x, y, w, h, 12 * s)
    if (img && img.width > 0) {
      ctx.beginPath()
      ctx.rect(x, y, artW, h)
      ctx.clip()
      // 竖构图立绘：按高度铺满、顶部对齐，保证脸在画面里
      // 敌人是全身站姿，放大一些裁到上半身，和修士半身像保持同样观感
      const zoom = side === 'xie' ? 1.5 : 1
      const scale = Math.max(artW / img.width, h / img.height) * zoom
      const dw = img.width * scale
      const dh = img.height * scale
      ctx.drawImage(img, x + (artW - dw) / 2, y, dw, dh)
    } else {
      r.rect(x, y, artW, h, side === 'ling' ? 'rgba(79,209,176,0.10)' : 'rgba(74,158,232,0.10)')
      r.text(side === 'ling' ? '灵' : '械', x + artW / 2, y + h / 2, {
        size: 34 * s,
        color: side === 'ling' ? 'rgba(79,209,176,0.28)' : 'rgba(74,158,232,0.28)',
        align: 'center',
        baseline: 'middle',
      })
    }
    // 立绘右缘渐隐到面板色
    const grad = ctx.createLinearGradient(x + artW - 26 * s, 0, x + artW, 0)
    grad.addColorStop(0, 'rgba(21,26,34,0)')
    grad.addColorStop(1, 'rgba(21,26,34,1)')
    ctx.fillStyle = grad
    ctx.fillRect(x + artW - 26 * s, y, 26 * s, h)
    ctx.restore()

    const fl = flash.get(u.id) ?? 0
    if (fl > 0.02) {
      r.ctx.globalAlpha = fl * 0.28
      r.roundRect(x, y, w, h, 12 * s, THEME.state.hp)
      r.ctx.globalAlpha = 1
    }

    const cx = x + artW + 12 * s
    const cw = w - artW - 26 * s
    const ratio = Math.max(0, st.hp / u.maxHp)

    r.text(u.name, cx, y + 30 * s, {
      size: 17 * s,
      color: THEME.text.primary,
      weight: 500,
      baseline: 'middle',
    })
    r.text(`${Math.max(0, Math.round(st.hp))} / ${u.maxHp}`, x + w - pad, y + 30 * s, {
      size: FONT.small * s,
      color: ratio < 0.45 ? THEME.state.warning : THEME.text.secondary,
      align: 'right',
      baseline: 'middle',
    })

    const barY = y + 50 * s
    const barH = 9 * s
    r.roundRect(cx, barY, cw, barH, barH / 2, THEME.bg.raised)
    if (ratio > 0.001) {
      r.roundRect(cx, barY, Math.max(barH, cw * ratio), barH, barH / 2, hpColor(ratio, side))
    }

    let tagX = cx
    const tagY = y + 78 * s
    if (st.shield > 0.5) {
      const tw = 56 * s
      r.roundRect(tagX, tagY - 9 * s, tw, 18 * s, 9 * s, 'rgba(74,158,232,0.18)')
      r.text(`盾 ${Math.round(st.shield)}`, tagX + tw / 2, tagY, {
        size: FONT.tiny * s,
        color: THEME.xie.bright,
        align: 'center',
        baseline: 'middle',
      })
      tagX += tw + 6 * s
    }
    if (u.buff > 1) {
      r.text(`过载 ×${u.buff.toFixed(2)}`, tagX, tagY, {
        size: FONT.tiny * s,
        color: THEME.state.warning,
        baseline: 'middle',
      })
    }

    const resY = y + h - 22 * s
    if (side === 'ling') {
      r.text(`灵气 ${u.ling}/${u.maxLing}`, cx, resY, {
        size: FONT.tiny * s,
        color: accent.base,
        baseline: 'middle',
      })
      r.text(`能量 ${u.energy}/${u.maxEnergy}`, x + w - pad, resY, {
        size: FONT.tiny * s,
        color: THEME.xie.base,
        align: 'right',
        baseline: 'middle',
      })
    } else {
      r.text(`能量 ${u.energy}/${u.maxEnergy}`, cx, resY, {
        size: FONT.tiny * s,
        color: accent.base,
        baseline: 'middle',
      })
      r.text(u.energy >= 4 ? '可发动炮击' : '充能中', x + w - pad, resY, {
        size: FONT.tiny * s,
        color: u.energy >= 4 ? THEME.state.warning : THEME.text.muted,
        align: 'right',
        baseline: 'middle',
      })
    }
  }

  function drawSkillButtons(actor: Unit | null) {
    const skills = actor ? actor.skills.map((id) => SKILLS[id]) : []
    for (let i = 0; i < skillCells.length; i++) {
      const cell = skillCells[i]
      const sk: Skill | undefined = skills[i]
      if (!sk) continue
      const usable = actor ? canUse(actor, sk) : false
      const hot = usable && phase === 'input'

      r.roundRect(cell.x, cell.y, cell.w, cell.h, 10 * s, usable ? THEME.bg.raised : THEME.bg.surface)
      if (hot) {
        r.ctx.strokeStyle = actor!.side === 'ling' ? 'rgba(79,209,176,0.58)' : 'rgba(74,158,232,0.58)'
        r.ctx.lineWidth = 1
        r.ctx.beginPath()
        r.ctx.roundRect?.(cell.x + 0.5, cell.y + 0.5, cell.w - 1, cell.h - 1, 9.5 * s)
        r.ctx.stroke()
      }

      const cd = actor ? actor.cd[sk.id] ?? 0 : 0
      if (cd > 0) {
        // 冷却中只显示剩余回合，不叠技能名，避免两层文字糊在一起
        r.roundRect(cell.x, cell.y, cell.w, cell.h, 10 * s, 'rgba(11,14,19,0.86)')
        r.text(String(cd), cell.x + cell.w / 2, cell.y + cell.h / 2, {
          size: 21 * s,
          color: THEME.text.secondary,
          weight: 500,
          align: 'center',
          baseline: 'middle',
        })
        continue
      }

      r.text(sk.name, cell.x + cell.w / 2, cell.y + cell.h * 0.38, {
        size: 15 * s,
        color: usable ? THEME.text.primary : THEME.text.muted,
        align: 'center',
        baseline: 'middle',
      })

      const cost: string[] = []
      if (sk.cost.ling) cost.push(`灵 ${sk.cost.ling}`)
      if (sk.cost.energy) cost.push(`能 ${sk.cost.energy}`)
      r.text(cost.join(' · '), cell.x + cell.w / 2, cell.y + cell.h * 0.68, {
        size: FONT.tiny * s,
        color: usable ? THEME.text.secondary : THEME.text.muted,
        align: 'center',
        baseline: 'middle',
      })
    }
  }

  function spawnFx(kind: FxKind, x: number, y: number, color: string, dur: number) {
    fx.push({ kind, x, y, life: 1, max: dur, color })
  }

  function logLine(e: LogEntry): string {
    const nameOf = (id?: string) => (id ? battle.units.find((u) => u.id === id)?.name ?? '?' : '')
    const actor = nameOf(e.actor)
    const skill = e.skill ? SKILLS[e.skill]?.name ?? '' : ''
    if (e.damage !== undefined && e.damage > 0) return `${actor} · ${skill} → ${nameOf(e.target)}  -${e.damage}`
    if (e.heal !== undefined) return e.heal > 0 ? `${actor} · ${skill}  +${e.heal}` : `${actor} · ${skill} · 气血已满`
    if (e.shield !== undefined) return `${actor} · ${skill}  盾 +${e.shield}`
    if (e.note) return `${actor} · ${e.note}`
    return `${actor} · ${skill}`
  }

  function render(time: number) {
    const dt = lastT ? Math.min(60, time - lastT) : 16
    lastT = time
    syncShown()
    tick(dt)

    for (const [id, st] of shown) {
      const u = battle.units.find((x) => x.id === id)
      if (!u) continue
      st.hp += (u.hp - st.hp) * Math.min(1, dt / 90)
      st.shield += (u.shield - st.shield) * Math.min(1, dt / 90)
    }
    if (shake > 0.2) shake *= Math.pow(0.9, dt / 16)
    if (hitFlash > 0.01) hitFlash = Math.max(0, hitFlash - dt / 110)
    for (const e of Array.from(flash)) {
      const next = e[1] - dt / 200
      if (next <= 0) flash.delete(e[0])
      else flash.set(e[0], next)
    }
    for (const e of Array.from(lunge)) {
      const next = e[1] - dt / 320
      if (next <= 0) lunge.delete(e[0])
      else lunge.set(e[0], next)
    }

    r.clear(THEME.bg.base)
    const ctx = r.ctx
    ctx.save()
    if (shake > 0.4) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake * 0.6)

    // 顶部
    const actor = currentActor(battle)
    const canRetreat = !battle.over && phase !== 'over'
    r.text('‹ 撤退', backBtn.x, backBtn.y + backBtn.h / 2, {
      size: 13 * s,
      color: canRetreat ? THEME.text.secondary : THEME.text.muted,
      baseline: 'middle',
    })
    r.text(`第 ${battle.turn} 回合`, turnCell.x, turnCell.y + turnCell.h / 2, {
      size: FONT.small * s,
      color: THEME.text.secondary,
      baseline: 'middle',
    })
    const whose = battle.over ? '战斗结束' : actor?.side === 'ling' ? '你的回合' : '对方行动'
    r.text(whose, orderCell.x + orderCell.w, orderCell.y + orderCell.h / 2, {
      size: FONT.small * s,
      color: battle.over ? THEME.text.muted : actor?.side === 'ling' ? THEME.ling.bright : THEME.xie.bright,
      align: 'right',
      baseline: 'middle',
    })
    r.rect(0, topBar.y + topBar.h - 0.5, W, 0.5, THEME.bg.line)

    // 战场背景：铺满舞台区再压暗，保证记录文字仍然可读
    const bgKey = battleStage <= 1 ? 'scene0' : battleStage <= 3 ? 'scene1' : 'scene2'
    const bg = assets.get(bgKey)
    if (bg && bg.width > 0) {
      ctx.save()
      ctx.globalAlpha = 0.55
      const bw = stage.w
      const bh = stage.h
      const bs = Math.max(bw / bg.width, bh / bg.height)
      const bdw = bg.width * bs
      const bdh = bg.height * bs
      ctx.drawImage(bg, stage.x + (bw - bdw) / 2, stage.y + (bh - bdh) / 2, bdw, bdh)
      ctx.restore()
      ctx.globalAlpha = 0.5
      ctx.fillStyle = THEME.bg.base
      ctx.fillRect(stage.x, stage.y, stage.w, stage.h)
      ctx.globalAlpha = 1
    }

    // 战场
    const enemy = battle.units.find((u) => u.side === 'xie')!
    const ally = battle.units.find((u) => u.side === 'ling')!
    drawCard(enemy, enemyCard, 'xie')
    drawCard(ally, allyCard, 'ling')

    // 中央「势」：左灵右械，条越短代表那一方越危险
    const mid = powerCell.y + 15 * s
    const barW = 200 * s
    const barH = 5 * s
    const cx = W / 2
    const midGap = 8 * s
    const lr = Math.max(0, ally.hp / ally.maxHp)
    const xr = Math.max(0, enemy.hp / enemy.maxHp)

    if (lr > 0.002) {
      const len = (barW / 2) * lr
      r.roundRect(cx - midGap - len, mid - barH / 2, len, barH, barH / 2, THEME.ling.base)
      r.circle(cx - midGap - len, mid, barH * 0.75, THEME.ling.bright)
    }
    if (xr > 0.002) {
      const len = (barW / 2) * xr
      r.roundRect(cx + midGap, mid - barH / 2, len, barH, barH / 2, THEME.xie.base)
      r.circle(cx + midGap + len, mid, barH * 0.75, THEME.xie.bright)
    }
    r.text('灵', cx - barW / 2 - 16 * s, mid, {
      size: FONT.tiny * s,
      color: THEME.ling.dim,
      align: 'right',
      baseline: 'middle',
    })
    r.text('械', cx + barW / 2 + 16 * s, mid, {
      size: FONT.tiny * s,
      color: THEME.xie.dim,
      align: 'left',
      baseline: 'middle',
    })

    const diff = lr - xr
    const verdict = Math.abs(diff) < 0.15 ? '势均力敌' : diff > 0 ? '灵息尚盛' : '铁流压境'
    r.text(verdict, cx, mid + 24 * s, {
      size: FONT.tiny * s,
      color: Math.abs(diff) < 0.15 ? THEME.text.muted : diff > 0 ? THEME.ling.dim : THEME.xie.dim,
      align: 'center',
      baseline: 'middle',
    })

    // 战斗记录：时间线样式，填满中段空白，也方便回看上一回合发生了什么
    r.rect(logCell.x, logCell.y + 2 * s, 1, Math.max(0, logCell.h - 4 * s), 'rgba(42,51,65,0.9)')
    const lh = 21 * s
    const maxLines = Math.max(1, Math.floor((logCell.h - 6 * s) / lh))
    const lines = battle.log.slice(-maxLines)
    // 底部留出 58px 作为飘字区，避免记录文字和伤害数字重叠
    const startY = logCell.y + logCell.h - 58 * s - lines.length * lh
    if (lines.length === 0) {
      r.text('战斗开始', logCell.x + 12 * s, startY + lh / 2, {
        size: 11.5 * s,
        color: THEME.text.muted,
        baseline: 'middle',
      })
    }
    lines.forEach((e, i) => {
      r.text(logLine(e), logCell.x + 12 * s, startY + i * lh + lh / 2, {
        size: 11.5 * s,
        color: i === lines.length - 1 ? THEME.text.secondary : THEME.text.muted,
        baseline: 'middle',
        maxWidth: logCell.w - 18 * s,
      })
    })

    // 技能特效
    for (const f of fx) {
      f.life -= dt / f.max
      const p = 1 - Math.max(0, f.life)
      const a = Math.max(0, f.life)
      ctx.globalAlpha = a

      if (f.kind === 'slash') {
        const len = 150 * s
        const x0 = f.x - len * 0.5 + p * len * 0.35
        const y0 = f.y - 44 * s
        const x1 = x0 + len * 0.55
        const y1 = y0 + 88 * s
        ctx.save()
        ctx.shadowColor = f.color
        ctx.shadowBlur = 16 * s
        ctx.strokeStyle = f.color
        ctx.lineWidth = (9 - p * 6.5) * s
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y1)
        ctx.stroke()
        // 内芯更亮，制造能量感
        ctx.shadowBlur = 0
        ctx.strokeStyle = 'rgba(255,255,255,0.95)'
        ctx.lineWidth = Math.max(1, (3.5 - p * 2.8) * s)
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y1)
        ctx.stroke()
        ctx.restore()
      } else if (f.kind === 'ring') {
        const rad = (8 + p * 64) * s
        ctx.save()
        ctx.shadowColor = f.color
        ctx.shadowBlur = 12 * s
        ctx.strokeStyle = f.color
        ctx.lineWidth = (4 - p * 3) * s
        ctx.beginPath()
        ctx.arc(f.x, f.y, rad, 0, Math.PI * 2)
        ctx.stroke()
        ctx.restore()
      } else if (f.kind === 'spark') {
        ctx.fillStyle = f.color
        for (let i = 0; i < 7; i++) {
          const ang = (i / 7) * Math.PI * 2
          const px = f.x + Math.cos(ang) * 22 * s
          const py = f.y - p * 56 * s + Math.sin(ang) * 7 * s
          ctx.beginPath()
          ctx.arc(px, py, Math.max(0.8, 3 - p * 1.6) * s, 0, Math.PI * 2)
          ctx.fill()
        }
      } else {
        const rad = (6 + p * 52) * s
        ctx.strokeStyle = f.color
        ctx.lineWidth = (5 - p * 3.6) * s
        ctx.beginPath()
        ctx.arc(f.x, f.y, rad, 0, Math.PI * 2)
        ctx.stroke()
        ctx.lineWidth = 2 * s
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2 + 0.3
          ctx.beginPath()
          ctx.moveTo(f.x + Math.cos(ang) * rad * 0.85, f.y + Math.sin(ang) * rad * 0.85)
          ctx.lineTo(f.x + Math.cos(ang) * rad * 1.2, f.y + Math.sin(ang) * rad * 1.2)
          ctx.stroke()
        }
      }
      ctx.globalAlpha = 1
    }
    for (let i = fx.length - 1; i >= 0; i--) if (fx[i].life <= 0) fx.splice(i, 1)

    // 飘字
    for (const f of floats) {
      f.life -= dt
      f.y += (f.vy * 46 * dt) / 1000
      const a = Math.max(0, f.life / f.max)
      ctx.globalAlpha = a
      // 先描一圈暗边再填色，压在任何底色上都读得清
      ctx.font = `500 ${Math.round(23 * s)}px "PingFang SC","Microsoft YaHei",sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.strokeStyle = 'rgba(8,10,14,0.88)'
      ctx.lineWidth = 4 * s
      ctx.strokeText(f.text, f.x, f.y)
      ctx.fillStyle = f.color
      ctx.fillText(f.text, f.x, f.y)
      ctx.globalAlpha = 1
    }
    floats = floats.filter((f) => f.life > 0)

    // 操作区：永远展示己方技能，敌方回合只是置灰
    r.rect(0, actionBar.y - 0.5, W, 0.5, THEME.bg.line)

    if (showSkillHint && battle.turn <= 1 && !battle.over) {
      const pulse = 0.55 + 0.45 * Math.sin(time * 0.004)
      r.text('点下方技能出招', W / 2, actionBar.y - 16 * s, {
        size: 12 * s,
        color: `rgba(123,240,208,${pulse.toFixed(2)})`,
        align: 'center',
        baseline: 'middle',
      })
    }
    drawSkillButtons(ally)

    const canAct = phase === 'input' && !battle.over
    r.roundRect(chargeBtn.x, chargeBtn.y, chargeBtn.w, chargeBtn.h, 9 * s, canAct ? THEME.bg.surface : THEME.bg.surface)
    r.ctx.strokeStyle = canAct ? 'rgba(232,193,112,0.35)' : 'rgba(42,51,65,1)'
    r.ctx.lineWidth = 1
    r.ctx.beginPath()
    r.ctx.roundRect?.(chargeBtn.x + 0.5, chargeBtn.y + 0.5, chargeBtn.w - 1, chargeBtn.h - 1, 8.5 * s)
    r.ctx.stroke()
    r.text('蓄力 · 灵气+2 能量+3', chargeBtn.x + chargeBtn.w / 2, chargeBtn.y + chargeBtn.h / 2, {
      size: FONT.body * s,
      color: canAct ? THEME.text.gold : THEME.text.muted,
      align: 'center',
      baseline: 'middle',
    })

    // 结算
    if (phase === 'over') {
      r.rect(0, 0, W, H, 'rgba(8,10,14,0.82)')
      const win = battle.winner === 'ling'
      r.text(win ? '胜' : battle.winner === 'draw' ? '平' : '败', W / 2, H / 2 - 106 * s, {
        size: 54 * s,
        color: win ? THEME.ling.bright : THEME.text.muted,
        weight: 500,
        align: 'center',
        baseline: 'middle',
      })
      r.text(win ? `用了 ${battle.turn} 回合` : '山门未破，再来一次', W / 2, H / 2 + 4 * s, {
        size: FONT.small * s,
        color: THEME.text.muted,
        align: 'center',
        baseline: 'middle',
      })
      if (battle.winner === 'xie' && !revived) {
        r.roundRect(reviveBtn.x, reviveBtn.y, reviveBtn.w, reviveBtn.h, 10 * s, 'rgba(232,193,112,0.22)')
        r.text('看视频 · 原地复活', reviveBtn.x + reviveBtn.w / 2, reviveBtn.y + reviveBtn.h / 2, {
          size: 14 * s,
          color: THEME.text.gold,
          weight: 500,
          align: 'center',
          baseline: 'middle',
        })
      }
      r.roundRect(retryBtn.x, retryBtn.y, retryBtn.w, retryBtn.h, 10 * s, 'rgba(79,209,176,0.5)')
      r.text('再战', retryBtn.x + retryBtn.w / 2, retryBtn.y + retryBtn.h / 2, {
        size: 15 * s,
        color: THEME.ling.bright,
        weight: 500,
        align: 'center',
        baseline: 'middle',
      })
      r.roundRect(exitBtn.x, exitBtn.y, exitBtn.w, exitBtn.h, 10 * s, THEME.bg.raised)
      r.text('回山门', exitBtn.x + exitBtn.w / 2, exitBtn.y + exitBtn.h / 2, {
        size: 15 * s,
        color: THEME.text.secondary,
        align: 'center',
        baseline: 'middle',
      })
    }

    ctx.restore()

    if (hitFlash > 0.01) {
      ctx.globalAlpha = hitFlash * 0.06
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, W, H)
      ctx.globalAlpha = 1
    }
  }

  reset()

  if (!p.isWechat) {
    ;(globalThis as any).__BATTLE = {
      skillCells,
      chargeBtn,
      backBtn,
      tap,
      get battle() {
        return battle
      },
      reviveBtn,
      retryBtn,
      exitBtn,
      get phase() {
        return phase
      },
      /** 调试用：直接判定胜利，用于验证结算与奖励回流 */
      win() {
        const foe = battle.units.find((u) => u.side === 'xie')
        if (foe) foe.hp = 0
        battle.over = true
        battle.winner = 'ling'
      },
    }
  }

  return { render, tap, reset, setup }
}
