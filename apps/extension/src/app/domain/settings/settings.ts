import type {
  AutomationRunState,
  AutomationSettings,
  SmartCheckpoint,
  SmartMarker,
  SmartSettings,
} from '../automation/runtime/type';

export const SMART_TASK_MARKER_FIELDS = Object.freeze({
  TASK_CONTINUE: 'smartContinueMarker',
  TASK_COMPLETED: 'smartCompletedMarker',
  TASK_WAITING: 'smartWaitingMarker',
  TASK_CONFIRMATION: 'smartConfirmationMarker',
  TASK_NEEDS_INPUT: 'smartInputMarker',
  TASK_ERROR: 'smartErrorMarker',
  TASK_BLOCKED: 'smartBlockedMarker',
});
export const SMART_TASK_MARKER_LABELS = Object.freeze({
  TASK_CONTINUE: 'Продолжение',
  TASK_COMPLETED: 'Завершение',
  TASK_WAITING: 'Ожидание',
  TASK_CONFIRMATION: 'Подтверждение',
  TASK_NEEDS_INPUT: 'Нужны данные',
  TASK_ERROR: 'Ошибка',
  TASK_BLOCKED: 'Блокировка',
});
export function smartMarker(status: SmartMarker, settings: SmartSettings = {}) {
  const value = settings[SMART_TASK_MARKER_FIELDS[status]];
  return value === undefined ? status : value;
}
export const SMART_TASK_TEMPLATE_FIELDS: readonly (
  | 'smartStartTemplate'
  | 'smartContinuePrompt'
  | 'smartWaitPrompt'
  | 'smartErrorPrompt'
  | 'smartClarifyPrompt'
)[] = Object.freeze([
  'smartStartTemplate',
  'smartContinuePrompt',
  'smartWaitPrompt',
  'smartErrorPrompt',
  'smartClarifyPrompt',
]);
export const SMART_TASK_VARIABLES = Object.freeze({
  continue: 'TASK_CONTINUE',
  completed: 'TASK_COMPLETED',
  waiting: 'TASK_WAITING',
  confirmation: 'TASK_CONFIRMATION',
  input: 'TASK_NEEDS_INPUT',
  error: 'TASK_ERROR',
  blocked: 'TASK_BLOCKED',
});
export const DEFAULTS: Readonly<AutomationSettings> = Object.freeze({
  smartDisabledMarkers: Object.freeze([]),
  smartConfirmationReaction: 'pause',
  smartInputReaction: 'pause',
  smartContinueMarker: 'TASK_CONTINUE',
  smartCompletedMarker: 'TASK_COMPLETED',
  smartWaitingMarker: 'TASK_WAITING',
  smartConfirmationMarker: 'TASK_CONFIRMATION',
  smartInputMarker: 'TASK_NEEDS_INPUT',
  smartErrorMarker: 'TASK_ERROR',
  smartBlockedMarker: 'TASK_BLOCKED',
  automationMode: 'classic',
  smartGuidance: '',
  smartStrategy: 'minimal',
  smartMissingStatus: 'auto',
  smartStartEnabled: true,
  smartStartTemplate: [
    'Продолжай работу над моей задачей самостоятельно.',
    'Самостоятельно принимай обычные технические решения. Не спрашивай после каждого этапа, нужно ли продолжать.',
    'Если возникла ошибка, постарайся исправить её и продолжить. Если я ещё не поставил задачу, уточни её у меня.',
    'Если разрешение или данные нужны лишь для одного действия, продолжай другую работу в рамках задачи, когда она есть. Обязательное разрешение, недостающие данные для действия и ограничения сервиса не обходи.',
    'Не трать контекст на повторение известной информации и промежуточные отчёты без необходимости.',
    '{{statusRule}}',
    '{{continue}} — осталась работа.',
    '{{completed}} — задача полностью выполнена, обязательные проверки завершены.',
    '{{waiting}} — нужно дождаться внешнего события; сообщи, что проверять. Не обещай фоновую работу.',
    '{{confirmation}} — требуется моё разрешение.',
    '{{input}} — нужна информация от меня.',
    '{{error}} — возникла устранимая ошибка.',
    '{{blocked}} — продолжение без моего вмешательства невозможно.',
  ].join('\n'),
  smartContinuePrompt: 'Продолжай работу над моей задачей.',
  smartWaitPrompt:
    'Проверь доступным способом ранее указанное событие. Продолжи, если оно завершилось.',
  smartErrorPrompt:
    'Разбери причину ошибки, исправь её в рамках задачи и повтори доступную проверку.',
  smartClarifyPrompt:
    'Уточни фактическое состояние задачи. Не начинай новых действий. Укажи один согласованный статус.',
  smartWaitInitial: 15,
  smartWaitMax: 120,
  smartWaitChecks: 5,
  smartWaitMinutes: 10,
  smartErrorRetries: 2,
  smartRecoveryEnabled: true,
  smartRecoveryChecks: 3,
  smartRecoveryDelay: 10,
  smartRecoveryBackoff: true,
  smartClarifications: 1,
  message: 'Дальше',
  delay: 3000,
  stopWord: 'TASK_COMPLETED',
  maxIterations: 20,
  maxRunMinutes: 0,
  clearDraftBeforeSend: true,
  contextRecoveryEnabled: true,
  contextRecoveryChecks: 3,
  automationRecoveryEnabled: true,
  automationRecoveryChecks: 3,
  debug: true,
  caseSensitive: true,
  matchMode: 'contains',
  uiTimeout: 12000,
  logLimit: 150,
  theme: 'system',
});
export function smartMissingPolicy(settings: SmartSettings = {}) {
  const policy = settings.smartMissingStatus ?? DEFAULTS.smartMissingStatus;
  if (policy !== 'auto') return policy;
  return (settings.smartStrategy ?? DEFAULTS.smartStrategy) === 'minimal' ? 'continue' : 'clarify';
}
export function renderSmartTemplate(template: string, settings: SmartSettings = {}) {
  const rule =
    smartMissingPolicy(settings) === 'continue'
      ? 'При обычном продолжении статус не обязателен. При завершении, ожидании, ошибке, блокировке, запросе данных или разрешения обязательно укажи соответствующий статус отдельной финальной строкой.'
      : 'В конце ответа указывай ровно один соответствующий статус отдельной строкой.';
  const disabled = settings.smartDisabledMarkers || [];
  const active = Object.values(SMART_TASK_VARIABLES).filter((id) => !disabled.includes(id));
  const activeRule = disabled.length
    ? active.length
      ? 'Используй только согласованные активные статусы: ' +
        active.map((id) => smartMarker(id, settings)).join(', ') +
        '. ' +
        (smartMissingPolicy(settings) === 'continue'
          ? 'При обычном ответе статус не обязателен.'
          : 'При подходящем статусе укажи его отдельной финальной строкой.')
      : 'Не добавляй служебные статусы к ответам.'
    : rule;
  return template
    .split(/\r?\n/)
    .filter(
      (line) =>
        !Object.entries(SMART_TASK_VARIABLES).some(
          ([name, id]) => disabled.includes(id) && line.includes('{{' + name + '}}'),
        ) &&
        !disabled.some((id) => {
          const token = smartMarker(id, settings).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          return new RegExp('(^|[^\\p{L}\\p{N}_-])' + token + '(?=$|[^\\p{L}\\p{N}_-])', 'u').test(
            line,
          );
        }),
    )
    .join('\n')
    .replace(/\{\{([a-zA-Z]+)\}\}/g, (token, key) =>
      key === 'statusRule'
        ? activeRule
        : Object.hasOwn(SMART_TASK_VARIABLES, key)
          ? smartMarker(SMART_TASK_VARIABLES[key as keyof typeof SMART_TASK_VARIABLES], settings)
          : token,
    )
    .replace(/\s*[\r\n]+\s*/g, ' ')
    .trim();
}
export function validateSmartTemplates(settings: AutomationSettings) {
  for (const key of SMART_TASK_TEMPLATE_FIELDS) {
    const value = settings[key];
    if (
      typeof value !== 'string' ||
      !value.trim() ||
      value.length > (key === 'smartStartTemplate' ? 8000 : 2000) ||
      /[\u200B\uFEFF]/.test(value)
    )
      return 'Проверьте длину и содержимое шаблона: ' + key;
    if (
      value
        .replace(/\{\{([a-zA-Z]+)\}\}/g, (token, name) =>
          name === 'statusRule' || Object.hasOwn(SMART_TASK_VARIABLES, name) ? '' : token,
        )
        .match(/\{\{|\}\}/)
    )
      return 'Неизвестная или незакрытая переменная шаблона: ' + key;
  }
  const required = Object.keys(SMART_TASK_VARIABLES).filter(
    (name) =>
      !(settings.smartDisabledMarkers || []).includes(
        SMART_TASK_VARIABLES[name as keyof typeof SMART_TASK_VARIABLES],
      ),
  );
  for (const name of ['statusRule', ...required]) {
    if (!settings.smartStartTemplate.includes('{{' + name + '}}'))
      return 'В стартовом шаблоне отсутствует переменная: {{' + name + '}}';
  }
  return null;
}
export function invalidSmartMarker(settings: AutomationSettings) {
  const ids = Object.keys(SMART_TASK_MARKER_FIELDS);
  const seen = new Set();
  return ids.find((id) => {
    const value = smartMarker(id as SmartMarker, settings);
    if (
      typeof value !== 'string' ||
      !/^\p{L}[\p{L}\p{N}_-]{0,63}$/u.test(value) ||
      (ids.includes(value.toUpperCase()) && value.toUpperCase() !== id)
    )
      return true;
    const normalized = value.toLocaleLowerCase();
    if (seen.has(normalized)) return true;
    seen.add(normalized);
    return false;
  });
}
export function validateSettings(input: unknown) {
  // A candidate shape is not a validation result; all existing checks below still run.
  const s = {
    ...DEFAULTS,
    ...(input as SmartSettings),
  };
  if (!['classic', 'smart'].includes(s.automationMode)) return 'Некорректный режим автоматизации';
  if (typeof s.clearDraftBeforeSend !== 'boolean')
    return 'Некорректная настройка очистки черновика';
  if (typeof s.automationRecoveryEnabled !== 'boolean')
    return 'Некорректная настройка восстановления автоматизации';
  if (
    !Number.isInteger(s.automationRecoveryChecks) ||
    (s.automationRecoveryChecks ?? 0) < 1 ||
    (s.automationRecoveryChecks ?? 0) > 10
  )
    return 'Лимит восстановления автоматизации должен быть от 1 до 10';
  if (typeof s.contextRecoveryEnabled !== 'boolean')
    return 'Некорректная настройка восстановления контекста';
  if (
    !Number.isInteger(s.contextRecoveryChecks) ||
    s.contextRecoveryChecks < 1 ||
    s.contextRecoveryChecks > 10
  )
    return 'Лимит восстановления контекста должен быть от 1 до 10';
  if (s.automationMode === 'smart') {
    if (typeof s.smartGuidance !== 'string' || s.smartGuidance.length > 4000)
      return 'Дополнительные инструкции Smart Task: не более 4000 символов';
    if (
      !['minimal', 'contextual'].includes(s.smartStrategy) ||
      !['auto', 'continue', 'clarify', 'pause'].includes(s.smartMissingStatus) ||
      ['smartStartEnabled', 'smartRecoveryEnabled', 'smartRecoveryBackoff'].some(
        (key) => typeof s[key as keyof typeof s] !== 'boolean',
      )
    )
      return 'Некорректная стратегия Smart Task';
    const ids = Object.keys(SMART_TASK_MARKER_FIELDS);
    if (
      !Array.isArray(s.smartDisabledMarkers) ||
      new Set(s.smartDisabledMarkers).size !== s.smartDisabledMarkers.length ||
      s.smartDisabledMarkers.some((id) => !ids.includes(id))
    )
      return 'Некорректный список отключённых маркеров Smart Task';
    if (
      !['pause', 'other_work'].includes(s.smartConfirmationReaction) ||
      !['pause', 'other_work'].includes(s.smartInputReaction)
    )
      return 'Некорректная реакция на запрос Smart Task';
    const templateError = validateSmartTemplates(s);
    if (templateError) return templateError;
    if (invalidSmartMarker(s))
      return 'Маркеры Smart Task: уникальные слова до 64 символов, без пробелов и чужих стандартных статусов';
    const ranges = {
      smartWaitInitial: [5, 600],
      smartWaitMax: [5, 600],
      smartWaitChecks: [1, 20],
      smartWaitMinutes: [1, 60],
      smartErrorRetries: [0, 5],
      smartRecoveryChecks: [1, 10],
      smartRecoveryDelay: [5, 600],
      smartClarifications: [0, 3],
    };
    for (const [key, [min, max]] of Object.entries(ranges)) {
      const value = s[key as keyof typeof ranges];
      if (!Number.isInteger(value) || value < min || value > max)
        return 'Некорректные лимиты Smart Task';
    }
    if (s.smartWaitInitial > s.smartWaitMax)
      return 'Начальный интервал не может превышать максимальный';
  }
  if (
    typeof s.message !== 'string' ||
    !s.message.trim() ||
    /[\r\n]/.test(s.message) ||
    s.message.length > 2000
  )
    return 'Сообщение должно содержать от 1 до 2000 символов в одной строке';
  if (
    s.automationMode === 'classic' &&
    (typeof s.stopWord !== 'string' ||
      !s.stopWord.trim() ||
      /[\r\n]/.test(s.stopWord) ||
      s.stopWord.length > 200)
  )
    return 'Стоп-слово должно содержать от 1 до 200 символов в одной строке';
  if (!Number.isInteger(s.delay) || s.delay < 0 || s.delay > 3600000)
    return 'Задержка должна быть от 0 до 3600 секунд';
  if (!Number.isSafeInteger(s.maxIterations) || s.maxIterations < 1 || s.maxIterations > 10000)
    return 'Лимит отправок должен быть от 1 до 10000';
  if (!Number.isInteger(s.maxRunMinutes) || s.maxRunMinutes < 0 || s.maxRunMinutes > 10080)
    return 'Лимит времени должен быть от 0 до 10080 минут';
  if (!Number.isInteger(s.uiTimeout) || s.uiTimeout < 3000 || s.uiTimeout > 120000)
    return 'Тайм-аут должен быть от 3 до 120 секунд';
  if (!Number.isInteger(s.logLimit) || s.logLimit < 20 || s.logLimit > 1000)
    return 'Размер журнала должен быть от 20 до 1000 записей';
  if (
    !['contains', 'equals'].includes(s.matchMode) ||
    !['light', 'dark', 'system'].includes(s.theme) ||
    ['debug', 'caseSensitive'].some((k) => typeof s[k as keyof typeof s] !== 'boolean')
  )
    return 'Некорректные настройки';
  return null;
}
export function matchesStop(text: string, settings: AutomationSettings) {
  // Trim only the tail, then extract the last nonempty line without allocating every line.
  const tail = text.trimEnd();
  let line = tail.slice(tail.lastIndexOf('\n') + 1).trim();
  let word = settings.stopWord;
  if (!settings.caseSensitive) {
    line = line.toLocaleLowerCase();
    word = word.toLocaleLowerCase();
  }
  return settings.matchMode === 'equals' ? line === word : line.includes(word);
}

