import { Platform } from '../core/platform'
import { Audio } from '../core/audio'
import { Assets } from '../core/assets'
import { Ads } from '../core/ads'
import { Renderer } from '../core/renderer'
import { LayoutNode, layout, node } from '../core/layout'
import { THEME, FONT } from '../ui/theme'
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

  function showOffline(g: OfflineGain) {
    offline = g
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

  function buildSectPanel(): LayoutNode[] {
    const title = node({ h: 34 * s })
    const sub = node({ h: 18 * s })
    const divider = node({ h: 1 })
    const stats = node({ dir: 'row', h: 64 * s, gap: 10 * s })
    const statCells = [0, 1, 2].map(() => node({ grow: 1, h: 64 * s }))
    stats.children = statCells

    const balRow = node({ dir: 'row', h: 26 * s, align: 'center', gap: 8 * s })
    const balL = node({ w: 16 * s, h: 26 * s })
    const balTrack = node({ grow: 1, h: 6 * s })
    const balR = node({ w: 16 * s, h: 26 * s })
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
    const header = node({ dir: 'row', h: 40 * s, align: 'center' })
    const back = node({ w: 48 * s, h: 34 * s })
    const title = node({ grow: 1, h: 34 * s })
    header.children = [back, title]

    const rowH = 82 * s
    const list = node({ dir: 'column', h: rowH * sect.stages.length }, [])
    stageNodes = []
    for (let i = 0; i < sect.stages.length; i++) {
      const c = node({ h: rowH })
      stageNodes.push(c)
      list.children!.push(c)
    }

    backBtn = back
    panelNodes = { title }
    return [header, list]
  }

  function rebuild() {
    cardNodes = []
    stageNodes = []
    actionBtn = null
    backBtn = null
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
      for (let i = 0; i < stageNodes.length; i++) {
        if (!hit(stageNodes[i], x, y)) continue
        if (!isStageUnlocked(sect, i)) return
        audio.play('tap', 0.55)
        const d = sect.disciples[0]
        if (d) onSortie(d, sect.stages[i])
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
        checkinBtn = node({ h: 44 * s })
        checkinDouble = node({ h: 44 * s })
        const cy2 = H / 2 + 78 * s
        layout(checkinBtn, W / 2 - 100 * s, cy2, 96 * s, 44 * s)
        layout(checkinDouble, W / 2 + 4 * s, cy2, 96 * s, 44 * s)
        return
      }
      if (actionBtn && hit(actionBtn, x, y)) {
        audio.play('tap', 0.55)
        view = 'stages'
        rebuild()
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
          if (breakthrough(d, sect)) {
            p.vibrate(20)
            audio.play('win', 0.65)
            rebuild()
            onDirty()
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
        if (a && !a.learned && sect.insight >= a.cost) {
          a.learned = true
          sect.insight -= a.cost
          p.vibrate(15)
          audio.play('heal', 0.6)
          rebuild()
          onDirty()
        }
      } else if (tab === 3) {
        const m = sect.machines[i]
        if (m && !m.built && sect.stones >= m.cost) {
          m.built = true
          sect.stones -= m.cost
          p.vibrate(15)
          audio.play('shield', 0.6)
          rebuild()
          onDirty()
        }
      }
      break
    }
  }

  function drawTopBar() {
    r.rect(0, 0, W, topBar.y + topBar.h, THEME.bg.surface)
    r.rect(0, topBar.y + topBar.h - 0.5, W, 0.5, THEME.bg.line)
    const texts = [`灵石 ${fmt(sect.stones)}`, `修为 ${sect.insight}`, `机关核 ${sect.cores}`]
    const colors = [THEME.text.gold, THEME.ling.bright, THEME.xie.bright]
    resCells.forEach((c, i) => {
      r.text(texts[i], c.x + 2, c.y + c.h / 2, {
        size: FONT.small * s,
        color: colors[i],
        baseline: 'middle',
      })
    })
  }

  function drawSectPanel(time: number) {
    const { title, sub, divider, balRow, balL, balTrack, balR, goalCell, recentTitle } = panelNodes
    const statCells = statCellNodes
    const btn = actionBtn!

    r.text('昆仑山门', title.x, title.y + title.h * 0.72, {
      size: 26 * s,
      color: THEME.text.primary,
      weight: 500,
      baseline: 'alphabetic',
    })
    r.text('第一幕 · 灵潮将至', sub.x, sub.y + sub.h / 2, {
      size: FONT.small * s,
      color: THEME.text.muted,
      baseline: 'middle',
    })
    r.rect(divider.x, divider.y, divider.w * 0.16, 1, 'rgba(232,193,112,0.42)')

    const learnedArts = sect.arts.filter((a) => a.learned).length
    const builtMachines = sect.machines.filter((m) => m.built).length
    const statsData = [
      { v: String(sect.disciples.length), l: '门下弟子', c: THEME.ling.bright },
      { v: `${learnedArts}/${sect.arts.length}`, l: '已习功法', c: THEME.text.gold },
      { v: `${builtMachines}/${sect.machines.length}`, l: '已造器械', c: THEME.xie.bright },
    ]
    statCells.forEach((c, i) => {
      const d = statsData[i]
      r.roundRect(c.x, c.y, c.w, c.h, 10 * s, THEME.bg.surface)
      r.text(d.v, c.x + c.w / 2, c.y + c.h * 0.38, {
        size: 20 * s,
        color: d.c,
        weight: 500,
        align: 'center',
        baseline: 'middle',
      })
      r.text(d.l, c.x + c.w / 2, c.y + c.h * 0.74, {
        size: FONT.tiny * s,
        color: THEME.text.muted,
        align: 'center',
        baseline: 'middle',
      })
    })

    const lingRatio = balanceOf(sect)
    const cyMid = balRow.y + balRow.h / 2
    r.text('灵', balL.x + balL.w / 2, cyMid, {
      size: FONT.tiny * s,
      color: THEME.ling.base,
      align: 'center',
      baseline: 'middle',
    })
    r.text('械', balR.x + balR.w / 2, cyMid, {
      size: FONT.tiny * s,
      color: THEME.xie.base,
      align: 'center',
      baseline: 'middle',
    })
    r.roundRect(balTrack.x, balTrack.y, balTrack.w, balTrack.h, balTrack.h / 2, THEME.xie.dim)
    const lw = Math.max(balTrack.h, balTrack.w * lingRatio)
    r.roundRect(balTrack.x, balTrack.y, lw, balTrack.h, balTrack.h / 2, THEME.ling.base)

    r.text('当前目标', goalCell.x, goalCell.y + 9 * s, {
      size: 11 * s,
      color: THEME.text.muted,
      baseline: 'middle',
    })
    r.wrapText('稳固灵脉，探明昆仑地下的机关来源。', goalCell.x, goalCell.y + 24 * s, goalCell.w, {
      size: 13 * s,
      color: THEME.text.secondary,
      lineHeight: 21 * s,
    })

    r.text('山门近况', recentTitle.x, recentTitle.y + recentTitle.h / 2, {
      size: 11 * s,
      color: THEME.text.muted,
      baseline: 'middle',
    })
    const recents = ['后山灵脉三日前出现异响', '铁头自矿脉深处带回一枚齿轮', '无名梦见会呼吸的机关']
    recentCellNodes.forEach((c, i) => {
      if (!recents[i]) return
      r.circle(c.x + 3 * s, c.y + c.h / 2, 2 * s, 'rgba(232,193,112,0.55)')
      r.text(recents[i], c.x + 14 * s, c.y + c.h / 2, {
        size: 12.5 * s,
        color: THEME.text.secondary,
        baseline: 'middle',
      })
    })

    const entry = checkinEntry
    if (entry) {
      const can = canCheckin(sect)
      r.roundRect(entry.x, entry.y, entry.w, entry.h, 10 * s, THEME.bg.surface)
      r.text('签到', entry.x + 14 * s, entry.y + entry.h / 2, {
        size: 13 * s,
        color: can ? THEME.text.primary : THEME.text.muted,
        baseline: 'middle',
      })
      if (can) {
        r.circle(entry.x + 46 * s, entry.y + 16 * s, 2.6 * s, THEME.state.hp)
        r.text(`第 ${checkinDay(sect)} 天 ›`, entry.x + entry.w - 12 * s, entry.y + entry.h / 2, {
          size: 11.5 * s,
          color: THEME.text.gold,
          align: 'right',
          baseline: 'middle',
        })
      } else {
        r.text('已签', entry.x + entry.w - 12 * s, entry.y + entry.h / 2, {
          size: 11.5 * s,
          color: THEME.text.muted,
          align: 'right',
          baseline: 'middle',
        })
      }
    }

    const shareNode = shareEntry
    if (shareNode) {
      const left = shareLeft(sect)
      r.roundRect(shareNode.x, shareNode.y, shareNode.w, shareNode.h, 10 * s, THEME.bg.surface)
      r.text('分享', shareNode.x + 14 * s, shareNode.y + shareNode.h / 2, {
        size: 13 * s,
        color: left > 0 ? THEME.text.primary : THEME.text.muted,
        baseline: 'middle',
      })
      r.text(left > 0 ? `灵石 +${SHARE_REWARD_STONES} ›` : '明日再来', shareNode.x + shareNode.w - 12 * s, shareNode.y + shareNode.h / 2, {
        size: 11.5 * s,
        color: left > 0 ? THEME.ling.bright : THEME.text.muted,
        align: 'right',
        baseline: 'middle',
      })
    }

    r.roundRect(btn.x, btn.y, btn.w, btn.h, 10 * s, 'rgba(79,209,176,0.5)')
    r.roundRect(btn.x + 1, btn.y + 1, btn.w - 2, btn.h - 2, 9 * s, 'rgba(79,209,176,0.09)')

    // 第一相没打完时，按钮内加一行呼吸副标题，别在按钮外挤一行
    const needGuide = sect.stages[0] && !sect.stages[0].cleared
    if (needGuide) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.0026)
      r.text('从这里开始', btn.x + btn.w / 2, btn.y + btn.h * 0.74, {
        size: 9.5 * s,
        color: `rgba(123,240,208,${(0.3 + pulse * 0.45).toFixed(2)})`,
        align: 'center',
        baseline: 'middle',
      })
    }
    r.text('推演因果', btn.x + btn.w / 2, needGuide ? btn.y + btn.h * 0.38 : btn.y + btn.h / 2, {
      size: 16 * s,
      color: THEME.ling.bright,
      weight: 500,
      align: 'center',
      baseline: 'middle',
    })
  }

  function drawDisciples() {
    const title = panelNodes.title
    r.text(`门下弟子 ${sect.disciples.length}/${MAX_DISCIPLES}`, title.x, title.y + title.h / 2, {
      size: 18 * s,
      color: THEME.text.primary,
      weight: 500,
      baseline: 'middle',
    })

    sect.disciples.forEach((d, i) => {
      const c = cardNodes[i]
      r.roundRect(c.x, c.y, c.w, c.h, 10 * s, THEME.bg.surface)
      const tagColor = d.path === 'ling' ? THEME.ling : d.path === 'xie' ? THEME.xie : null
      const pw = powerOf(d)

      r.text(d.name, c.x + 14 * s, c.y + 18 * s, {
        size: 15 * s,
        color: THEME.text.primary,
        weight: 500,
        baseline: 'middle',
      })
      r.text(realmName(d), c.x + c.w - 14 * s, c.y + 18 * s, {
        size: FONT.small * s,
        color: THEME.text.secondary,
        align: 'right',
        baseline: 'middle',
      })

      const tagW = 40 * s
      const tagY = c.y + 34 * s
      if (tagColor) {
        r.roundRect(c.x + 14 * s, tagY, tagW, 17 * s, 8.5 * s, d.path === 'ling' ? 'rgba(79,209,176,0.16)' : 'rgba(74,158,232,0.16)')
        r.text(pathLabel(d.path), c.x + 14 * s + tagW / 2, tagY + 8.5 * s, {
          size: 10 * s,
          color: tagColor.bright,
          align: 'center',
          baseline: 'middle',
        })
      } else {
        r.roundRect(c.x + 14 * s, tagY, tagW, 17 * s, 8.5 * s, 'rgba(232,193,112,0.16)')
        r.text(pathLabel(d.path), c.x + 14 * s + tagW / 2, tagY + 8.5 * s, {
          size: 10 * s,
          color: THEME.text.gold,
          align: 'center',
          baseline: 'middle',
        })
      }

      r.text(`战力 ${pw}`, c.x + 58 * s, tagY + 7.5 * s, {
        size: 11 * s,
        color: THEME.text.gold,
        baseline: 'middle',
      })
      r.text('出战 ›', c.x + c.w - 14 * s, tagY + 8.5 * s, {
        size: 11 * s,
        color: THEME.ling.bright,
        align: 'right',
        baseline: 'middle',
      })

      const peak = atPeak(d)
      const need = realmNeed(d)
      const ratio = peak ? 1 : Math.min(1, d.progress / need)
      const barW = c.w - 28 * s - 64 * s
      const barY = c.y + 56 * s
      r.roundRect(c.x + 14 * s, barY, barW, 5 * s, 2.5 * s, THEME.bg.raised)
      if (ratio > 0.001) {
        r.roundRect(c.x + 14 * s, barY, Math.max(2.5 * s, barW * ratio), 5 * s, 2.5 * s, THEME.ling.base)
      }

      if (canBreakthrough(d)) {
        const btnW = 54 * s
        const bx = c.x + c.w - 14 * s - btnW
        const by = c.y + 56 * s
        r.roundRect(bx, by, btnW, 20 * s, 6 * s, 'rgba(123,240,208,0.2)')
        r.text(`突破 ${breakthroughCost(d)}`, bx + btnW / 2, by + 10 * s, {
          size: 10 * s,
          color: THEME.ling.bright,
          align: 'center',
          baseline: 'middle',
        })
      } else {
        r.text(peak ? '金丹已成' : `${Math.floor(d.progress)} / ${need}`, c.x + c.w - 14 * s, barY + 2.5 * s, {
          size: 10 * s,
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
      r.roundRect(recruitBtn.x, recruitBtn.y, recruitBtn.w, recruitBtn.h, 8 * s, full ? THEME.bg.raised : 'rgba(232,193,112,0.16)')
      r.text(full ? '门中已满' : `广纳门人 ${RECRUIT_COST}`, recruitBtn.x + recruitBtn.w / 2, recruitBtn.y + recruitBtn.h / 2, {
        size: 11.5 * s,
        color: full ? THEME.text.muted : rec.ok ? THEME.text.gold : THEME.text.muted,
        align: 'center',
        baseline: 'middle',
      })
    }
  }

  function drawArts() {
    const title = panelNodes.title
    const learned = sect.arts.filter((a) => a.learned).length
    r.text(`功法 · 已习 ${learned} / ${sect.arts.length}`, title.x, title.y + title.h / 2, {
      size: 18 * s,
      color: THEME.text.primary,
      weight: 500,
      baseline: 'middle',
    })

    sect.arts.forEach((a, i) => {
      const c = cardNodes[i]
      const affordable = sect.insight >= a.cost
      r.roundRect(c.x, c.y, c.w, c.h, 10 * s, a.learned ? THEME.bg.surface : THEME.bg.raised)
      if (!a.learned) {
        r.ctx.strokeStyle = affordable ? 'rgba(79,209,176,0.3)' : 'rgba(42,51,65,1)'
        r.ctx.lineWidth = 1
        r.ctx.beginPath()
        r.ctx.roundRect?.(c.x + 0.5, c.y + 0.5, c.w - 1, c.h - 1, 9.5 * s)
        r.ctx.stroke()
      }

      r.text(a.name, c.x + 14 * s, c.y + 24 * s, {
        size: 16 * s,
        color: a.learned ? THEME.text.primary : affordable ? THEME.text.primary : THEME.text.secondary,
        weight: 500,
        baseline: 'middle',
      })
      r.text(a.learned ? '已习' : `修为 ${a.cost}`, c.x + c.w - 14 * s, c.y + 24 * s, {
        size: FONT.small * s,
        color: a.learned ? THEME.ling.dim : affordable ? THEME.text.gold : THEME.text.muted,
        align: 'right',
        baseline: 'middle',
      })
      r.text(a.desc, c.x + 14 * s, c.y + 50 * s, {
        size: 12.5 * s,
        color: THEME.text.muted,
        baseline: 'middle',
      })
      r.text(pathLabel(a.path), c.x + 14 * s, c.y + 70 * s, {
        size: 10 * s,
        color: a.path === 'ling' ? THEME.ling.dim : a.path === 'xie' ? THEME.xie.dim : THEME.text.gold,
        baseline: 'middle',
      })
      if (!a.learned) {
        r.text(affordable ? '轻触研习' : '修为不足', c.x + c.w - 14 * s, c.y + 70 * s, {
          size: 10 * s,
          color: affordable ? THEME.ling.dim : THEME.text.muted,
          align: 'right',
          baseline: 'middle',
        })
      }
    })
  }

  function drawMachines() {
    const title = panelNodes.title
    const built = sect.machines.filter((m) => m.built).length
    r.text(`械库 · 已造 ${built} / ${sect.machines.length}`, title.x, title.y + title.h / 2, {
      size: 18 * s,
      color: THEME.text.primary,
      weight: 500,
      baseline: 'middle',
    })

    sect.machines.forEach((m, i) => {
      const c = cardNodes[i]
      const affordable = sect.stones >= m.cost
      r.roundRect(c.x, c.y, c.w, c.h, 10 * s, m.built ? THEME.bg.surface : THEME.bg.raised)
      if (!m.built) {
        r.ctx.strokeStyle = affordable ? 'rgba(74,158,232,0.3)' : 'rgba(42,51,65,1)'
        r.ctx.lineWidth = 1
        r.ctx.beginPath()
        r.ctx.roundRect?.(c.x + 0.5, c.y + 0.5, c.w - 1, c.h - 1, 9.5 * s)
        r.ctx.stroke()
      }

      r.text(m.name, c.x + 14 * s, c.y + 24 * s, {
        size: 16 * s,
        color: m.built ? THEME.text.primary : affordable ? THEME.text.primary : THEME.text.secondary,
        weight: 500,
        baseline: 'middle',
      })
      r.text(m.built ? '已造' : `灵石 ${m.cost}`, c.x + c.w - 14 * s, c.y + 24 * s, {
        size: FONT.small * s,
        color: m.built ? THEME.xie.dim : affordable ? THEME.text.gold : THEME.text.muted,
        align: 'right',
        baseline: 'middle',
      })
      r.text(m.desc, c.x + 14 * s, c.y + 50 * s, {
        size: 12.5 * s,
        color: THEME.text.muted,
        baseline: 'middle',
      })
      if (!m.built) {
        r.text(affordable ? '轻触建造' : '灵石不足', c.x + c.w - 14 * s, c.y + 70 * s, {
          size: 10 * s,
          color: affordable ? THEME.xie.dim : THEME.text.muted,
          align: 'right',
          baseline: 'middle',
        })
      }
    })
  }

  function drawNav(time: number) {
    r.rect(0, navBar.y, W, 0.5, THEME.bg.line)
    TABS.forEach((txt, i) => {
      const c = navCells[i]
      const active = i === tab
      r.text(txt, c.x + c.w / 2, c.y + c.h / 2 - 4 * s, {
        size: FONT.body * s,
        color: active ? THEME.ling.bright : THEME.text.muted,
        align: 'center',
        baseline: 'middle',
      })
      if (active) {
        const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(time * 0.002))
        r.circle(c.x + c.w / 2, c.y + c.h - 6 * s, 2.2 * s, `rgba(123,240,208,${pulse.toFixed(3)})`)
      }
      // 首胜后提示去弟子面板突破
      if (i === 1 && sect.guide === 2) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 0.005)
        r.circle(c.x + c.w / 2 + 22 * s, c.y + 14 * s, 3 * s, `rgba(224,92,92,${(0.5 + pulse * 0.5).toFixed(2)})`)
      }
    })
  }

  function drawStages() {
    const title = panelNodes.title
    const back = backBtn!
    r.text('‹ 返回', back.x, back.y + back.h / 2, {
      size: 13 * s,
      color: THEME.text.secondary,
      baseline: 'middle',
    })
    r.text('因果推演', title.x + 4 * s, title.y + title.h / 2, {
      size: 18 * s,
      color: THEME.text.primary,
      weight: 500,
      baseline: 'middle',
    })

    sect.stages.forEach((st, i) => {
      const c = stageNodes[i]
      const unlocked = isStageUnlocked(sect, i)
      const current = unlocked && !st.cleared
      const cx = c.x + 14 * s
      const cy = c.y + c.h / 2

      if (i < sect.stages.length - 1) {
        r.rect(cx - 0.5, cy + 6 * s, 1, c.h - 2 * s, 'rgba(42,51,65,0.9)')
      }

      if (current) {
        r.circle(cx, cy, 6.5 * s, 'rgba(79,209,176,0.22)')
        r.circle(cx, cy, 4 * s, THEME.ling.bright)
      } else if (st.cleared) {
        r.circle(cx, cy, 4 * s, THEME.ling.dim)
      } else {
        r.circle(cx, cy, 4 * s, 'rgba(42,51,65,1)')
      }

      r.text(st.name, c.x + 32 * s, c.y + 30 * s, {
        size: 15 * s,
        color: unlocked ? THEME.text.primary : THEME.text.muted,
        weight: 500,
        baseline: 'middle',
      })
      r.text(st.subtitle, c.x + 32 * s, c.y + 53 * s, {
        size: 11.5 * s,
        color: THEME.text.muted,
        baseline: 'middle',
        maxWidth: c.w - 120 * s,
      })

      const status = st.cleared ? '已过' : current ? '推演 ›' : '未解锁'
      r.text(status, c.x + c.w - 8 * s, cy, {
        size: 12 * s,
        color: current ? THEME.ling.bright : st.cleared ? THEME.ling.dim : THEME.text.muted,
        align: 'right',
        baseline: 'middle',
      })
    })
  }

  function render(time: number) {
    r.clear(THEME.bg.base)

    // 主界面背景：铺满内容区后压暗，卡片和文字浮在上面
    const bg = assets.get('home-bg')
    if (bg && bg.width > 0) {
      const ctx = r.ctx
      ctx.save()
      ctx.globalAlpha = 0.5
      const bx = 0
      const by = topBar.y + topBar.h
      const bw = W
      const bh = navBar.y - by
      const bs = Math.max(bw / bg.width, bh / bg.height)
      const bdw = bg.width * bs
      const bdh = bg.height * bs
      ctx.drawImage(bg, bx + (bw - bdw) / 2, by + (bh - bdh) / 2, bdw, bdh)
      ctx.restore()
      ctx.globalAlpha = 0.55
      ctx.fillStyle = THEME.bg.base
      ctx.fillRect(bx, by, bw, bh)
      ctx.globalAlpha = 1
    }
    drawTopBar()
    if (view === 'stages') drawStages()
    else if (tab === 0) drawSectPanel(time)
    else if (tab === 1) drawDisciples()
    else if (tab === 2) drawArts()
    else drawMachines()
    drawNav(time)

    const age = Date.now() - toastAt
    if (toastText && age >= 0 && age < 2400) {
      const a = Math.min(1, (2400 - age) / 300)
      const ty = navBar.y - 48 * s
      r.ctx.globalAlpha = a
      r.roundRect(20 * s, ty, W - 40 * s, 36 * s, 9 * s, 'rgba(79,209,176,0.13)')
      r.text(toastText, W / 2, ty + 18 * s, {
        size: 12.5 * s,
        color: THEME.ling.bright,
        align: 'center',
        baseline: 'middle',
      })
      r.ctx.globalAlpha = 1
    }

    if (offline && collectBtn) {
      const cardW = 284 * s
      const cardH = 248 * s
      const cx = W / 2 - cardW / 2
      const cy = H / 2 - cardH / 2

      r.rect(0, 0, W, H, 'rgba(8,10,14,0.82)')
      r.roundRect(cx, cy, cardW, cardH, 14 * s, THEME.bg.surface)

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

      r.roundRect(collectBtn.x, collectBtn.y, collectBtn.w, collectBtn.h, 10 * s, THEME.bg.raised)
      r.text('收入囊中', collectBtn.x + collectBtn.w / 2, collectBtn.y + collectBtn.h / 2, {
        size: 13 * s,
        color: THEME.text.secondary,
        align: 'center',
        baseline: 'middle',
      })
      if (doubleBtn) {
        r.roundRect(doubleBtn.x, doubleBtn.y, doubleBtn.w, doubleBtn.h, 10 * s, 'rgba(232,193,112,0.2)')
        r.text('看视频 ×2', doubleBtn.x + doubleBtn.w / 2, doubleBtn.y + doubleBtn.h / 2, {
          size: 13 * s,
          color: THEME.text.gold,
          weight: 500,
          align: 'center',
          baseline: 'middle',
        })
      }
    }

    if (checkinOpen && checkinBtn && !offline) {
      const cardW = 300 * s
      const cardH = 292 * s
      const ckx = W / 2 - cardW / 2
      const cky = H / 2 - cardH / 2
      const day = checkinDay(sect)

      r.rect(0, 0, W, H, 'rgba(8,10,14,0.85)')
      r.roundRect(ckx, cky, cardW, cardH, 14 * s, THEME.bg.surface)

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

      const cellW = 36 * s
      const cellGap = 4 * s
      const totalW = cellW * 7 + cellGap * 6
      const gx0 = W / 2 - totalW / 2
      const gy = cky + 92 * s

      CHECKIN_REWARDS.forEach((rw, i) => {
        const d = i + 1
        const past = d < day
        const today = d === day
        const x = gx0 + i * (cellW + cellGap)
        r.roundRect(x, gy, cellW, 66 * s, 8 * s, today ? 'rgba(123,240,208,0.18)' : THEME.bg.raised)
        if (today) {
          r.ctx.strokeStyle = 'rgba(123,240,208,0.7)'
          r.ctx.lineWidth = 1
          r.ctx.beginPath()
          r.ctx.roundRect?.(x + 0.5, gy + 0.5, cellW - 1, 66 * s - 1, 8 * s)
          r.ctx.stroke()
        }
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

      r.roundRect(checkinBtn.x, checkinBtn.y, checkinBtn.w, checkinBtn.h, 10 * s, THEME.bg.raised)
      r.text('直接领取', checkinBtn.x + checkinBtn.w / 2, checkinBtn.y + checkinBtn.h / 2, {
        size: 13 * s,
        color: THEME.text.secondary,
        align: 'center',
        baseline: 'middle',
      })
      if (checkinDouble) {
        r.roundRect(checkinDouble.x, checkinDouble.y, checkinDouble.w, checkinDouble.h, 10 * s, 'rgba(232,193,112,0.2)')
        r.text('看视频 ×2', checkinDouble.x + checkinDouble.w / 2, checkinDouble.y + checkinDouble.h / 2, {
          size: 13 * s,
          color: THEME.text.gold,
          weight: 500,
          align: 'center',
          baseline: 'middle',
        })
      }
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
