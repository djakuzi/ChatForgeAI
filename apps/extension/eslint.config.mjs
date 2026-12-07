import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/**', 'artifacts/**', 'node_modules/**'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: {
        ...globals.browser,
        chrome: 'readonly',
        DEFAULTS: 'readonly',
        validateSettings: 'readonly',
        matchesStop: 'readonly',
        createChatGptAdapter: 'readonly',
        createChatGptComposer: 'readonly',
        sameTurn: 'readonly',
        continuationStopReason: 'readonly',
        observeChatGptPage: 'readonly',
        createPopupView: 'readonly',
        applyTheme: 'readonly',
        chatRoute: 'readonly',
        sessionKey: 'readonly',
        activeMode: 'readonly',
        managerConfig: 'readonly',
        automationSettings: 'readonly',
        queueCandidate: 'readonly',
      },
    },
    rules: {
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-unused-vars': ['error', { vars: 'local', args: 'after-used', argsIgnorePattern: '^_' }],
    },
  },
  {
    files: [
      'src/core/settings/settings.js',
      'src/core/automation/turn.js',
      'src/core/automation/policy.js',
      'src/core/sessions/model.js',
      'src/integrations/chatgpt/adapter.js',
      'src/integrations/chatgpt/composer.js',
      'src/integrations/chatgpt/observer.js',
      'src/app/popup/view.js',
      'src/app/theme.js',
    ],
    rules: { 'no-redeclare': ['error', { builtinGlobals: false }] },
  },
  {
    files: ['**/*.cjs', 'eslint.config.mjs'],
    languageOptions: { globals: globals.node },
    rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_' }] },
  },
];