export const RUN_STATE_LABELS = Object.freeze({
  ready: 'Готов к запуску',
  preparing: 'Подготовка',
  sending: 'Отправка',
  generating: 'Генерация',
  awaiting: 'Ожидание генерации',
  delay: 'Задержка',
  waiting: 'Ожидание события',
  recovery: 'Восстановление',
  paused: 'Пауза',
  attention: 'Требуется внимание',
  completed: 'Задача завершена',
  limit: 'Достигнут лимит',
  stopped: 'Остановлено',
  error: 'Ошибка',
});
export function runStateLabel(
  status: Partial<Pick<AutomationRunState, 'stateCode' | 'phase'>> | null | undefined,
) {
  return (
    RUN_STATE_LABELS[status?.stateCode as keyof typeof RUN_STATE_LABELS] || status?.phase || ''
  );
}
export function runDuration(
  status: Partial<Pick<AutomationRunState, 'startedAt' | 'endedAt'>> | null | undefined,
  now = Date.now(),
) {
  if (!Number.isFinite(status?.startedAt)) return '';
  const current = status as { startedAt: number; endedAt?: number | null };
  const seconds = Math.max(0, Math.floor(((current.endedAt ?? now) - current.startedAt) / 1000));
  return (
    Math.floor(seconds / 3600) +
    ':' +
    String(Math.floor((seconds % 3600) / 60)).padStart(2, '0') +
    ':' +
    String(seconds % 60).padStart(2, '0')
  );
}

