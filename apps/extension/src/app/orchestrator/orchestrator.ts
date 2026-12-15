import { ToolClipboard } from '../../core/platform/tool/clipboard';
import { ToolPermissions } from '../../core/platform/tool/permissions';
import { injectChatContent } from '../domain/chat/runtime/content-script';
import {
  orchestratorFindTab,
  orchestratorNeedsPreflight,
  orchestratorNode,
  orchestratorPrompt,
  orchestratorReport,
  orchestratorRotationCandidates,
} from '../domain/orchestrator/model';
import { orchestratorTerminal } from '../domain/orchestrator/repository/business-api';
import { openOrchestratorStore } from '../domain/orchestrator/repository/orchestrator';
import { createPrivacyPage, requestGlobalSettings } from '../privacy/page-gate';
import {
  applyTheme,
  clearUiNoticeHistory,
  resetUiFieldErrors,
  showUiNotice,
  uiFieldError,
} from '../theme';
import {
  createOrchestratorMigrationRunner,
  orchestratorMigrationFailure,
} from './migration-runner';
import { orchestratorArtifact, orchestratorArtifactList } from './artifact-presenter';
import { button, element, selectOption } from './orchestrator-dom';
import { mountProjectEditor } from './project-editor-controller';
import { orchestratorTaskDetail } from './task-detail-presenter';
import { orchestratorTaskList } from './task-list-presenter';
import type { RuntimePort } from '../../core/platform/tool/messaging/type';
import type { PermissionsPlatform } from '../../core/platform/tool/permissions/type';
import type { ChatScriptingPlatform } from '../domain/chat/runtime/type';
import type {
  AccessOperation,
  MigrationStatus,
  OrchestratorDataReply,
} from '../domain/orchestrator/api/orchestrator-access.type';
import type {
  OrchestratorTab,
  RecoveryAction,
  StoredOrchestratorTask,
} from '../domain/orchestrator/model.type';
import type {
  OrchestratorRepository,
  StoredOrchestratorProject,
  TaskSummary,
} from '../domain/orchestrator/repository/orchestrator.type';

type WorkerStore = OrchestratorRepository & { migrationAdvance: () => Promise<MigrationStatus> };
type NativeTab = OrchestratorTab & { windowId?: number; status?: string };
type AutoReply = { ok?: boolean; response?: string; reason?: string };
type AutoPort = {
  disconnect: () => void;
  postMessage: (message: { expectedRoute: string; prompt: string }) => void;
  onDisconnect: { addListener: (listener: () => void) => void };
  onMessage: { addListener: (listener: (message: AutoReply | null) => void) => void };
};

declare const chrome: PermissionsPlatform &
  ChatScriptingPlatform & {
    runtime: RuntimePort;
    tabs: {
      query: (query: { url: string }) => Promise<NativeTab[]>;
      create: (options: { url: string }) => Promise<NativeTab>;
      get: (id: number) => Promise<NativeTab>;
      update: (id: number, options: { active: boolean }) => Promise<unknown>;
      sendMessage: (
        id: number,
        message: Record<string, unknown>,
        options?: { frameId: number },
      ) => Promise<AutoReply | null>;
      connect: (id: number, options: { name: string; frameId: number }) => AutoPort;
    };
    windows: { update: (id: number, options: { focused: boolean }) => Promise<unknown> };
    storage: {
      local: { get: (key: string) => Promise<Record<string, unknown>> };
      onChanged: {
        addListener: (listener: (changes: Record<string, unknown>, area: string) => void) => void;
      };
    };
  };

type OrchestratorControls = Record<
  | '#replacement-chat'
  | '#rotation-membership'
  | '#recovery-confirm',
  HTMLInputElement
> &
  Record<
    | '#task-prompt'
    | '#artifact-output'
    | '#prepared-prompt'
    | '#handoff-result'
    | '#release-evidence'
    | '#recovery-reason',
    HTMLTextAreaElement
  > &
  Record<'#project-select' | '#artifact-select' | '#recovery-action', HTMLSelectElement> &
  Record<
    | '#auto-run'
    | '#copy-artifact'
    | '#delete-project'
    | '#edit-project'
    | '#new-project'
    | '#next-page'
    | '#prev-page'
    | '#refresh'
    | '#start-next',
    HTMLButtonElement
  >;

