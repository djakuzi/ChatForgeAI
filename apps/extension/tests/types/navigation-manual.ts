import { createManualInteractionService } from '../../src/app/domain/automation/runtime/manual-interaction';
import { createNavigationService } from '../../src/app/domain/automation/runtime/navigation';
import type { NavigationOptions } from '../../src/app/domain/automation/runtime/navigation.type';
import type { ManualInteractionOptions } from '../../src/app/domain/automation/runtime/manual-interaction.type';
import type { ChatGptObserverOptions } from '../../src/core/integrations/chatgpt/type';

declare const navigationOptions: NavigationOptions;
declare const manualOptions: ManualInteractionOptions;
declare const observerOptions: ChatGptObserverOptions;

export async function checkNavigationAndManual() {
  const navigation = createNavigationService(navigationOptions);
  await navigation.moveRoute({ id: 'chat', path: '/c/chat' });
  const moving: boolean = navigation.isMoving();
  navigation.reset();
  const manual = createManualInteractionService(manualOptions);
  const unsubscribe = observeChatGptPage({ ...observerOptions, ...manual });
  unsubscribe();
  manual.manualSubmit(null);
  manualOptions.setManual({ path: '/c/chat', key: null, expires: 100 });
  // @ts-expect-error Navigation requires a route, not a path string.
  await navigation.moveRoute('/c/chat');
  // @ts-expect-error A manual submission requires an event target, not a string.
  manual.formSubmit('form');
  // @ts-expect-error Click handler expects a browser mouse event.
  manual.click(new Event('input'));
  const route = { id: 'chat', path: '/c/chat' };
  const evidence = { path: '/c/chat', key: null, expires: 100 };
  // @ts-expect-error Creation evidence must retain the previous thread set.
  navigationOptions.prepareMove(route, evidence, null);
  // @ts-expect-error An active lease token must be a string.
  navigationOptions.releaseLease(null);
  return moving;
}
