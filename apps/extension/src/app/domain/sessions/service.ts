import { activeMode, chatRoute } from './model';
import { summarizeManagerSession } from './summary';
import type {
  SessionReportCandidate,
  SessionSender,
  SessionService,
  SessionServiceOptions,
  SessionState,
} from './type';

// All calls run inside the manager's existing serial executor.
export function createSessionService({
  repository,
  preferences,
  persist,
  profiles,
  admission,
  tabTool,
  scheduler,
  isStopping,
}: SessionServiceOptions): SessionService {
  async function record(state: SessionState, id: string | number, status: unknown) {
    const next = summarizeManagerSession(status);
    const previous = state.sessions[id];
    if (
      previous?.instanceId &&
      next.instanceId === previous.instanceId &&
      next.reportSequence < previous.reportSequence
    )
      return false;
    if (
      previous &&
      JSON.stringify(previous) === JSON.stringify(next) &&
      !state.queue.some((item) => item.id === Number(id))
    )
      return false;
    if (previous && activeMode(previous.mode) && next.mode === 'stopped') {
      const { history } = await preferences();
      history.unshift({ ...next, route: previous.route, endedAt: next.endedAt ?? Date.now() });
      await persist({ chatHistory: history.slice(0, 50) });
    }
    await profiles.promoteTemporary(state, id, previous, next);
    state.sessions[id] = next;
    if (activeMode(next.mode)) state.queue = state.queue.filter((item) => item.id !== Number(id));
    return true;
  }

  async function report(message: SessionReportCandidate, sender: SessionSender) {
    if (isStopping()) return;
    const revision = await admission.capture();
    if (revision === null || (message.privacyRevision ?? (revision === 0 ? 0 : null)) !== revision)
      throw Error('Обработка данных остановлена.');
    const state = await repository.load();
    const snapshot = summarizeManagerSession(message.snapshot || {});
    if (sender.documentLifecycle && sender.documentLifecycle !== 'active') return;
    if (!chatRoute('https://chatgpt.com' + snapshot.route)) {
      const previous = state.sessions[sender.tab.id];
      if (snapshot.mode !== 'stopped' || !previous || previous.instanceId !== snapshot.instanceId)
        return;
      snapshot.route = previous.route;
    }
    // Report from an old document must not recreate a removed tab.
    try {
      const tab = await tabTool.get(sender.tab.id);
      const route = chatRoute(tab.url);
      if (
        route &&
        route !== (snapshot.route.replace(/\/+$/, '') || '/') &&
        snapshot.mode !== 'stopped'
      )
        return;
    } catch {
      return;
    }
    if (await record(state, sender.tab.id, snapshot)) await repository.save(state);
    await scheduler.arm(state);
  }

  return Object.freeze({ record, report });
}
