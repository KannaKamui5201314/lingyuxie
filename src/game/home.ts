import { Platform } from '../core/platform'
import { Renderer } from '../core/renderer'
import { LayoutNode, layout, node } from '../core/layout'
import { THEME, FONT } from '../ui/theme'

interface Stat {
  label: string
  pct: number
  color: string
  track: LayoutNode
  value: LayoutNode
  row: LayoutNode
}

export function createHomeScene(p: Platform, r: Renderer, s: number) {
  const W = p.width
  const H = p.height

  const root = node({ dir: 'column' })
  const topBar = node({ dir: 'row', h: 56 * s, pad: [0, 18 * s], align: 'center' })
  const resGroup = node({ dir: 'row', gap: 8 * s, grow: 1, h: 24 * s })
  const resCells = [0, 1, 2].map(() => node({ grow: 1 }))
  resGroup.children = resCells
  topBar.children = [resGroup]

  const body = node({ dir: 'column', grow: 1, pad: [24 * s, 20 * s], gap: 14 * s })
  const titleBlock = node({ dir: 'column', gap: 7 * s, h: 57 * s })
  const titleCell = node({ h: 32 * s })
  const subCell = node({ h: 18 * s })
  titleBlock.children = [titleCell, subCell]

  const divider = node({ h: 1 })

  const stats = node({ dir: 'column', gap: 13 * s, h: 61 * s })
  const statRows: Stat[] = [
    { label: '灵气', pct: 0.62, color: THEME.ling.base },
    { label: '机关', pct: 0.38, color: THEME.xie.base },
  ].map((d) => {
    const row = node({ dir: 'row', h: 24 * s, align: 'center', gap: 10 * s })
    const label = node({ w: 34 * s, h: 24 * s })
    const track = node({ grow: 1, h: 7 * s })
    const value = node({ w: 44 * s, h: 24 * s })
    row.children = [label, track, value]
    return { ...d, row, track, value }
  })
  stats.children = statRows.map((x) => x.row)

  const spacer = node({ grow: 1 })

  const btn = node({ h: 52 * s })

  body.children = [titleBlock, divider, stats, spacer, btn]

  const navBar = node({ dir: 'row', h: 58 * s, align: 'center', justify: 'around' })
  const navLabels = ['山门', '弟子', '功法', '械库']
  const navCells = navLabels.map(() => node({ w: 64 * s, h: 40 * s }))
  navBar.children = navCells

  root.children = [topBar, body, navBar]
  layout(root, 0, p.safeTop, W, H - p.safeTop - p.safeBottom)

  if (!p.isWechat) {
    ;(globalThis as any).__LYX = { topBar, resGroup, resCells, body, stats, statRows, navBar, navCells, btn }
  }

  const resTexts = ['灵石 1,240', '修为 86', '机关核 12']

  function render(time: number) {
    r.clear(THEME.bg.base)

    // 顶栏
    r.rect(0, 0, W, topBar.y + topBar.h, THEME.bg.surface)
    r.rect(0, topBar.y + topBar.h - 0.5, W, 0.5, THEME.bg.line)
    resTexts.forEach((txt, i) => {
      const c = resCells[i]
      r.text(txt, c.x + 2, c.y + c.h / 2, {
        size: FONT.small * s,
        color: i === 0 ? THEME.text.gold : THEME.text.secondary,
        baseline: 'middle',
      })
    })

    // 标题
    r.text('昆仑山门', titleCell.x, titleCell.y + titleCell.h / 2, {
      size: 26 * s,
      color: THEME.text.primary,
      weight: 500,
      baseline: 'middle',
    })
    r.text('第一幕 · 灵潮将至', subCell.x, subCell.y + subCell.h / 2, {
      size: FONT.small * s,
      color: THEME.text.muted,
      baseline: 'middle',
    })

    r.rect(divider.x, divider.y, divider.w * 0.16, 1, 'rgba(232,193,112,0.42)')

    // 数值条
    for (const st of statRows) {
      const cyMid = st.row.y + st.row.h / 2
      r.text(st.label, st.row.x, cyMid, {
        size: FONT.small * s,
        color: THEME.text.secondary,
        baseline: 'middle',
      })
      r.roundRect(st.track.x, st.track.y, st.track.w, st.track.h, st.track.h / 2, THEME.bg.raised)
      const fillW = Math.max(st.track.h, st.track.w * st.pct)
      r.roundRect(st.track.x, st.track.y, fillW, st.track.h, st.track.h / 2, st.color)
      r.text(`${Math.round(st.pct * 100)}%`, st.value.x + st.value.w, cyMid, {
        size: FONT.small * s,
        color: THEME.text.secondary,
        align: 'right',
        baseline: 'middle',
      })
    }

    // 主按钮：外描边 + 内填充
    r.roundRect(btn.x, btn.y, btn.w, btn.h, 10 * s, 'rgba(79,209,176,0.55)')
    r.roundRect(btn.x + 1, btn.y + 1, btn.w - 2, btn.h - 2, 9 * s, 'rgba(79,209,176,0.10)')
    r.text('推演因果', btn.x + btn.w / 2, btn.y + btn.h / 2, {
      size: 16 * s,
      color: THEME.ling.bright,
      weight: 500,
      align: 'center',
      baseline: 'middle',
    })

    // 底部导航
    r.rect(0, navBar.y, W, 0.5, THEME.bg.line)
    navLabels.forEach((txt, i) => {
      const c = navCells[i]
      const active = i === 0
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
    })
  }

  return { render, root, btn }
}
