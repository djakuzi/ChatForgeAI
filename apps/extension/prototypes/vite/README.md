# Изолированный Vite-прототип

Эксперимент этапа 4.1. Production остаётся на esbuild. Здесь нет второго исходного manifest, Vue/Pinia или новых разрешений.

Из `apps/extension`:

```bash
npm ci
npm run build
npm --prefix prototypes/vite install --package-lock-only --ignore-scripts
npm --prefix prototypes/vite ci --ignore-scripts
npm --prefix prototypes/vite run build
```

Vite 7.3.8 собирает те же семь TypeScript entrypoints в отдельные IIFE, проверяет фактические зависимости и использует копию ресурсов production. Результат находится в `artifacts/vite-probe/package`, не в `dist`. Проверки состава, privacy policy, размера, неизменности baseline и изоляции модулей обязательны.

Отдельный CI проверяет ZIP и установленный MV3-стенд (strict privacy и native popup/content regressions), загружает только отчёты и разрешённый lockfile. Пакет не предназначен для публикации. До фиксации проверенного lockfile транзитивные зависимости экспериментального пакета не считаются воспроизводимо закреплёнными.

Критерий перехода к UI: успешная сборка, полный граф, прежние права и CSP, отсутствие внешних runtime imports и browser regression failures, соблюдение размера. Результат Vite не означает автоматического переключения production.

Аудит ZIP прототипа использует общий `audit()` из production-аудитора, но сравнивает содержимое с `artifacts/vite-probe/package`. Production CLI, режим создания релиза и проверка его `dist` не изменены.
