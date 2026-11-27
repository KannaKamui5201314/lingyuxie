import assert from 'node:assert/strict'
import { build } from 'esbuild'

const result = await build({
  entryPoints: ['src/game/td/core.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
})
const {
  MAPS,
  SPLASH_SECONDARY_MULTIPLIER,
  TOWER_KINDS,
  buildTower,
  buildWaves,
  createTd,
  tickTd,
} = await import(
  `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`,
)

const waves = buildWaves(1, 'insect')
const practiceWaves = buildWaves(1, 'practice')
assert.equal(waves.length, 4)
assert.equal(practiceWaves[0].mix?.[0].name, '迅行靶')
assert.equal(practiceWaves[3].name, '核心靶')
assert.equal(waves[0].count, 6)
assert.equal(waves[0].mix?.length, 2)
assert.equal(waves[1].mix?.length, 3)
assert.equal(waves[2].armor, 4)

function spawnedEnemies(wave, count) {
  const state = createTd(MAPS[0])
  tickTd(state, 0, [{ ...wave, count, gap: 0 }])
  for (let i = 0; i < count; i++) tickTd(state, 1, [{ ...wave, count, gap: 0 }])
  return state.enemies
}

const mixed = spawnedEnemies(waves[0], 4)
assert.deepEqual(mixed.map((enemy) => enemy.name), ['侦行虫', '虫群先锋', '侦行虫', '虫群先锋'])
assert.equal(mixed[0].speed, 49)
assert.equal(mixed[1].speed, 35)

const armoredWave = { name: '甲壳卫士', hp: 1000, speed: 0, count: 1, gap: 0, armor: 5 }
const armored = spawnedEnemies(armoredWave, 1)[0]
assert.equal(armored.armor, 5)

const s = createTd(MAPS[0])
assert.equal(buildTower(s, 0, 'shen', 80), true)
assert.equal(buildTower(s, 1, 'aruo', 70), true)
const sword = s.towers.find((tower) => tower.kind === 'shen')
const cannon = s.towers.find((tower) => tower.kind === 'aruo')
assert.equal(TOWER_KINDS.shen.armorPierce, 4)
assert.equal(TOWER_KINDS.aruo.armorPierce, 0)

function oneShotDamage(tower, armor) {
  const state = createTd(MAPS[0])
  state.map = { ...MAPS[0], path: [{ x: 0, y: 0 }, { x: 1000, y: 0 }], slots: [{ x: 0, y: 0 }] }
  state.towers = [{ ...tower, slot: 0, links: [], cd: 0, range: 2000 }]
  state.enemies = [{ id: 'test', name: 'target', hp: 1000, maxHp: 1000, speed: 0, seg: 0, t: 0, x: 10, y: 0, bounty: 0, boss: false, armor, slow: 0 }]
  const result = tickTd(state, 0, [])
  return result.hits[0].dmg
}

const swordDamage = oneShotDamage(sword, 5)
const cannonDamage = oneShotDamage(cannon, 5)
assert.equal(swordDamage, Math.max(1, sword.damage - 1))
assert.equal(cannonDamage, Math.max(1, cannon.damage - 5))
assert.ok(swordDamage > cannonDamage)

function splashDamage(tower) {
  const state = createTd(MAPS[0])
  state.map = { ...MAPS[0], path: [{ x: 0, y: 0 }, { x: 1000, y: 0 }], slots: [{ x: 0, y: 0 }] }
  state.towers = [{ ...tower, slot: 0, links: [], cd: 0, range: 2000 }]
  state.enemies = [
    { id: 'primary', name: 'primary', hp: 1000, maxHp: 1000, speed: 0, seg: 0, t: 0, x: 10, y: 0, bounty: 0, boss: false, armor: 0, slow: 0 },
    { id: 'secondary', name: 'secondary', hp: 1000, maxHp: 1000, speed: 0, seg: 0, t: 0, x: 30, y: 0, bounty: 0, boss: false, armor: 0, slow: 0 },
  ]
  tickTd(state, 0, [])
  return state.enemies.map((enemy) => 1000 - enemy.hp)
}

const splashHits = splashDamage(cannon)
assert.equal(SPLASH_SECONDARY_MULTIPLIER, 0.55)
assert.deepEqual(splashHits, [cannon.damage, Math.round(cannon.damage * SPLASH_SECONDARY_MULTIPLIER)])

const flow = createTd(MAPS[0])
flow.map = { ...MAPS[0], slots: [{ x: 100, y: 100 }] }
flow.towers = [{ ...sword, slot: 0, links: [], range: 2000, damage: 10000, interval: 0.1, cd: 0 }]
const flowWaves = [
  { name: 'practice', hp: 1, speed: 0, count: 1, gap: 0 },
  { name: 'boss', hp: 1, speed: 0, count: 1, gap: 0, boss: true },
]
for (let i = 0; i < 20 && !flow.over; i++) {
  tickTd(flow, 0.1, flowWaves)
  if (flow.pending) flow.pending = null
}
assert.equal(flow.over, true)
assert.equal(flow.win, true)
assert.equal(flow.killed, 2)

const defeat = createTd(MAPS[0])
defeat.map = { ...MAPS[0], path: [{ x: 0, y: 0 }, { x: 0.1, y: 0 }], slots: [] }
defeat.gateHp = 1
tickTd(defeat, 1, [{ name: 'leaker', hp: 1, speed: 1, count: 1, gap: 0 }])
assert.equal(defeat.over, true)
assert.equal(defeat.win, false)
assert.equal(defeat.gateHp, 0)

console.log(`PASS 混编波次、速度/护甲、破甲：灵剑 ${swordDamage} / 震荡炮 ${cannonDamage}`)
console.log(`PASS 群击副目标降伤：${splashHits[0]} / ${splashHits[1]}（副目标系数 ${SPLASH_SECONDARY_MULTIPLIER}）`)
console.log('PASS 核心流程：清波→结算胜利 / 防线失守→失败')
