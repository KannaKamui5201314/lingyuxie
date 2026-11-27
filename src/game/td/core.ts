/**
 * 塔防核心逻辑：路径、塔位、敌人移动、攻击判定。
 * 纯数据与运算，不依赖渲染，便于用脚本跑平衡测试。
 */

export interface Pt {
  x: number
  y: number
}

export interface TdMap {
  path: Pt[]
  slots: Pt[]
  bg: string
  label: string
}

/** 三套不同路径与塔位的演练地图，分别展示修行、灵械和虫族战线阶段。 */
export const MAPS: TdMap[] = [
  {
    label: '修行之路 · 一',
    bg: 'scene0',
    path: [
      { x: 38, y: 74 },
      { x: 286, y: 126 },
      { x: 336, y: 250 },
      { x: 96, y: 290 },
      { x: 62, y: 410 },
      { x: 300, y: 468 },
      { x: 330, y: 602 },
      { x: 108, y: 648 },
      { x: 196, y: 790 },
    ],
    slots: [
      { x: 158, y: 148 },
      { x: 250, y: 208 },
      { x: 148, y: 358 },
      { x: 242, y: 378 },
      { x: 158, y: 538 },
      { x: 244, y: 570 },
    ],
  },
  {
    label: '灵械协同 · 二',
    bg: 'scene1',
    path: [
      { x: 54, y: 96 },
      { x: 320, y: 138 },
      { x: 344, y: 268 },
      { x: 84, y: 312 },
      { x: 52, y: 458 },
      { x: 318, y: 512 },
      { x: 340, y: 664 },
      { x: 196, y: 790 },
    ],
    slots: [
      { x: 168, y: 178 },
      { x: 248, y: 232 },
      { x: 156, y: 388 },
      { x: 248, y: 424 },
      { x: 168, y: 596 },
      { x: 248, y: 640 },
    ],
  },
  {
    label: '虫族战线 · 三',
    bg: 'scene2',
    path: [
      { x: 196, y: 92 },
      { x: 330, y: 190 },
      { x: 330, y: 352 },
      { x: 60, y: 352 },
      { x: 60, y: 552 },
      { x: 330, y: 552 },
      { x: 330, y: 716 },
      { x: 196, y: 792 },
    ],
    slots: [
      { x: 252, y: 146 },
      { x: 272, y: 272 },
      { x: 128, y: 352 },
      { x: 122, y: 452 },
      { x: 198, y: 455 },
      { x: 198, y: 560 },
      { x: 266, y: 638 },
    ],
  },
]

export interface TdEnemy {
  id: string
  name: string
  hp: number
  maxHp: number
  speed: number
  seg: number
  t: number
  x: number
  y: number
  bounty: number
  boss: boolean
  /** 固定护甲减伤；至少承受 1 点伤害 */
  armor: number
  /** 减速剩余时间（秒） */
  slow: number
}

export interface TdTower {
  slot: number
  kind: TowerKind
  name: string
  art: string
  level: number
  range: number
  damage: number
  /** 攻击间隔（秒） */
  interval: number
  cd: number
  /** 每次攻击的溅射半径，0 为单体 */
  splash: number
  /** 命中后减速时长 */
  slowHit: number
  /** 每次命中无视的固定护甲 */
  armorPierce: number
  /** 灵/械流派：相邻异派塔之间会形成共鸣 */
  school: 'ling' | 'xie'
  /** 与之共鸣的塔位下标 */
  links: number[]
}

export interface Relic {
  id: string
  name: string
  desc: string
  kind: 'damage' | 'range' | 'speed' | 'gold' | 'gate' | 'slow' | 'mixed' | 'instant'
  value: number
}

/** 每波结束的三选一池 */
export const RELIC_POOL: Relic[] = [
  { id: 'jianqi', name: '剑气凝练', desc: '所有塔伤害 +18%', kind: 'damage', value: 0.18 },
  { id: 'lingmai', name: '灵脉扩张', desc: '所有塔射程 +14%', kind: 'range', value: 0.14 },
  { id: 'jifeng', name: '疾风诀', desc: '所有塔攻速 +16%', kind: 'speed', value: 0.16 },
  { id: 'jucai', name: '聚财阵', desc: '击杀灵石 +30%', kind: 'gold', value: 0.3 },
  { id: 'huti', name: '护体灵光', desc: '防线耐久上限 +3 并回满', kind: 'gate', value: 3 },
  { id: 'bingxin', name: '冰心诀', desc: '攻击附带减速', kind: 'slow', value: 0.7 },
  { id: 'poyu', name: '破玉劲', desc: '伤害 +10% 且射程 +8%', kind: 'mixed', value: 0.1 },
  { id: 'caiyuan', name: '财源广进', desc: '立刻得 140 灵石', kind: 'instant', value: 140 },
]

