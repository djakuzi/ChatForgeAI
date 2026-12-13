import type { AutomationSettings } from '../automation/runtime/type';
import type { ChatRuntime } from '../chat/runtime/type';
import type {
  ManagerDataPatch,
  ManagerPreferences,
  SessionServiceOptions,
  SessionState,
} from '../sessions/type';

export type ChatProfileRequest = {
  id: number;
  route: string;
  name?: unknown;
  inherit?: boolean;
  remove?: boolean;
  settings?: Partial<AutomationSettings> | null;
};

export type ForgetProfileRequest = { key: unknown };

export type PresetRequest = {
  name?: unknown;
  remove?: boolean;
  previousName?: string;
  createOnly?: boolean;
  settings?: Partial<AutomationSettings> | null;
};

export type ProfilePreferences = Pick<ManagerPreferences, 'settings' | 'profiles' | 'presets'>;
export type ProfilePatch = Pick<ManagerDataPatch, 'chatProfiles' | 'savedProfiles'>;

export type ProfileServiceOptions = {
  target: ChatRuntime['requireRoute'];
  preferences: () => Promise<Pick<ManagerPreferences, 'profiles'>>;
  persist: (changes: ProfilePatch) => Promise<unknown>;
};

export type ProfileService = Readonly<{
  updateChat: (
    state: SessionState,
    prefs: ProfilePreferences,
    message: ChatProfileRequest,
  ) => Promise<void>;
  forget: (prefs: ProfilePreferences, message: ForgetProfileRequest) => Promise<void>;
  savePreset: (prefs: ProfilePreferences, message: PresetRequest) => Promise<void>;
  promoteTemporary: SessionServiceOptions['profiles']['promoteTemporary'];
  resolveSettings: (
    state: SessionState,
    prefs: ProfilePreferences,
    key: string,
  ) => AutomationSettings;
}>;
