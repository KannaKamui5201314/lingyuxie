import { SKILLS } from './battle/data'
import { Unit } from './battle/types'

export type Path = 'ling' | 'xie' | 'both'

export interface Realm {
  name: string
  power: number
  /** 突破到下一境所需修为 */
  need: number
}

export const REALMS: Realm[] = [
  { name: '引气入体', power: 18, need: 40 },
  { name: '炼气三层', power: 26, need: 70 },
  { name: '炼气七层', power: 36, need: 110 },
  { name: '筑基一层', power: 50, need: 160 },
  { name: '筑基五层', power: 66, need: 220 },
  { name: '金丹初成', power: 96, need: 9999 },
]

export interface Disciple {
  id: string
  name: string
  realmIndex: number
  /** 当前境界的修为进度 */
  progress: number
  path: Path
  /** 天赋系数，同境界下战力有高下之分；老弟子默认为 1 */
  talent?: number
}

const clampRealm = (i: number) => Math.max(0, Math.min(REALMS.length - 1, i))

export function powerOf(d: Disciple): number {
  const base = REALMS[clampRealm(d.realmIndex)].power
  return Math.round(base * (d.talent ?? 1))
}

export function realmName(d: Disciple): string {
  return REALMS[clampRealm(d.realmIndex)].name
}

export function realmNeed(d: Disciple): number {
  return REALMS[clampRealm(d.realmIndex)].need
}

export function atPeak(d: Disciple): boolean {
  return d.realmIndex >= REALMS.length - 1
}

export function canBreakthrough(d: Disciple): boolean {
  return !atPeak(d) && d.progress >= realmNeed(d)
}

export function breakthroughCost(d: Disciple): number {
  return 40 + d.realmIndex * 45
}

export function breakthrough(d: Disciple, sect: Sect): boolean {
  if (!canBreakthrough(d)) return false
  const cost = breakthroughCost(d)
  if (sect.stones < cost) return false
  sect.stones -= cost
  d.realmIndex = clampRealm(d.realmIndex + 1)
  d.progress = 0
  return true
}

export function gainProgress(d: Disciple, amount: number): void {
  if (atPeak(d)) return
  d.progress = Math.min(realmNeed(d), d.progress + amount)
}

export interface Art {
  id: string
  name: string
  desc: string
  cost: number
  learned: boolean
  path: Path
}

export interface Machine {
  id: string
  name: string
  desc: string
  cost: number
  built: boolean
}

export interface Stage {
  id: string
  name: string
  subtitle: string
  power: number
  insight: number
  stones: number
  cores: number
  cleared: boolean
  /** 幕次，缺省为第一幕 */
  act?: number
}

export interface Checkin {
  lastDate: string
  streak: number
}

export interface CheckinReward {
  insight: number
  stones: number
  cores: number
}

export interface ShareState {
  date: string
  count: number
}

export interface Sect {
  stones: number
  insight: number
  cores: number
  disciples: Disciple[]
  arts: Art[]
  machines: Machine[]
  stages: Stage[]
  checkin: Checkin
  share: ShareState
  /** 新手引导进度：0 未开始 / 1 已进战斗 / 2 已首胜 / 3 完成 */
  guide: number
}

export function pathLabel(p: Path): string {
  return p === 'ling' ? '灵修' : p === 'xie' ? '械修' : '同修'
}