export interface ShopItem {
  id: string
  name: string
  desc: string
  base: number
}

/** 随时可买的补强，价格随购买次数上涨 */
export const SHOP_ITEMS: ShopItem[] = [
  { id: 'dmg', name: '淬锋', desc: '伤害 +10%', base: 70 },
  { id: 'rng', name: '扩阵', desc: '射程 +8%', base: 60 },
  { id: 'spd', name: '催阵', desc: '攻速 +10%', base: 80 },
  { id: 'gate', name: '加固', desc: '防线耐久 +2', base: 90 },
]

export function shopCost(s: TdState, item: ShopItem): number {
  const owned = s.shopBought[item.id] ?? 0
  return Math.round(item.base * (1 + owned * 0.65))
}

export function buyShop(s: TdState, item: ShopItem): boolean {
  const cost = shopCost(s, item)
  if (s.gold < cost) return false
  s.gold -= cost
  s.shopBought[item.id] = (s.shopBought[item.id] ?? 0) + 1
  if (item.id === 'dmg') s.dmgMul *= 1.1
  else if (item.id === 'rng') s.rangeMul *= 1.08
  else if (item.id === 'spd') s.speedMul *= 1.1
  else if (item.id === 'gate') {
    s.gateMax += 2
    s.gateHp += 2
  }
  return true
}

export function applyRelic(s: TdState, r: Relic) {
  s.relics.push(r)
  if (r.kind === 'damage') s.dmgMul *= 1 + r.value
  else if (r.kind === 'range') s.rangeMul *= 1 + r.value
  else if (r.kind === 'speed') s.speedMul *= 1 + r.value
  else if (r.kind === 'gold') s.goldMul *= 1 + r.value
  else if (r.kind === 'gate') {
    s.gateMax += r.value
    s.gateHp = s.gateMax
  } else if (r.kind === 'slow') s.globalSlow = Math.max(s.globalSlow, r.value)
  else if (r.kind === 'instant') s.gold += r.value
  else if (r.kind === 'mixed') {
    s.dmgMul *= 1.1
    s.rangeMul *= 1.08
  }
}

/** 随机抽三张不重复的强化 */
export function rollRelics(count = 3): Relic[] {
  const pool = [...RELIC_POOL]
  const out: Relic[] = []
  for (let i = 0; i < count && pool.length; i++) {
    const idx = Math.floor(Math.random() * pool.length)
    out.push(pool[idx])
    pool.splice(idx, 1)
  }
  return out
}

export type TdWaveTheme = 'practice' | 'machine' | 'insect'

export interface TdWaveItem {
  name: string
  hp: number
  speed: number
  count: number
  gap: number
  boss?: boolean
  armor?: number
  /** 混合波的循环构成；用于在同一波中呈现不同速度/护甲的敌群 */
  mix?: { name: string; hp: number; speed: number; armor?: number }[]
}

/**
 * 关卡共用的四波短局模板：快群→混合群→重甲→首领。
 * 具体章节与敌人来历仍待作者审阅；这里是可替换的游戏战斗配置。
 */
export function buildWaves(multiplier = 1, theme: TdWaveTheme = 'insect'): TdWaveItem[] {
  const scale = (value: number) => Math.round(value * multiplier)
  const names = theme === 'practice'
    ? ['迅行靶', '基础靶', '重甲靶', '核心靶']
    : theme === 'machine'
      ? ['侦察机关', '机关卫队', '装甲机关', '机关核心']
      : ['侦行虫', '虫群先锋', '甲壳卫士', '虫巢巨兽']
  return [
    {
      name: `${names[0]}与${names[1]}`, hp: scale(176), speed: 40, count: 6, gap: 0.92,
      mix: [
        { name: names[0], hp: scale(142), speed: 49 },
        { name: names[1], hp: scale(198), speed: 35 },
      ],
    },
    {
      name: `${names[2]}混编`, hp: scale(238), speed: 33, count: 5, gap: 1.02,
      mix: [
        { name: names[2], hp: scale(348), speed: 27, armor: 4 },
        { name: names[1], hp: scale(198), speed: 35 },
        { name: names[0], hp: scale(142), speed: 49 },
      ],
    },
    { name: names[2], hp: scale(390), speed: 27, count: 4, gap: 1.12, armor: 4 },
    { name: names[3], hp: scale(1900), speed: 21, count: 1, gap: 0, boss: true, armor: 2 },
  ]
}

