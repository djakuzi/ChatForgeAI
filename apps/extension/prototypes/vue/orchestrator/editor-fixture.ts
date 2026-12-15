import type { StoredOrchestratorProject } from '../../../src/app/domain/orchestrator/repository/orchestrator.type';
import { mountProjectEditor } from '../../../src/app/view/orchestrator/project-editor-controller';

export function mountEditorFixture(project: StoredOrchestratorProject) {
  const root = document.querySelector<HTMLElement>('#project-editor')!;
  const editor = mountProjectEditor(root, {
    listTabs: async () => [
      { url: 'https://chatgpt.com/g/project/c/manager', title: 'Manager' },
      { url: 'https://chatgpt.com/g/project', title: 'Project' },
      { url: 'https://chatgpt.com/g/project/c/reviewer', title: 'Reviewer' },
    ],
  });
  const form = root.querySelector<HTMLFormElement>('#project-form')!;
  const membership = root.querySelector<HTMLInputElement>('#membership')!;

  Object.assign(globalThis, {
    async renderOrchestratorEditor(scenario: string) {
      document.querySelector<HTMLElement>('#project-view')!.hidden = true;
      if (scenario === 'new') await editor.open();
      else {
        await editor.open({
          ...project,
          version: 7,
          githubRepo: 'owner/repo',
          githubWorkflows: ['verify.yml', 'release.yml'],
          semver: true,
        });
        if (scenario === 'assigned') membership.checked = true;
      }
    },
    orchestratorEditorDraft() {
      return editor.read();
    },
    orchestratorEditorValid() {
      return form.checkValidity();
    },
    cancelOrchestratorEditor() {
      editor.cancel();
    },
  });
}
