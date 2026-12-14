/**
 * Subagent tree compatibility helpers.
 *
 * DSH 0.2.2 exposes `listDescendants()` on the public runtime. Older hosts
 * exposed `listChildren()` directly. Red team concurrency checks need direct
 * children only, so the modern path filters depth-1 child rows.
 */

/**
 * Whether the runtime exposes a supported child-listing method.
 * @param subagents - Host `subagents` service.
 * @returns true when a modern or legacy listing method is available.
 */
export function canListSubagentChildren(subagents) {
  return Boolean(
    subagents
    && (
      typeof subagents.listDescendants === 'function'
      || typeof subagents.listChildren === 'function'
    ),
  )
}

/**
 * List direct child agents while preserving legacy-host compatibility.
 * @param subagents - Host `subagents` service.
 * @param rootSessionId - Root session whose direct children are requested.
 * @returns Direct child rows in host order.
 */
export async function listDirectSubagentChildren(subagents, rootSessionId) {
  if (subagents && typeof subagents.listDescendants === 'function') {
    const rows = await subagents.listDescendants(rootSessionId)
    return (Array.isArray(rows) ? rows : []).filter((row) => (
      row
      && row.kind === 'child'
      && (row.depth === undefined || Number(row.depth) === 1)
    ))
  }
  if (subagents && typeof subagents.listChildren === 'function') {
    const rows = await subagents.listChildren(rootSessionId)
    return Array.isArray(rows) ? rows : []
  }
  throw new Error('subagent child listing unavailable')
}

/**
 * Extract the direct parent Session id from the current `subagent/end` payload.
 * @param info - Event payload supplied by DSH.
 * @returns Parent Session id, or undefined when the host omitted it.
 */
export function parentSessionIdFromSubagentEnd(info) {
  const id = info && info.parentSessionId
  return id === undefined || id === null || id === '' ? undefined : String(id)
}