export interface TdState {
  map: TdMap
  towers: TdTower[]
  enemies: TdEnemy[]
  waveIndex: number
  spawned: number
  spawnTimer: number
  gateHp: number
  gateMax: number
  gold: number
  time: number
  over: boolean
  win: boolean
  killed: number
  relics: Relic[]
  dmgMul: number
  rangeMul: number
  speedMul: number
  goldMul: number
  globalSlow: number
  shopBought: Record<string, number>
  /** 非空时暂停推进，等待玩家三选一 */
  pending: Relic[] | null
  /** 局外战力转化出的塔成长倍率 */
  powerMul: number
  /** 敌人生成序号：跨波次唯一，避免特效按 id 记录时串台 */
  nextId: number
  /** 神通能量：击杀与时间累积，满值可放一次天倾 */
  energy: number
  /** 本局放了几次神通 */
  ultCount: number
}

/** 溅射命中主目标外的单位会承受较低伤害，避免群击塔兼任单体主输出。 */
export const SPLASH_SECONDARY_MULTIPLIER = 0.55

export const TOWER_KINDS = {
  shen: {
    name: '破甲剑阵',
    art: 'monk',
    damage: 13,
    range: 92,
    interval: 0.85,
    splash: 0,
    slowHit: 0,
    armorPierce: 4,
    school: 'ling',
    desc: '单体高伤 · 克制重甲',
  },
  aruo: {
    name: '群击炮阵',
    art: 'monk',
    damage: 6,
    range: 104,
    interval: 0.62,
    splash: 44,
    slowHit: 0,
    armorPierce: 0,
    school: 'xie',
    desc: '范围溅射 · 清理虫群',
  },
  tietou: {
    name: '迟滞弩阵',
    art: 'monk',
    damage: 4,
    range: 80,
    interval: 0.7,
    splash: 0,
    slowHit: 1.4,
    armorPierce: 0,
    school: 'xie',
    desc: '命中减速 · 拦截快敌',
  },
} as const

export type TowerKind = keyof typeof TOWER_KINDS

export function createTd(map: TdMap = MAPS[0]): TdState {
  return {
    map,
    towers: [],
    enemies: [],
    waveIndex: 0,
    spawned: 0,
    spawnTimer: 0,
    gateHp: 12,
    gateMax: 12,
    gold: 180,
    time: 0,
    over: false,
    win: false,
    killed: 0,
    relics: [],
    dmgMul: 1,
    rangeMul: 1,
    speedMul: 1,
    goldMul: 1,
    globalSlow: 0,
    shopBought: {},
    pending: null,
    powerMul: 1,
    nextId: 0,
    energy: 0,
    ultCount: 0,
  }
}

export function buildTower(s: TdState, slot: number, kind: TowerKind, cost: number): boolean {
  if (s.gold < cost) return false
  if (s.towers.some((t) => t.slot === slot)) return false
  const k = TOWER_KINDS[kind]
  s.gold -= cost
  s.towers.push({
    slot,
    kind,
    name: k.name,
    art: k.art,
    level: 1,
    range: k.range * (0.9 + s.powerMul * 0.1),
    damage: Math.round(k.damage * s.powerMul),
    interval: k.interval,
    cd: 0,
    splash: k.splash,
    slowHit: k.slowHit,
    armorPierce: k.armorPierce,
    school: k.school,
    links: [],
  })
  computeResonance(s)
  return true
}

/** 共鸣距离（地图单位）：相邻塔位大多落在此范围内 */
export const RESONANCE_RANGE = 168
export const RESONANCE_MAX_LINKS = 3
export const RESONANCE_PER_LINK = 0.07

/**
 * 灵械共鸣：不同流派的塔相邻时互相牵引，彼此增伤。
 * 这是「灵与械」在战斗层面的落点——逼玩家把两种单位摆到一处，而不是全堆同一种。
 */
export function computeResonance(s: TdState) {
  for (const t of s.towers) t.links = []
  for (let i = 0; i < s.towers.length; i++) {
    for (let j = i + 1; j < s.towers.length; j++) {
      const a = s.towers[i]
      const b = s.towers[j]
      if (a.school === b.school) continue
      const pa = s.map.slots[a.slot]
      const pb = s.map.slots[b.slot]
      if (!pa || !pb) continue
      if (Math.hypot(pa.x - pb.x, pa.y - pb.y) > RESONANCE_RANGE) continue
      a.links.push(b.slot)
      b.links.push(a.slot)
    }
  }
}

