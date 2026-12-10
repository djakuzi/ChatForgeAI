'use strict';

// UI-only driver. Each RPC advances one durable unit; never replay a failed request automatically.
function createOrchestratorMigrationRunner({
  privacyPage,
  revision,
  advance,
  report,
  yieldTurn = () => new Promise((resolve) => setTimeout(resolve, 25)),
}) {
  let stopped = false;
  let pending;
  async function active() {
    return (
      !stopped &&
      (await privacyPage.check()) &&
      !stopped &&
      privacyPage.revision() === revision
    );
  }
  async function drive() {
    if (!Number.isSafeInteger(revision) || revision <= 0)
      throw Error('Некорректная ревизия согласия.');
    while (await active()) {
      let status;
      try {
        status = await advance();
      } catch {
        if (!(await active())) return false;
        throw Error('Не удалось продолжить перенос. Повторите попытку.');
      }
      if (!(await active())) return false;
      if (
        !['copying', 'verifying', 'cleaning', 'ready'].includes(status?.phase) ||
        status.ready !== (status.phase === 'ready')
      )
        throw Error('Получен некорректный статус переноса.');
      report(status.phase);
      if (stopped) return false;
      if (status.ready) return true;
      await yieldTurn();
    }
    return false;
  }
  return Object.freeze({
    run() {
      if (!pending)
        pending = drive().finally(() => {
          pending = undefined;
        });
      return pending;
    },
    stop() {
      stopped = true;
    },
  });
}
