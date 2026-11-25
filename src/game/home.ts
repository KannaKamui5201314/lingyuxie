import { Platform } from '../core/platform'
import { Audio } from '../core/audio'
import { Assets } from '../core/assets'
import { Ads } from '../core/ads'
import { Renderer } from '../core/renderer'
import { LayoutNode, layout, node } from '../core/layout'
import { THEME } from '../ui/theme'
import { Counter, clamp01, ease, press } from '../ui/motion'
import { bar, button, chip, fillRR, icon, panel, ring, rgba, rrPath, TONES } from '../ui/kit'
import type { IconKind } from '../ui/kit'
import {
  Sect,
  Disciple,
  Stage,
  OfflineGain,
  CHECKIN_REWARDS,
  atPeak,
  balanceOf,
  breakthrough,
  breakthroughCost,
  MAX_DISCIPLES,
  RECRUIT_COST,
  SHARE_REWARD_STONES,
  canRecruit,
  recruitDisciple,
  canBreakthrough,
  canCheckin,
  checkinDay,
  currentStage,
  doCheckin,
  doShare,
  shareLeft,
  formatDuration,
  isStageUnlocked,
  pathLabel,
  powerOf,
  realmName,
  realmNeed,
} from './sect'

const TABS = ['山门', '弟子', '功法', '械库']
const ACT_NAMES = ['灵潮将至', '矿脉回响', '虚空之上']

function hit(n: LayoutNode, x: number, y: number): boolean {
  return x >= n.x && x <= n.x + n.w && y >= n.y && y <= n.y + n.h
}

function fmt(n: number): string {
  if (n < 1000) return String(n)
  return `${Math.floor(n / 1000)},${String(n % 1000).padStart(3, '0')}`
}

