import type { ChatContext } from '../../../../core/integrations/chatgpt/type';
import type {
  DurableChatContext,
  JournalRequestArgs,
  SmartJournal,
  SmartJournalOptions,
} from './smart-journal.type';

// Own the journal transport and local checkpoint bookkeeping, not run transitions.
export function createSmartJournalService({
  send,
  keyFor,
  getToken,
  getRoute,
}: SmartJournalOptions): SmartJournal {
  let checkpointId: string | null = null;
  let checkpointClearing: Promise<boolean> | null = null;

  function durableRoute(ctx: ChatContext): ctx is DurableChatContext {
    return Boolean(
      ctx.route.id &&
      !ctx.route.id.startsWith('local-chatgpt:') &&
      ctx.id === ctx.route.id &&
      ctx.thread &&
      ctx.key,
    );
  }

  async function request(...[type, own, ctx, id, extra]: JournalRequestArgs) {
    try {
      return await send({
        type,
        token: own,
        key: keyFor(ctx.route),
        ...(id ? { attemptId: id, turnKey: ctx.key } : {}),
        ...extra,
      });
    } catch {
      return { ok: false, reason: 'Smart Task: журнал отправки недоступен.' };
    }
  }

  function clear() {
    if (checkpointClearing) return checkpointClearing;
    const own = getToken();
    const route = getRoute();
    if (!checkpointId || !own || !route?.id) return Promise.resolve(true);
    const id = checkpointId;
    checkpointClearing = request('SMART_CHECKPOINT_CLEAR', own, { route }, null, {
      expectedAttemptId: id,
    }).then((result) => {
      if (getToken() === own) {
        checkpointClearing = null;
        if (result?.ok && checkpointId === id) checkpointId = null;
      }
      return Boolean(result?.ok);
    });
    return checkpointClearing;
  }

  function reset() {
    checkpointId = checkpointClearing = null;
  }

  return Object.freeze<SmartJournal>({
    durableRoute,
    request,
    clear,
    reset,
    checkpointId: () => checkpointId,
    clearing: () => checkpointClearing,
    setCheckpoint: (id) => {
      checkpointId = id;
    },
  });
}
