import { ORCHESTRATOR_LIMITS } from '../../domain/orchestrator/model';
import type {
  OrchestratorLimits,
  OrchestratorTab,
  TransitionStatus,
} from '../../domain/orchestrator/model.type';
import type {
  ProjectSaveCandidate,
  StoredOrchestratorProject,
} from '../../domain/orchestrator/repository/orchestrator.type';
import { resetUiFieldErrors } from '../../shared/theme';
import { button, element, selectOption } from './orchestrator-dom';
import {
  orchestratorAgentSummary,
  orchestratorDraftNodes,
  orchestratorTransitionOptions,
  orchestratorWorkflowFiles,
} from './project-editor-model';
import type { DraftNode } from './project-editor-model';

type EditorControls = Record<
  '#project-name' | '#project-route' | '#github-repo' | '#semver-policy' | '#membership',
  HTMLInputElement
> &
  Record<'#project-context' | '#github-workflows', HTMLTextAreaElement> &
  Record<'#add-agent', HTMLButtonElement>;

type EditorPorts = {
  listTabs: () => Promise<OrchestratorTab[]>;
};

export function mountProjectEditor(root: HTMLElement, ports: EditorPorts) {
  const $ = <K extends string>(selector: K) =>
    root.querySelector<HTMLElement>(selector) as K extends keyof EditorControls
      ? EditorControls[K]
      : HTMLElement;
  const limitLabels: Record<keyof OrchestratorLimits, string> = {
    retries: 'Повторы',
    reviews: 'Циклы исправлений',
    iterations: 'Итерации этапа',
    rotations: 'Ротации',
    steps: 'Всего шагов',
  };
  let editingId: string | undefined;
  let editingVersion: number | null | undefined;
  let draftNodes: DraftNode[] = [];
  let halted = false;

  function field(label: string, control: HTMLElement) {
    const wrapper = element('label', undefined, 'field');
    wrapper.append(element('span', label), control);
    return wrapper;
  }

  function renderLimits(limits: OrchestratorLimits = ORCHESTRATOR_LIMITS) {
    const container = $('#limit-fields');
    container.replaceChildren();
    for (const [key, label] of Object.entries(limitLabels)) {
      const input = element('input');
      input.type = 'number';
      input.min = '1';
      input.max = '1000';
      input.required = true;
      input.value = String(limits[key as keyof OrchestratorLimits]);
      input.dataset.limit = key;
      container.append(field(label, input));
    }
  }

  function renderRoles() {
    const container = $('#agent-editor');
    const expandedId =
      container.querySelector<HTMLDetailsElement>('details[open]')?.dataset.agentId;
    container.replaceChildren();
    const updateSummaries: (() => void)[] = [];
    for (const [index, agent] of draftNodes.entries()) {
      const card = element('details', undefined, 'orchestrator-agent');
      card.dataset.agentId = agent.id;
      card.name = 'project-agent';
      const summary = element('summary', undefined, 'agent-summary');
      const roleName = element('span', agent.name, 'agent-name');
      const chatState = element('span', undefined, 'agent-chat-state');
      const transition = element('span', undefined, 'agent-transition');
      const chevron = element('span', undefined, 'ui-icon icon-chevron chevron');
      chevron.setAttribute('aria-hidden', 'true');
      function updateSummary() {
        const view = orchestratorAgentSummary(agent, draftNodes);
        roleName.textContent = view.name;
        chatState.textContent = view.chat;
        chatState.dataset.assigned = String(view.assigned);
        transition.textContent = view.transition;
      }
      updateSummaries.push(updateSummary);
      updateSummary();
      summary.append(
        element('span', String(index + 1), 'agent-order'),
        roleName,
        chatState,
        transition,
        chevron,
      );
      card.append(summary);
      const body = element('div', undefined, 'agent-body');
      const name = element('input');
      name.value = agent.name;
      name.maxLength = 100;
      name.required = true;
      name.addEventListener('input', () => {
        agent.name = name.value;
        for (const update of updateSummaries) update();
      });
      const chat = element('input');
      chat.value = agent.chatUrl || '';
      chat.type = 'url';
      chat.required = true;
      chat.dataset.chatUrl = '';
      chat.setAttribute('list', 'open-chats');
      chat.addEventListener('input', () => {
        agent.chatUrl = chat.value;
        updateSummary();
      });
      const prompt = element('textarea');
      prompt.value = agent.prompt;
      prompt.rows = 3;
      prompt.maxLength = 8000;
      prompt.required = true;
      prompt.addEventListener('input', () => (agent.prompt = prompt.value));
      body.append(field('Название роли', name), field('Существующий чат', chat));
      body.append(field('Инструкции', prompt));
      const transitions = element('div', undefined, 'orchestrator-limits');
      for (const [status, target] of Object.entries(agent.transitions)) {
        const select = element('select');
        if (status === 'RELEASED') {
          select.append(selectOption('', 'Завершение задачи'));
          select.disabled = true;
        } else {
          select.required = true;
          select.append(selectOption('', 'Выберите этап'));
          for (const option of orchestratorTransitionOptions(status, draftNodes))
            select.append(selectOption(option.value, option.label));
          select.value = target || '';
          select.addEventListener('change', () => {
            agent.transitions[status as TransitionStatus] = select.value;
            updateSummary();
          });
        }
        transitions.append(
          field(
            {
              COMPLETE: 'После завершения',
              APPROVED: 'При одобрении',
              CHANGES_REQUIRED: 'При замечаниях',
              RELEASED: 'После релиза',
            }[status as TransitionStatus] || status,
            select,
          ),
        );
      }
      body.append(transitions);
      const actions = element('div', undefined, 'manager-actions');
      function move(delta: number) {
        const next = index + delta;
        [draftNodes[index], draftNodes[next]] = [draftNodes[next], draftNodes[index]];
        renderRoles();
      }
      actions.append(
        button('Выше', () => move(-1), index === 0),
        button('Ниже', () => move(1), index === draftNodes.length - 1),
        button('Удалить роль', () => {
          draftNodes = draftNodes.filter((item) => item.id !== agent.id);
          renderRoles();
        }),
      );
      body.append(actions);
      card.append(body);
      container.append(card);
      if (agent.id === expandedId) card.open = true;
    }
    $('#add-agent').disabled = draftNodes.length >= 30;
  }

  async function openEditor(existing?: StoredOrchestratorProject) {
    if (halted) return;
    resetUiFieldErrors($('#project-form'));
    editingId = existing?.id || crypto.randomUUID();
    editingVersion = existing ? (existing.version ?? 0) : null;
    $('#editor-title').textContent = existing ? 'Настройки проекта' : 'Новый проект';
    $('#project-name').value = existing?.name || '';
    $('#project-route').value = existing?.projectRoute || '';
    $('#project-context').value = existing?.context || '';
    $('#github-repo').value = existing?.githubRepo || '';
    $('#semver-policy').checked = existing?.semver === true;
    $('#github-workflows').value = (existing?.githubWorkflows || []).join('\n');
    $('#membership').checked = false;
    draftNodes = orchestratorDraftNodes(existing);
    renderLimits(existing?.limits);
    renderRoles();
    root.hidden = false;
    $('#project-name').focus();
    const list = $('#open-chats');
    list.replaceChildren();
    try {
      const tabs = await ports.listTabs();
      if (halted) return;
      for (const tab of tabs) {
        if (!tab.url || !/\/c\/[a-zA-Z0-9_-]+\/?$/.test(tab.url)) continue;
        list.append(selectOption(tab.url, tab.title || 'ChatGPT'));
      }
    } catch {
      // Manual URL assignment remains available without the optional host permission.
    }
  }

  $('#add-agent').addEventListener('click', () => {
    if (halted) return;
    draftNodes.push({
      id: 'custom-' + crypto.randomUUID().slice(0, 8),
      kind: 'custom',
      name: 'Custom Agent',
      prompt: '',
      chatUrl: '',
      transitions: { COMPLETE: '' },
    });
    renderRoles();
  });

  function read(): {
    id: string;
    version: number | null | undefined;
    payload: ProjectSaveCandidate;
  } {
    const limits = Object.fromEntries(
      [...root.querySelectorAll<HTMLInputElement>('[data-limit]')].map((input) => [
        input.dataset.limit,
        Number(input.value),
      ]),
    );
    return {
      id: editingId!,
      version: editingVersion,
      payload: {
        id: editingId,
        name: $('#project-name').value,
        projectRoute: $('#project-route').value,
        context: $('#project-context').value,
        githubRepo: $('#github-repo').value.trim(),
        semver: $('#semver-policy').checked,
        githubWorkflows: orchestratorWorkflowFiles($('#github-workflows').value),
        confirmedMembership: $('#membership').checked as true,
        workflow: draftNodes,
        limits,
      },
    };
  }

  function cancel() {
    resetUiFieldErrors($('#project-form'));
    root.hidden = true;
  }

  function halt() {
    halted = true;
    editingId = undefined;
    editingVersion = undefined;
    draftNodes = [];
    root.replaceChildren();
  }

  return { open: openEditor, read, cancel, halt, hide: () => (root.hidden = true) };
}