export function createSect(): Sect {
  return {
    stones: 1240,
    insight: 86,
    cores: 12,
    disciples: [
      { id: 'd1', name: '沈砚', realmIndex: 2, progress: 40, path: 'ling' },
      { id: 'd2', name: '阿箬', realmIndex: 1, progress: 70, path: 'ling' },
      { id: 'd3', name: '铁头', realmIndex: 3, progress: 20, path: 'xie' },
      { id: 'd4', name: '无名', realmIndex: 0, progress: 12, path: 'both' },
    ],
    arts: [
      { id: 'jianqi', name: '剑气诀', desc: '以气御剑，出招稳定，消耗灵气二', cost: 0, learned: true, path: 'ling' },
      { id: 'lingdun', name: '灵盾术', desc: '灵气外放成盾，抵挡一次重击', cost: 0, learned: true, path: 'ling' },
      { id: 'liaoshang', name: '回春法', desc: '运转周天，回复三成气血', cost: 40, learned: false, path: 'ling' },
      { id: 'yujian', name: '御剑术', desc: '剑随心动，伤害提升四成', cost: 80, learned: false, path: 'ling' },
      { id: 'lingxie', name: '灵械共鸣', desc: '以灵驱械，两套资源互通', cost: 160, learned: false, path: 'both' },
    ],
    machines: [
      { id: 'paoji', name: '青铜炮', desc: '高爆弹头，蓄势一击', cost: 0, built: true },
      { id: 'guozai', name: '过载核心', desc: '超频运转，两次攻击增伤', cost: 60, built: false },
      { id: 'zhuangjia', name: '复合装甲', desc: '展开护盾，吸收伤害', cost: 90, built: false },
      { id: 'zhuque', name: '朱雀机', desc: '可载人飞行，解锁空中战场', cost: 240, built: false },
    ],
    checkin: { lastDate: '', streak: 0 },
    share: { date: '', count: 0 },
    guide: 0,
    stages: [
      {
        id: 's1',
        name: '第一相 · 试剑石',
        subtitle: '外门弟子不服掌门之位，堵在山门前',
        power: 30,
        insight: 12,
        stones: 30,
        cores: 0,
        cleared: false,
        act: 1,
      },
      {
        id: 's2',
        name: '第二相 · 同门之争',
        subtitle: '叛门弟子结阵而来，剑指同袍',
        power: 44,
        insight: 18,
        stones: 45,
        cores: 1,
        cleared: false,
        act: 1,
      },
      {
        id: 's3',
        name: '第三相 · 灵兽之潮',
        subtitle: '山后灵兽暴动，兽群冲上山道',
        power: 58,
        insight: 26,
        stones: 70,
        cores: 1,
        cleared: false,
        act: 1,
      },
      {
        id: 's4',
        name: '第四相 · 断崖伏击',
        subtitle: '半路截杀，退路已被封死',
        power: 72,
        insight: 32,
        stones: 86,
        cores: 2,
        cleared: false,
        act: 1,
      },
      {
        id: 's5',
        name: '第五相 · 长老拦路',
        subtitle: '门规问罪，三位长老亲自出手',
        power: 86,
        insight: 40,
        stones: 104,
        cores: 2,
        cleared: false,
        act: 1,
      },
      {
        id: 's6',
        name: '第六相 · 灵兽王',
        subtitle: '兽王自深山踏出，山门为之一震',
        power: 100,
        insight: 52,
        stones: 130,
        cores: 3,
        cleared: false,
        act: 1,
      },
      {
        id: 's7',
        name: '第七相 · 矿脉异动',
        subtitle: '地底传出规律的齿轮咬合声',
        power: 108,
        insight: 56,
        stones: 140,
        cores: 2,
        cleared: false,
        act: 2,
      },
      {
        id: 's8',
        name: '第八相 · 齿轮之潮',
        subtitle: '成群的游猎机傀自裂隙涌出',
        power: 122,
        insight: 64,
        stones: 156,
        cores: 3,
        cleared: false,
        act: 2,
      },
      {
        id: 's9',
        name: '第九相 · 铁幕之下',
        subtitle: '重装机傀守着一条废弃灵脉',
        power: 136,
        insight: 72,
        stones: 172,
        cores: 3,
        cleared: false,
        act: 2,
      },
      {
        id: 's10',
        name: '第十相 · 熔炉深处',
        subtitle: '机械在熔炉里自我铸造',
        power: 150,
        insight: 80,
        stones: 190,
        cores: 4,
        cleared: false,
        act: 2,
      },
      {
        id: 's11',
        name: '第十一相 · 机傀军团',
        subtitle: '成建制推进，不再是散兵游勇',
        power: 164,
        insight: 90,
        stones: 210,
        cores: 4,
        cleared: false,
        act: 2,
      },
      {
        id: 's12',
        name: '第十二相 · 铸主',
        subtitle: '与造物者对视，它睁开了眼',
        power: 178,
        insight: 104,
        stones: 240,
        cores: 5,
        cleared: false,
        act: 2,
      },
      {
        id: 's13',
        name: '第十三相 · 虫群初现',
        subtitle: '虚空裂开，虫族自裂缝中涌出',
        power: 186,
        insight: 108,
        stones: 250,
        cores: 4,
        cleared: false,
        act: 3,
      },
      {
        id: 's14',
        name: '第十四相 · 腐殖之丘',
        subtitle: '被啃食的灵脉，只剩甲壳与粘液',
        power: 200,
        insight: 116,
        stones: 268,
        cores: 5,
        cleared: false,
        act: 3,
      },
      {
        id: 's15',
        name: '第十五相 · 母巢边缘',
        subtitle: '灵与械第一次并肩，只为活下来',
        power: 214,
        insight: 126,
        stones: 288,
        cores: 5,
        cleared: false,
        act: 3,
      },
      {
        id: 's16',
        name: '第十六相 · 虫潮之海',
        subtitle: '无边无际，看不到尽头',
        power: 228,
        insight: 138,
        stones: 310,
        cores: 6,
        cleared: false,
        act: 3,
      },
      {
        id: 's17',
        name: '第十七相 · 母虫',
        subtitle: '巢穴核心，一切虫群的源头',
        power: 242,
        insight: 150,
        stones: 336,
        cores: 7,
        cleared: false,
        act: 3,
      },
      {
        id: 's18',
        name: '第十八相 · 宇宙之主',
        subtitle: '万灵归一，此界再无内外之分',
        power: 260,
        insight: 180,
        stones: 400,
        cores: 10,
        cleared: false,
        act: 3,
      },
    ],
  }
}

function dateKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function todayKey(): string {
  return dateKey(new Date())
}

function yesterdayKey(): string {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return dateKey(d)
}

/** 七天一轮，第 7 天给机关核 */
export const CHECKIN_REWARDS: CheckinReward[] = [
  { insight: 10, stones: 20, cores: 0 },
  { insight: 14, stones: 30, cores: 0 },
  { insight: 18, stones: 40, cores: 0 },
  { insight: 22, stones: 60, cores: 0 },
  { insight: 28, stones: 80, cores: 0 },
  { insight: 34, stones: 100, cores: 0 },
  { insight: 50, stones: 160, cores: 1 },
]

export function canCheckin(sect: Sect): boolean {
  return sect.checkin.lastDate !== todayKey()
}

/** 返回本次签到落在第几天（1-7），以及对应奖励 */
export function checkinDay(sect: Sect): number {
  const continuous = sect.checkin.lastDate === yesterdayKey()
  const next = continuous ? sect.checkin.streak + 1 : 1
  return next > 7 ? 1 : next
}

export function doCheckin(sect: Sect): { day: number; reward: CheckinReward } | null {
  if (!canCheckin(sect)) return null
  const day = checkinDay(sect)
  const reward = CHECKIN_REWARDS[day - 1]
  sect.checkin.lastDate = todayKey()
  sect.checkin.streak = day
  sect.insight += reward.insight
  sect.stones += reward.stones
  sect.cores += reward.cores
  return { day, reward }
}

export const MAX_DISCIPLES = 6
export const RECRUIT_COST = 240

const SURNAMES = ['沈', '顾', '白', '苏', '陆', '谢', '叶', '温', '江', '裴', '闻', '秦']
const GIVEN = ['砚', '箬', '霜', '川', '舟', '烬', '砂', '铁', '爻', '钟', '鸦', '戌', '寅', '陌', '寒', '烛']

function randomName(taken: Set<string>): string {
  for (let i = 0; i < 40; i++) {
    const n = SURNAMES[Math.floor(Math.random() * SURNAMES.length)] + GIVEN[Math.floor(Math.random() * GIVEN.length)]
    if (!taken.has(n)) return n
  }
  return `无名${Math.floor(Math.random() * 90 + 10)}`
}

export function canRecruit(sect: Sect): { ok: boolean; reason?: string } {
  if (sect.disciples.length >= MAX_DISCIPLES) return { ok: false, reason: '门中已满员' }
  if (sect.stones < RECRUIT_COST) return { ok: false, reason: '灵石不足' }
  return { ok: true }
}

/** 招募：境界决定资质，稀有度只在初始境界上体现 */
export function recruitDisciple(sect: Sect): Disciple | null {
  if (!canRecruit(sect).ok) return null
  sect.stones -= RECRUIT_COST

  const roll = Math.random()
  const realmIndex = roll < 0.55 ? 0 : roll < 0.88 ? 1 : 2
  const paths: Path[] = ['ling', 'xie', 'both']
  const path = paths[Math.floor(Math.random() * paths.length)]

  const taken = new Set(sect.disciples.map((d) => d.name))
  const d: Disciple = {
    id: `d${Date.now().toString(36)}${Math.floor(Math.random() * 99)}`,
    name: randomName(taken),
    realmIndex,
    progress: 0,
    path,
    talent: Math.round((0.88 + Math.random() * 0.28) * 100) / 100,
  }
  sect.disciples.push(d)
  return d
}

