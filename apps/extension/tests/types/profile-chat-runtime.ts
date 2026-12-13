import { createChatRuntimeService } from '../../src/app/domain/chat/runtime/service';
import { createProfileService } from '../../src/app/domain/profile/service';
import type { ChatRuntimeOptions } from '../../src/app/domain/chat/runtime/type';
import type { ProfileServiceOptions } from '../../src/app/domain/profile/type';
import type { ManagerPreferences, SessionState } from '../../src/app/domain/sessions/type';

declare const runtimeOptions: ChatRuntimeOptions;
declare const profileOptions: ProfileServiceOptions;
declare const state: SessionState;
declare const prefs: ManagerPreferences;

export async function checkProfileChatRuntime() {
  const runtime = createChatRuntimeService(runtimeOptions);
  const profiles = createProfileService({ ...profileOptions, target: runtime.requireRoute });
  const tabs = await runtime.listTabs();
  const id: number = tabs[0].id;
  const route: string = tabs[0].route;
  const settings = profiles.resolveSettings(state, prefs, 'chat:example');
  await profiles.updateChat(state, prefs, { id, route, settings });
  await runtime.connect(id);
  const reply = await runtime.send(id, 'START', { settings, expectedRoute: route });
  // @ts-expect-error Raw transport reply is not a validated controller status.
  reply.mode;
  // @ts-expect-error START requires settings.
  await runtime.send(id, 'START');
  // @ts-expect-error Manager runtime does not expose arbitrary controller commands.
  await runtime.send(id, 'LEASE_PING');
  // @ts-expect-error A profile change requires a route.
  await profiles.updateChat(state, prefs, { id });
  // @ts-expect-error Preset rename requires a string source name.
  await profiles.savePreset(prefs, { name: 'New', previousName: 1 });
}
