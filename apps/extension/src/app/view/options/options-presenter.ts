import type { AutomationSettings } from '../../domain/automation/runtime/type';
import type { SettingsOperation, SettingsValue } from '../../domain/settings/type';
import type { PrivacyPage } from '../../privacy/page-gate';
import { optionsFieldValues, readOptionsSettings } from './settings-form';
import type { OptionsFields } from './settings-form';

// The presenter owns page-local form state, not the worker's persisted settings.
export function createOptionsPresenter(
  page: Pick<PrivacyPage, 'check' | 'active'>,
  request: (operation: SettingsOperation) => Promise<SettingsValue>,
) {
  let revision: number | null = null;
  let disabledMarkers: AutomationSettings['smartDisabledMarkers'] = [];

  function fill(settings: Readonly<AutomationSettings>) {
    disabledMarkers = settings.smartDisabledMarkers || [];
    return optionsFieldValues(settings);
  }

  function read(fields: OptionsFields) {
    return readOptionsSettings(fields, disabledMarkers);
  }

  async function load() {
    if (!(await page.check())) return null;
    const stored = await request({ action: 'get' });
    if (!page.active()) return null;
    revision = stored.revision;
    return stored.settings;
  }

  async function canSubmit() {
    return (await page.check()) && revision !== null;
  }

  async function save(settings: AutomationSettings) {
    if (!(await page.check()) || revision === null) return false;
    const saved = await request({ action: 'set', settings, expectedRevision: revision });
    revision = saved.revision;
    return page.active();
  }

  return { fill, read, load, canSubmit, save };
}