export const SHARE_DAILY_LIMIT = 3
export const SHARE_REWARD_STONES = 30

export function shareLeft(sect: Sect): number {
  if (sect.share.date !== todayKey()) return SHARE_DAILY_LIMIT
  return Math.max(0, SHARE_DAILY_LIMIT - sect.share.count)
}

export function doShare(sect: Sect): boolean {
  const today = todayKey()
  if (sect.share.date !== today) {
    sect.share.date = today
    sect.share.count = 0
  }
  if (sect.share.count >= SHARE_DAILY_LIMIT) return false
  sect.share.count++
  sect.stones += SHARE_REWARD_STONES
  return true
}

/**
 * 功法与器械给塔防的常驻加成：
 * 每学一门功法 +3% 塔威，每造一件器械 +3%——否则局外养成在塔防里毫无手感。
 */
export function towerPowerBonus(sect: Sect): number {
  const learned = sect.arts.filter((a) => a.learned).length
  const built = sect.machines.filter((m) => m.built).length
  return 1 + learned * 0.03 + built * 0.03
}

export function isStageUnlocked(sect: Sect, index: number): boolean {
  if (index === 0) return true
  return sect.stages[index - 1]?.cleared === true
}

/** 当前该打的那一关；全通则返回最后一关，允许重复挑战 */
export function currentStage(sect: Sect): Stage | null {
  const pending = sect.stages.find((s) => !s.cleared)
  return pending ?? sect.stages[sect.stages.length - 1] ?? null
}

/** 灵/械倾向：同修各算半份 */
export function balanceOf(sect: Sect): number {
  let ling = 0
  let xie = 0
  for (const d of sect.disciples) {
    if (d.path === 'ling') ling++
    else if (d.path === 'xie') xie++
    else {
      ling += 0.5
      xie += 0.5
    }
  }
  const total = ling + xie
  return total > 0 ? ling / total : 0.5
}

/** 弟子 + 已学功法 → 战斗单位。学了什么，场上就有什么技能。 */
export function makePlayerUnit(d: Disciple, sect: Sect, seed: number): Unit {
  const lingSkills = sect.arts.filter((a) => a.learned && a.path !== 'xie').map((a) => a.id)
  const xieSkills = sect.machines.filter((m) => m.built).map((m) => m.id)

  let pool: string[]
  if (d.path === 'ling') pool = lingSkills
  else if (d.path === 'xie') pool = xieSkills
  else pool = [...lingSkills, ...xieSkills]

  const skills = Array.from(new Set(pool))
    .filter((id) => SKILLS[id])
    .slice(0, 3)

  const pw = powerOf(d)
  // 功法提升攻伐与气血，器械提升护体与耐久——否则“学功法”只有技能没有成长
  const learned = sect.arts.filter((a) => a.learned).length
  const built = sect.machines.filter((m) => m.built).length
  const hp = 88 + Math.round(pw * 1.15) + learned * 9 + built * 11
  return {
    id: `p-${d.id}`,
    name: d.name,
    art: 'monk',
    side: 'ling',
    hp,
    maxHp: hp,
    ling: 6,
    maxLing: 10,
    energy: d.path === 'ling' ? 1 : 4,
    maxEnergy: 10,
    atk: 11 + Math.round(pw * 0.24) + learned * 2,
    def: 4 + Math.round(pw * 0.07) + built,
    speed: 10 + Math.round(pw * 0.05) + (seed % 2),
    shield: 0,
    buff: 1,
    skills,
    cd: {},
  }
}

