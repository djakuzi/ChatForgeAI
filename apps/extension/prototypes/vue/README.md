# Vue Privacy Probe

Изолированный эксперимент без изменения production. Использует Vue 3.5.39, Pinia 4.0.3 и @vitejs/plugin-vue 6.0.7 из целевого стека Blind; Vite 7.3.8 уже проверен предыдущим probe.

- `PrivacyPage.vue` сохраняет CSS-классы, DOM IDs, текст и команды исходной страницы.
- `consent-store.ts` проецирует существующий Consent Presenter в Pinia, не дублирует RPC и не владеет данными worker.
- SFC компилируется заранее; отдельный runtime template compiler не используется.
- В копии production меняются только privacy.html и privacy.js. Production dist остаётся неизменным, права и CSP прежние.
- CI проверяет ZIP и сценарии установленного браузерного стенда. До зелёного CI и фиксации lockfile это не кандидат к production.

Результат находится в `artifacts/vue-probe/package`. Не публиковать.

Lockfile восстановлен из CI install (93 dependency entries); workflow использует npm ci. Первый build и ZIP audit прошли, но браузер не дождался начального статуса. Production mode задан явно; cutover harness теперь выводит состояние монтирования и ошибки страницы при timeout. Причина timeout ещё не доказана.

Повторный Vue Probe 49188900216 прошёл browser cutover и native regressions. Размер после explicit production NODE_ENV — 742105 байт, прирост к baseline 60701 байт. Добавлен отдельный `parity.cjs`: сравнивает четыре состояния Privacy при двух размерах окна и двух системных темах, сохраняет 32 снимка и проверяет семантику, computed styles и геометрию (допуск 1 CSS px). Результат parity ещё требует CI.

Сборка SFC вынесена в общий `scripts/vue-page-bundler.cjs` для последующего подключения production страниц. Probe передаёт установленный Vite/Vue plugin, сохраняет проверки изоляции presenter и отчёт фактических входных модулей. Production пока использует прежний esbuild.

Первый parity run обнаружил расхождение одного RGB-канала после переключения темы. Обе страницы теперь сравниваются с `prefers-reduced-motion: reduce`, чтобы исключить промежуточные кадры штатных CSS transitions; критерии сравнения не ослаблены.

Повторный native gate подтвердил restart и persisted revocation. Parity 49189902717 ещё не прошёл: initial light accept background отличается. Reduced-motion применяется до навигации, после смены viewport/theme проверяются media queries и отсутствие running/pending animations. Снимки DOM/стилей обеих страниц сохраняются в snapshots.json до сравнения. Порог геометрии и точное сравнение стилей сохранены.

После успешного visual parity зависимости Vue/Pinia/Vite/plugin-vue перенесены в основной package.json/lockfile. Probe использует корневой npm ci и `node prototypes/vue/build.cjs`; отдельный lockfile удалён. Esbuild 0.25.12 остаётся для runtime, Vite использует вложенный esbuild 0.28.2. Новый npm ci и все CI должны подтвердить корректность объединённого lockfile. Production UI пока остаётся Vanilla.

SFC, Pinia store и Vue composition root перенесены в `src/app/privacy/ui/`. Прототип собирает именно эти исходники, а не копию страницы. До атомарного переключения production временный явный preview inventory проверяет покрытие нового UI отдельно и запрещает его присутствие в прежнем module graph. Этот inventory подлежит удалению при cutover.

### Production cutover

Privacy production entry теперь `src/app/privacy/ui/index.ts`. Основная сборка компилирует Vue через Vite, остальные шесть entrypoints — через прежний esbuild. Probe проверяет точную копию production и создаёт отдельную Vanilla reference из `tests/browser/privacy-vanilla.ts`/`.html`; обе копии остаются в artifacts. Сравнение сохраняет прежние 16 сценариев и точность. Переходный preview inventory удалён. Исторические результаты выше относятся к этапам до cutover.