/** 单塔的共鸣增伤倍率，连得越多加成越高，但封顶避免堆叠失真 */
export function resonanceMul(t: TdTower): number {
  return 1 + RESONANCE_PER_LINK * Math.min(RESONANCE_MAX_LINKS, t.links.length)
}

/** 全场共鸣连线的塔位对，供渲染画牵引光线 */
export function resonancePairs(s: TdState): { a: number; b: number }[] {
  const out: { a: number; b: number }[] = []
  for (const t of s.towers) {
    for (const other of t.links) {
      if (t.slot < other) out.push({ a: t.slot, b: other })
    }
  }
  return out
}

/** 神通：攒满一管打一次天倾，做成可控的爆发点而不是随机技能 */
export const ULT_COST = 100
export const ULT_TRICKLE = 1.25
export const ULT_KILL = 2.2
export const ULT_BOSS = 9

export function ultimateReady(s: TdState): boolean {
  return s.energy >= ULT_COST && !s.over && !s.pending
}

export interface UltHit {
  x: number
  y: number
  dmg: number
}

/**
 * 天倾：全场敌人大幅掉血并长时间减速。
 * 不改移动逻辑，只借已有的 slow 字段，避免与塔的减速互相覆盖。
 */
export function castUltimate(s: TdState): { hits: UltHit[]; deaths: { x: number; y: number; boss: boolean }[] } | null {
  if (!ultimateReady(s)) return null
  s.energy = 0
  s.ultCount++
  const base = Math.round(26 * s.powerMul * s.dmgMul)
  const hits: UltHit[] = []
  const deaths: { x: number; y: number; boss: boolean }[] = []
  const snapshot = [...s.enemies]
  for (const e of snapshot) {
    const dmg = base + Math.round(e.maxHp * 0.14)
    e.hp -= dmg
    e.slow = Math.max(e.slow, 2.4)
    hits.push({ x: e.x, y: e.y, dmg })
    if (e.hp <= 0) {
      s.gold += Math.round(e.bounty * s.goldMul)
      s.killed++
      deaths.push({ x: e.x, y: e.y, boss: e.boss })
      const idx = s.enemies.indexOf(e)
      if (idx >= 0) s.enemies.splice(idx, 1)
    }
  }
  return { hits, deaths }
}

export function upgradeTower(s: TdState, slot: number, cost: number): boolean {
  const t = s.towers.find((x) => x.slot === slot)
  if (!t || t.level >= 5 || s.gold < cost) return false
  s.gold -= cost
  t.level++
  t.damage = Math.round(t.damage * 1.34)
  t.range += 5
  t.interval = Math.max(0.34, t.interval * 0.93)
  return true
}

/** 沿路径推进，返回新坐标与是否抵达终点 */
function advance(e: TdEnemy, dist: number, path: Pt[]): boolean {
  let remain = dist
  while (remain > 0 && e.seg < path.length - 1) {
    const a = path[e.seg]
    const b = path[e.seg + 1]
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    // 重复路径点会让 len 为 0：不跳过就会死循环
    if (!(len > 0)) {
      e.seg++
      e.t = 0
      continue
    }
    const cur = e.t * len
    const step = Math.min(remain, len - cur)
    const nt = (cur + step) / len
    e.t = nt
    e.x = a.x + (b.x - a.x) * nt
    e.y = a.y + (b.y - a.y) * nt
    remain -= step
    if (nt >= 1) {
      e.seg++
      e.t = 0
    }
  }
  return e.seg >= path.length - 1
}

function spawn(s: TdState, item: TdWaveItem) {
  const path = s.map.path
  const profile = item.mix?.[s.spawned % item.mix.length]
  const hp = profile?.hp ?? item.hp
  s.enemies.push({
    id: `e${s.nextId++}`,
    name: profile?.name ?? item.name,
    hp: Math.round(hp),
    maxHp: Math.round(hp),
    speed: profile?.speed ?? item.speed,
    seg: 0,
    t: 0,
    x: path[0].x,
    y: path[0].y,
    bounty: Math.round(hp * 0.16) + 6,
    boss: !!item.boss,
    armor: Math.max(0, Math.floor(profile?.armor ?? item.armor ?? 0)),
    slow: 0,
  })
}

