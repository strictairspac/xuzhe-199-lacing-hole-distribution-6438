import type { Finding, Item, Parameters, PlotLayout, Result, SpecResult, Tone } from '../core/types'
import { numberLabel as format } from '../core/workspace'

type Point = [number, number]

function profile(width: number, height: number, corner: number) {
  const straight = [width - 2 * corner, height - 2 * corner]
  const quarter = Math.PI * corner / 2
  const centers = [[width - corner, corner], [width - corner, height - corner], [corner, height - corner], [corner, corner]]
  const starts = [[corner, 0], [width, corner], [width - corner, height], [0, height - corner]]
  const directions = [[1, 0], [0, 1], [-1, 0], [0, -1]]
  const length = 2 * (straight[0] + straight[1]) + 4 * quarter
  function pointAt(distance: number): { point: Point; arc: number | null } {
    let cursor = distance % length
    for (let side = 0; side < 4; side++) {
      const leg = straight[side % 2]
      if (cursor < leg) {
        return { point: [starts[side][0] + cursor * directions[side][0], starts[side][1] + cursor * directions[side][1]], arc: null }
      }
      cursor -= leg
      if (cursor < quarter || side === 3) {
        const angle = (side - 1) * Math.PI / 2 + cursor / corner
        return { point: [centers[side][0] + corner * Math.cos(angle), centers[side][1] + corner * Math.sin(angle)], arc: side }
      }
      cursor -= quarter
    }
    return { point: [corner, 0], arc: null }
  }
  return { length, pointAt }
}

function layoutFor(width: number, height: number, inset: number, shape: ReturnType<typeof profile>, points: Point[]): PlotLayout {
  const scale = Math.min(354 / width, 162 / height)
  const x = (400 - width * scale) / 2 + inset * scale
  const y = (204 - height * scale) / 2 + inset * scale
  const plotted = ([px, py]: Point): Point => [x + px * scale, y + py * scale]
  const outline = Array.from({ length: 121 }, (_, index) => plotted(shape.pointAt(shape.length * index / 120).point))
  return { width: 400, height: 204, paths: [{ points: outline, tone: 'neutral' }], blocks: points.map(point => {
    const [px, py] = plotted(point)
    return { x: px - 1.6, y: py - 1.6, width: 3.2, height: 3.2, tone: 'good' }
  }) }
}

/** 只重算一张挂签规格的孔位图，供导出凭证时按签发时定格的外廓重新绘制。 */
export function layoutForSpec(spec: { width: number; height: number; radius: number; holes: number }, parameters: Parameters): PlotLayout | undefined {
  const inset = Number(parameters.inset)
  const { width, height, radius, holes } = spec
  if (![inset, width, height, radius, holes].every(Number.isFinite)) return undefined
  if (radius <= inset || radius > Math.min(width, height) / 2 || holes < 4) return undefined
  const shape = profile(width - 2 * inset, height - 2 * inset, radius - inset)
  const spacing = shape.length / holes
  const phase = (width - 2 * radius) / 2
  const points: Point[] = []
  for (let index = 0; index < holes; index++) points.push(shape.pointAt(phase + spacing * index).point)
  return layoutFor(width, height, inset, shape, points)
}

export function evaluate(items: Item[], parameters: Parameters): Result {
  const [inset, pitch, tolerance, minimum] = ['inset', 'pitch', 'tolerance', 'corners'].map(key => Number(parameters[key]))
  const findings: Finding[] = []
  const marks: Result['plot']['marks'] = []
  const specs: SpecResult[] = []
  let layout: PlotLayout | undefined
  let passed = 0
  let invalid = 0
  for (const item of items) {
    const [width, height, radius] = ['width', 'height', 'radius'].map(key => Number(item.values[key]))
    if (radius > Math.min(width, height) / 2 || radius <= inset) {
      invalid++
      findings.push({ id: item.id, title: item.name, tone: 'warn', value: '需检查外廓', detail: '圆角半径须大于缩进且不超过外廓短边的一半。' })
      specs.push({ id: item.id, name: item.name, width, height, radius, holes: 0, spacing: 0, passed: false, valid: false })
      continue
    }
    const shape = profile(width - 2 * inset, height - 2 * inset, radius - inset)
    const count = Math.max(4, Math.round(shape.length / pitch))
    const spacing = shape.length / count
    const corners = [0, 0, 0, 0]
    const points: Point[] = []
    const phase = (width - 2 * radius) / 2
    for (let index = 0; index < count; index++) {
      const { point, arc } = shape.pointAt(phase + spacing * index)
      points.push(point)
      if (arc !== null) corners[arc]++
    }
    layout ??= layoutFor(width, height, inset, shape, points)
    const good = Math.abs(spacing - pitch) <= tolerance + 1e-8 && corners.every(value => value >= minimum)
    passed += Number(good)
    const tone: Tone = good ? 'good' : 'warn'
    findings.push({ id: item.id, title: item.name, tone, value: `${count} 孔 · ${format(spacing)} mm`,
      detail: `顺时针四角孔数 ${corners.join(' / ')}，始点在上边中央。${good ? '针距与角内覆盖满足方案。' : '请调整针距或角内孔数要求。'}` })
    marks.push({ label: item.name, value: spacing, limit: pitch })
    specs.push({ id: item.id, name: item.name, width, height, radius, holes: count, spacing, passed: good, valid: true })
  }
  return {
    headline: !marks.length ? '等待有效挂签外廓' : passed < marks.length ? '有挂签需要调针距' : invalid ? '可用样板均通过，外廓待检查' : '所有挂签可按当前针距试排',
    summary: '图中显示第一款有效外廓的孔中心。所有孔沿闭合路径等距分布，实际针距见各款记录。',
    metrics: [
      { label: '可用样板', value: `${passed} / ${marks.length}`, detail: '实际针距与角内覆盖通过' },
      { label: '外廓无效', value: String(invalid), detail: '圆角越界或边距缩进过大' },
    ], findings,
    plot: { title: '闭合排孔与各款针距', unit: 'mm', marks, variant: 'matrix', layout },
    specs,
  }
}