export function validSmartCheckpoint(input: unknown): input is SmartCheckpoint {
  // The legacy predicate owns runtime checks; the candidate cast alone grants no validity.
  const value = input as SmartCheckpoint & { settings: AutomationSettings };
  if (
    !value ||
    value.version !== 1 ||
    typeof value.route !== 'string' ||
    value.route.length > 500 ||
    typeof value.turnKey !== 'string' ||
    !value.turnKey ||
    value.turnKey.length > 500 ||
    value.settings?.automationMode !== 'smart' ||
    validateSettings(value.settings) ||
    !Number.isSafeInteger(value.startedAt) ||
    value.startedAt < 0 ||
    value.startedAt > Date.now() ||
    !Number.isSafeInteger(value.iterations) ||
    value.iterations < 1 ||
    value.iterations > value.settings.maxIterations
  )
    return false;
  const s = value.settings;
  const expectedDeadline = s.maxRunMinutes ? value.startedAt + s.maxRunMinutes * 60000 : null;
  if (value.deadlineAt !== expectedDeadline) return false;
  const state = value.smartState;
  return Boolean(
    state &&
    (state.responseHistory === undefined ||
      (Array.isArray(state.responseHistory) &&
        state.responseHistory.length <= 6 &&
        state.responseHistory.every(
          (hash) => Number.isInteger(hash) && hash >= 0 && hash <= 4294967295,
        ))) &&
    (state.waitingSince === null ||
      (Number.isSafeInteger(state.waitingSince) &&
        state.waitingSince >= value.startedAt &&
        state.waitingSince <= Date.now())) &&
    [
      [state.waitChecks, s.smartWaitChecks],
      [state.errorRetries, s.smartErrorRetries],
      [state.clarifications, s.smartClarifications],
      [value.recoveryChecks, s.smartRecoveryChecks],
    ].every(([count, limit]) => Number.isSafeInteger(count) && count >= 0 && count <= limit),
  );
}