/** 敌人强度跟随出战弟子战力浮动 */
export function makeEnemyUnit(playerPower: number, stageIndex = 0): Unit {
  const tier = Math.max(0, Math.floor((playerPower - 28) / 12))
  // 显式映射，避免关卡增多后自动换算错位
  const KIND_BY_STAGE = [0, 1, 2, 0, 1, 2, 3, 4, 5, 6, 3, 6, 7, 7, 8, 7, 9, 9]
  const stage = KIND_BY_STAGE[Math.min(KIND_BY_STAGE.length - 1, Math.max(0, stageIndex))]

  // 四种敌人：越往后越难缠，而不是只涨数值
  // 一幕灵灵对抗、二幕灵械对抗、三幕灵械联手对抗虫族
  const kinds = [
    { name: '外门弟子', art: 'foe0', hp: 112, atk: 11, def: 6, speed: 9, skills: ['paoji', 'guozai'] },
    { name: '叛门弟子', art: 'foe1', hp: 132, atk: 12, def: 8, speed: 8, skills: ['paoji', 'zhuangjia', 'guozai'] },
    { name: '山后灵兽', art: 'foe2', hp: 146, atk: 14, def: 6, speed: 11, skills: ['paoji', 'guozai'] },
    { name: '青铜机傀', art: 'foe0', hp: 138, atk: 13, def: 8, speed: 8, skills: ['paoji', 'guozai'] },
    { name: '游猎机傀', art: 'foe2', hp: 128, atk: 15, def: 7, speed: 12, skills: ['paoji', 'guozai', 'zhuangjia'] },
    { name: '重装机傀', art: 'foe1', hp: 156, atk: 13, def: 9, speed: 6, skills: ['paoji', 'zhuangjia', 'guozai'] },
    { name: '铸主', art: 'foe6', hp: 172, atk: 14, def: 8, speed: 9, skills: ['lieshan', 'guozai'] },
    { name: '虫巢工蜂', art: 'foe7', hp: 138, atk: 14, def: 6, speed: 13, skills: ['lieshan', 'paoji'] },
    { name: '甲壳虫卫', art: 'foe8', hp: 186, atk: 14, def: 10, speed: 7, skills: ['xukong', 'zhuangjia', 'guozai'] },
    { name: '母虫', art: 'foe9', hp: 210, atk: 16, def: 9, speed: 8, skills: ['lieshan', 'xukong', 'guozai'] },
  ]
  const k = kinds[stage]
  const scale = 1 + tier * 0.24
  const hp = Math.round(k.hp * scale)

  return {
    id: 'e-foe',
    name: k.name,
    art: k.art,
    side: 'xie',
    hp,
    maxHp: hp,
    ling: 0,
    maxLing: 10,
    energy: 4,
    maxEnergy: 10,
    atk: Math.round(k.atk * scale),
    def: k.def,
    speed: k.speed,
    shield: 0,
    buff: 1,
    skills: k.skills,
    cd: {},
  }
}

export function rewardFor(win: boolean, turns: number): { insight: number; stones: number; cores: number } {
  if (!win) return { insight: 6, stones: 12, cores: 0 }
  const bonus = Math.max(0, 10 - turns)
  return { insight: 16 + bonus, stones: 40 + bonus * 4, cores: 1 }
}

/** 关卡奖励以关卡本身为主，速通只给少量加成，避免刷低关卡滚雪球 */
export function rewardForStage(
  stage: Stage,
  win: boolean,
  turns: number,
): { insight: number; stones: number; cores: number } {
  if (!win) return { insight: 4, stones: 8, cores: 0 }
  const speed = Math.max(0, 10 - turns)
  return {
    insight: stage.insight + speed,
    stones: stage.stones + speed * 3,
    cores: stage.cores,
  }
}

export interface OfflineGain {
  minutes: number
  insight: number
  stones: number
}

const OFFLINE_CAP_MIN = 480
const OFFLINE_MIN_MIN = 5
const INSIGHT_PER_MIN = 0.06
const STONES_PER_MIN = 0.12

/**
 * 离线收益：按弟子数产出，上限 8 小时。
 * 封顶是为了防止挂机一周回来直接通关，那会让所有关卡设计失效。
 */
export function computeOffline(sect: Sect, elapsedMs: number): OfflineGain {
  const raw = Math.floor(Math.max(0, elapsedMs) / 60000)
  const minutes = Math.min(OFFLINE_CAP_MIN, raw)
  if (minutes < OFFLINE_MIN_MIN) return { minutes: 0, insight: 0, stones: 0 }
  const n = Math.max(1, sect.disciples.length)
  return {
    minutes,
    insight: Math.floor(minutes * n * INSIGHT_PER_MIN),
    stones: Math.floor(minutes * n * STONES_PER_MIN),
  }
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} 分钟`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h} 小时 ${m} 分` : `${h} 小时`
}
