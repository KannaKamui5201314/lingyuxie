import assert from 'node:assert/strict'
import { build } from 'esbuild'

const result = await build({
  entryPoints: ['src/game/td/core.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
})
const { MAPS, TOWER_KINDS, buildTower, buildWaves, createTd, tickTd } = await import(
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
console.log(`PASS 混编波次、敌人速度/护甲、灵剑破甲：灵剑 ${swordDamage} / 震荡炮 ${cannonDamage}`)
