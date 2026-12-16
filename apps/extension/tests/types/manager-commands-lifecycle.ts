import { createManagerCommands } from '../../src/app/domain/sessions/api/manager-commands';
import type { ManagerCommandsOptions } from '../../src/app/domain/sessions/api/manager-commands.type';
import { createManagerLifecycle } from '../../src/app/domain/sessions/runtime/lifecycle';
import type { ManagerLifecycleOptions } from '../../src/app/domain/sessions/runtime/lifecycle.type';

declare const commandsOptions: ManagerCommandsOptions;
declare const lifecycleOptions: ManagerLifecycleOptions;

export async function checkManagerContracts() {
  const commands = createManagerCommands(commandsOptions);
  const lifecycle = createManagerLifecycle(lifecycleOptions);
  const ids: number[] = await lifecycle.drain();
  await lifecycle.reset();
  await commands.execute({ action: 'STOP_ALL', privacyRevision: 1 });
  await commands.execute({ action: 'START', ids, privacyRevision: 1 });
  lifecycle.onUpdated(1, { status: 'loading' });
  lifecycle.onPermissionRemoved({ origins: ['https://chatgpt.com/*'] });
  // @ts-expect-error Commands cannot carry arbitrary action names.
  await commands.execute({ action: 'RESTART' });
  // @ts-expect-error Log requests require the current route.
  await commands.execute({ action: 'LOG', id: 1 });
  // @ts-expect-error Tab IDs are numeric.
  lifecycle.remove('1');
  // @ts-expect-error Reset reports whether the stop barrier was cleared.
  const result: number[] = await lifecycle.reset();
  // @ts-expect-error Permission events cannot carry a single string as origins.
  lifecycle.onPermissionRemoved({ origins: 'https://chatgpt.com/*' });
  return result;
}
