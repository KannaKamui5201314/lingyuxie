import { SKILLS } from './battle/data'
import { Unit } from './battle/types'

export type Path = 'ling' | 'xie' | 'both'

export interface Disciple {
  id: string
  name: string
  realm: string
  path: Path
  power: number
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

export interface Sect {
  stones: number
  insight: number
  cores: number
  disciples: Disciple[]
  arts: Art[]
  machines: Machine[]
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
      { id: 'd1', name: '沈砚', realm: '炼气七层', path: 'ling', power: 42 },
      { id: 'd2', name: '阿箬', realm: '炼气五层', path: 'ling', power: 31 },
      { id: 'd3', name: '铁头', realm: '筑基一层', path: 'xie', power: 55 },
      { id: 'd4', name: '无名', realm: '引气入体', path: 'both', power: 18 },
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
  }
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

  const hp = 88 + Math.round(d.power * 1.15)
  return {
    id: `p-${d.id}`,
    name: d.name,
    side: 'ling',
    hp,
    maxHp: hp,
    ling: 6,
    maxLing: 10,
    energy: d.path === 'ling' ? 1 : 4,
    maxEnergy: 10,
    atk: 11 + Math.round(d.power * 0.24),
    def: 4 + Math.round(d.power * 0.07),
    speed: 10 + Math.round(d.power * 0.05) + (seed % 2),
    shield: 0,
    buff: 1,
    skills,
    cd: {},
  }
}

/** 敌人强度跟随出战弟子战力浮动 */
export function makeEnemyUnit(playerPower: number): Unit {
  const tier = Math.max(0, Math.floor((playerPower - 28) / 12))
  const hp = 118 + tier * 16
  return {
    id: 'e-golem',
    name: tier >= 2 ? '游猎机傀' : tier >= 1 ? '重装机傀' : '青铜机傀',
    side: 'xie',
    hp,
    maxHp: hp,
    ling: 0,
    maxLing: 10,
    energy: 4,
    maxEnergy: 10,
    atk: 12 + tier * 1.4,
    def: 8 + tier,
    speed: 8 + tier * 0.6,
    shield: 0,
    buff: 1,
    skills: ['paoji', 'guozai', 'zhuangjia'],
    cd: {},
  }
}

export function rewardFor(win: boolean, turns: number): { insight: number; stones: number; cores: number } {
  if (!win) return { insight: 6, stones: 12, cores: 0 }
  const bonus = Math.max(0, 10 - turns)
  return { insight: 16 + bonus, stones: 40 + bonus * 4, cores: 1 }
}
