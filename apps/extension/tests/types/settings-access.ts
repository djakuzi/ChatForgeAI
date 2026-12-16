import { createSettingsAccess } from '../../src/app/domain/settings/api/settings-access';
import { createGlobalSettingsRepository } from '../../src/app/domain/settings/repository/settings-migration';
import type {
  SettingsAccessOptions,
  SettingsRepositoryOptions,
} from '../../src/app/domain/settings/type';

export async function checkSettingsAccess(
  options: SettingsAccessOptions,
  repositoryOptions: SettingsRepositoryOptions,
) {
  const access = createSettingsAccess(options);
  const repository = createGlobalSettingsRepository(repositoryOptions);
  const value = await access.get(1);
  await repository.set(value.settings, value.revision);
  // @ts-expect-error Consent revision must be numeric.
  await access.get('1');
  // @ts-expect-error CAS revision must be numeric.
  await repository.set(value.settings, '0');
  // @ts-expect-error Unknown setting names are not part of the repository contract.
  await repository.set({ unknownField: true }, 0);
  // @ts-expect-error Settings mode is a closed union.
  await repository.set({ automationMode: 'automatic' }, 0);
  // @ts-expect-error The public settings value is not a protected storage envelope.
  value.sourcePresent;
}
