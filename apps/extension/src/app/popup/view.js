'use strict';

function createPopupView() {
  const $ = (selector) => document.querySelector(selector);
  let checksKey = null;
  let logsKey = null;

  function setText(selector, value) {
    const node = $(selector);
    if (node.textContent !== value) node.textContent = value;
  }

  function renderStatus(status, busy, settings, problem) {
    const active = status.mode !== 'stopped';
    const paused = status.mode === 'paused';
    const initial = !status.reason || status.reason === 'Запуск ещё не выполнялся';
    const completed = status.reason?.startsWith('Найдено стоп-слово');
    let heading = status.phase;
    let description = status.reason || '';
    let tone = 'idle';

    if (paused) {
      heading = 'Пауза';
      description = 'Отправка приостановлена. Продолжите, когда будете готовы.';
      tone = 'paused';
    } else if (active) {
      tone = 'active';
      description =
        status.phase === 'Ожидание генерации'
          ? 'Ожидаем следующий ответ ChatGPT.'
          : status.phase === 'Генерация'
            ? 'Продолжим после завершения ответа.'
            : status.phase === 'Задержка перед продолжением'
              ? `После ответа ждём ${(status.settings?.delay ?? settings.delay) / 1000} сек. перед отправкой.`
              : 'Проверяем состояние чата.';
    } else if (problem && (initial || status.reason?.startsWith('Проверка чата не пройдена'))) {
      heading = 'Требуется внимание';
      description = problem.detail;
      tone = 'warning';
    } else if (completed) {
      heading = 'Задача завершена';
      description = 'В последней строке ответа найдено стоп-слово.';
      tone = 'success';
    } else if (initial) {
      heading = 'Готов к запуску';
      description = 'Запустите расширение — оно продолжит диалог после следующего ответа.';
    } else {
      heading = 'Остановлено';
      tone = problem ? 'warning' : 'idle';
    }

    setText('#phase', heading);
    setText('#reason', description);
    $('#status-icon').dataset.tone = tone;
    $('#status-icon').textContent = tone === 'warning' ? '!' : tone === 'success' ? '✓' : '●';
    $('#route').textContent =
      status.route && /\/c\/[^/]+\/?$/.test(status.route) ? 'Текущий чат' : 'Новый чат';
    $('#count').textContent =
      active || status.iterations ? `${status.iterations} / ${status.maxIterations} отправок` : '';
    $('#progress').hidden = !active && !status.iterations;
    $('#progress').max = status.maxIterations;
    $('#progress').value = status.iterations;
    $('#start').hidden = active;
    $('#start').disabled = busy || Boolean(problem);
    $('#pause').hidden = !active;
    $('#pause').disabled = busy || !['running', 'paused'].includes(status.mode);
    $('#pause').textContent = paused ? 'Продолжить' : 'Пауза';
    $('#stop').hidden = !active;
    $('#stop').disabled = busy;
    let confidence = 'Готовность проверена предварительно.';
    if (status.attemptUncertain)
      confidence = active
        ? 'Ожидаем подтверждение отправки.'
        : 'Отправка не подтверждена. Проверьте чат.';
    else if (status.verified) confidence = 'Отправка подтверждена интерфейсом.';
    else if (problem) confidence = 'Проверьте чат и попробуйте снова.';
    setText('#confidence', confidence);
  }

  function renderParameters(status, settings) {
    const active = status.mode !== 'stopped';
    const shown = active
      ? { ...settings, ...status.settings, maxIterations: status.maxIterations }
      : settings;
    $('#param-message').textContent = shown.message;
    $('#param-message').title = shown.message;
    $('#param-delay').textContent = `${shown.delay / 1000} сек.`;
    $('#param-stop').textContent = shown.stopWord;
    $('#param-stop').title = shown.stopWord;
    $('#param-limit').textContent = `${shown.maxIterations} отправок`;
  }

  function renderChecks(checks, problem) {
    setText('#checks-summary', problem ? 'Есть проблема' : '');
    const key = JSON.stringify(checks);
    if (key === checksKey) return;
    checksKey = key;
    const list = $('#checks');
    list.replaceChildren();
    for (const check of checks) {
      const li = document.createElement('li');
      const icon = document.createElement('span');
      const text = document.createElement('span');
      const title = document.createElement('strong');
      const detail = document.createElement('span');
      icon.className = `check-icon check-${check.state}`;
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = check.state === 'ok' ? '✓' : check.state === 'bad' ? '!' : '·';
      title.textContent = check.label;
      detail.textContent = check.detail;
      text.append(title, detail);
      li.append(icon, text);
      list.append(li);
    }
  }

  function renderLogs(logs) {
    const key = JSON.stringify(logs);
    if (key === logsKey) return;
    logsKey = key;
    const log = $('#log');
    const scrollTop = log.scrollTop;
    log.replaceChildren();
    for (const entry of [...logs].reverse()) {
      const li = document.createElement('li');
      const time = document.createElement('time');
      const message = document.createElement('span');
      time.textContent = new Date(entry.time).toLocaleTimeString();
      message.textContent = entry.message;
      li.append(time, message);
      log.append(li);
    }
    if (!logs.length) {
      const li = document.createElement('li');
      li.textContent = 'Событий пока нет.';
      log.append(li);
    }
    log.scrollTop = scrollTop;
  }

  function render(status, busy, settings) {
    const problem = status.checks.find((check) => check.state === 'bad');
    renderStatus(status, busy, settings, problem);
    renderParameters(status, settings);
    renderChecks(status.checks, problem);
    renderLogs(status.logs);
  }

  function fail(message) {
    $('#phase').textContent = 'Не удалось подключиться';
    $('#reason').textContent = message;
    $('#status-icon').dataset.tone = 'warning';
    $('#status-icon').textContent = '!';
    $('#start').hidden = false;
    $('#start').disabled = true;
    $('#pause').hidden = true;
    $('#stop').hidden = true;
    $('#confidence').textContent = '';
    $('#progress').hidden = true;
    setText('#count', '');
  }
  return { render, fail };
}
