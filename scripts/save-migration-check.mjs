import assert from 'node:assert/strict'
import { build } from 'esbuild'

const result = await build({
  entryPoints: ['src/game/save.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
})
const source = result.outputFiles[0].text.replace(
  /from ['"]\.\.\/core\/platform['"]/g,
  "from 'data:text/javascript,export%20{}'",
)
const { loadSect } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
const store = new Map()
const platform = {
  storageGet: (key, fallback) => store.has(key) ? structuredClone(store.get(key)) : fallback,
  storageSet: (key, value) => { store.set(key, structuredClone(value)); return true },
}

const oldSave = {
  v: 1,
  at: 123456,
  sect: {
    stones: 987,
    insight: 654,
    cores: 32,
    disciples: [
      { id: 'd1', name: '沈砚', realmIndex: 4, progress: 27, path: 'both', talent: 1.2 },
      { id: 'd2', name: '阿箬', realmIndex: 3, progress: 15, path: 'ling', talent: 0.9 },
    ],
    arts: [{ id: 'liaoshang', learned: true }],
    machines: [{ id: 'guozai', built: true }],
    stages: [{ id: 's1', cleared: true }],
    checkin: { lastDate: '2026-06-14', streak: 3 },
    share: { date: '2026-06-14', count: 1 },
    guide: 2,
  },
}
store.set('lyx_save', oldSave)
const loaded = loadSect(platform)
assert.equal(loaded.fresh, false)
assert.equal(loaded.savedAt, oldSave.at)
assert.deepEqual(loaded.sect.disciples.map(({ id, name }) => [id, name]), [['d1', '陈听风'], ['d2', '阿箬']])
assert.equal(loaded.sect.disciples[0].realmIndex, 4)
assert.equal(loaded.sect.disciples[0].progress, 27)
assert.equal(loaded.sect.disciples[0].path, 'both')
assert.equal(loaded.sect.disciples[0].talent, 1.2)
assert.equal(loaded.sect.stones, 987)
assert.equal(loaded.sect.insight, 654)
assert.equal(loaded.sect.cores, 32)
assert.equal(loaded.sect.arts.find((a) => a.id === 'liaoshang').learned, true)
assert.equal(loaded.sect.machines.find((m) => m.id === 'guozai').built, true)
assert.equal(loaded.sect.stages.find((s) => s.id === 's1').cleared, true)
assert.deepEqual(loaded.sect.checkin, oldSave.sect.checkin)
assert.equal(loaded.sect.guide, 2)
console.log('PASS v1 → v2: 主角更名为陈听风，修为、伙伴、灵石、功法、机关、通关记录、签到和引导进度均保留')
