import { Action, BattleState, Skill, Unit } from './types'
import { SKILLS } from './data'

function usable(u: Unit, k: Skill): boolean {
  if ((u.cd[k.id] ?? 0) > 0) return false
  if ((k.cost.ling ?? 0) > u.ling) return false
  if ((k.cost.energy ?? 0) > u.energy) return false
  return true
}

const ratio = (u: Unit) => u.hp / u.maxHp

/**
 * 基线 AI：先保命，再打最脆的，资源不够就蓄力。
 * 它也是对局平衡的标尺——如果两个 AI 对打胜率偏离 50%，说明数值有问题。
 */
export function chooseAction(s: BattleState, actor: Unit): Action {
  const enemies = s.units.filter((u) => u.side !== actor.side && u.hp > 0)
  const target = enemies.sort((a, b) => a.hp - b.hp)[0]
  const mine = actor.skills.map((id) => SKILLS[id])

  if (ratio(actor) < 0.4) {
    const heal = mine.find((k) => k.kind === 'heal' && usable(actor, k))
    if (heal) return { type: 'skill', skillId: heal.id, targetId: actor.id }
  }

  const attacks = mine.filter((k) => k.kind === 'attack' && usable(actor, k))
  const strongest = mine.filter((k) => k.kind === 'attack').sort((a, b) => b.power - a.power)[0]

  // 资源够"增益 + 一次攻击"时，先开增益再打，这才是蓄爆节奏
  const buff = mine.find((k) => k.kind === 'buff' && usable(actor, k))
  if (buff && strongest && actor.buff <= 1) {
    const needLing = (buff.cost.ling ?? 0) + (strongest.cost.ling ?? 0)
    const needEnergy = (buff.cost.energy ?? 0) + (strongest.cost.energy ?? 0)
    if (actor.ling >= needLing && actor.energy >= needEnergy) {
      return { type: 'skill', skillId: buff.id, targetId: actor.id }
    }
  }

  if (attacks.length > 0 && target) {
    const best = attacks.sort((a, b) => b.power - a.power)[0]
    return { type: 'skill', skillId: best.id, targetId: target.id }
  }

  // 护盾只在能量有余、且真的快死时才开，避免挤占爆发资源
  if (ratio(actor) < 0.45 && actor.shield === 0 && actor.energy >= 5) {
    const sh = mine.find((k) => k.kind === 'shield' && usable(actor, k))
    if (sh) return { type: 'skill', skillId: sh.id, targetId: actor.id }
  }

  return { type: 'charge' }
}
