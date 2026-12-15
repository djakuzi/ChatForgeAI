// Explicit refresh callers must observe a read started after their request,
// not just the completion of a potentially stale in-flight LIST.
export function createDashboardRefresh(load: () => Promise<void>) {
  let active: Promise<void> | undefined;
  let queued: Promise<void> | undefined;

  function refresh(): Promise<void> {
    if (active) {
      queued ??= active.then(followUp, followUp);
      return queued;
    }
    active = Promise.resolve()
      .then(load)
      .finally(() => {
        active = undefined;
      });
    return active;
  }

  function followUp(): Promise<void> {
    queued = undefined;
    return refresh();
  }

  return refresh;
}
