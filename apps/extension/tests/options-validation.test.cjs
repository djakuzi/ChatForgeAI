'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { firstInvalidOptionsField, optionsFieldIsInvalid, optionsFieldError, optionsErrorSection } =
  loadTestModule('src/app/view/options/options-validation.ts');

function field(name, overrides = {}) {
  return {
    name,
    value: 'value',
    disabled: false,
    willValidate: true,
    validity: { valid: true },
    validationMessage: '',
    ...overrides,
  };
}

test('Options validation preserves native constraints and rejects blank Classic text', () => {
  assert.equal(optionsFieldIsInvalid(field('message', { value: '  ' })), true);
  assert.equal(optionsFieldIsInvalid(field('stopWord', { value: '' })), true);
  assert.equal(optionsFieldIsInvalid(field('smartGuidance', { value: '' })), false);
  assert.equal(optionsFieldIsInvalid(field('delay', { validity: { valid: false } })), true);
});

test('Options validation selects the first eligible invalid field in DOM order', () => {
  const invalid = { validity: { valid: false } };
  const expected = field('delay', invalid);
  assert.equal(
    firstInvalidOptionsField([
      field('', invalid),
      field('disabled', { ...invalid, disabled: true }),
      field('button', { ...invalid, willValidate: false }),
      field('message'),
      expected,
      field('stopWord', invalid),
    ]),
    expected,
  );
  assert.equal(firstInvalidOptionsField([field('message')]), undefined);
});

test('Options validation keeps localized messages and native fallback', () => {
  assert.equal(optionsFieldError(field('message')), 'Введите сообщение в одной строке.');
  assert.equal(
    optionsFieldError(field('other', { validationMessage: 'Native error' })),
    'Native error',
  );
  assert.equal(optionsFieldError(field('other')), 'Проверьте значение.');
});

test('Options domain errors retain existing section priority and fallback', () => {
  assert.equal(optionsErrorSection('Маркер и шаблон'), '#markers-title');
  assert.equal(optionsErrorSection('Неизвестная переменная'), '#prompts-title');
  assert.equal(optionsErrorSection('Стратегия'), '#prompts-title');
  assert.equal(optionsErrorSection('Интервал ожидания'), '#smart-title');
  assert.equal(optionsErrorSection('Лимиты Smart Task'), '#smart-title');
  assert.equal(optionsErrorSection('Лимит времени'), '#limits-title');
  assert.equal(optionsErrorSection('Лимит отправок'), '#limits-title');
  assert.equal(optionsErrorSection('Другая ошибка'), null);
});
