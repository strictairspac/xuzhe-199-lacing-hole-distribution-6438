import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, storageKey, writeState } from './storage'
import { withLock } from './lock'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import { findDecision, specKeyOf, specKeysOf, specNameOf, specsOf } from './handoffs'
import type { Handoff, Item, Parameters, Role, Snapshot, State } from './types'

export type SignOutcome =
  | { status: 'signed'; handoff: Handoff }
  /** 本班同名规格已经由另一页签发；这里返回的是已定下的那一张，不得改签。 */
  | { status: 'decided'; handoff: Handoff }
  | { status: 'error'; message: string }

const emptyState = (): State => ({ items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator' })

export function createWorkspace() {
  let current: State = readState() ?? emptyState()
  const observers = new Set<() => void>()

  function publish(next: State) {
    current = next
    for (const refresh of observers) refresh()
  }

  /** 进入临界区后重新读取最新状态，避免用本页打开时的旧快照覆盖另一页的写入。 */
  function fresh(): State {
    return readState() ?? current
  }

  async function mutate<T>(task: (state: State) => { next?: State; value: T }): Promise<T> {
    return withLock(() => {
      const state = fresh()
      const outcome = task(state)
      if (outcome.next) {
        const error = writeState(outcome.next)
        if (error) throw new Error(error)
        publish(outcome.next)
      } else {
        // 竞争落败的一方也要立刻看到胜出方写入的结果。
        publish(state)
      }
      return outcome.value
    })
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', event => {
      if (event.key !== storageKey) return
      const next = readState()
      if (next) publish(next)
    })
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) {
      return mutate(state => ({ next: { ...state, role }, value: '' })).catch(error => String(error.message ?? error))
    },
    save(source: Item) {
      return mutate<string>(state => {
        if (state.role !== 'operator') return { value: '当前身份仅可查看原始记录。' }
        const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
        if (!item.name || !item.group) return { value: '请填写记录名称和分组。' }
        const error = validateFields(fields, item.values)
        if (error) return { value: error }
        const items = item.id
          ? state.items.map(existing => existing.id === item.id ? item : existing)
          : [...state.items, { ...item, id: crypto.randomUUID() }]
        return { next: { ...state, items }, value: '' }
      }).catch(error => String(error.message ?? error))
    },
    remove(id: string) {
      return mutate<string>(state => {
        if (state.role !== 'operator') return { value: '当前身份仅可查看原始记录。' }
        return { next: { ...state, items: state.items.filter(item => item.id !== id) }, value: '' }
      }).catch(error => String(error.message ?? error))
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      return mutate<string>(state => {
        if (state.role === 'reader') return { value: '访客仅可查看已有结论。' }
        const items = state.items.filter(item => selected.includes(item.id))
        if (!items.length) return { value: '请至少选择一条记录。' }
        const error = validateFields(controls, parameters)
        if (error) return { value: error }
        try {
          const run: Snapshot = {
            id: crypto.randomUUID(),
            at: new Date().toISOString(),
            scenario,
            parameters: { ...parameters },
            inputs: items.map(item => item.name + ' · ' + item.id),
            result: evaluate(items, parameters),
          }
          return { next: { ...state, runs: [run, ...state.runs] }, value: '' }
        } catch {
          return { value: '演算未完成，请检查当前输入和参数。' }
        }
      }).catch(error => String(error.message ?? error))
    },
    sign(runId: string, className: string): Promise<SignOutcome> {
      return mutate<SignOutcome>(state => {
        if (state.role !== 'reviewer') return { value: { status: 'error', message: '请切换到复核员后签发。' } }
        const name = className.trim()
        if (!name) return { value: { status: 'error', message: '请填写班名。' } }
        const run = state.runs.find(row => row.id === runId)
        if (!run) return { value: { status: 'error', message: '这份演算记录已经不存在。' } }
        const specKeys = specKeysOf(run)
        if (!specKeys.length) return { value: { status: 'error', message: '这次演算没有可签发的挂签规格。' } }

        // 同班同一条挂签规格只认一张：已定下的单直接交回，签发方不得改换孔板或重复签发。
        const existing = findDecision(state, name, specKeys, specNameOf(run))
        if (existing) return { value: { status: 'decided', handoff: existing } }

        const measure = specsOf(run).find(spec => spec.valid) ?? specsOf(run)[0]
        if (!measure) return { value: { status: 'error', message: '这次演算没有可签发的挂签规格。' } }
        const handoff: Handoff = {
          runId: run.id,
          at: new Date().toISOString(),
          note: name,
          className: name,
          specKey: specKeyOf(run),
          specName: specNameOf(run),
          width: measure.width,
          height: measure.height,
          radius: measure.radius,
          holes: measure.holes,
          spacing: measure.spacing,
        }
        return {
          next: { ...state, handoffs: [...state.handoffs, handoff] },
          value: { status: 'signed', handoff },
        }
      }).catch(error => ({ status: 'error', message: String(error.message ?? error) }) as SignOutcome)
    },
  }
}

export const workspace = createWorkspace()
