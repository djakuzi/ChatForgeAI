import { validateSettings } from '../settings/settings';
import { activeMode, automationSettings, chatRoute, sessionKey } from '../sessions/model';
import type { ManagerSession, SessionState } from '../sessions/type';
import type {
  ChatProfileRequest,
  ForgetProfileRequest,
  PresetRequest,
  ProfilePreferences,
  ProfileService,
  ProfileServiceOptions,
} from './type';

// Called only by the serialized, admitted manager. The repository retains its own access checks.
export function createProfileService({
  target,
  preferences,
  persist,
}: ProfileServiceOptions): ProfileService {
  async function updateChat(
    state: SessionState,
    prefs: ProfilePreferences,
    message: ChatProfileRequest,
  ) {
    const tab = await target(message.id, message.route);
    const key = sessionKey(chatRoute(tab.url), message.id);
    const settings = message.inherit ? null : automationSettings(prefs.settings, message.settings);
    const error = settings && validateSettings(settings);
    if (error) throw Error(error);
    const profiles = key.startsWith('tab:') ? (state.tempProfiles ||= {}) : prefs.profiles;
    if (message.remove) delete profiles[key];
    else
      profiles[key] = {
        name: String(message.name || '')
          .trim()
          .slice(0, 100),
        settings,
        route: message.route,
      };
    if (key.startsWith('chat:')) {
      const entries = Object.entries(profiles);
      await persist({
        chatProfiles: Object.fromEntries(entries.slice(-200)),
      });
    } else {
      state.tempProfiles = Object.fromEntries(Object.entries(profiles).slice(-100));
    }
  }

  async function forget(prefs: ProfilePreferences, message: ForgetProfileRequest) {
    if (typeof message.key !== 'string' || !message.key.startsWith('chat:'))
      throw Error('Некорректный чат.');
    delete prefs.profiles[message.key];
    await persist({ chatProfiles: prefs.profiles });
  }

  async function savePreset(prefs: ProfilePreferences, message: PresetRequest) {
    const name = String(message.name || '')
      .trim()
      .slice(0, 80);
    if (!name) throw Error('Введите название профиля.');
    if (message.remove) delete prefs.presets[name];
    else if (message.previousName !== undefined) {
      const previous = message.previousName;
      if (!Object.hasOwn(prefs.presets, previous)) throw Error('Профиль больше не существует.');
      if (previous !== name && Object.hasOwn(prefs.presets, name))
        throw Error('Профиль с таким названием уже существует.');
      prefs.presets = Object.fromEntries(
        Object.entries(prefs.presets).map(([key, value]) => [key === previous ? name : key, value]),
      );
    } else {
      if (message.createOnly) {
        if (Object.hasOwn(prefs.presets, name))
          throw Error('Профиль с таким названием уже существует.');
        if (Object.keys(prefs.presets).length >= 30) throw Error('Достигнут лимит профилей.');
      }
      const settings = automationSettings(prefs.settings, message.settings);
      const error = validateSettings(settings);
      if (error) throw Error(error);
      Object.defineProperty(prefs.presets, name, {
        value: settings,
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
    await persist({
      savedProfiles: Object.fromEntries(Object.entries(prefs.presets).slice(-30)),
    });
  }

  async function promoteTemporary(
    state: SessionState,
    id: string | number,
    previous: ManagerSession | undefined,
    next: ManagerSession,
  ) {
    const previousKey = sessionKey(previous?.route, id);
    const nextKey = sessionKey(next.route, id);
    const temporaryProfiles = state.tempProfiles;
    const temporary = temporaryProfiles?.['tab:' + id];
    if (
      temporaryProfiles &&
      temporary &&
      previous?.instanceId === next.instanceId &&
      activeMode(previous?.mode) &&
      activeMode(next.mode) &&
      previousKey.startsWith('tab:') &&
      nextKey.startsWith('chat:')
    ) {
      const { profiles } = await preferences();
      if (!Object.hasOwn(profiles, nextKey)) {
        profiles[nextKey] = { ...temporary, route: next.route };
        await persist({
          chatProfiles: Object.fromEntries(Object.entries(profiles).slice(-200)),
        });
      }
      delete temporaryProfiles['tab:' + id];
    }
  }

  function resolveSettings(state: SessionState, prefs: ProfilePreferences, key: string) {
    const profile = key.startsWith('tab:') ? state.tempProfiles?.[key] : prefs.profiles[key];
    const settings = automationSettings(prefs.settings, profile?.settings);
    const error = validateSettings(settings);
    if (error) throw Error(error);
    return settings;
  }

  return Object.freeze({ updateChat, forget, savePreset, promoteTemporary, resolveSettings });
}
