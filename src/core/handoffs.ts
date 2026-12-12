import type { Handoff, PlotLayout, Snapshot, SpecResult, State } from './types'
import { layoutForSpec } from '../domain/analysis'

/** 班名沿用交接说明字段：v1 数据只有 note，新版两者都写，保证旧记录仍能匹配。 */
export function classOf(handoff: Handoff) {
  return (handoff.className ?? handoff.note ?? '').trim()
}

/** 一次演算命中的挂签规格标识集合。 */
export function specKeysOf(run: Snapshot): string[] {
  const specs = run.result.specs
  const keys = specs?.length
    ? specs.map(spec => spec.id || spec.name)
    : run.inputs.map(label => label.split(' · ').at(-1) ?? label)
  return [...new Set(keys.map(key => key.trim()).filter(Boolean))]
}

/**
 * 一次演算对应的挂签规格。多个记录同时参与演算时按记录标识排序合并，
 * 这样同一条挂签规格即使外宽被改过，也仍归到同一张打样单。
 */
export function specKeyOf(run: Snapshot): string {
  return specKeysOf(run).sort().join('|')
}

export function runById(state: State, id: string | undefined) {
  return id ? state.runs.find(run => run.id === id) : undefined
}

export function handoffSpecKeys(state: State, handoff: Handoff): string[] {
  if (handoff.specKey) return handoff.specKey.split('|').filter(Boolean)
  const run = runById(state, handoff.runId)
  return run ? specKeysOf(run) : []
}

/**
 * 同一条挂签规格以记录标识为准；改名不改标识，改外宽也不改标识。
 * 规格名用于提示与导出，展示时取签发时定格的名称。
 */
export function specNameOf(run: Snapshot) {
  const specs = specsOf(run)
  return specs.map(spec => spec.name).join(' / ')
}

/**
 * 同班同一条挂签规格只认最早签发的一张；历史数据里若已有多张，也以最早一张为准。
 * 只要两次演算涉及同一条挂签规格就视为同一张单，避免一人选两条、另一人选一条时漏判。
 */
export function findDecision(state: State, className: string, specKeys: string[], specName = ''): Handoff | undefined {
  const name = className.trim()
  if (!name || !specKeys.length) return undefined
  const matches = state.handoffs.filter(handoff => {
    if (classOf(handoff) !== name) return false
    const signed = handoffSpecKeys(state, handoff)
    return signed.some(key => specKeys.includes(key)) || Boolean(specName && handoff.specName === specName)
  })
  return matches.sort((left, right) => left.at.localeCompare(right.at))[0]
}

/** 找出已定下的打样单，每班同一条挂签规格只列最早一张，供页面提示。 */
export function decisionsOf(state: State) {
  const seen = new Set<string>()
  const rows: Handoff[] = []
  for (const handoff of [...state.handoffs].sort((left, right) => left.at.localeCompare(right.at))) {
    const name = classOf(handoff)
    if (!name) continue
    const keys = handoffSpecKeys(state, handoff)
    if (keys.some(key => seen.has(name + '\u0000' + key))) continue
    for (const key of keys) seen.add(name + '\u0000' + key)
    rows.push(handoff)
  }
  return rows
}

/** 最近一次签发的班名，用于重开页面时直接显示原单。 */
export function lastClassName(state: State) {
  const latest = [...state.handoffs].sort((left, right) => right.at.localeCompare(left.at))[0]
  return latest ? classOf(latest) : ''
}

export type RunSpec = SpecResult & { layout?: PlotLayout }

const holePattern = /(\d+)\s*孔\s*·\s*([\d.]+)\s*mm/

function round(value: number) {
  return Math.round(value * 100) / 100
}

/**
 * 旧版演算没有保存外廓字段，只能从孔位图的外接框反推外宽、外高。
 * 取「高度撑满」与「宽度撑满」两种缩放假设，只有与 `layoutFor` 的等比缩放一致时才采纳，
 * 圆角方向的尖点会让某一维略小，因此比值判定留 0.05 的容差。
 */
function layoutExtent(run: Snapshot) {
  const layout = run.result.plot?.layout
  const points = layout?.paths?.[0]?.points
  const inset = Number(run.parameters.inset)
  if (!points?.length || !Number.isFinite(inset) || inset <= 0) return {}
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const [x, y] of points) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x)
    minY = Math.min(minY, y); maxY = Math.max(maxY, y)
  }
  const plottedWidth = maxX - minX
  const plottedHeight = maxY - minY
  const candidates: { width: number; height: number }[] = []
  const heightScale = (162 - plottedHeight) / (2 * inset)
  if (heightScale > 0) {
    const height = 162 / heightScale
    candidates.push({ width: plottedWidth / heightScale + 2 * inset, height })
  }
  const widthScale = (354 - plottedWidth) / (2 * inset)
  if (widthScale > 0) {
    const width = 354 / widthScale
    candidates.push({ width, height: plottedHeight / widthScale + 2 * inset })
  }
  const fit = candidates.find(candidate => {
    const scale = Math.min(354 / candidate.width, 162 / candidate.height)
    return Math.abs(scale - heightScale) < 0.05 || Math.abs(scale - widthScale) < 0.05
  })
  return fit ? { width: round(fit.width), height: round(fit.height) } : {}
}

/** 读取一次演算中各挂签规格的外廓、孔数与实际针距；旧快照缺少字段时从结论文字和孔位图补出。 */
export function specsOf(run: Snapshot): RunSpec[] {
  const layout = run.result.plot?.layout
  if (run.result.specs?.length) {
    return run.result.specs.map(spec => ({ ...spec, layout }))
  }
  const extent = layoutExtent(run)
  return run.result.findings.map(finding => {
    const match = finding.value.match(holePattern)
    return {
      id: finding.id,
      name: finding.title,
      width: extent.width ?? 0,
      height: extent.height ?? 0,
      radius: 0,
      holes: match ? Number(match[1]) : 0,
      spacing: match ? Number(match[2]) : 0,
      passed: finding.tone === 'good',
      valid: Boolean(match),
      layout,
    }
  })
}

/** 一次演算的简要读数，用于在历史列表中区分同规格的不同外宽。 */
export function runSummary(run: Snapshot) {
  const spec = specsOf(run).find(row => row.valid) ?? specsOf(run)[0]
  return spec ? `外宽 ${round(spec.width)} mm · ${spec.holes} 孔` : ''
}

/** 打样单上定格的外廓与孔数。优先用签发时保存的值，旧记录回落到演算快照。 */
export function handoffSpec(state: State, handoff: Handoff) {
  const run = runById(state, handoff.runId)
  const specs = run ? specsOf(run) : []
  const measure = (handoff.specKey ? specs.find(spec => handoff.specKey!.split('|').includes(spec.id)) : undefined)
    ?? specs.find(spec => spec.valid)
    ?? specs[0]
  const width = handoff.width ?? measure?.width
  const height = handoff.height ?? measure?.height
  const radius = handoff.radius ?? measure?.radius
  const holes = handoff.holes ?? measure?.holes
  // 孔位图必须与打样单是同一次演算：记录后来被改过时，按签发时的外廓重绘。
  const layout = run && width !== undefined && height !== undefined && radius !== undefined && holes
    ? layoutForSpec({ width, height, radius, holes }, run.parameters) ?? measure?.layout
    : measure?.layout
  return {
    className: classOf(handoff),
    specName: handoff.specName ?? measure?.name ?? '',
    width,
    height,
    radius,
    holes,
    spacing: handoff.spacing ?? measure?.spacing,
    layout,
    runAt: run?.at,
    scenario: run?.scenario,
  }
}
