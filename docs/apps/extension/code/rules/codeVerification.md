# Проверки и сборка

Из `apps/extension`:

```bash
npm run build
npm run check
npm test
# все проверки
npm run verify
```

`build` создаёт `dist`; `check` проверяет версию, разрешения, ресурсы и синтаксис собранных скриптов; `test` запускает Node-тесты. CI выполняет `verify`. Проверки модели DOM не заменяют проверки в Chrome.
