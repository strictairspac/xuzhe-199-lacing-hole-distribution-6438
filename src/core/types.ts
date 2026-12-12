export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type PlotBlock = { x: number; y: number; width: number; height: number; label?: string; tone?: Tone }
export type PlotPath = { points: [number, number][]; tone?: Tone; color?: string; filled?: boolean }
export type PlotLayout = { width: number; height: number; blocks?: PlotBlock[]; paths?: PlotPath[] }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack'; layout?: PlotLayout }
/** 演算当时采用的挂签外廓，随结果一起保存，避免导出时引用后来改过的记录。 */
export type SpecResult = { id: string; name: string; width: number; height: number; radius: number; holes: number; spacing: number; passed: boolean; valid: boolean }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot; specs?: SpecResult[] }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = { id: string; at: string; scenario: string; parameters: Parameters; inputs: string[]; result: Result }
/**
 * 一张已签发的打样单。班名与挂签规格共同构成唯一约束，runId 指向同一次演算；
 * 外廓与孔数在签发时定格，之后即使记录被修改，导出仍与孔位图对应。
 */
export type Handoff = {
  runId: string
  at: string
  note: string
  className?: string
  specKey?: string
  specName?: string
  width?: number
  height?: number
  radius?: number
  holes?: number
  spacing?: number
}
export type State = { items: Item[]; runs: Snapshot[]; handoffs: Handoff[]; role: Role }
