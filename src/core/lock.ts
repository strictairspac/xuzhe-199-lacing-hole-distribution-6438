const lockName = 'xuzhe-199-lacing-hole-distribution:workspace'
const lockKey = lockName + ':lock'

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

/**
 * 同一站点的多个标签页共享 localStorage。签发与演算都需要“读最新状态 → 判定 → 写回”，
 * 必须串行化，否则两个页面各自写回整份状态会互相覆盖，出现两边都以为签发了、刷新只剩一张的情况。
 * 优先使用同源的 Web Locks；不支持时退回 localStorage 令牌锁。
 */
export function withLock<T>(task: () => T | Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request(lockName, () => task())
  }
  return fallbackLock(task)
}

async function fallbackLock<T>(task: () => T | Promise<T>): Promise<T> {
  const token = crypto.randomUUID()
  const deadline = Date.now() + 3000
  while (Date.now() < deadline) {
    let held: { token?: string; expires?: number } | null = null
    try {
      held = JSON.parse(localStorage.getItem(lockKey) ?? 'null')
    } catch {
      held = null
    }
    if (!held || !held.expires || held.expires < Date.now()) {
      try {
        localStorage.setItem(lockKey, JSON.stringify({ token, expires: Date.now() + 4000 }))
      } catch {
        return task()
      }
      // 留出一个事件循环，让并发写入者完成竞争；只有最终留存令牌的一方进入临界区。
      await sleep(8)
      try {
        const settled = JSON.parse(localStorage.getItem(lockKey) ?? 'null')
        if (settled?.token === token) {
          try {
            return await task()
          } finally {
            try {
              if (JSON.parse(localStorage.getItem(lockKey) ?? 'null')?.token === token) localStorage.removeItem(lockKey)
            } catch {
              localStorage.removeItem(lockKey)
            }
          }
        }
      } catch {
        // 令牌被其他页面改写，重新排队。
      }
    }
    await sleep(4)
  }
  return task()
}
