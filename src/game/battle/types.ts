export type Side = 'ling' | 'xie'
export type SkillKind = 'attack' | 'heal' | 'shield' | 'buff'

export interface Skill {
  id: string
  name: string
  kind: SkillKind
  cost: { ling?: number; energy?: number }
  cooldown: number
  power: number
  /** 攻击时按伤害比例回血 */
  drain?: number
  /** 无视护盾，直接打血 */
  pierce?: boolean
  desc: string
}

export interface Unit {
  /** 立绘资源键，缺省时按阵营取默认图 */
  art?: string
  id: string
  name: string
  side: Side
  hp: number
  maxHp: number
  ling: number
  maxLing: number
  energy: number
  maxEnergy: number
  atk: number
  def: number
  speed: number
  shield: number
  buff: number
  skills: string[]
  cd: Record<string, number>
}

export interface LogEntry {
  turn: number
  actor: string
  skill?: string
  target?: string
  damage?: number
  heal?: number
  shield?: number
  note?: string
}

export interface BattleState {
  units: Unit[]
  turn: number
  order: string[]
  idx: number
  log: LogEntry[]
  rng: number
  over: boolean
  winner: Side | 'draw' | null
}

export type Action =
  | { type: 'skill'; skillId: string; targetId: string }
  | { type: 'charge' }
