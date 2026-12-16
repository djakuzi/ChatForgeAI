import type { AutomationSettings } from '../../domain/automation/runtime/type';
import {
  DEFAULTS,
  SMART_TASK_MARKER_FIELDS,
  SMART_TASK_TEMPLATE_FIELDS,
  validateSettings,
} from '../../domain/settings/settings';
import { createPrivacyPage, requestGlobalSettings } from '../../shared/page-gate';
import { applyTheme, showUiNotice } from '../../shared/theme';
import { createOptionsPresenter } from './options-presenter';
import {
  firstInvalidOptionsField,
  optionsErrorSection,
  optionsFieldError,
  optionsFieldIsInvalid,
} from './options-validation';
import { optionsSmartPreview } from './settings-form';
import type { OptionsFields } from './settings-form';

// The options markup provides named controls, including the theme RadioNodeList.
// Values read from these controls still require the existing runtime validation.
type FormControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | HTMLButtonElement;
type SettingsForm = HTMLFormElement & {
  elements: HTMLFormControlsCollection & Record<string, HTMLInputElement> & OptionsFields;
};

// The existing DOM adapter is shared by the Vanilla entry and the isolated Vue probe.
export function mountOptions(
  renderDraft: (settings: AutomationSettings | null) => void = (settings) => {
    if (settings)
      document.querySelector<HTMLTextAreaElement>('#smart-start-preview')!.value =
        optionsSmartPreview(settings);
  },
  renderNavigation?: (hash: string) => void,
  renderTheme?: (value: string) => void,
) {
  const form = document.querySelector('#settings') as SettingsForm;
  const notice = document.querySelector<HTMLElement>('#notice')!;
  const privacyPage = createPrivacyPage(() => renderDraft(null));
  const presenter = createOptionsPresenter(privacyPage, (operation) =>
    operation.action === 'get'
      ? requestGlobalSettings(privacyPage)
      : requestGlobalSettings(privacyPage, 'set', {
          settings: operation.settings,
          expectedRevision: operation.expectedRevision,
        }),
  );
  function fill(settings: Readonly<AutomationSettings>) {
    for (const [key, value] of presenter.fill(settings)) {
      const field = form.elements[key];
      if (!field) continue;
      if (field.type === 'checkbox') field.checked = value as boolean;
      else field.value = value as string;
    }
    for (const id of Object.keys(SMART_TASK_MARKER_FIELDS))
      (document.getElementById('enabled-' + id) as HTMLInputElement).checked =
        !settings.smartDisabledMarkers.includes(
          id as AutomationSettings['smartDisabledMarkers'][number],
        );
    syncMode();
    updateTheme();
    updateSmartPreview();
  }
  function read(): AutomationSettings {
    return {
      ...presenter.read(form.elements),
      smartDisabledMarkers: Object.keys(SMART_TASK_MARKER_FIELDS).filter(
        (id) => !(document.getElementById('enabled-' + id) as HTMLInputElement).checked,
      ) as AutomationSettings['smartDisabledMarkers'],
    };
  }
  function syncMode() {
    const smart = form.elements.automationMode.value === 'smart';
    for (const id of [
      'smart-title',
      'markers-title',
      'prompts-title',
      'recovery-title',
      'stop-title',
    ]) {
      const visible = id === 'stop-title' ? !smart : smart;
      const section = document.getElementById(id)?.closest<HTMLElement>('.settings-section');
      if (section)
        for (const field of section.querySelectorAll<
          HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >('input, textarea, select'))
          field.disabled = !visible;
      const link = [...document.querySelectorAll<HTMLAnchorElement>('.settings-nav a')].find(
        (item) => item.hash === '#' + id,
      );
      if (link) link.hidden = !visible;
    }
  }
  function updateTheme() {
    const value = form.elements.theme.value;
    applyTheme(value);
    renderTheme?.(value);
  }
  function updateSmartPreview() {
    if (privacyPage.active()) renderDraft(read());
  }
  function clearErrors() {
    for (const field of form.querySelectorAll('[aria-invalid]'))
      field.removeAttribute('aria-invalid');
    for (const error of form.querySelectorAll('.field-error')) error.textContent = '';
  }
  async function load() {
    try {
      const settings = await presenter.load();
      if (settings && privacyPage.active()) fill(settings);
    } catch {
      showUiNotice(
        notice,
        'Не удалось загрузить настройки. Попробуйте открыть страницу снова.',
        'error',
        'Настройки',
        'inline',
      );
    }
  }
  form.addEventListener('input', (event) => {
    updateSmartPreview();
    const field = event.target as FormControl;
    if (field.getAttribute('aria-invalid') !== 'true' || optionsFieldIsInvalid(field)) return;
    field.removeAttribute('aria-invalid');
    const error = document.getElementById(field.name + '-error');
    if (error) error.textContent = '';
  });
  form.addEventListener('change', (event) => {
    if ((event.target as FormControl).name === 'theme') updateTheme();
    if ((event.target as FormControl).name === 'automationMode') {
      syncMode();
      const active = form.querySelector<HTMLElement>('.settings-section:not([hidden])');
      if (
        active &&
        [
          ...active.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
            'input, textarea, select',
          ),
        ].some((field) => field.disabled)
      )
        activateSection('#continuation-title');
    }
    updateSmartPreview();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    syncMode();
    if (!(await presenter.canSubmit())) return;
    clearErrors();
    showUiNotice(notice, '', 'info', 'Настройки', 'inline');
    const settings = read();
    const invalid = firstInvalidOptionsField([...form.elements] as FormControl[]);
    if (invalid) {
      const field = invalid;
      const name = field.name;
      const message = optionsFieldError(field);
      field.setAttribute('aria-invalid', 'true');
      const error = document.getElementById(`${name}-error`);
      if (error) {
        error.textContent = message;
        field.setAttribute(
          'aria-describedby',
          [...new Set([...(field.getAttribute('aria-describedby') || '').split(/\s+/), error.id])]
            .filter(Boolean)
            .join(' '),
        );
      } else showUiNotice(notice, message, 'error', 'Настройки', 'inline');
      field.closest('details')?.setAttribute('open', '');
      const heading = field.closest('section, details')?.querySelector('[id$="-title"]');
      if (heading) activateSection('#' + heading.id);
      field.focus();
      return;
    }
    const error = validateSettings(settings);
    if (error) {
      const section = optionsErrorSection(error);
      if (section) activateSection(section);
      showUiNotice(notice, error, 'error', 'Настройки', 'inline');
      return;
    }
    try {
      if (!(await presenter.save(settings)) || !privacyPage.active()) return;
      showUiNotice(
        notice,
        'Сохранено. Тема обновлена; параметры автоматизации применятся при следующем запуске.',
        'success',
        'Настройки',
        'inline',
      );
    } catch {
      showUiNotice(
        notice,
        'Не удалось сохранить настройки. Возможно, они изменились в другом окне. Откройте страницу заново.',
        'error',
        'Настройки',
        'inline',
      );
    }
  });
  document.querySelector('#reset-smart-prompts')!.addEventListener('click', () => {
    const keys = [...SMART_TASK_TEMPLATE_FIELDS, 'smartStrategy', 'smartMissingStatus'] as const;
    for (const key of keys) form.elements[key].value = DEFAULTS[key];
    form.elements.smartStartEnabled.checked = DEFAULTS.smartStartEnabled;
    updateSmartPreview();
  });
  document.querySelector('#reset')!.addEventListener('click', () => {
    fill(DEFAULTS);
    clearErrors();
    showUiNotice(
      notice,
      'Значения восстановлены. Нажмите «Сохранить настройки».',
      'info',
      'Настройки',
      'inline',
    );
  });
  const settingsLinks = [...document.querySelectorAll<HTMLAnchorElement>('.settings-nav a')];
  const settingsSections = [...form.querySelectorAll<HTMLElement>('.settings-section, .advanced')];
  function activateSection(hash: string, updateHash = true) {
    const active =
      settingsLinks.find((link) => link.hash === hash && !link.hidden) ||
      settingsLinks.find((link) => !link.hidden)!;
    const heading = document.getElementById(active.hash.slice(1))!;
    const section = heading.closest<HTMLElement>('.settings-section, .advanced')!;
    if (renderNavigation) renderNavigation(active.hash);
    else {
      for (const link of settingsLinks) {
        if (link === active) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      }
    }
    for (const item of settingsSections) item.hidden = item !== section;
    if (section.matches('details')) (section as HTMLDetailsElement).open = true;
    if (updateHash && location.hash !== active.hash) history.replaceState(null, '', active.hash);
  }
  for (const link of settingsLinks) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      activateSection(link.hash);
      window.scrollTo(0, 0);
    });
  }
  window.addEventListener('hashchange', () => activateSection(location.hash, false));
  activateSection(location.hash, false);
  load();
}