export interface TdTickResult {
  /** 本帧产生的伤害飘字，供渲染使用 */
  hits: {
    x: number
    y: number
    dmg: number
    splash: boolean
    /** 开火塔位：渲染层据此画弹道 */
    from: Pt
    kind: TowerKind
    support: boolean
    id?: string
  }[]
  /** 本帧击杀位置，渲染层用来做爆散特效 */
  deaths: { x: number; y: number; boss: boolean }[]
  leaked: number
  killed: number
}

export function tickTd(s: TdState, dt: number, waves: TdWaveItem[]): TdTickResult {
  const res: TdTickResult = { hits: [], deaths: [], leaked: 0, killed: 0 }
  if (s.over || s.pending) return res
  s.time += dt
  if (s.energy < ULT_COST) s.energy = Math.min(ULT_COST, s.energy + dt * ULT_TRICKLE)

  // 出怪
  const wave = waves[s.waveIndex]
  if (wave) {
    if (s.spawned < wave.count) {
      s.spawnTimer -= dt
      if (s.spawnTimer <= 0) {
        spawn(s, wave)
        s.spawned++
        s.spawnTimer = wave.gap
      }
    } else if (s.enemies.length === 0) {
      if (s.waveIndex + 1 >= waves.length) {
        s.over = true
        s.win = true
        return res
      }
      // 每波清完停下，等玩家选强化
      s.waveIndex++
      s.spawned = 0
      s.spawnTimer = 0.6
      s.pending = rollRelics(3)
      return res
    }
  }

  // 移动
  for (let i = s.enemies.length - 1; i >= 0; i--) {
    const e = s.enemies[i]
    if (e.slow > 0) e.slow -= dt
    const mul = e.slow > 0 ? 0.52 : 1
    const reached = advance(e, e.speed * mul * dt, s.map.path)
    if (reached) {
      s.gateHp -= e.boss ? 3 : 1
      s.enemies.splice(i, 1)
      res.leaked++
      if (s.gateHp <= 0) {
        s.gateHp = 0
        s.over = true
        s.win = false
        return res
      }
    }
  }

  // 塔攻击
  for (const t of s.towers) {
    t.cd -= dt
    if (t.cd > 0) continue
    const slot = s.map.slots[t.slot]
    const range = t.range * s.rangeMul
    const pick = (r: number): TdEnemy | null => {
      let best: TdEnemy | null = null
      let bestSeg = -1
      for (const e of s.enemies) {
        if (Math.hypot(e.x - slot.x, e.y - slot.y) > r) continue
        // 优先打走得最远的，避免漏怪
        if (e.seg > bestSeg || (e.seg === bestSeg && best && e.t > (best as TdEnemy).t)) {
          best = e
          bestSeg = e.seg
        }
      }
      return best
    }

    // 自家防区空了就支援别处，威力减半
    let best = pick(range)
    let support = false
    if (!best) {
      best = pick(range * 2.4)
      support = true
    }
    if (!best) continue

    t.cd = t.interval / s.speedMul
    const targets: TdEnemy[] = [best]
    if (t.splash > 0) {
      for (const e of s.enemies) {
        if (e === best) continue
        if (Math.hypot(e.x - best.x, e.y - best.y) <= t.splash) targets.push(e)
      }
    }
    let dmgSum = 0
    const resMul = resonanceMul(t)
    for (const e of targets) {
      const splashMul = e === best ? 1 : SPLASH_SECONDARY_MULTIPLIER
      const rawDamage = t.damage * s.dmgMul * resMul * (support ? 0.5 : 1) * splashMul
      const effectiveArmor = Math.max(0, e.armor - t.armorPierce)
      const dmg = Math.max(1, Math.round(rawDamage - effectiveArmor))
      e.hp -= dmg
      dmgSum += dmg
      const slow = Math.max(t.slowHit, s.globalSlow)
      if (slow > 0) e.slow = Math.max(e.slow, slow)
      if (e.hp <= 0) {
        s.gold += Math.round(e.bounty * s.goldMul)
        s.killed++
        res.killed++
        // 击杀回能：打得越凶，神通转得越快，形成"清场—爆发"的节奏
        s.energy = Math.min(ULT_COST, s.energy + (e.boss ? ULT_BOSS : ULT_KILL))
        res.deaths.push({ x: e.x, y: e.y, boss: e.boss })
        const idx = s.enemies.indexOf(e)
        if (idx >= 0) s.enemies.splice(idx, 1)
      }
    }
    res.hits.push({
      x: best.x,
      y: best.y,
      dmg: dmgSum,
      splash: targets.length > 1,
      from: { x: slot.x, y: slot.y },
      kind: t.kind,
      support,
      id: best.id,
    })
  }

  return res
}
