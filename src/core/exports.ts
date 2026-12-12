import type { Handoff, Snapshot } from './types'
import { meta } from './workspace'
import { handoffSpec } from './handoffs'
import type { State } from './types'

export function exportHandoff(run: Snapshot, handoff: Handoff | undefined, state: State) {
  const cert = handoff ? handoffSpec(state, handoff) : undefined
  const text = JSON.stringify({
    workspace: meta.title,
    run,
    handoff: handoff ?? null,
    stamp: cert ? {
      className: cert.className,
      specName: cert.specName,
      width: cert.width,
      height: cert.height,
      radius: cert.radius,
      holes: cert.holes,
      spacing: cert.spacing,
      runId: handoff?.runId,
      signedAt: handoff?.at,
      layout: cert.layout ?? null,
    } : null,
  }, null, 2)
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
  const anchor = Object.assign(document.createElement('a'), {
    href: url,
    download: meta.slug + '-' + run.id.slice(0, 8) + '.json',
  })
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
