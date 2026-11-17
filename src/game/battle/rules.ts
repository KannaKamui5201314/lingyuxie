import { Action, BattleState, LogEntry, Skill, Unit } from './types'
import { SKILLS } from './data'

const LOG_LIMIT = 160

export function createBattle(seed: number, player: Unit, enemy: Unit): BattleState {
  const s: BattleState = {
    units: [player, enemy],
    turn: 0,
    order: [],
    idx: 0,
    log: [],
    rng: (seed >>> 0) || 1,
    over: false,
    winner: null,
  }
  beginTurn(s)
  return s
}

/** 确定性 LCG：同 seed 必然同结果，战斗可复现、可回放 */
function rand(s: BattleState): number {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0
  return s.rng / 4294967296
}

function push(s: BattleState, e: LogEntry) {
  s.log.push(e)
  if (s.log.length > LOG_LIMIT) s.log.shift()
}

export function unitById(s: BattleState, id: string): Unit | undefined {
  return s.units.find((u) => u.id === id)
}

export function currentActor(s: BattleState): Unit | null {
  if (s.over) return null
  for (let i = s.idx; i < s.order.length; i++) {
    const u = unitById(s, s.order[i])
    if (u && u.hp > 0) return u
  }
  return null
}

function beginTurn(s: BattleState) {
  s.turn++
  for (const u of s.units) {
    if (u.hp <= 0) continue
    u.ling = Math.min(u.maxLing, u.ling + 2)
    u.energy = Math.min(u.maxEnergy, u.energy + 1)
    for (const k of Object.keys(u.cd)) {
      if (u.cd[k] > 0) u.cd[k]--
    }
  }
  s.order = s.units
    .filter((u) => u.hp > 0)
    .sort((a, b) => b.speed - a.speed || a.hp - b.hp)
    .map((u) => u.id)
  s.idx = 0
}

function checkOver(s: BattleState) {
  const lingAlive = s.units.some((u) => u.side === 'ling' && u.hp > 0)
  const xieAlive = s.units.some((u) => u.side === 'xie' && u.hp > 0)
  if (lingAlive && xieAlive) return
  s.over = true
  s.winner = lingAlive ? 'ling' : xieAlive ? 'xie' : 'draw'
}

function advance(s: BattleState) {
  checkOver(s)
  if (s.over) return
  s.idx++
  while (s.idx < s.order.length) {
    const u = unitById(s, s.order[s.idx])
    if (u && u.hp > 0) return
    s.idx++
  }
  beginTurn(s)
}

export function canUse(u: Unit, skill: Skill): boolean {
  if ((u.cd[skill.id] ?? 0) > 0) return false
  if ((skill.cost.ling ?? 0) > u.ling) return false
  if ((skill.cost.energy ?? 0) > u.energy) return false
  return true
}

function dealDamage(target: Unit, dmg: number, pierce = false): number {
  let remain = dmg
  if (!pierce && target.shield > 0) {
    const absorbed = Math.min(target.shield, remain)
    target.shield -= absorbed
    remain -= absorbed
  }
  target.hp = Math.max(0, target.hp - remain)
  return remain
}

function charge(s: BattleState, u: Unit) {
  if (u.side === 'ling') u.ling = Math.min(u.maxLing, u.ling + 2)
  else u.energy = Math.min(u.maxEnergy, u.energy + 3)
  push(s, { turn: s.turn, actor: u.id, note: '蓄力' })
}

function castSkill(s: BattleState, actor: Unit, skill: Skill, targetId: string) {
  actor.ling -= skill.cost.ling ?? 0
  actor.energy -= skill.cost.energy ?? 0
  if (skill.cooldown > 0) actor.cd[skill.id] = skill.cooldown + 1

  if (skill.kind === 'attack') {
    const target = unitById(s, targetId) ?? actor
    const raw = actor.atk * skill.power * actor.buff * (0.9 + rand(s) * 0.2)
    const dmg = Math.max(1, Math.round(raw) - target.def)
    const dealt = dealDamage(target, dmg, skill.pierce)
    push(s, { turn: s.turn, actor: actor.id, skill: skill.id, target: target.id, damage: dealt })
    if (skill.drain && dealt > 0) {
      const before = actor.hp
      actor.hp = Math.min(actor.maxHp, actor.hp + Math.round(dealt * skill.drain))
      if (actor.hp > before) {
        push(s, { turn: s.turn, actor: actor.id, skill: skill.id, target: actor.id, heal: actor.hp - before })
      }
    }
    // 增益按攻击次数衰减，而不是按回合，保证"过载"真的能吃到两次强化
    if (actor.buff > 1) actor.buff = Math.max(1, Number((actor.buff - 0.25).toFixed(2)))
  } else if (skill.kind === 'heal') {
    const before = actor.hp
    actor.hp = Math.min(actor.maxHp, actor.hp + skill.power)
    push(s, { turn: s.turn, actor: actor.id, skill: skill.id, target: actor.id, heal: actor.hp - before })
  } else if (skill.kind === 'shield') {
    actor.shield += skill.power
    push(s, { turn: s.turn, actor: actor.id, skill: skill.id, target: actor.id, shield: skill.power })
  } else {
    actor.buff = skill.power
    push(s, { turn: s.turn, actor: actor.id, skill: skill.id, target: actor.id, note: '过载' })
  }
}

export function act(s: BattleState, action: Action) {
  const actor = currentActor(s)
  if (!actor || s.over) return

  if (action.type === 'charge') {
    charge(s, actor)
  } else {
    const skill = SKILLS[action.skillId]
    if (!skill || !canUse(actor, skill)) {
      charge(s, actor)
      advance(s)
      return
    }
    castSkill(s, actor, skill, action.targetId)
  }
  advance(s)
}
