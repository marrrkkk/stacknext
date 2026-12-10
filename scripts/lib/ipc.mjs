/**
 * IPC shutdown helper for launcher scripts (historical fix c2968dd):
 * a callback consumes asynchronous IPC channel errors so the fallback
 * termination path runs instead of an unhandled 'error' event aborting
 * the caller. Returns false when the child has no live IPC channel.
 */
export function sendShutdown(child) {
  if (!child?.connected) return false
  child.send({ type: 'shutdown' }, () => {})
  return true
}
