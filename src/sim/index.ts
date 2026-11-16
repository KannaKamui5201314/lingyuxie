import { act, createBattle, currentActor } from '../game/battle/rules'
import { chooseAction } from '../game/battle/ai'
import { SKILLS, makeUnit } from '../game/battle/data'
import { BattleState } from '../game/battle/types'

declare const process: { argv: string[]; exit(code?: number): never }

export function runBattle(seed: number, maxSteps = 400): BattleState {
  const s = createBattle(seed, makeUnit('monk', 'ling'), makeUnit('golem', 'xie'))
  let guard = 0
  while (!s.over && guard++ < maxSteps) {
    const actor = currentActor(s)
    if (!actor) break
    act(s, chooseAction(s, actor))
  }
  if (!s.over) {
    s.over = true
    s.winner = 'draw'
  }
  return s
}

interface Stats {
  n: number
  ling: number
  xie: number
  draw: number
  turns: number
  lingHp: number
  xieHp: number
}

function stats(n: number): Stats {
  const r: Stats = { n, ling: 0, xie: 0, draw: 0, turns: 0, lingHp: 0, xieHp: 0 }
  for (let i = 1; i <= n; i++) {
    const b = runBattle(i * 7919)
    if (b.winner === 'ling') r.ling++
    else if (b.winner === 'xie') r.xie++
    else r.draw++
    r.turns += b.turn
    const l = b.units.find((u) => u.side === 'ling')!
    const x = b.units.find((u) => u.side === 'xie')!
    r.lingHp += l.hp / l.maxHp
    r.xieHp += x.hp / x.maxHp
  }
  return r
}

const pct = (a: number, n: number) => ((a / n) * 100).toFixed(2) + '%'

const mode = process.argv[2]

if (mode === 'trace') {
  const s = createBattle(7919, makeUnit('monk', 'ling'), makeUnit('golem', 'xie'))
  let g = 0
  while (!s.over && g++ < 80) {
    const a = currentActor(s)!
    const chosen = chooseAction(s, a)
    const label = chosen.type === 'charge' ? '蓄力' : chosen.skillId
    console.log(
      `T${String(s.turn).padStart(2)} ${a.name} hp ${String(a.hp).padStart(3)}/${a.maxHp} 灵${a.ling} 能${a.energy} 盾${a.shield} → ${label}`,
    )
    act(s, chosen)
  }
  console.log(`\n胜者 ${s.winner}，共 ${s.turn} 回合`)
  process.exit(0)
}

if (mode === 'scan') {
  const N = 2000
  console.log(`扫描炮击系数（每档 ${N} 场）`)
  for (let p = 1.8; p <= 2.3001; p += 0.05) {
    SKILLS.paoji.power = Number(p.toFixed(2))
    const r = stats(N)
    const bar = '#'.repeat(Math.round((r.xie / N) * 40))
    console.log(`  ${p.toFixed(2)}  机傀 ${pct(r.xie, N).padStart(7)}  ${bar}`)
  }
  process.exit(0)
}

const N = Number(process.argv[2] || 10000)
const r = stats(N)
console.log(`样本 ${N} 场`)
console.log(`  修士胜  ${pct(r.ling, N)}`)
console.log(`  机傀胜  ${pct(r.xie, N)}`)
console.log(`  平局    ${pct(r.draw, N)}`)
console.log(`  平均回合 ${(r.turns / N).toFixed(1)}`)
console.log(`  修士残血 均值 ${((r.lingHp / N) * 100).toFixed(1)}%`)
console.log(`  机傀残血 均值 ${((r.xieHp / N) * 100).toFixed(1)}%`)
