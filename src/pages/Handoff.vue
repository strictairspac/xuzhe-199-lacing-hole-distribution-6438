<script setup lang="ts">
import { computed, ref } from 'vue'
import { exportHandoff } from '../core/exports'
import { decisionsOf, findDecision, handoffSpec, lastClassName, runSummary, specKeysOf, specNameOf } from '../core/handoffs'
import { meta, numberLabel, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const selected = ref('')
const className = ref(lastClassName(app.state))
const error = ref('')
const notice = ref('')
const busy = ref(false)
const run = computed(() => app.state.runs.find(row => row.id === selected.value) ?? app.state.runs[0])

const signed = computed(() => run.value ? app.state.handoffs.find(item => item.runId === run.value?.id) : undefined)
const name = computed(() => className.value.trim())
const specKeys = computed(() => run.value ? specKeysOf(run.value) : [])
/** 本班同一条挂签规格已定下的那一张。它可能来自另一页的签发，页面必须显示同一结果。 */
const decision = computed(() => name.value ? findDecision(app.state, name.value, specKeys.value, run.value ? specNameOf(run.value) : '') : undefined)
const settledRun = computed(() => decision.value ? app.state.runs.find(row => row.id === decision.value?.runId) : undefined)
/** 定版后两页都改看已定下的那次演算，避免落选一页还停在另一版上。 */
const activeRun = computed(() => settledRun.value ?? run.value)
const stamp = computed(() => decision.value ? handoffSpec(app.state, decision.value) : undefined)
const otherDecisions = computed(() => decisionsOf(app.state))

function choose(id: string) {
  selected.value = id
  error.value = ''
  notice.value = ''
}

async function submit() {
  if (!run.value || busy.value) return
  busy.value = true
  error.value = ''
  notice.value = ''
  const signingRun = run.value
  const outcome = await workspace.sign(signingRun.id, name.value)
  busy.value = false
  if (outcome.status === 'error') {
    error.value = outcome.message
    return
  }
  if (outcome.status === 'signed') {
    notice.value = '本班已定下这一版，两位复核员看到的是同一张打样单。'
    return
  }
  const decided = handoffSpec(app.state, outcome.handoff)
  notice.value = outcome.handoff.runId === signingRun.id
    ? '本班此前已签发这一版，沿用原单，不重复签发。'
    : `本班已定下外宽 ${numberLabel(decided.width ?? 0)} 毫米、${decided.holes ?? 0} 孔的版本，本次不再另签。`
  selected.value = outcome.handoff.runId
}

function download() {
  const target = decision.value
  if (!target) {
    error.value = '本班还没有定下打样单。'
    return
  }
  let targetRun = app.state.runs.find(row => row.id === target.runId)
  if (!targetRun) {
    // 演算列表被清理后，用打样单定格的数据补一份最小快照，保证原单仍能导出。
    const cert = handoffSpec(app.state, target)
    targetRun = {
      id: target.runId,
      at: target.at,
      scenario: cert.scenario ?? '已签发打样单',
      parameters: {},
      inputs: [],
      result: {
        headline: cert.className + ' · ' + cert.specName,
        summary: '该打样单的原始演算已不在历史中，以下为签发时定格的外廓与孔数。',
        metrics: [], findings: [], plot: { title: '打样单孔位图', unit: 'mm', marks: [], variant: 'matrix', layout: cert.layout },
      },
    }
  }
  exportHandoff(targetRun, target, app.state)
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="填写班名并在两版之间选定一版；同班同一条挂签规格只留一张打样单，两位复核员看到同一结果。" />
    <div v-if="run" class="work-grid">
      <div class="result-stack">
        <section class="panel"><h2>演算历史</h2><div class="run-list">
          <button v-for="row in app.state.runs" :key="row.id" class="run-choice" :aria-pressed="run.id === row.id" @click="choose(row.id)">
            <strong>{{ row.scenario }}</strong>
            <small>{{ rowTime(row.at) }} · {{ row.inputs.length }} 条输入<template v-if="runSummary(row)"> · {{ runSummary(row) }}</template></small>
          </button>
        </div></section>
        <section class="panel">
          <div class="actions"><h2>交接凭证</h2>
            <StatusPill :tone="decision ? 'good' : 'neutral'">{{ decision ? '本班已定' : '待签发' }}</StatusPill>
          </div>
          <label class="field"><span>交接说明（班名）</span><input v-model="className" :disabled="app.state.role !== 'reviewer' || busy"
            placeholder="例如：周六甲班" autocomplete="off" data-testid="handoff-class" /></label>
          <p v-if="signed && !name" class="hint">这版已签发（{{ signed.note }}）。填写班名即可查看本班定下的打样单。</p>
          <p v-else-if="!name && app.state.role === 'reviewer'" class="hint">交接说明只填班名；同班同一条挂签规格只认一张打样单。</p>
          <template v-if="decision && stamp">
            <p class="signed-note" data-testid="handoff-decision">
              <strong>{{ stamp.className }} · {{ stamp.specName }}</strong><br />
              外宽 <b data-testid="decision-width">{{ numberLabel(stamp.width ?? 0) }}</b> mm · 外高 {{ numberLabel(stamp.height ?? 0) }} mm ·
              <b data-testid="decision-holes">{{ stamp.holes ?? 0 }}</b> 孔 · 针距 {{ numberLabel(stamp.spacing ?? 0) }} mm<br />
              <small>{{ rowTime(decision.at) }} · 首次签发即定版</small>
            </p>
            <p v-if="settledRun && settledRun.id !== run.id" class="hint">另一版仍是待签演算，本班不据此重裁孔板。</p>
          </template>
          <div class="actions action-row">
            <AppButton v-if="!decision" primary :disabled="app.state.role !== 'reviewer' || busy || !name" @click="submit">{{ meta.handoff }}</AppButton>
            <AppButton :disabled="!decision || app.state.role === 'reader'" data-testid="export-handoff" @click="download">导出凭证</AppButton>
          </div>
          <p v-if="notice" class="feedback" role="status" data-testid="handoff-notice">{{ notice }}</p>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
          <p v-if="!decision && app.state.role !== 'reviewer'">请切换到复核员签发。</p>
        </section>
        <section v-if="otherDecisions.length" class="panel"><h2>已定打样单</h2>
          <ul class="decision-list"><li v-for="item in otherDecisions" :key="item.runId">
            <span>{{ handoffSpec(app.state, item).className }} · 外宽 {{ numberLabel(handoffSpec(app.state, item).width ?? 0) }} mm · {{ handoffSpec(app.state, item).holes ?? 0 }} 孔</span>
            <small>{{ rowTime(item.at) }}</small>
          </li></ul>
        </section>
      </div>
      <ResultPanel :result="activeRun.result" />
    </div>
    <section v-else class="empty">暂无结果。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>
  </main>
</template>
