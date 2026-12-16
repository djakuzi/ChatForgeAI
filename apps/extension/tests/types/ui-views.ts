import type { AutomationSettings } from '../../src/app/domain/automation/runtime/type';
import { createPopupView, type PopupStatus } from '../../src/app/view/popup/view';

declare const status: PopupStatus;
declare const settings: AutomationSettings;

export function checkPopupView() {
  const view = createPopupView();
  view.render(status, false, settings);
  view.setFilter('warning');
  const text: string = view.copyText();
  // @ts-expect-error Rendering requires a typed controller status, not a raw reply.
  view.render({ ok: true }, false, settings);
  // @ts-expect-error Busy state is boolean, not text.
  view.render(status, 'busy', settings);
  return text;
}
