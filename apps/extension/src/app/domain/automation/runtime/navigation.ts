import type { ChatRoute } from '../../../../core/integrations/chatgpt/type';
import type { NavigationOptions, NavigationService } from './navigation.type';
import type { CreationEvidence } from './type';

// Own the in-flight route transfer. The controller owns the active run and turn state.
export function createNavigationService({
  getState,
  getTime,
  getArea,
  getAttempt,
  isCurrent,
  all,
  selectors,
  cancelEffectCheck,
  prepareMove,
  bindPath,
  keyFor,
  send,
  releaseLease,
  setPhase,
  schedule,
  stop,
  add,
  refresh,
}: NavigationOptions): NavigationService {
  let moving = false;

  async function moveRoute(next: ChatRoute) {
    cancelEffectCheck();
    const { token: own, route: old, manual, creation } = getState();
    if (!old || !own) {
      stop('Не удалось подтвердить текущий чат перед сменой адреса.', 'navigation');
      return;
    }
    const now = getTime();
    const first =
      !old.id &&
      next.id &&
      manual?.path === old.path &&
      manual.key === null &&
      now < manual.expires;
    const sameProject = old.path.split('/c/')[0] === next.path.split('/c/')[0];
    const localId = old.id?.startsWith('local-chatgpt:') ? old.id : null;
    const area = getArea();
    const threads = all(area, selectors.thread),
      forms = all(area, selectors.form);
    const connected =
      localId &&
      threads.length === 1 &&
      threads[0].getAttribute('data-chatgpt-conversation-selection-target') === localId &&
      forms.length === 1 &&
      forms[0].closest(selectors.map)?.getAttribute('data-map-composer-conversation') === localId;
    const candidate =
      localId &&
      next.id &&
      !next.id.startsWith('local-chatgpt:') &&
      sameProject &&
      creation?.path === old.path &&
      now < creation.expires;
    if (candidate && !connected) {
      setPhase('Проверка нового чата', 'preparing');
      schedule(Math.min(now + 200, creation.expires));
      return;
    }
    const canonical = candidate && connected;
    if (!first && !canonical) {
      stop('Диалог изменился. Запустите расширение в новом чате вручную.', 'navigation');
      return;
    }
    moving = true;
    if (getAttempt()?.reservationStarted) {
      stop('Smart Task: адрес изменился во время защищённой отправки. Проверьте чат.');
      return;
    }
    // The first transition comes from manual submission evidence; subsequent ones
    // retain the same creation evidence, including the original thread set.
    const evidence = (first ? manual : creation) as CreationEvidence;
    const nextCreation = { ...evidence, path: next.path };
    prepareMove(next, nextCreation, first ? null : localId);
    setPhase('Проверка нового чата', 'preparing');
    let lease: Awaited<ReturnType<NavigationOptions['send']>>;
    try {
      lease = await send({
        type: 'LOCK_MOVE',
        key: keyFor(next),
        token: own,
      });
    } catch {
      lease = { ok: false };
    }
    if (!isCurrent(own)) {
      if (lease?.ok) releaseLease(own);
      return;
    }
    if (!lease?.ok) {
      stop(lease?.reason || 'Не удалось подтвердить новый чат.');
      return;
    }
    moving = false;
    bindPath(next.path);
    add('Адрес нового чата обновлён.', true);
    refresh();
  }

  return Object.freeze({
    moveRoute,
    isMoving: () => moving,
    reset: () => {
      moving = false;
    },
  });
}