(() => {
  const $ = <K extends string>(selector: K) =>
    document.querySelector<HTMLElement>(selector) as K extends keyof OrchestratorControls
      ? OrchestratorControls[K]
      : HTMLElement;
  let store: OrchestratorRepository | undefined;
  let migrationRunner: ReturnType<typeof createOrchestratorMigrationRunner> | undefined;
  let migrationStore: WorkerStore | undefined;
  let projects: StoredOrchestratorProject[] = [];
  let summaries: TaskSummary[] = [];
  let selectedProjectId = '';
  let selectedTask: StoredOrchestratorTask | null | undefined;
  let page = 0;
  let busy = false;
  let autoRunning = false;
  let autoStop = false;
  let privacyHalted = false;
  let autoPort: AutoPort | null = null;
  let abortAutoResponse: (() => void) | null = null;
  const autoLock = 'auto-continue-orchestrator-run';
  const editor = mountProjectEditor($('#project-editor'), {
    listTabs: () => chrome.tabs.query({ url: 'https://chatgpt.com/*' }),
  });
  const privacyPage = createPrivacyPage(() => {
    privacyHalted = true;
    autoStop = true;
    abortAutoResponse?.();
    migrationRunner?.stop();
    migrationStore?.close();
    store?.close();
    projects = [];
    summaries = [];
    editor.halt();
    selectedTask = undefined;
    selectedProjectId = '';
    clearUiNoticeHistory();
    $('main').replaceChildren();
  });

  function notice(
    text = '',
    tone: Parameters<typeof showUiNotice>[2] = 'info',
    contextOverride?: string,
  ) {
    if (privacyHalted) return;
    const context = !$('#project-editor').hidden
      ? $('#editor-title').textContent
      : selectedTask
        ? orchestratorNode(selectedTask).name + ' · Шаг ' + selectedTask!.step
        : 'AI Orchestrator';
    showUiNotice($('#notice'), text, tone, (contextOverride || context) as string);
  }

  function project() {
    return projects.find((item) => item.id === selectedProjectId);
  }

  async function run(action: () => unknown | Promise<unknown>) {
    if (!store || busy || privacyHalted) return;
    busy = true;
    $('main').setAttribute('aria-busy', 'true');
    notice();
    try {
      if (!(await privacyPage.check())) return;
      await action();
    } catch (error) {
      notice('Ошибка: ' + (error as Error).message, 'error');
    } finally {
      busy = false;
      $('main').setAttribute('aria-busy', 'false');
    }
  }

  function renderTaskList() {
    const current = project();
    $('#project-view').hidden = !current;
    $('.project-selection').hidden = !current;
    $('#project-empty').hidden = Boolean(current);
    $('#project-locked-hint').hidden = true;
    $('#edit-project').disabled = !current;
    $('#delete-project').disabled = !current;
    if (!current) return;
    const view = orchestratorTaskList(current, summaries, page, selectedTask?.id);
    $('#edit-project').disabled = view.locked;
    $('#delete-project').disabled = view.locked;
    $('#project-locked-hint').hidden = !view.locked;
    $('#project-title').textContent = view.title;
    $('#queue-summary').textContent = view.summary;
    $('#start-next').textContent = view.startLabel;
    $('#start-next').disabled = view.startDisabled;
    page = view.page;
    $('#page-number').textContent = view.pageLabel;
    $('#prev-page').disabled = view.previousDisabled;
    $('#next-page').disabled = view.nextDisabled;
    const list = $('#task-list');
    list.replaceChildren();
    if (!view.rows.length) list.append(element('p', 'Задач пока нет.', 'manager-empty'));
    for (const task of view.rows) {
      const item = button('', () => run(() => selectTask(task.id)));
      item.classList.add('orchestrator-task');
      item.setAttribute('aria-pressed', String(task.selected));
      item.append(element('strong', task.title), element('span', task.status));
      list.append(item);
    }
  }

  function renderArtifact() {
    const view = orchestratorArtifact(selectedTask?.artifacts, $('#artifact-select').value);
    $('#artifact-output').value = view.output;
    $('#copy-artifact').disabled = view.copyDisabled;
  }

  function renderTask(previous?: StoredOrchestratorTask | null) {
    const task = selectedTask;
    $('#task-detail').hidden = !task;
    if (!task) {
      resetUiFieldErrors($('#task-detail'));
      return;
    }
    const view = orchestratorTaskDetail(task, previous, autoRunning);
    $('#task-detail').dataset.state = view.state;
    $('#task-heading').textContent = view.heading;
    $('#task-state').textContent = view.status;
    $('#task-reason').textContent = view.reason;
    $('#original-task').textContent = view.prompt;
    $('#task-metrics').textContent = view.metrics;
    $('#task-revision').textContent = view.revision;
    $('#task-release-plan').hidden = view.releasePlanHidden;
    $('#task-release-plan').textContent = view.releasePlan;
    const workflow = $('#task-workflow');
    workflow.replaceChildren();
    for (const agent of view.workflow) {
      const item = element('span', agent.name);
      if (agent.active) item.dataset.active = 'true';
      workflow.append(item);
    }
    $('#preflight-panel').hidden = view.preflightHidden;
    $('#auto-panel').hidden = view.autoHidden;
    $('#auto-run').disabled = view.autoRunDisabled;
    $('#auto-stop').hidden = view.autoStopHidden;
    $('#auto-recover').hidden = view.autoRecoverHidden;
    $('#auto-hint').textContent = view.autoHint;
    $('#handoff-form').hidden = view.handoffHidden;
    $('#rotation-form').hidden = view.rotationHidden;
    $('#verification-form').hidden = view.verificationHidden;
    $('#verification-attempts').hidden = view.attemptsHidden;
    $('#verification-attempts').textContent = view.attempts;
    $('#verification-last-error').textContent = view.lastError;
    const recovery = $('#recovery-action');
    recovery.replaceChildren();
    for (const option of view.recovery) recovery.append(selectOption(option.value, option.label));
    $('#recovery-panel').hidden = !view.recovery.length;
    $('#release-evidence-field').hidden = view.releaseEvidenceHidden;
    $('#release-evidence').required = view.releaseEvidenceRequired;
    $('#verify-release').textContent = view.verifyLabel;
    $('#prepared-prompt').value = view.preparedPrompt;
    if (view.changed) {
      resetUiFieldErrors($('#task-detail'));
      $('#handoff-result').value = '';
      $('#replacement-chat').value = '';
      $('#rotation-chats').replaceChildren();
      $('#rotation-hint').textContent = '';
      $('#rotation-membership').checked = false;
      $('#release-evidence').value = '';
      $('#recovery-reason').value = '';
      $('#recovery-confirm').checked = false;
    }
    $('#cancel-task').hidden = view.cancelHidden;
    $('#delete-task').hidden = view.deleteHidden;
    $('#verification-report').hidden = view.reportHidden;
    $('#verification-report').textContent = view.report;
    const select = $('#artifact-select');
    const artifacts = orchestratorArtifactList(task.artifacts, select.value, view.changed);
    $('#artifacts').hidden = artifacts.hidden;
    select.replaceChildren();
    for (const option of artifacts.options) select.append(selectOption(option.value, option.label));
    select.value = artifacts.value;
    renderArtifact();
  }

  async function selectTask(id?: string) {
    if (!(await privacyPage.check())) return;
    const previous = selectedTask;
    const task = id ? await store!.task(id) : null;
    if (!privacyPage.active()) return;
    selectedTask = task;
    renderTaskList();
    renderTask(previous);
  }

  async function refresh() {
    if (!(await privacyPage.check())) return;
    const loadedProjects = await store!.projects();
    if (!privacyPage.active()) return;
    projects = loadedProjects;
    if (!project()) selectedProjectId = projects[0]?.id || '';
    const select = $('#project-select');
    select.replaceChildren();
    if (!projects.length) select.append(selectOption('', 'Нет проектов'));
    for (const item of projects) select.append(selectOption(item.id, item.name));
    select.value = selectedProjectId;
    select.disabled = !projects.length;
    if (!(await privacyPage.check())) return;
    const loadedSummaries = selectedProjectId ? await store!.tasks(selectedProjectId) : [];
    if (!privacyPage.active()) return;
    summaries = loadedSummaries;
    const current =
      summaries.find((item) => item.id === selectedTask?.id) ||
      summaries.find((item) => item.state !== 'queued' && !orchestratorTerminal(item.state)) ||
      summaries.find((item) => item.state === 'queued') ||
      summaries.at(-1);
    await selectTask(current?.id);
  }

  $('#dashboard').addEventListener('click', () => (location.href = 'dashboard.html'));
  const projectOverflow = document.querySelector<HTMLDetailsElement>('.project-overflow')!;
  projectOverflow.addEventListener('click', (event) => {
    if ((event.target as HTMLElement).closest('#delete-project')) projectOverflow.open = false;
  });
  document.addEventListener('click', (event) => {
    if (!projectOverflow.contains(event.target as Node)) projectOverflow.open = false;
  });
  projectOverflow.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && projectOverflow.open) {
      projectOverflow.open = false;
      projectOverflow.querySelector<HTMLElement>('summary')!.focus();
    }
  });
  $('#refresh').addEventListener('click', () => run(refresh));
  $('#new-project').addEventListener('click', () => run(() => editor.open()));
  $('#edit-project').addEventListener('click', () => run(() => editor.open(project())));
  $('#cancel-editor').addEventListener('click', () => {
    editor.cancel();
    notice();
  });
  $('#project-select').addEventListener('change', () =>
    run(async () => {
      selectedProjectId = $('#project-select').value;
      selectedTask = null;
      page = 0;
      $('#project-editor').hidden = true;
      await refresh();
    }),
  );
  // Report the first invalid control of each form, including the exclusive role accordion.
  const revealingInvalid = new WeakSet<HTMLFormElement>();
  $('main').addEventListener(
    'invalid',
    (event) => {
      const form = (event.target as HTMLInputElement).form;
      if (!form || form.noValidate) return;
      if (revealingInvalid.has(form)) {
        // Cancel only native error reporting, not the failed constraint or submit guard.
        event.preventDefault();
        return;
      }
      revealingInvalid.add(form);
      setTimeout(() => revealingInvalid.delete(form), 0);
      const details = (event.target as HTMLElement).closest('details');
      if (details) details.open = true;
      const context = form.id === 'task-form' ? 'Новая задача' : undefined;
      notice(uiFieldError(event.target as HTMLInputElement).summary, 'error', context);
    },
    true,
  );
  $('#project-form').addEventListener('submit', (event) => {
    event.preventDefault();
    run(async () => {
      const draft = editor.read();
      await store!.saveProject(draft.payload, draft.version);
      if (privacyHalted) return;
      selectedProjectId = draft.id;
      selectedTask = null;
      page = 0;
      editor.hide();
      await refresh();
    });
  });
  $('#delete-project').addEventListener('click', () =>
    run(async () => {
      if (!confirm('Удалить проект и все его локальные артефакты?')) return;
      await store!.removeProject(selectedProjectId, project()!.version ?? 0);
      selectedProjectId = '';
      selectedTask = null;
      await refresh();
    }),
  );
  $('#task-form').addEventListener('submit', (event) => {
    event.preventDefault();
    run(async () => {
      const id = await store!.enqueue(
        selectedProjectId,
        crypto.randomUUID(),
        $('#task-prompt').value,
      );
      $('#task-prompt').value = '';
      page = 0;
      await refresh();
      await selectTask(id);
    });
  });
  $('#start-next').addEventListener('click', () =>
    run(async () => {
      const resume = project()!.queuePaused === true;
      if (resume && !confirm('Предыдущие внешние действия проверены? Возобновить очередь проекта?'))
        return;
      const task = await store!.startNext(selectedProjectId, resume);
      await refresh();
      if (task) await selectTask(task.id);
    }),
  );
  $('#prev-page').addEventListener('click', () => {
    page--;
    renderTaskList();
  });
  $('#next-page').addEventListener('click', () => {
    page++;
    renderTaskList();
  });
  async function currentRunningTask() {
    if (!(await privacyPage.check())) throw Error('Обработка данных недоступна.');
    const current = await store!.task(selectedTask!.id);
    if (!(await privacyPage.check())) throw Error('Обработка данных недоступна.');
    if (current.step !== selectedTask!.step || current.state !== 'running') {
      await refresh();
      throw Error('Состояние задачи изменилось. Проверьте текущий этап.');
    }
    if (current.autoTurn?.active) throw Error('Сначала остановите автоматическую передачу.');
    if (orchestratorNeedsPreflight(current)) {
      await refresh();
      throw Error('Сначала проверьте CI одобренной ревизии.');
    }
    return current;
  }

  function ensureAutoRunning() {
    if (autoStop || privacyHalted) throw Error('Автоматическая передача остановлена.');
  }

  async function autoChatTab(task: StoredOrchestratorTask) {
    if (!(await privacyPage.check())) throw Error('Обработка данных недоступна.');
    ensureAutoRunning();
    let tab = orchestratorFindTab(task, await chrome.tabs.query({ url: 'https://chatgpt.com/*' }));
    if (!tab) tab = await chrome.tabs.create({ url: orchestratorNode(task).chatUrl });
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      ensureAutoRunning();
      const current = await chrome.tabs.get(tab.id!);
      if (current.status === 'complete' && orchestratorFindTab(task, [current])) {
        await chrome.tabs.update(tab.id!, { active: true });
        await chrome.windows.update(tab.windowId!, { focused: true });
        try {
          await chrome.tabs.sendMessage(tab.id!, { type: 'SESSION_STATUS' });
        } catch (error) {
          if (!/Receiving end does not exist/i.test((error as Error).message)) throw error;
          await injectChatContent(chrome, tab.id!);
        }
        return tab.id!;
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    throw Error('Назначенный чат не загрузился.');
  }

  function autoResponse(tabId: number, task: StoredOrchestratorTask): Promise<string> {
    ensureAutoRunning();
    return new Promise<string>((resolve, reject) => {
      const port = chrome.tabs.connect(tabId, { name: 'orchestrator-turn', frameId: 0 });
      autoPort = port;
      let finished = false;
      function finish(error: unknown, response?: string) {
        if (finished) return;
        finished = true;
        if (autoPort === port) {
          autoPort = null;
          abortAutoResponse = null;
        }
        try {
          port.disconnect();
        } catch {}
        if (error) reject(error);
        else resolve(response!);
      }
      abortAutoResponse = () =>
        finish(Error('Передача остановлена. Проверьте уже отправленный запрос в чате.'));
      port.onDisconnect.addListener(() =>
        finish(Error('Связь с чатом прервана. Проверьте отправку вручную.')),
      );
      port.onMessage.addListener((message) =>
        message?.ok
          ? finish(null, message.response)
          : finish(Error(message?.reason || 'Не удалось получить ответ.')),
      );
      try {
        port.postMessage({
          expectedRoute: new URL(orchestratorNode(task).chatUrl).pathname,
          prompt: orchestratorPrompt(task),
        });
      } catch (error) {
        finish(error);
      }
    });
  }

  async function executeAutoTask(id: string) {
    let raw = '';
    if (privacyHalted) throw Error('Обработка данных остановлена.');
    autoRunning = true;
    autoStop = false;
    renderTask(selectedTask);
    try {
      while (!autoStop && !privacyHalted) {
        if (!(await privacyPage.check())) break;
        const task = await store!.task(id);
        if (task.state !== 'running') break;
        if (orchestratorNeedsPreflight(task)) await store!.checkPreflight(id, task.step);
        const current = await store!.task(id);
        const tabId = await autoChatTab(current);
        ensureAutoRunning();
        if (!(await privacyPage.check())) break;
        const token = crypto.randomUUID();
        const claimed = await store!.claimAutoTurn(id, current.step, token);
        raw = '';
        try {
          ensureAutoRunning();
          notice(orchestratorNode(claimed).name + ': ожидание ответа, шаг ' + claimed.step);
          raw = await autoResponse(tabId, claimed);
          if (!(await privacyPage.check())) break;
          ensureAutoRunning();
          const next = await store!.accept(id, raw, token);
          raw = '';
          if (!autoStop && next.state === 'awaiting_verification' && next.config.githubRepo)
            await store!.verifyGitHub(id, next.step);
        } finally {
          if (!privacyHalted) await store!.finishAutoTurn(id, token);
        }
        await refresh();
      }
      if (!autoStop) notice('Автоматическая цепочка завершила доступные шаги.');
    } finally {
      autoRunning = false;
      (autoPort as AutoPort | null)?.disconnect();
      autoPort = null;
      await refresh();
      if (!privacyHalted && raw && selectedTask?.id === id && selectedTask!.state === 'running')
        $('#handoff-result').value = raw;
    }
  }

  $('#auto-run').addEventListener('click', () =>
    run(async () => {
      if (
        !confirm(
          'Запустить автоматическую передачу между чатами? Проверьте, что текущий промпт ещё не отправлен. Используйте только при наличии права на автоматизацию сервиса.',
        )
      )
        return;
      const permissionTool = ToolPermissions.create(chrome);
      if (!(await permissionTool.contains({ origins: ['https://chatgpt.com/*'] })))
        throw Error('Разрешите доступ к ChatGPT в центре управления.');
      const id = selectedTask!.id;
      await navigator.locks.request(autoLock, { ifAvailable: true }, async (lock) => {
        if (!lock) throw Error('Автоматическая цепочка уже запущена в другой вкладке.');
        await executeAutoTask(id);
      });
    }),
  );
  $('#auto-stop').addEventListener('click', () => {
    autoStop = true;
    abortAutoResponse?.();
    notice('Остановка цепочки. Уже отправленный запрос не отменяется.', 'warning');
  });
  $('#auto-recover').addEventListener('click', () =>
    run(async () => {
      if (!confirm('Проверьте, что предыдущая отправка завершена. Продолжить вручную?')) return;
      await navigator.locks.request(autoLock, { ifAvailable: true }, async (lock) => {
        if (!lock) throw Error('Сначала остановите работающую цепочку.');
        const task = await store!.task(selectedTask!.id);
        await store!.finishAutoTurn(task.id, task.autoTurn?.token as string);
        await refresh();
      });
    }),
  );

  $('#check-preflight').addEventListener('click', () =>
    run(async () => {
      await store!.checkPreflight(selectedTask!.id, selectedTask!.step);
      await refresh();
      notice('CI одобренной ревизии подтверждён.', 'success');
    }),
  );

  $('#copy-prompt').addEventListener('click', () =>
    run(async () => {
      const task = await currentRunningTask();
      $('#prepared-prompt').value = orchestratorPrompt(task);
      try {
        await ToolClipboard.create(navigator).writeText($('#prepared-prompt').value);
        notice('Промпт скопирован.', 'success');
      } catch {
        $('#prepared-prompt').select();
        notice('Выделенный промпт можно скопировать вручную.');
      }
    }),
  );
  $('#open-chat').addEventListener('click', () =>
    run(async () => {
      const task = await currentRunningTask();
      const url = orchestratorNode(task).chatUrl;
      let tab: NativeTab | null | undefined;
      try {
        tab = orchestratorFindTab(task, await chrome.tabs.query({ url: 'https://chatgpt.com/*' }));
      } catch {
        // The optional ChatGPT permission may be absent.
      }
      if (tab) {
        try {
          await chrome.tabs.update(tab.id!, { active: true });
          await chrome.windows.update(tab.windowId!, { focused: true });
          return;
        } catch {
          notice('Не удалось переключиться на существующую вкладку. Откройте её вручную.', 'error');
          return;
        }
      }
      await chrome.tabs.create({ url });
    }),
  );
  $('#prepare-draft').addEventListener('click', () =>
    run(async () => {
      const task = await currentRunningTask();
      const tab = orchestratorFindTab(
        task,
        await chrome.tabs.query({ url: 'https://chatgpt.com/*' }),
      );
      if (!tab)
        throw Error('Откройте назначенный чат и разрешите доступ к нему в центре управления.');
      const expectedRoute = new URL(orchestratorNode(task).chatUrl).pathname;
      await chrome.tabs.update(tab.id!, { active: true });
      await chrome.windows.update(tab.windowId!, { focused: true });
      try {
        await chrome.tabs.sendMessage(tab.id!, { type: 'SESSION_STATUS' });
      } catch (error) {
        if (!/Receiving end does not exist/i.test((error as Error).message)) throw error;
        await injectChatContent(chrome, tab.id!);
      }
      const current = await currentRunningTask();
      if (
        orchestratorNode(current).chatUrl !== orchestratorNode(task).chatUrl ||
        !orchestratorFindTab(current, [await chrome.tabs.get(tab.id!)])
      )
        throw Error('Назначенный чат изменился. Черновик не подготовлен.');
      const result = await chrome.tabs.sendMessage(
        tab.id!,
        {
          type: 'ORCHESTRATOR_PREPARE_DRAFT',
          expectedRoute,
          prompt: orchestratorPrompt(current),
        },
        { frameId: 0 },
      );
      if (!result?.ok) throw Error(result?.reason || 'Проверьте поле ввода вручную.');
      notice('Черновик подготовлен. Проверьте текст и отправьте его самостоятельно.', 'success');
    }),
  );
  $('#handoff-form').addEventListener('submit', (event) => {
    event.preventDefault();
    run(async () => {
      const task = await store!.accept(selectedTask!.id, $('#handoff-result').value);
      await refresh();
      if (task.state === 'awaiting_verification' && task.config.githubRepo) {
        try {
          await store!.verifyGitHub(task.id, task.step);
          selectedTask = null;
        } finally {
          await refresh();
        }
      }
    });
  });
  async function currentRotationTask() {
    const task = await store!.task(selectedTask!.id);
    if (task.step !== selectedTask!.step || task.state !== 'awaiting_session') {
      await refresh();
      throw Error('Состояние задачи изменилось. Проверьте текущий этап.');
    }
    return task;
  }

  $('#open-rotation-project').addEventListener('click', () =>
    run(async () => {
      const task = await currentRotationTask();
      await chrome.tabs.create({
        url: 'https://chatgpt.com' + task.config.projectRoute + '/project',
      });
      notice('Создайте новый чат в проекте, затем вернитесь к форме замены.');
    }),
  );
  $('#find-rotation-chats').addEventListener('click', () =>
    run(async () => {
      const task = await currentRotationTask();
      const tabs = await chrome.tabs.query({ url: 'https://chatgpt.com/*' });
      const candidates = orchestratorRotationCandidates(task, await store!.projects(), tabs);
      await currentRotationTask();
      const list = $('#rotation-chats');
      list.replaceChildren();
      for (const chat of candidates) list.append(selectOption(chat.url, chat.title));
      $('#rotation-hint').textContent = candidates.length
        ? 'Найдено подходящих вкладок: ' + candidates.length + '. Выберите URL или введите свой.'
        : 'Подходящие вкладки не найдены. Можно вставить URL нового чата вручную.';
      $('#replacement-chat').focus();
    }),
  );
  $('#replacement-chat').addEventListener('input', () => {
    $('#rotation-membership').checked = false;
  });
  $('#rotation-form').addEventListener('submit', (event) => {
    event.preventDefault();
    run(async () => {
      await store!.replaceSession(
        selectedTask!.id,
        selectedTask!.step,
        $('#replacement-chat').value,
        $('#rotation-membership').checked as true,
      );
      await refresh();
    });
  });
  $('#verification-form').addEventListener('submit', (event) => {
    event.preventDefault();
    run(async () => {
      try {
        if (selectedTask!.config.githubRepo)
          await store!.verifyGitHub(selectedTask!.id, selectedTask!.step);
        else
          await store!.verify(selectedTask!.id, selectedTask!.step, $('#release-evidence').value);
        selectedTask = null;
      } finally {
        await refresh();
      }
    });
  });
  $('#recovery-form').addEventListener('submit', (event) => {
    event.preventDefault();
    run(async () => {
      if (!$('#recovery-confirm').checked) throw Error('Подтвердите проверку внешних действий.');
      await store!.recover(
        selectedTask!.id,
        selectedTask!.step,
        $('#recovery-action').value as RecoveryAction,
        $('#recovery-reason').value,
      );
      await refresh();
    });
  });
  $('#cancel-task').addEventListener('click', () =>
    run(async () => {
      if (!confirm('Остановить локальную задачу? Действия в ChatGPT не будут отменены.')) return;
      await store!.cancel(selectedTask!.id, selectedTask!.step, selectedTask!.state);
      await refresh();
    }),
  );
  $('#delete-task').addEventListener('click', () =>
    run(async () => {
      if (!confirm('Удалить локальную запись и все её артефакты?')) return;
      await store!.removeTask(selectedTask!.id);
      selectedTask = null;
      await refresh();
    }),
  );
  $('#export-report').addEventListener('click', () =>
    run(async () => {
      const task = await store!.task(selectedTask!.id);
      const url = URL.createObjectURL(
        new Blob([orchestratorReport(task)], { type: 'application/json' }),
      );
      const link = element('a');
      link.href = url;
      link.download = 'orchestrator-task-' + task.order + '.json';
      document.body.append(link);
      try {
        link.click();
      } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    }),
  );
  $('#copy-artifact').addEventListener('click', () =>
    run(async () => {
      const field = $('#artifact-output');
      if (!field.value) return;
      try {
        await ToolClipboard.create(navigator).writeText(field.value);
        notice('Полный артефакт скопирован.', 'success');
      } catch {
        field.focus();
        field.select();
        notice('Полный артефакт выделен для ручного копирования.');
      }
    }),
  );
  $('#artifact-select').addEventListener('change', renderArtifact);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.settingsChangeRevision && privacyPage.active()) {
      requestGlobalSettings(privacyPage)
        .then((value) => {
          if (privacyPage.active()) applyTheme(value.settings.theme);
        })
        .catch(() => notice('Не удалось обновить тему. Откройте страницу заново.', 'warning'));
    }
  });

  function workerStore(revision: number): WorkerStore {
    let closed = false;
    async function call(operation: AccessOperation, args: unknown[]) {
      if (closed || !(await privacyPage.check()) || privacyPage.revision() !== revision || closed)
        throw Error('Обработка данных недоступна.');
      const response = (await chrome.runtime.sendMessage({
        type: 'ORCHESTRATOR_DATA',
        privacyRevision: revision,
        operation,
        args,
      })) as OrchestratorDataReply | null;
      if (closed || !(await privacyPage.check()) || privacyPage.revision() !== revision || closed)
        throw Error('Обработка данных остановлена.');
      if (response?.ok !== true) {
        if (operation === 'migrationAdvance')
          throw Object.assign(Error('Не удалось продолжить перенос.'), { code: response?.code });
        throw Error(response?.reason || 'Не удалось выполнить операцию Orchestrator.');
      }
      return response.result;
    }
    // Each method keeps the repository argument and result contract.
    // The response boundary remains unknown until the existing RPC admission checks pass.
    function bind<K extends AccessOperation>(operation: K) {
      return (...args: Parameters<WorkerStore[K]>) =>
        call(operation, args) as ReturnType<WorkerStore[K]>;
    }
    return Object.freeze({
      migrationAdvance: bind('migrationAdvance'),
      projects: bind('projects'),
      tasks: bind('tasks'),
      task: bind('task'),
      saveProject: bind('saveProject'),
      enqueue: bind('enqueue'),
      startNext: bind('startNext'),
      checkPreflight: bind('checkPreflight'),
      claimAutoTurn: bind('claimAutoTurn'),
      finishAutoTurn: bind('finishAutoTurn'),
      accept: bind('accept'),
      verify: bind('verify'),
      verifyGitHub: bind('verifyGitHub'),
      recover: bind('recover'),
      replaceSession: bind('replaceSession'),
      cancel: bind('cancel'),
      removeTask: bind('removeTask'),
      removeProject: bind('removeProject'),
      close: () => (closed = true),
    });
  }

  $('#migration-retry').addEventListener('click', () => location.reload());

  async function prepareProtectedStore(revision: number) {
    const panel = $('#migration-panel');
    const status = $('#migration-status');
    panel.hidden = false;
    $('#refresh').disabled = true;
    const candidate = workerStore(revision);
    migrationStore = candidate;
    const labels = {
      copying: 'Переносим данные в зашифрованное хранилище…',
      verifying: 'Проверяем целостность перенесённых данных…',
      cleaning: 'Удаляем проверенные исходные записи…',
      ready: 'Открываем защищённое хранилище…',
    };
    migrationRunner = createOrchestratorMigrationRunner({
      privacyPage,
      revision,
      advance: () => candidate.migrationAdvance(),
      report: (phase) => {
        status.textContent = labels[phase];
      },
    });
    try {
      if (!(await migrationRunner.run()) || !(await privacyPage.check())) return;
      store = candidate;
      busy = true;
      await refresh();
      if (!(await privacyPage.check())) return;
      panel.hidden = true;
      $('#refresh').disabled = false;
      $('#new-project').disabled = false;
    } catch (error) {
      candidate.close();
      store = undefined;
      if (!(await privacyPage.check())) return;
      const failure = orchestratorMigrationFailure((error as { code?: unknown } | null)?.code);
      status.textContent = failure.message;
      $('#migration-retry').hidden = !failure.retry;
    } finally {
      busy = false;
      migrationRunner?.stop();
      if (store !== candidate) candidate.close();
      migrationStore = undefined;
    }
  }

  async function init() {
    if (!(await privacyPage.check())) return;
    const stored = await requestGlobalSettings(privacyPage);
    if (!(await privacyPage.check())) return;
    applyTheme(stored.settings?.theme);
    const revision = privacyPage.revision();
    if (revision === 0) {
      const flags = await chrome.storage.local.get('orchestratorVaultState');
      if (flags.orchestratorVaultState !== undefined)
        throw Error('Protected Orchestrator cannot use preview');
      if (!(await privacyPage.check())) return;
      store = await openOrchestratorStore();
    } else {
      await prepareProtectedStore(revision as number);
      return;
    }
    if (!privacyPage.active()) {
      store!.close();
      return;
    }
    await refresh();
    if (privacyPage.active()) $('#new-project').disabled = false;
  }
  init().catch((error) =>
    notice('Не удалось открыть хранилище: ' + (error as Error).message, 'error'),
  );
})();
