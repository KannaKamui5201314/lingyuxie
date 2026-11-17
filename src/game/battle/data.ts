import { Skill, Side, Unit } from './types'

export const SKILLS: Record<string, Skill> = {
  jianqi: {
    id: 'jianqi',
    name: '剑气诀',
    kind: 'attack',
    cost: { ling: 2 },
    cooldown: 0,
    power: 1.35,
    desc: '以灵气凝剑，稳定输出',
  },
  lingdun: {
    id: 'lingdun',
    name: '灵盾术',
    kind: 'shield',
    cost: { ling: 3 },
    cooldown: 3,
    power: 30,
    desc: '灵气护体，抵挡伤害',
  },
  liaoshang: {
    id: 'liaoshang',
    name: '回春法',
    kind: 'heal',
    cost: { ling: 4 },
    cooldown: 4,
    power: 34,
    desc: '运转周天，回复气血',
  },
  yujian: {
    id: 'yujian',
    name: '御剑术',
    kind: 'attack',
    cost: { ling: 4 },
    cooldown: 2,
    power: 1.95,
    desc: '剑随心动，破防一击',
  },
  lingxie: {
    id: 'lingxie',
    name: '灵械共鸣',
    kind: 'buff',
    cost: { ling: 3, energy: 3 },
    cooldown: 4,
    power: 1.45,
    desc: '以灵驱械，两套资源互通',
  },
  paoji: {
    id: 'paoji',
    name: '青铜炮',
    kind: 'attack',
    cost: { energy: 4 },
    cooldown: 0,
    power: 1.88,
    desc: '高爆弹头，蓄势一击',
  },
  guozai: {
    id: 'guozai',
    name: '过载核心',
    kind: 'buff',
    cost: { energy: 2 },
    cooldown: 3,
    power: 1.5,
    desc: '超频运转，接下来两次攻击伤害提升',
  },
  lieshan: {
    id: 'lieshan',
    name: '裂甲重击',
    kind: 'attack',
    cost: { energy: 3 },
    cooldown: 2,
    power: 1.5,
    pierce: true,
    desc: '击碎护体灵光，无视护盾',
  },
  xukong: {
    id: 'xukong',
    name: '虚空侵蚀',
    kind: 'attack',
    cost: { energy: 3 },
    cooldown: 3,
    power: 1.55,
    drain: 0.26,
    desc: '侵蚀血肉，汲取生机',
  },
  zhuangjia: {
    id: 'zhuangjia',
    name: '复合装甲',
    kind: 'shield',
    cost: { energy: 2 },
    cooldown: 3,
    power: 35,
    desc: '展开复合装甲',
  },
}

interface Template {
  name: string
  hp: number
  atk: number
  def: number
  speed: number
  maxLing: number
  maxEnergy: number
  skills: string[]
}

const TEMPLATES: Record<string, Template> = {
  monk: {
    name: '青袍修士',
    hp: 120,
    atk: 18,
    def: 6,
    speed: 12,
    maxLing: 10,
    maxEnergy: 10,
    skills: ['jianqi', 'lingdun', 'liaoshang'],
  },
  golem: {
    name: '青铜机傀',
    hp: 150,
    atk: 15,
    def: 10,
    speed: 8,
    maxLing: 10,
    maxEnergy: 10,
    skills: ['paoji', 'guozai', 'zhuangjia'],
  },
}

export function makeUnit(key: string, side: Side): Unit {
  const t = TEMPLATES[key]
  const isLing = side === 'ling'
  return {
    id: `${side}-${key}`,
    name: t.name,
    side,
    hp: t.hp,
    maxHp: t.hp,
    ling: isLing ? 6 : 0,
    maxLing: t.maxLing,
    energy: isLing ? 0 : 4,
    maxEnergy: t.maxEnergy,
    atk: t.atk,
    def: t.def,
    speed: t.speed,
    shield: 0,
    buff: 1,
    skills: t.skills,
    cd: {},
  }
}
