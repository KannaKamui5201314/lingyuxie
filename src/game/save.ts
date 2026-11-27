import { Platform } from '../core/platform'
import { Art, Checkin, Disciple, Machine, Path, REALMS, Sect, ShareState, Stage, createSect } from './sect'

const KEY = 'lyx_save'
const BROKEN_KEY = 'lyx_save_broken'
const VERSION = 2

export interface LoadResult {
  sect: Sect
  fresh: boolean
  note?: string
  /** 上次保存时间（毫秒时间戳），用于计算离线收益 */
  savedAt: number
}

type Rec = Record<string, unknown>

/**
 * 版本迁移表：key 是「旧版本号」，函数把它升到 key+1。
 * v0（早期存档）→ v1（补 cores）→ v2（首位弟子身份改为陈听风，保留其他进度）。
 */
const MIGRATIONS: Record<number, (d: Rec) => Rec> = {
  0: (d) => {
    const s = (d.sect ?? {}) as Rec
    return { ...d, v: 1, sect: { ...s, cores: typeof s.cores === 'number' ? s.cores : 0 } }
  },
  1: (d) => {
    const s = (d.sect ?? {}) as Rec
    const disciples = Array.isArray(s.disciples)
      ? s.disciples.map((entry) =>
          entry && typeof entry === 'object' && (entry as Rec).id === 'd1'
            ? { ...(entry as Rec), name: '陈听风' }
            : entry,
        )
      : s.disciples
    return { ...d, v: 2, sect: { ...s, disciples } }
  },
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

function nonNeg(v: unknown, fallback: number): number {
  return Math.max(0, num(v, fallback))
}

/** 以当前版本的功法表为准，只从存档里捞「学没学过」，内容更新自动生效 */
function mergeArts(saved: unknown, base: Art[]): Art[] {
  if (!Array.isArray(saved)) return base
  const map = new Map<string, Rec>()
  for (const a of saved) {
    if (a && typeof a === 'object' && typeof (a as Rec).id === 'string') map.set((a as Rec).id as string, a as Rec)
  }
  return base.map((b) => ({ ...b, learned: map.get(b.id)?.learned === true }))
}

function mergeMachines(saved: unknown, base: Machine[]): Machine[] {
  if (!Array.isArray(saved)) return base
  const map = new Map<string, Rec>()
  for (const m of saved) {
    if (m && typeof m === 'object' && typeof (m as Rec).id === 'string') map.set((m as Rec).id as string, m as Rec)
  }
  return base.map((b) => ({ ...b, built: map.get(b.id)?.built === true }))
}

function mergeStageProgress(saved: unknown, base: Stage[]): Stage[] {
  if (!Array.isArray(saved)) return base
  const map = new Map<string, Rec>()
  for (const s of saved) {
    if (s && typeof s === 'object' && typeof (s as Rec).id === 'string') map.set((s as Rec).id as string, s as Rec)
  }
  return base.map((b) => ({ ...b, cleared: map.get(b.id)?.cleared === true }))
}

const PATHS = new Set(['ling', 'xie', 'both'])

function reviveDisciples(saved: unknown, base: Disciple[]): Disciple[] {
  if (!Array.isArray(saved)) return base
  const out: Disciple[] = []
  for (const d of saved) {
    if (!d || typeof d !== 'object') continue
    const r = d as Rec
    if (typeof r.id !== 'string' || typeof r.name !== 'string') continue
    out.push({
      id: r.id,
      name: r.name,
      realmIndex: Math.max(0, Math.min(REALMS.length - 1, Math.floor(num(r.realmIndex, 0)))),
      progress: nonNeg(r.progress, 0),
      path: PATHS.has(r.path as string) ? (r.path as Path) : 'ling',
      talent: typeof r.talent === 'number' ? Math.max(0.7, Math.min(1.4, r.talent)) : 1,
    })
  }
  return out.length > 0 ? out : base
}

function reviveShare(saved: unknown, base: ShareState): ShareState {
  if (!saved || typeof saved !== 'object') return base
  const r = saved as Rec
  return {
    date: typeof r.date === 'string' ? r.date : '',
    count: Math.max(0, Math.floor(num(r.count, 0))),
  }
}

function reviveCheckin(saved: unknown, base: Checkin): Checkin {
  if (!saved || typeof saved !== 'object') return base
  const r = saved as Rec
  const last = typeof r.lastDate === 'string' ? r.lastDate : ''
  const streak = Math.max(0, Math.min(7, Math.floor(num(r.streak, 0))))
  return { lastDate: last, streak }
}

function revive(raw: Rec): Sect {
  const base = createSect()

  return {
    stones: nonNeg(raw.stones, base.stones),
    insight: nonNeg(raw.insight, base.insight),
    cores: nonNeg(raw.cores, 0),
    disciples: reviveDisciples(raw.disciples, base.disciples),
    arts: mergeArts(raw.arts, base.arts),
    machines: mergeMachines(raw.machines, base.machines),
    stages: mergeStageProgress(raw.stages, base.stages),
    checkin: reviveCheckin(raw.checkin, base.checkin),
    share: reviveShare(raw.share, base.share),
    guide: Math.max(0, Math.min(3, Math.floor(num(raw.guide, 0)))),
  }
}

export function loadSect(p: Platform): LoadResult {
  let raw: unknown = null
  try {
    raw = p.storageGet<unknown>(KEY, null)
  } catch {
    return { sect: createSect(), fresh: true, note: '存档读取失败，已开新档', savedAt: 0 }
  }

  if (!raw || typeof raw !== 'object') return { sect: createSect(), fresh: true, savedAt: 0 }

  const data = raw as Rec
  let v = num(data.v, 0)

  // 存档比当前程序还新（降级安装 / 改机），不冒险解析，直接开新档并保留原档
  if (v > VERSION) {
    p.storageSet(BROKEN_KEY, raw)
    return { sect: createSect(), fresh: true, note: '存档版本较新，已开新档', savedAt: 0 }
  }

  let cur: Rec = data
  while (v < VERSION) {
    const migrate = MIGRATIONS[v]
    if (!migrate) {
      p.storageSet(BROKEN_KEY, raw)
      return { sect: createSect(), fresh: true, note: '存档格式无法识别，已开新档', savedAt: 0 }
    }
    cur = migrate(cur)
    v++
  }

  const body = cur.sect
  if (!body || typeof body !== 'object') {
    p.storageSet(BROKEN_KEY, raw)
    return { sect: createSect(), fresh: true, note: '存档损坏，已开新档', savedAt: 0 }
  }

  return { sect: revive(body as Rec), fresh: false, savedAt: num(data.at, 0) }
}

export function saveSect(p: Platform, sect: Sect): boolean {
  return p.storageSet(KEY, { v: VERSION, at: Date.now(), sect })
}

export function clearSave(p: Platform) {
  p.storageSet(KEY, null)
}
