'use strict';

// Staging only. The integration coordinator must stop legacy writers before cutover.
// This module never deletes legacy settings or enables production reads from the staged copy.
function createSettingsMigration(storage, readLegacy, defaults, validate, lockApi = navigator.locks) {
  const namespace = 'settings';
  const id = 'global-staging';
  const version = 1;

  function snapshot(value) {
    if (value !== undefined && (!value || typeof value !== 'object' || Array.isArray(value)))
      throw Error('Invalid legacy settings');
    const source = value || {};
    if (Object.keys(source).some((key) => !Object.hasOwn(defaults, key)))
      throw Error('Unknown legacy settings field');
    const settings = Object.fromEntries(
      Object.keys(defaults).map((key) => [key, Object.hasOwn(source, key) ? source[key] : defaults[key]]),
    );
    if (validate(settings)) throw Error('Invalid legacy settings');
    return { version, sourcePresent: value !== undefined, settings };
  }

  const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

  return Object.freeze({
    prepare() {
      return lockApi.request('auto-continue-settings-migration', async () => {
        // Secure Storage performs the consent check before the legacy read.
        const existing = await storage.get(namespace, id);
        const source = snapshot(await readLegacy());
        if (existing === undefined) await storage.set(namespace, id, source);
        else if (!same(existing, source)) throw Error('Legacy settings changed after staging');
        const verified = await storage.get(namespace, id);
        if (!same(verified, source)) throw Error('Settings staging verification failed');
        if (!same(snapshot(await readLegacy()), source))
          throw Error('Legacy settings changed during staging');
        return { version, sourcePresent: source.sourcePresent };
      });
    },
  });
}
