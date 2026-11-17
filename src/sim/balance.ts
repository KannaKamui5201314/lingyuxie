import { act, createBattle, currentActor } from '../game/battle/rules'
import { chooseAction } from '../game/battle/ai'
import { createSect, makeEnemyUnit, makePlayerUnit } from '../game/sect'

declare const console: { log(...a: unknown[]): void }

const N = 300

/**
 * 还原玩家打到第 i 关时的真实状态：
 * 境界随进度提升，功法与器械按节奏解锁。
 * 用初始弟子去打后期关卡会严重低估玩家强度。
 */
function stateFor(i: number) {
  const sect = createSect()
  const d = sect.disciples[0]
  d.realmIndex = Math.min(5, Math.round(i * 0.62))

  const artCount = Math.min(sect.arts.length, Math.floor(i * 0.75))
  sect.arts.slice(0, artCount).forEach((a) => {
    a.learned = true
  })

  const mCount = Math.min(sect.machines.length, Math.floor(i * 0.55))
  sect.machines.slice(0, mCount).forEach((m) => {
    m.built = true
  })

  return { sect, d }
}

let totalWin = 0
let totalN = 0

const stages = createSect().stages
stages.forEach((stage, i) => {
  const { sect, d } = stateFor(i)
  let wins = 0
  let turns = 0
  for (let k = 0; k < N; k++) {
    const s = createBattle(k * 7919 + i * 131, makePlayerUnit(d, sect, k), makeEnemyUnit(stage.power, i))
    let guard = 0
    while (!s.over && guard++ < 400) {
      const a = currentActor(s)
      if (!a) break
      act(s, chooseAction(s, a))
    }
    if (s.winner === 'ling') wins++
    turns += s.turn
  }
  const rate = (wins / N) * 100
  const realm = ['引气', '炼气三', '炼气七', '筑基一', '筑基五', '金丹'][d.realmIndex]
  console.log(
    `${stage.name.padEnd(15)} 敌方${String(stage.power).padStart(3)}  我方${realm.padEnd(4)} 功法${sect.arts.filter((a) => a.learned).length} 械${sect.machines.filter((m) => m.built).length}  胜率 ${rate.toFixed(1).padStart(5)}%  ${(turns / N).toFixed(1)}回合`,
  )
  totalWin += wins
  totalN += N
})

console.log(`\n总胜率 ${((totalWin / totalN) * 100).toFixed(2)}%`)