export function createHomeScene(
  p: Platform,
  r: Renderer,
  s: number,
  sect: Sect,
  onSortie: (d: Disciple, stage: Stage) => void,
  onDirty: () => void,
  audio: Audio,
  assets: Assets,
  ads: Ads,
) {
  const W = p.width
  const H = p.height
  const rootH = H - p.safeTop - p.safeBottom

  let tab = 0
  let view: 'tabs' | 'stages' = 'tabs'
  let cardNodes: LayoutNode[] = []
  let stageNodes: LayoutNode[] = []
  let actionBtn: LayoutNode | null = null
  let backBtn: LayoutNode | null = null
  /** 18 关一次铺下来会超出屏幕、后面的关卡点不到，所以按幕分页 */
  const STAGE_PAGE = 6
  let stagePage = 0
  let pagePrev: LayoutNode | null = null
  let pageNext: LayoutNode | null = null

  const root = node({ dir: 'column' })
  const topBar = node({ dir: 'row', h: 56 * s, pad: [0, 18 * s], align: 'center' })
  const resGroup = node({ dir: 'row', gap: 8 * s, grow: 1, h: 24 * s })
  const resCells = [0, 1, 2].map(() => node({ grow: 1 }))
  resGroup.children = resCells
  topBar.children = [resGroup]

  const content = node({ dir: 'column', grow: 1, pad: [22 * s, 20 * s, 12 * s], gap: 12 * s })

  const navBar = node({ dir: 'row', h: 58 * s, align: 'center', justify: 'around' })
  const navCells = TABS.map(() => node({ w: 70 * s, h: 42 * s }))
  navBar.children = navCells

  root.children = [topBar, content, navBar]

  let panelNodes: Record<string, LayoutNode> = {}
  let statCellNodes: LayoutNode[] = []
  let recentCellNodes: LayoutNode[] = []
  let toastText = ''
  let toastAt = 0
  let offline: OfflineGain | null = null
  let collectBtn: LayoutNode | null = null
  let doubleBtn: LayoutNode | null = null
  let checkinDouble: LayoutNode | null = null
  let checkinOpen = false
  let checkinBtn: LayoutNode | null = null
  let checkinEntry: LayoutNode | null = null
  let shareEntry: LayoutNode | null = null
  let recruitBtn: LayoutNode | null = null

  /** 资源数字滚动：数值变化时滚过去，而不是直接跳 */
  const stonesC = new Counter(sect.stones)
  const insightC = new Counter(sect.insight)
  const coresC = new Counter(sect.cores)
  /** 面板内容进场、弹窗进场的起点时间 */
  let contentAt = Date.now() - 600
  let modalAt = Date.now()
  let lastDrawAt = Date.now()

  /** 当前进度在第几幕，用于标题与关卡分组 */
  function actInfo(): { act: number; name: string } {
    const cur = sect.stages.findIndex((st) => !st.cleared)
    const idx = cur < 0 ? sect.stages.length - 1 : cur
    const act = Math.max(1, Math.min(3, Math.floor(idx / 6) + 1))
    return { act, name: ACT_NAMES[act - 1] }
  }

  function showOffline(g: OfflineGain) {
    offline = g
    modalAt = Date.now()
    collectBtn = node({ h: 44 * s })
    doubleBtn = node({ h: 44 * s })
    const by = H / 2 + 66 * s
    layout(collectBtn, W / 2 - 100 * s, by, 96 * s, 44 * s)
    layout(doubleBtn, W / 2 + 4 * s, by, 96 * s, 44 * s)
  }

  function toast(t: string) {
    toastText = t
    toastAt = Date.now()
  }

  function stagePages(): number {
    return Math.max(1, Math.ceil(sect.stages.length / STAGE_PAGE))
  }

  function openStages() {
    // 直接翻到当前进度所在的那一页
    const cur = sect.stages.findIndex((st) => !st.cleared)
    const idx = cur < 0 ? sect.stages.length - 1 : cur
    stagePage = Math.max(0, Math.min(stagePages() - 1, Math.floor(idx / STAGE_PAGE)))
    view = 'stages'
    rebuild()
  }

  function buildSectPanel(): LayoutNode[] {
    const title = node({ h: 34 * s })
    const sub = node({ h: 18 * s })
    const divider = node({ h: 1 })
    const stats = node({ dir: 'row', h: 64 * s, gap: 10 * s })
    const statCells = [0, 1, 2].map(() => node({ grow: 1, h: 64 * s }))
    stats.children = statCells

    const balRow = node({ dir: 'row', h: 26 * s, align: 'center', gap: 8 * s })
    const balL = node({ w: 46 * s, h: 26 * s })
    const balTrack = node({ grow: 1, h: 6 * s })
    const balR = node({ w: 46 * s, h: 26 * s })
    balRow.children = [balL, balTrack, balR]

    const goalCell = node({ h: 58 * s })
    const recentTitle = node({ h: 22 * s })
    const recentList = node({ dir: 'column', gap: 8 * s, h: 3 * 21 * s + 2 * 8 * s }, [])
    const recentCells: LayoutNode[] = []
    for (let i = 0; i < 3; i++) {
      const c = node({ h: 21 * s })
      recentCells.push(c)
      recentList.children!.push(c)
    }

    const spacer = node({ grow: 1 })
    const entryRow = node({ dir: 'row', h: 46 * s, gap: 10 * s })
    const entry = node({ grow: 1, h: 46 * s })
    const share = node({ grow: 1, h: 46 * s })
    entryRow.children = [entry, share]
    const btn = node({ h: 52 * s })
    actionBtn = btn
    checkinEntry = entry
    shareEntry = share

    const kids = [title, sub, divider, stats, balRow, goalCell, recentTitle, recentList, spacer, entryRow, btn]
    panelNodes = { title, sub, divider, balRow, balL, balTrack, balR, goalCell, recentTitle }
    statCellNodes = statCells
    recentCellNodes = recentCells
    return kids
  }

  function buildDisciplePanel(): LayoutNode[] {
    const title = node({ dir: 'row', h: 30 * s, align: 'center' })
    const titleText = node({ grow: 1, h: 30 * s })
    const recBtn = node({ w: 104 * s, h: 30 * s })
    title.children = [titleText, recBtn]
    recruitBtn = recBtn
    const rowH = 78 * s
    const g = 7 * s
    const list = node(
      { dir: 'column', gap: g, h: rowH * sect.disciples.length + g * Math.max(0, sect.disciples.length - 1) },
      [],
    )
    cardNodes = []
    for (let i = 0; i < sect.disciples.length; i++) {
      const c = node({ h: rowH })
      cardNodes.push(c)
      list.children!.push(c)
    }
    panelNodes = { title: titleText }
    return [title, list]
  }

  function buildListPanel(kind: 'art' | 'machine'): LayoutNode[] {
    const items = kind === 'art' ? sect.arts : sect.machines
    const title = node({ h: 30 * s })
    const rowH = 84 * s
    const g = 10 * s
    const list = node({ dir: 'column', gap: g, h: rowH * items.length + g * Math.max(0, items.length - 1) }, [])
    cardNodes = []
    for (let i = 0; i < items.length; i++) {
      const c = node({ h: rowH })
      cardNodes.push(c)
      list.children!.push(c)
    }
    panelNodes = { title }
    return [title, list]
  }

  function buildStagesPanel(): LayoutNode[] {
    const header = node({ dir: 'row', h: 40 * s, align: 'center', gap: 8 * s })
    const back = node({ w: 48 * s, h: 34 * s })
    const title = node({ grow: 1, h: 34 * s })
    const prev = node({ w: 30 * s, h: 34 * s })
    const next = node({ w: 30 * s, h: 34 * s })
    header.children = [back, title, prev, next]

    const pages = stagePages()
    stagePage = Math.max(0, Math.min(pages - 1, stagePage))
    const start = stagePage * STAGE_PAGE
    const count = Math.max(0, Math.min(STAGE_PAGE, sect.stages.length - start))

    const rowH = 82 * s
    const list = node({ dir: 'column', h: rowH * Math.max(1, count) }, [])
    stageNodes = []
    for (let i = 0; i < count; i++) {
      const c = node({ h: rowH })
      stageNodes.push(c)
      list.children!.push(c)
    }

    backBtn = back
    pagePrev = prev
    pageNext = next
    panelNodes = { title }
    return [header, list]
  }

  function rebuild() {
    cardNodes = []
    stageNodes = []
    actionBtn = null
    backBtn = null
    pagePrev = null
    pageNext = null
    checkinEntry = null
    shareEntry = null
    recruitBtn = null
    let kids: LayoutNode[]
    if (view === 'stages') kids = buildStagesPanel()
    else if (tab === 0) kids = buildSectPanel()
    else if (tab === 1) kids = buildDisciplePanel()
    else if (tab === 2) kids = buildListPanel('art')
    else kids = buildListPanel('machine')
    content.children = kids
    layout(root, 0, p.safeTop, W, rootH)
    contentAt = Date.now()
  }

  function tapped(x: number, y: number): void {
    if (checkinOpen) {
      if (checkinDouble && hit(checkinDouble, x, y)) {
        audio.play('tap', 0.5)
        ads.showRewarded().then((outcome) => {
          const res = doCheckin(sect)
          if (res && outcome === 'rewarded') {
            sect.insight += res.reward.insight
            sect.stones += res.reward.stones
            sect.cores += res.reward.cores
            audio.play('win', 0.75)
            p.vibrate(20)
            onDirty()
            toast(`双倍 · 第 ${res.day} 天｜修为 +${res.reward.insight * 2} 灵石 +${res.reward.stones * 2}`)
          } else if (res) {
            onDirty()
            toast(`第 ${res.day} 天 · 修为 +${res.reward.insight} 灵石 +${res.reward.stones}`)
          } else if (outcome === 'unavailable') {
            toast('广告暂时加载不出来，稍后再试')
          }
          checkinOpen = false
          checkinBtn = null
          checkinDouble = null
          rebuild()
        })
        return
      }
      if (checkinBtn && hit(checkinBtn, x, y)) {
        const res = doCheckin(sect)
        checkinOpen = false
        checkinBtn = null
        checkinDouble = null
        if (res) {
          p.vibrate(18)
          audio.play('win', 0.7)
          rebuild()
          onDirty()
          toast(`第 ${res.day} 天 · 修为 +${res.reward.insight} 灵石 +${res.reward.stones}${res.reward.cores ? ' 机关核 +' + res.reward.cores : ''}`)
        }
      }
      // 点空白处也能关，不把人困在弹窗里
      checkinOpen = false
      checkinBtn = null
      checkinDouble = null
      return
    }

    if (offline) {
      if (doubleBtn && hit(doubleBtn, x, y)) {
        const g = offline
        audio.play('tap', 0.5)
        ads.showRewarded().then((outcome) => {
          if (outcome === 'rewarded') {
            sect.insight += g.insight
            sect.stones += g.stones
            audio.play('win', 0.75)
            p.vibrate(20)
            onDirty()
            toast(`双倍 · 修为 +${g.insight * 2} 灵石 +${g.stones * 2}`)
          } else if (outcome === 'unavailable') {
            toast('广告暂时加载不出来，稍后再试')
          }
          offline = null
          collectBtn = null
          doubleBtn = null
          rebuild()
        })
        return
      }
      if (collectBtn && hit(collectBtn, x, y)) {
        offline = null
        collectBtn = null
        audio.play('shield', 0.5)
        rebuild()
      }
      return
    }

    for (let i = 0; i < navCells.length; i++) {
      if (hit(navCells[i], x, y)) {
        audio.play('tap', 0.5)
        view = 'tabs'
        if (tab !== i) tab = i
        if (i === 1 && sect.guide === 2) {
          sect.guide = 3
          onDirty()
        }
        rebuild()
        return
      }
    }

    if (view === 'stages') {
      if (backBtn && hit(backBtn, x, y)) {
        audio.play('tap', 0.5)
        view = 'tabs'
        rebuild()
        return
      }
      if (pagePrev && hit(pagePrev, x, y) && stagePage > 0) {
        audio.play('tap', 0.5)
        stagePage--
        rebuild()
        return
      }
      if (pageNext && hit(pageNext, x, y) && stagePage < stagePages() - 1) {
        audio.play('tap', 0.5)
        stagePage++
        rebuild()
        return
      }
      for (let i = 0; i < stageNodes.length; i++) {
        if (!hit(stageNodes[i], x, y)) continue
        const gi = stagePage * STAGE_PAGE + i
        if (!isStageUnlocked(sect, gi)) {
          toast('先推演上一相，才能走到这里')
          audio.play('hit', 0.45)
          return
        }
        audio.play('tap', 0.55)
        const d = sect.disciples[0]
        if (d) onSortie(d, sect.stages[gi])
        return
      }
      return
    }

    if (tab === 0) {
      if (shareEntry && hit(shareEntry, x, y)) {
        if (shareLeft(sect) <= 0) {
          toast('今日分享次数用完了，明天再来')
          return
        }
        audio.play('tap', 0.5)
        // 微信不返回分享结果，行业惯例是调用即给奖励，靠次数上限兜底
        p.share('昆仑山门已开，来与我一同推演因果')
        if (doShare(sect)) {
          onDirty()
          rebuild()
          toast(`分享成功 · 灵石 +${SHARE_REWARD_STONES}（今日还剩 ${shareLeft(sect)} 次）`)
        }
        return
      }
      if (checkinEntry && hit(checkinEntry, x, y)) {
        audio.play('tap', 0.5)
        checkinOpen = true
        modalAt = Date.now()
        checkinBtn = node({ h: 44 * s })
        checkinDouble = node({ h: 44 * s })
        const cy2 = H / 2 + 78 * s
        layout(checkinBtn, W / 2 - 100 * s, cy2, 96 * s, 44 * s)
        layout(checkinDouble, W / 2 + 4 * s, cy2, 96 * s, 44 * s)
        return
      }
      if (actionBtn && hit(actionBtn, x, y)) {
        audio.play('tap', 0.55)
        openStages()
      }
      return
    }

    // 招募按钮在标题行，不属于任何卡片，必须在循环外判定
    if (tab === 1 && recruitBtn && hit(recruitBtn, x, y)) {
      const chk = canRecruit(sect)
      if (!chk.ok) {
        toast(chk.reason ?? '眼下无法招募')
        return
      }
      const nd = recruitDisciple(sect)
      if (nd) {
        audio.play('win', 0.72)
        p.vibrate(20)
        onDirty()
        rebuild()
        toast(`招募到 ${nd.name} · ${realmName(nd)} · ${pathLabel(nd.path)}`)
      }
      return
    }

    for (let i = 0; i < cardNodes.length; i++) {
      if (!hit(cardNodes[i], x, y)) continue
      if (tab === 1) {
        const d = sect.disciples[i]
        if (!d) break
        const card = cardNodes[i]
        const btnW = 54 * s
        const bx = card.x + card.w - 14 * s - btnW
        const by = card.y + 56 * s
        if (canBreakthrough(d) && x >= bx && x <= bx + btnW && y >= by && y <= by + 22 * s) {
          const cost = breakthroughCost(d)
          if (breakthrough(d, sect)) {
            p.vibrate(20)
            audio.play('win', 0.65)
            rebuild()
            onDirty()
            toast(`${d.name} 突破至 ${realmName(d)}`)
          } else {
            toast(`灵石不足，突破需 ${cost}`)
            audio.play('hit', 0.45)
          }
          break
        }
        const st = currentStage(sect)
        if (st) {
          audio.play('tap', 0.55)
          onSortie(d, st)
        }
      } else if (tab === 2) {
        const a = sect.arts[i]
        if (a && !a.learned) {
          if (sect.insight >= a.cost) {
            a.learned = true
            sect.insight -= a.cost
            p.vibrate(15)
            audio.play('heal', 0.6)
            rebuild()
            onDirty()
            toast(`已习得「${a.name}」· 塔威 +3%`)
          } else {
            toast(`修为不足，还差 ${a.cost - Math.floor(sect.insight)}`)
            audio.play('hit', 0.45)
          }
        }
      } else if (tab === 3) {
        const m = sect.machines[i]
        if (m && !m.built) {
          if (sect.stones >= m.cost) {
            m.built = true
            sect.stones -= m.cost
            p.vibrate(15)
            audio.play('shield', 0.6)
            rebuild()
            onDirty()
            toast(`已造「${m.name}」· 塔威 +3%`)
          } else {
            toast(`灵石不足，还差 ${m.cost - sect.stones}`)
            audio.play('hit', 0.45)
          }
        }
      }
      break
    }
  }

  function drawTopBar() {
    const ctx = r.ctx
    const bottom = topBar.y + topBar.h
    const bg = ctx.createLinearGradient(0, 0, 0, bottom)
    bg.addColorStop(0, '#151B24')
    bg.addColorStop(1, THEME.bg.base)
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, bottom)
    r.rect(0, bottom, W, 1, 'rgba(255,255,255,0.035)')

    const items = [
      { k: 'coin' as IconKind, color: THEME.text.gold, v: stonesC.display },
      { k: 'spark' as IconKind, color: THEME.ling.bright, v: insightC.display },
      { k: 'gear' as IconKind, color: THEME.xie.bright, v: coresC.display },
    ]
    resCells.forEach((c, i) => {
      const it = items[i]
      const x = c.x + 1
      const y = topBar.y + 9 * s
      const h = topBar.h - 18 * s
      panel(r, x, y, c.w - 2, h, h / 2, {
        fill: 'rgba(255,255,255,0.035)',
        stroke: 'rgba(255,255,255,0.05)',
        highlight: false,
        shadow: false,
      })
      icon(r, it.k, x + 13 * s, y + h / 2, 10.5 * s, it.color, 1.4)
      r.text(fmt(it.v), x + c.w - 13 * s, y + h / 2 + 0.5, {
        size: 12.5 * s,
        color: it.color,
        weight: 500,
        align: 'right',
        baseline: 'middle',
      })
    })
  }

  function drawSectPanel(time: number) {
    const { title, sub, divider, balRow, balL, balTrack, balR, goalCell, recentTitle } = panelNodes
    const statCells = statCellNodes
    const btn = actionBtn!
    const ctx = r.ctx

    // 标题：左侧竖条 + 主标题 + 幕次标签
    fillRR(ctx, title.x, title.y + 9 * s, 3 * s, 21 * s, 1.5 * s, THEME.ling.base)
    r.text('昆仑山门', title.x + 12 * s, title.y + title.h * 0.72, {
      size: 24 * s,
      color: THEME.text.primary,
      weight: 500,
      baseline: 'alphabetic',
    })
    const act = actInfo()
    const clearedCount = sect.stages.filter((st) => st.cleared).length
    const actW = 58 * s
    chip(r, title.x + title.w - actW, title.y + title.h * 0.26, actW, 20 * s, `第${['一', '二', '三'][act.act - 1]}幕`, THEME.text.gold, 10 * s)

    r.text(act.name, sub.x, sub.y + sub.h / 2, {
      size: 11.5 * s,
      color: THEME.text.secondary,
      baseline: 'middle',
    })
    r.text(`${clearedCount} / ${sect.stages.length}`, sub.x + title.w, sub.y + sub.h / 2, {
      size: 10.5 * s,
      color: THEME.text.muted,
      align: 'right',
      baseline: 'middle',
    })

    // 分割线：金色渐隐
    const dg = ctx.createLinearGradient(divider.x, 0, divider.x + divider.w, 0)
    dg.addColorStop(0, 'rgba(232,193,112,0.45)')
    dg.addColorStop(0.45, 'rgba(232,193,112,0.12)')
    dg.addColorStop(1, 'rgba(232,193,112,0)')
    ctx.fillStyle = dg
    ctx.fillRect(divider.x, divider.y, divider.w, 1)

    const learnedArts = sect.arts.filter((a) => a.learned).length
    const builtMachines = sect.machines.filter((m) => m.built).length
    const statsData = [
      { v: String(sect.disciples.length), l: '门下弟子', c: THEME.ling.bright, ic: 'user' as IconKind },
      { v: `${learnedArts}/${sect.arts.length}`, l: '已习功法', c: THEME.text.gold, ic: 'book' as IconKind },
      { v: `${builtMachines}/${sect.machines.length}`, l: '已造器械', c: THEME.xie.bright, ic: 'gear' as IconKind },
    ]
    statCells.forEach((c, i) => {
      const d = statsData[i]
      panel(r, c.x, c.y, c.w, c.h, 12 * s)
      icon(r, d.ic, c.x + 15 * s, c.y + 15 * s, 11 * s, rgba(d.c, 0.7), 1.3)
      r.text(d.v, c.x + 12 * s, c.y + c.h * 0.52, {
        size: 19 * s,
        color: d.c,
        weight: 500,
        baseline: 'middle',
      })
      r.text(d.l, c.x + 12 * s, c.y + c.h * 0.82, {
        size: 9.5 * s,
        color: THEME.text.muted,
        baseline: 'middle',
      })
    })

    // 灵械配比：从灵到械的渐变色带，圆点标出当前位置
    const lingRatio = balanceOf(sect)
    const cyMid = balRow.y + balRow.h / 2
    const lPct = Math.round(lingRatio * 100)
    r.text(`灵 ${lPct}`, balL.x, cyMid, {
      size: 10 * s,
      color: THEME.ling.base,
      baseline: 'middle',
    })
    r.text(`械 ${100 - lPct}`, balR.x + balR.w, cyMid, {
      size: 10 * s,
      color: THEME.xie.base,
      align: 'right',
      baseline: 'middle',
    })
    const tx = balTrack.x
    const tw = balTrack.w
    const th = 5 * s
    fillRR(ctx, tx, cyMid - th / 2, tw, th, th / 2, THEME.bg.raised)
    const tg = ctx.createLinearGradient(tx, 0, tx + tw, 0)
    tg.addColorStop(0, THEME.ling.base)
    tg.addColorStop(0.55, '#5FBFC9')
    tg.addColorStop(1, THEME.xie.base)
    fillRR(ctx, tx, cyMid - th / 2, Math.max(th, tw * lingRatio), th, th / 2, tg)
    fillRR(ctx, tx + tw / 2 - 0.5, cyMid - 4 * s, 1, 8 * s, 0.5, 'rgba(11,14,19,0.55)')
    const knobX = tx + tw * lingRatio
    r.circle(knobX, cyMid, 4.5 * s, THEME.bg.deep)
    ring(r, knobX, cyMid, 4.5 * s, 'rgba(230,233,239,0.85)', 1.2 * s)

    panel(r, goalCell.x, goalCell.y, goalCell.w, goalCell.h, 12 * s, {
      fill: 'rgba(79,209,176,0.06)',
      stroke: 'rgba(79,209,176,0.16)',
      accent: 'ling',
    })
    // 目标随幕次走，而不是一句永远不变的闲话
    const goals = [
      '守住山门石阶，查清叛门弟子为何而来。',
      '深入矿脉，截断机傀的自铸炉心。',
      '封住虚空裂隙，别让虫群踏进山门。',
    ]
    const nextStageNow = sect.stages.find((st) => !st.cleared)
    const goalName = nextStageNow ? nextStageNow.name.split('·')[1]?.trim() ?? nextStageNow.name : ''
    r.text(nextStageNow ? `当前目标 · 下一相「${goalName}」` : '当前目标 · 三幕已尽', goalCell.x + 14 * s, goalCell.y + 14 * s, {
      size: 9.5 * s,
      color: THEME.ling.bright,
      baseline: 'middle',
    })
    r.wrapText(
      nextStageNow ? goals[act.act - 1] : '三幕已尽，可重演旧相磨砺阵势。',
      goalCell.x + 14 * s,
      goalCell.y + 24 * s,
      goalCell.w - 28 * s,
      { size: 12 * s, color: THEME.text.secondary, lineHeight: 17 * s },
    )

    r.text('山门近况', recentTitle.x, recentTitle.y + recentTitle.h / 2, {
      size: 10 * s,
      color: THEME.text.muted,
      baseline: 'middle',
    })
    // 山门近况改成真实状态，而不是三句永远不变的闲话
    const topDisciple = sect.disciples.reduce((a, b) => (b.realmIndex > a.realmIndex ? b : a), sect.disciples[0])
    const readyOne = sect.disciples.find((d) => canBreakthrough(d))
    const nextStage = sect.stages.find((st) => !st.cleared)
    const recents = [
      clearedCount === 0
        ? '试剑石前尚无战绩，今日便可推演第一相'
        : nextStage
          ? `已破 ${clearedCount} 相 · 下一相「${nextStage.name}」`
          : `已破 ${clearedCount} 相 · 三幕已尽，可重演旧相`,
      topDisciple ? `${sect.disciples.length} 名弟子在册 · ${topDisciple.name} 已至${realmName(topDisciple)}` : '门下暂无人手',
      readyOne ? `${readyOne.name} 修为已满，可去「弟子」突破` : canCheckin(sect) ? '今日尚未签到，可在下方领取' : '灵脉平稳，修为与灵石都在增长',
    ]
    recentCellNodes.forEach((c, i) => {
      if (!recents[i]) return
      r.circle(c.x + 3 * s, c.y + c.h / 2, 2 * s, 'rgba(232,193,112,0.55)')
      r.text(recents[i], c.x + 14 * s, c.y + c.h / 2, {
        size: 12 * s,
        color: THEME.text.secondary,
        baseline: 'middle',
      })
    })

    const entry = checkinEntry
    if (entry) {
      const can = canCheckin(sect)
      const held = press.holding(entry) || press.flash(entry)
      panel(r, entry.x, entry.y, entry.w, entry.h, 12 * s, {
        fill: held ? 'rgba(255,255,255,0.07)' : THEME.bg.surface,
        accent: can ? 'gold' : undefined,
      })
      icon(r, 'calendar', entry.x + 19 * s, entry.y + entry.h / 2, 12 * s, can ? THEME.ling.bright : THEME.text.muted, 1.4)
      r.text('签到', entry.x + 33 * s, entry.y + entry.h / 2, {
        size: 12.5 * s,
        color: can ? THEME.text.primary : THEME.text.muted,
        baseline: 'middle',
      })
      if (can) {
        r.circle(entry.x + 60 * s, entry.y + 14 * s, 2.4 * s, THEME.state.hp)
        r.text(`第 ${checkinDay(sect)} 天`, entry.x + entry.w - 12 * s, entry.y + entry.h / 2, {
          size: 10.5 * s,
          color: THEME.text.gold,
          align: 'right',
          baseline: 'middle',
        })
      } else {
        r.text('已签', entry.x + entry.w - 12 * s, entry.y + entry.h / 2, {
          size: 10.5 * s,
          color: THEME.text.muted,
          align: 'right',
          baseline: 'middle',
        })
      }
    }

    const shareNode = shareEntry
    if (shareNode) {
      const left = shareLeft(sect)
      const held = press.holding(shareNode) || press.flash(shareNode)
      panel(r, shareNode.x, shareNode.y, shareNode.w, shareNode.h, 12 * s, {
        fill: held ? 'rgba(255,255,255,0.07)' : THEME.bg.surface,
        accent: left > 0 ? 'ling' : undefined,
      })
      icon(r, 'share', shareNode.x + 19 * s, shareNode.y + shareNode.h / 2, 12 * s, left > 0 ? THEME.ling.base : THEME.text.muted, 1.3)
      r.text('分享', shareNode.x + 33 * s, shareNode.y + shareNode.h / 2, {
        size: 12.5 * s,
        color: left > 0 ? THEME.text.primary : THEME.text.muted,
        baseline: 'middle',
      })
      r.text(left > 0 ? `灵石 +${SHARE_REWARD_STONES}` : '明日再来', shareNode.x + shareNode.w - 12 * s, shareNode.y + shareNode.h / 2, {
        size: 10.5 * s,
        color: left > 0 ? THEME.ling.bright : THEME.text.muted,
        align: 'right',
        baseline: 'middle',
      })
    }

    // 主按钮：渐变实体键 + 缓慢扫光
    const needGuide = sect.stages[0] && !sect.stages[0].cleared
    const allCleared = clearedCount >= sect.stages.length
    const held = press.holding(btn) || press.flash(btn)
    button(r, btn.x, btn.y, btn.w, btn.h, '推演因果', {
      pressed: held,
      sub: needGuide ? '从这里开始' : allCleared ? '三幕已尽 · 可重演旧相' : `第 ${clearedCount + 1} 关待推演`,
      subColor: needGuide ? `rgba(255,255,255,${(0.45 + 0.35 * ease.breathe(time * 0.0026)).toFixed(2)})` : undefined,
      size: 16 * s,
    })
    ctx.save()
    rrPath(ctx, btn.x, btn.y, btn.w, btn.h, Math.min(14, btn.h * 0.32))
    ctx.clip()
    const sx = btn.x + ((time * 0.09) % (btn.w + 90 * s)) - 45 * s
    const sg = ctx.createLinearGradient(sx, 0, sx + 40 * s, 0)
    sg.addColorStop(0, 'rgba(255,255,255,0)')
    sg.addColorStop(0.5, 'rgba(255,255,255,0.16)')
    sg.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = sg
    ctx.fillRect(sx, btn.y, 40 * s, btn.h)
    ctx.restore()
  }

  function drawDisciples() {
    const title = panelNodes.title
    r.text('门下弟子', title.x, title.y + title.h / 2, {
      size: 17 * s,
      color: THEME.text.primary,
      weight: 500,
      baseline: 'middle',
    })
    r.text(`${sect.disciples.length}/${MAX_DISCIPLES}`, title.x + 74 * s, title.y + title.h / 2 + 1 * s, {
      size: 10.5 * s,
      color: THEME.text.muted,
      baseline: 'middle',
    })

    sect.disciples.forEach((d, i) => {
      const c = cardNodes[i]
      const accent: 'ling' | 'xie' | 'gold' = d.path === 'ling' ? 'ling' : d.path === 'xie' ? 'xie' : 'gold'
      const t = TONES[accent]
      const pw = powerOf(d)
      panel(r, c.x, c.y, c.w, c.h, 12 * s, { accent })

      // 头像：门派色圆环 + 姓名首字
      const ax = c.x + 32 * s
      const ay = c.y + 26 * s
      r.circle(ax, ay, 16 * s, rgba(t.base, 0.13))
      ring(r, ax, ay, 16 * s, rgba(t.base, 0.45), 1 * s)
      r.text(d.name.slice(0, 1), ax, ay + 0.5 * s, {
        size: 14 * s,
        color: t.bright,
        weight: 500,
        align: 'center',
        baseline: 'middle',
      })

      r.text(d.name, c.x + 56 * s, c.y + 17 * s, {
        size: 14.5 * s,
        color: THEME.text.primary,
        weight: 500,
        baseline: 'middle',
      })
      r.text(realmName(d), c.x + c.w - 14 * s, c.y + 17 * s, {
        size: 11 * s,
        color: THEME.text.secondary,
        align: 'right',
        baseline: 'middle',
      })

      const tagY = c.y + 30 * s
      chip(r, c.x + 56 * s, tagY, 40 * s, 16 * s, pathLabel(d.path), t.bright, 9.5 * s)
      r.text(`战力 ${pw}`, c.x + 102 * s, tagY + 8.5 * s, {
        size: 10.5 * s,
        color: THEME.text.gold,
        baseline: 'middle',
      })
      r.text('出战', c.x + c.w - 22 * s, tagY + 8.5 * s, {
        size: 11 * s,
        color: THEME.ling.bright,
        align: 'right',
        baseline: 'middle',
      })
      icon(r, 'chevron', c.x + c.w - 13 * s, tagY + 8.5 * s, 9 * s, THEME.ling.bright, 1.4)

      const peak = atPeak(d)
      const need = realmNeed(d)
      const ratio = peak ? 1 : Math.min(1, d.progress / need)
      const barW = c.w - 28 * s - 64 * s
      const barY = c.y + 62 * s
      bar(r, c.x + 14 * s, barY, barW, 4 * s, ratio, t.base)

      if (canBreakthrough(d)) {
        const btnW = 54 * s
        const bx = c.x + c.w - 14 * s - btnW
        const by = c.y + 56 * s
        const held = press.holding({ x: bx, y: by, w: btnW, h: 20 * s }) || press.flash({ x: bx, y: by, w: btnW, h: 20 * s })
        fillRR(r.ctx, bx, by, btnW, 20 * s, 7 * s, held ? 'rgba(123,240,208,0.36)' : 'rgba(123,240,208,0.16)')
        r.text(`突破 ${breakthroughCost(d)}`, bx + btnW / 2, by + 10 * s, {
          size: 10 * s,
          color: THEME.ling.bright,
          align: 'center',
          baseline: 'middle',
        })
      } else {
        r.text(peak ? '金丹已成' : `${Math.floor(d.progress)} / ${need}`, c.x + c.w - 14 * s, barY + 2 * s, {
          size: 9.5 * s,
          color: THEME.text.muted,
          align: 'right',
          baseline: 'middle',
        })
      }
    })

    // 招募按钮
    if (recruitBtn) {
      const rec = canRecruit(sect)
      const full = sect.disciples.length >= MAX_DISCIPLES
      const held = press.holding(recruitBtn) || press.flash(recruitBtn)
      const hh = recruitBtn.h * 0.72
      const yy = recruitBtn.y + (recruitBtn.h - hh) / 2
      if (full) {
        chip(r, recruitBtn.x, yy, recruitBtn.w, hh, '门中已满', THEME.text.muted, 10.5 * s, 'rgba(255,255,255,0.05)')
      } else {
        chip(
          r,
          recruitBtn.x,
          yy,
          recruitBtn.w,
          hh,
          `广纳门人 ${RECRUIT_COST}`,
          rec.ok ? THEME.text.gold : THEME.text.muted,
          10.5 * s,
          held && rec.ok ? 'rgba(232,193,112,0.28)' : 'rgba(232,193,112,0.14)',
        )
      }
    }
  }

  function drawArts() {
    const title = panelNodes.title
    const learned = sect.arts.filter((a) => a.learned).length
    r.text('功法', title.x, title.y + title.h / 2, {
      size: 17 * s,
      color: THEME.text.primary,
      weight: 500,
      baseline: 'middle',
    })
    r.text(`已习 ${learned}/${sect.arts.length}`, title.x + 42 * s, title.y + title.h / 2 + 1 * s, {
      size: 10.5 * s,
      color: THEME.text.muted,
      baseline: 'middle',
    })

    sect.arts.forEach((a, i) => {
      const c = cardNodes[i]
      const affordable = sect.insight >= a.cost
      const accent: 'ling' | 'xie' | 'gold' = a.path === 'ling' ? 'ling' : a.path === 'xie' ? 'xie' : 'gold'
      const t = TONES[accent]
      const held = press.holding(c) || press.flash(c)
      panel(r, c.x, c.y, c.w, c.h, 12 * s, {
        fill: a.learned ? THEME.bg.surface : held && affordable ? '#1E2830' : THEME.bg.raised,
        accent: a.learned ? undefined : accent,
        stroke: !a.learned && affordable ? rgba(t.base, 0.28) : undefined,
      })

      const cx = c.x + 34 * s
      const cy = c.y + 42 * s
      r.circle(cx, cy, 17 * s, rgba(t.base, a.learned ? 0.16 : 0.08))
      icon(r, 'book', cx, cy, 15 * s, a.learned ? t.bright : rgba(t.base, 0.8), 1.4)

      r.text(a.name, c.x + 60 * s, c.y + 24 * s, {
        size: 15.5 * s,
        color: a.learned ? THEME.text.primary : affordable ? THEME.text.primary : THEME.text.secondary,
        weight: 500,
        baseline: 'middle',
      })
      if (a.learned) {
        chip(r, c.x + c.w - 52 * s, c.y + 16 * s, 38 * s, 17 * s, '已习', t.bright, 9.5 * s)
      } else {
        chip(r, c.x + c.w - 64 * s, c.y + 16 * s, 50 * s, 17 * s, `${a.cost} 修为`, affordable ? THEME.text.gold : THEME.text.muted, 9.5 * s)
      }
      r.text(a.desc, c.x + 60 * s, c.y + 48 * s, {
        size: 11.5 * s,
        color: THEME.text.muted,
        baseline: 'middle',
        maxWidth: c.w - 78 * s,
      })
      r.text(pathLabel(a.path), c.x + 60 * s, c.y + 70 * s, {
        size: 9.5 * s,
        color: rgba(t.base, 0.85),
        baseline: 'middle',
      })
      if (!a.learned) {
        r.text(affordable ? '轻触研习' : '修为不足', c.x + c.w - 14 * s, c.y + 70 * s, {
          size: 10 * s,
          color: affordable ? THEME.ling.bright : THEME.text.muted,
          align: 'right',
          baseline: 'middle',
        })
      }
    })
  }

  function drawMachines() {
    const title = panelNodes.title
    const built = sect.machines.filter((m) => m.built).length
    r.text('械库', title.x, title.y + title.h / 2, {
      size: 17 * s,
      color: THEME.text.primary,
      weight: 500,
      baseline: 'middle',
    })
    r.text(`已造 ${built}/${sect.machines.length}`, title.x + 42 * s, title.y + title.h / 2 + 1 * s, {
      size: 10.5 * s,
      color: THEME.text.muted,
      baseline: 'middle',
    })

    sect.machines.forEach((m, i) => {
      const c = cardNodes[i]
      const affordable = sect.stones >= m.cost
      const t = TONES.xie
      const held = press.holding(c) || press.flash(c)
      panel(r, c.x, c.y, c.w, c.h, 12 * s, {
        fill: m.built ? THEME.bg.surface : held && affordable ? '#1E2830' : THEME.bg.raised,
        accent: m.built ? undefined : 'xie',
        stroke: !m.built && affordable ? rgba(t.base, 0.28) : undefined,
      })

      const cx = c.x + 34 * s
      const cy = c.y + 42 * s
      r.circle(cx, cy, 17 * s, rgba(t.base, m.built ? 0.16 : 0.08))
      icon(r, 'gear', cx, cy, 15 * s, m.built ? t.bright : rgba(t.base, 0.8), 1.4)

      r.text(m.name, c.x + 60 * s, c.y + 24 * s, {
        size: 15.5 * s,
        color: m.built ? THEME.text.primary : affordable ? THEME.text.primary : THEME.text.secondary,
        weight: 500,
        baseline: 'middle',
      })
      if (m.built) {
        chip(r, c.x + c.w - 52 * s, c.y + 16 * s, 38 * s, 17 * s, '已造', t.bright, 9.5 * s)
      } else {
        chip(r, c.x + c.w - 64 * s, c.y + 16 * s, 50 * s, 17 * s, `${m.cost} 灵石`, affordable ? THEME.text.gold : THEME.text.muted, 9.5 * s)
      }
      r.text(m.desc, c.x + 60 * s, c.y + 48 * s, {
        size: 11.5 * s,
        color: THEME.text.muted,
        baseline: 'middle',
        maxWidth: c.w - 78 * s,
      })
      if (!m.built) {
        r.text(affordable ? '轻触建造' : '灵石不足', c.x + c.w - 14 * s, c.y + 70 * s, {
          size: 10 * s,
          color: affordable ? THEME.xie.bright : THEME.text.muted,
          align: 'right',
          baseline: 'middle',
        })
      }
    })
  }

  function drawNav(time: number) {
    const ctx = r.ctx
    const g = ctx.createLinearGradient(0, navBar.y, 0, navBar.y + navBar.h)
    g.addColorStop(0, 'rgba(16,21,28,0.94)')
    g.addColorStop(1, '#0B0E13')
    ctx.fillStyle = g
    ctx.fillRect(0, navBar.y, W, navBar.h + p.safeBottom)
    r.rect(0, navBar.y, W, 1, 'rgba(255,255,255,0.05)')

    const icons: IconKind[] = ['gate', 'user', 'book', 'gear']
    TABS.forEach((txt, i) => {
      const c = navCells[i]
      const active = i === tab && view === 'tabs'
      if (active) {
        const pw = c.w - 8 * s
        panel(r, c.x + 4 * s, c.y + 5 * s, pw, c.h - 10 * s, (c.h - 10 * s) / 2, {
          fill: 'rgba(79,209,176,0.1)',
          stroke: 'rgba(79,209,176,0.22)',
          highlight: false,
          shadow: false,
        })
      }
      const color = active ? THEME.ling.bright : THEME.text.muted
      icon(r, icons[i], c.x + c.w / 2, c.y + c.h * 0.35, 15 * s, color, 1.5)
      r.text(txt, c.x + c.w / 2, c.y + c.h * 0.73, {
        size: 9.5 * s,
        color,
        weight: active ? 500 : 400,
        align: 'center',
        baseline: 'middle',
      })
      // 首胜后提示去弟子面板突破
      if (i === 1 && sect.guide === 2) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 0.005)
        r.circle(c.x + c.w / 2 + 14 * s, c.y + 9 * s, 3 * s, `rgba(224,92,92,${(0.5 + pulse * 0.5).toFixed(2)})`)
      }
    })
  }

  function drawStages() {
    const title = panelNodes.title
    const back = backBtn!
    const ctx = r.ctx

    r.text('‹', back.x + 2 * s, back.y + back.h / 2, {
      size: 19 * s,
      color: THEME.text.secondary,
      baseline: 'middle',
    })
    r.text('返回', back.x + 13 * s, back.y + back.h / 2, {
      size: 12 * s,
      color: THEME.text.secondary,
      baseline: 'middle',
    })
    r.text('因果推演', title.x + 4 * s, title.y + title.h / 2, {
      size: 17 * s,
      color: THEME.text.primary,
      weight: 500,
      baseline: 'middle',
    })

    const pages = stagePages()
    // 标签要跟着当前翻到的那一页走，而不是跟着最新进度
    const pageAct = Math.max(1, Math.min(3, stagePage + 1))
    r.text(`第${['一', '二', '三'][pageAct - 1]}幕 · ${ACT_NAMES[pageAct - 1]}`, title.x + 88 * s, title.y + title.h / 2 + 1 * s, {
      size: 9.5 * s,
      color: THEME.text.muted,
      baseline: 'middle',
    })
    r.text(`${stagePage + 1}/${pages}`, title.x + title.w - 4 * s, title.y + title.h / 2 + 1 * s, {
      size: 10 * s,
      color: THEME.text.muted,
      align: 'right',
      baseline: 'middle',
    })

    const arrows: [LayoutNode | null, number, boolean][] = [
      [pagePrev, -1, stagePage > 0],
      [pageNext, 1, stagePage < pages - 1],
    ]
    for (const [n, dir, on] of arrows) {
      if (!n) continue
      const held = press.holding(n) || press.flash(n)
      panel(r, n.x, n.y, n.w, n.h, n.h / 2, {
        fill: on ? (held ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.06)') : 'rgba(255,255,255,0.02)',
        stroke: on ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.04)',
        shadow: false,
        highlight: false,
      })
      ctx.save()
      ctx.translate(n.x + n.w / 2, n.y + n.h / 2)
      if (dir < 0) ctx.scale(-1, 1)
      icon(r, 'chevron', 0, 0, 10 * s, on ? THEME.text.secondary : THEME.text.muted, 1.6)
      ctx.restore()
    }

    const start = stagePage * STAGE_PAGE
    const now = Date.now()
    for (let i = 0; i < stageNodes.length; i++) {
      const gi = start + i
      const st = sect.stages[gi]
      if (!st) break
      const c = stageNodes[i]
      const unlocked = isStageUnlocked(sect, gi)
      const current = unlocked && !st.cleared
      const cx = c.x + 18 * s
      const cy = c.y + c.h / 2

      // 时间轴：从当前节点向下连到下一关
      if (gi < sect.stages.length - 1) {
        r.rect(cx - 0.5, cy + 9 * s, 1, c.h - 4 * s, 'rgba(255,255,255,0.07)')
      }

      if (current) {
        panel(r, c.x, c.y + 5 * s, c.w, c.h - 10 * s, 12 * s, {
          fill: 'rgba(79,209,176,0.07)',
          stroke: 'rgba(79,209,176,0.24)',
          accent: 'ling',
          shadow: false,
        })
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.003)
        r.circle(cx, cy, 9 * s, `rgba(79,209,176,${(0.08 + pulse * 0.14).toFixed(3)})`)
        r.circle(cx, cy, 4.5 * s, THEME.ling.bright)
      } else if (st.cleared) {
        r.circle(cx, cy, 5 * s, THEME.ling.dim)
        icon(r, 'check', cx, cy, 8 * s, '#0B0E13', 1.6)
      } else {
        ring(r, cx, cy, 4.5 * s, 'rgba(255,255,255,0.16)', 1.2)
        icon(r, 'lock', cx, cy, 7 * s, THEME.text.muted, 1.2)
      }

      r.text(st.name, c.x + 38 * s, c.y + 30 * s, {
        size: 14.5 * s,
        color: unlocked ? THEME.text.primary : THEME.text.muted,
        weight: 500,
        baseline: 'middle',
      })
      r.text(st.subtitle, c.x + 38 * s, c.y + 53 * s, {
        size: 11 * s,
        color: THEME.text.muted,
        baseline: 'middle',
        maxWidth: c.w - 132 * s,
      })

      // 奖励写在关卡右侧：重刷只发三成，标清楚就不会让人白高兴
      const rate = st.cleared ? 0.3 : 1
      const rwInsight = Math.round(st.insight * rate)
      const rwStones = Math.round(st.stones * rate)
      r.text(`修为 +${rwInsight} · 灵石 +${rwStones}${st.cleared ? '（重演）' : ''}`, c.x + c.w - 14 * s, cy + 24 * s, {
        size: 9 * s,
        color: unlocked ? THEME.text.gold : THEME.text.muted,
        align: 'right',
        baseline: 'middle',
      })

      if (current) {
        chip(r, c.x + c.w - 70 * s, cy - 10 * s, 56 * s, 20 * s, '推演', THEME.ling.bright, 10 * s)
      } else if (st.cleared) {
        chip(r, c.x + c.w - 60 * s, cy - 10 * s, 46 * s, 20 * s, '已过', THEME.ling.dim, 10 * s, 'rgba(255,255,255,0.03)')
      } else {
        chip(r, c.x + c.w - 70 * s, cy - 10 * s, 56 * s, 20 * s, '未解锁', THEME.text.muted, 9.5 * s, 'rgba(255,255,255,0.03)')
      }
    }
  }

  function render(time: number) {
    const ctx = r.ctx
    const nowMs = Date.now()
    const dt = Math.min(0.1, Math.max(0, (nowMs - lastDrawAt) / 1000))
    lastDrawAt = nowMs
    // 资源变化时数字滚过去，而不是直接跳
    if (stonesC.target !== sect.stones) stonesC.set(sect.stones)
    if (insightC.target !== sect.insight) insightC.set(sect.insight)
    if (coresC.target !== sect.cores) coresC.set(sect.cores)
    stonesC.tick(dt)
    insightC.tick(dt)
    coresC.tick(dt)

    r.clear(THEME.bg.base)

    // 主界面背景：铺满内容区后压暗，卡片和文字浮在上面
    const by = topBar.y + topBar.h
    const bh = navBar.y - by
    const bg = assets.get('home-bg')
    if (bg && bg.width > 0) {
      ctx.save()
      ctx.globalAlpha = 0.5
      const bs = Math.max(W / bg.width, bh / bg.height)
      const bdw = bg.width * bs
      const bdh = bg.height * bs
      ctx.drawImage(bg, (W - bdw) / 2, by + (bh - bdh) / 2, bdw, bdh)
      ctx.restore()
    }
    // 上下压暗 + 左上灵光：让内容区有纵深
    const vg = ctx.createLinearGradient(0, by, 0, by + bh)
    vg.addColorStop(0, 'rgba(11,14,19,0.9)')
    vg.addColorStop(0.42, 'rgba(11,14,19,0.68)')
    vg.addColorStop(1, 'rgba(11,14,19,0.94)')
    ctx.fillStyle = vg
    ctx.fillRect(0, by, W, bh)
    const rg = ctx.createRadialGradient(W * 0.22, by + 60 * s, 0, W * 0.22, by + 60 * s, 240 * s)
    rg.addColorStop(0, 'rgba(79,209,176,0.10)')
    rg.addColorStop(1, 'rgba(79,209,176,0)')
    ctx.fillStyle = rg
    ctx.fillRect(0, by, W, bh)

    drawTopBar()

    // 内容进场：淡入 + 轻微上移
    const ea = ease.outCubic(clamp01((nowMs - contentAt) / 240))
    ctx.save()
    ctx.globalAlpha = 0.15 + 0.85 * ea
    ctx.translate(0, (1 - ea) * 10 * s)
    if (view === 'stages') drawStages()
    else if (tab === 0) drawSectPanel(time)
    else if (tab === 1) drawDisciples()
    else if (tab === 2) drawArts()
    else drawMachines()
    ctx.restore()

    drawNav(time)

    const age = nowMs - toastAt
    if (toastText && age >= 0 && age < 2600) {
      const inA = ease.outCubic(clamp01(age / 180))
      const outA = clamp01((2600 - age) / 320)
      const a = Math.min(inA, outA)
      const textW = r.measure(toastText, 12 * s, 500)
      const tw = Math.min(W - 32 * s, textW + 48 * s)
      const ty = navBar.y - 46 * s + (1 - inA) * 16 * s
      ctx.save()
      ctx.globalAlpha = a
      panel(r, W / 2 - tw / 2, ty, tw, 34 * s, 17 * s, {
        fill: 'rgba(18,28,30,0.96)',
        stroke: 'rgba(79,209,176,0.32)',
      })
      icon(r, 'check', W / 2 - tw / 2 + 18 * s, ty + 17 * s, 9 * s, THEME.ling.bright, 1.5)
      r.text(toastText, W / 2 - tw / 2 + 32 * s, ty + 17 * s, {
        size: 12 * s,
        color: THEME.text.primary,
        baseline: 'middle',
        maxWidth: tw - 44 * s,
      })
      ctx.restore()
    }

    if (offline && collectBtn) {
      const ca = clamp01((nowMs - modalAt) / 200)
      const k = 0.9 + 0.1 * ease.outBack(clamp01((nowMs - modalAt) / 280))
      const cardW = 284 * s
      const cardH = 248 * s
      const cx = W / 2 - cardW / 2
      const cy = H / 2 - cardH / 2

      ctx.save()
      ctx.globalAlpha = ca
      r.rect(0, 0, W, H, 'rgba(8,10,14,0.82)')
      ctx.translate(W / 2, cy + cardH / 2)
      ctx.scale(k, k)
      ctx.translate(-W / 2, -(cy + cardH / 2))
      panel(r, cx, cy, cardW, cardH, 16 * s, { stroke: 'rgba(255,255,255,0.09)' })

      r.text('闭关所得', W / 2, cy + 38 * s, {
        size: 17 * s,
        color: THEME.text.primary,
        weight: 500,
        align: 'center',
        baseline: 'middle',
      })
      const capped = offline.minutes >= 480
      r.text(`门下弟子修行 ${formatDuration(offline.minutes)}${capped ? '（达上限）' : ''}`, W / 2, cy + 68 * s, {
        size: 11.5 * s,
        color: THEME.text.muted,
        align: 'center',
        baseline: 'middle',
      })
      r.rect(cx + 40 * s, cy + 88 * s, cardW - 80 * s, 0.5, THEME.bg.line)

      r.text('修为', W / 2 - 12 * s, cy + 118 * s, {
        size: 12 * s,
        color: THEME.text.secondary,
        align: 'right',
        baseline: 'middle',
      })
      r.text(`+${offline.insight}`, W / 2 + 12 * s, cy + 118 * s, {
        size: 17 * s,
        color: THEME.ling.bright,
        weight: 500,
        align: 'left',
        baseline: 'middle',
      })
      r.text('灵石', W / 2 - 12 * s, cy + 150 * s, {
        size: 12 * s,
        color: THEME.text.secondary,
        align: 'right',
        baseline: 'middle',
      })
      r.text(`+${offline.stones}`, W / 2 + 12 * s, cy + 150 * s, {
        size: 17 * s,
        color: THEME.text.gold,
        weight: 500,
        align: 'left',
        baseline: 'middle',
      })

      button(r, collectBtn.x, collectBtn.y, collectBtn.w, collectBtn.h, '收入囊中', {
        ghost: true,
        size: 13 * s,
        pressed: press.holding(collectBtn) || press.flash(collectBtn),
      })
      if (doubleBtn) {
        button(r, doubleBtn.x, doubleBtn.y, doubleBtn.w, doubleBtn.h, '看视频 ×2', {
          tone: 'gold',
          size: 13 * s,
          pressed: press.holding(doubleBtn) || press.flash(doubleBtn),
        })
      }
      ctx.restore()
    }

    if (checkinOpen && checkinBtn && !offline) {
      const ca = clamp01((nowMs - modalAt) / 200)
      const k = 0.9 + 0.1 * ease.outBack(clamp01((nowMs - modalAt) / 280))
      const cardW = 300 * s
      const cardH = 292 * s
      const ckx = W / 2 - cardW / 2
      const cky = H / 2 - cardH / 2
      const day = checkinDay(sect)

      ctx.save()
      ctx.globalAlpha = ca
      r.rect(0, 0, W, H, 'rgba(8,10,14,0.85)')
      ctx.translate(W / 2, cky + cardH / 2)
      ctx.scale(k, k)
      ctx.translate(-W / 2, -(cky + cardH / 2))
      panel(r, ckx, cky, cardW, cardH, 16 * s, { stroke: 'rgba(255,255,255,0.09)' })

      r.text('每日签到', W / 2, cky + 40 * s, {
        size: 17 * s,
        color: THEME.text.primary,
        weight: 500,
        align: 'center',
        baseline: 'middle',
      })
      r.text(`连续修行第 ${day} 天`, W / 2, cky + 66 * s, {
        size: 11.5 * s,
        color: THEME.text.muted,
        align: 'center',
        baseline: 'middle',
      })

      const cellW = 34 * s
      const cellGap = 4 * s
      const totalW = cellW * 7 + cellGap * 6
      const gx0 = W / 2 - totalW / 2
      const gy = cky + 92 * s

      CHECKIN_REWARDS.forEach((rw, i) => {
        const d = i + 1
        const past = d < day
        const today = d === day
        const x = gx0 + i * (cellW + cellGap)
        panel(r, x, gy, cellW, 66 * s, 9 * s, {
          fill: today ? 'rgba(123,240,208,0.16)' : THEME.bg.raised,
          stroke: today ? 'rgba(123,240,208,0.55)' : undefined,
          shadow: false,
          highlight: false,
        })
        r.text(String(d), x + cellW / 2, gy + 14 * s, {
          size: 10 * s,
          color: today ? THEME.ling.bright : THEME.text.muted,
          align: 'center',
          baseline: 'middle',
        })
        r.text(String(rw.insight), x + cellW / 2, gy + 37 * s, {
          size: 13 * s,
          color: today ? THEME.text.gold : past ? THEME.text.muted : THEME.text.secondary,
          weight: today ? 500 : 400,
          align: 'center',
          baseline: 'middle',
        })
        r.text('修为', x + cellW / 2, gy + 53 * s, {
          size: 8.5 * s,
          color: THEME.text.muted,
          align: 'center',
          baseline: 'middle',
        })
        if (past) {
          r.text('已领', x + cellW / 2, gy + 60 * s, {
            size: 8 * s,
            color: THEME.ling.dim,
            align: 'center',
            baseline: 'middle',
          })
        }
      })

      const todayRw = CHECKIN_REWARDS[day - 1]
      const extra = todayRw.cores > 0 ? `灵石 +${todayRw.stones} · 机关核 +${todayRw.cores}` : `灵石 +${todayRw.stones}`
      r.text(extra, W / 2, gy + 84 * s, {
        size: 11 * s,
        color: THEME.text.secondary,
        align: 'center',
        baseline: 'middle',
      })

      button(r, checkinBtn.x, checkinBtn.y, checkinBtn.w, checkinBtn.h, '直接领取', {
        ghost: true,
        size: 13 * s,
        pressed: press.holding(checkinBtn) || press.flash(checkinBtn),
      })
      if (checkinDouble) {
        button(r, checkinDouble.x, checkinDouble.y, checkinDouble.w, checkinDouble.h, '看视频 ×2', {
          tone: 'gold',
          size: 13 * s,
          pressed: press.holding(checkinDouble) || press.flash(checkinDouble),
        })
      }
      ctx.restore()
    }
  }

  rebuild()

  if (!p.isWechat) {
    ;(globalThis as any).__LYX = {
      navCells,
      content,
      get tab() {
        return tab
      },
      get cardNodes() {
        return cardNodes
      },
      get stageNodes() {
        return stageNodes
      },
      get checkinEntry() {
        return checkinEntry
      },
      get shareEntry() {
        return shareEntry
      },
      get recruitBtn() {
        return recruitBtn
      },
      get checkinBtn() {
        return checkinBtn
      },
      get actionBtn() {
        return actionBtn
      },
    }
  }

  function goHome() {
    view = 'tabs'
    tab = 0
    rebuild()
  }

  return { render, tap: tapped, refresh: rebuild, toast, showOffline, goHome }
}
