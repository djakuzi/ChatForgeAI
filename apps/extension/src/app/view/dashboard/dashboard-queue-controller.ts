import type { ManagerConfig } from '../../domain/sessions/type';
import { resetUiFieldErrors } from '../../shared/theme';

type QueuePorts = {
  save: (config: ManagerConfig) => Promise<unknown>;
  refresh: () => Promise<void>;
  onError: (message: string) => void;
};

export function mountDashboardQueueController(form: HTMLFormElement, ports: QueuePorts) {
  const limit = form.querySelector<HTMLInputElement>('#parallel-limit')!;
  const delay = form.querySelector<HTMLInputElement>('#start-delay')!;

  function render(config: ManagerConfig) {
    if (form.contains(document.activeElement)) return;
    limit.value = String(config.limit);
    delay.value = String(config.stagger / 1000);
    resetUiFieldErrors(form);
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await ports.save({
        limit: Number(limit.value),
        stagger: Math.round(Number(delay.value) * 1000),
      });
      await ports.refresh();
    } catch (error) {
      ports.onError((error as Error).message);
    }
  });

  return { render };
}
