/**
 * 灵与械 · 视觉基调
 * 灵（修仙）偏青碧月光，械（科技）偏冷钢蓝，虚空为底。
 * 双色只在"灵械共鸣"时同时出现，用色本身讲世界观。
 */
export const THEME = {
  bg: {
    deep: '#0B0E13',
    base: '#0E1116',
    surface: '#151A22',
    raised: '#1C232D',
    line: '#2A3341',
  },
  ling: {
    bright: '#7BF0D0',
    base: '#4FD1B0',
    dim: '#2A7A67',
    glow: 'rgba(79,209,176,0.16)',
  },
  xie: {
    bright: '#7CC4FF',
    base: '#4A9EE8',
    dim: '#24557F',
    glow: 'rgba(74,158,232,0.16)',
  },
  text: {
    primary: '#E6E9EF',
    secondary: '#9BA6B5',
    muted: '#5F6B7A',
    gold: '#E8C170',
  },
  state: {
    hp: '#E05C5C',
    mp: '#4FD1B0',
    energy: '#4A9EE8',
    warning: '#E8A03C',
  },
} as const

export const FONT = {
  title: 40,
  h1: 24,
  h2: 18,
  body: 14,
  small: 12,
  tiny: 11,
} as const

/** 以 375 逻辑宽为基准的自适应系数 */
export function scaleFor(width: number): number {
  return Math.min(width / 375, 1.35)
}
