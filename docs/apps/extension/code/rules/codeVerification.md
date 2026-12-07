# Проверки и сборка

Из `apps/extension`:

```bash
npm ci
npm run format:check
npm run lint
npm run build
npm run check
npm test
# все проверки
npm run verify
```

`format:check` проверяет формат Prettier, `lint` — правила ESLint; `npm run format` применяет форматирование. `build` создаёт `dist`; `check` проверяет версию, разрешения, ресурсы и синтаксис собранных скриптов; `test` запускает Node-тесты. CI выполняет `verify`. Проверки модели DOM не заменяют проверки в Chrome.
