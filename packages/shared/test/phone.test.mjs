/**
 * Контракт нормализации телефона и хэширования контактов.
 *
 * Тесты гоняются по собранному пакету (`dist`), то есть проверяют ровно то,
 * что увидит мобильный клиент: публичный экспорт @messenger/shared.
 *
 * Запуск: pnpm --filter @messenger/shared test
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  CONTACT_HASH_PROTOCOL_VERSION,
  CONTACT_HASH_SALT,
  Limits,
  WsEvents,
  contactHashInput,
  normalizePhone,
} from '../dist/index.js';

test('публичные контракты для фронта и бэка на месте', () => {
  assert.equal(WsEvents.RoomDeleted, 'room:deleted');
  assert.equal(Limits.contactsMaxHashes, 1000);
  assert.equal(typeof normalizePhone, 'function');
  assert.equal(typeof contactHashInput, 'function');
});

test('normalizePhone: примеры из ТЗ', () => {
  assert.equal(normalizePhone('+7 900 123-45-67'), '+79001234567');
  assert.equal(normalizePhone('89001234567'), '+79001234567');
  assert.equal(normalizePhone('9001234567'), '+79001234567');
});

test('normalizePhone: форматирование не важно', () => {
  assert.equal(normalizePhone('8 (900) 123-45-67'), '+79001234567');
  assert.equal(normalizePhone('+7 (900) 123 45 67'), '+79001234567');
  assert.equal(normalizePhone('8-900-123-45-67'), '+79001234567');
  assert.equal(normalizePhone('  +7-900-123-45-67  '), '+79001234567');
  assert.equal(normalizePhone('7 900 123 45 67'), '+79001234567');
  assert.equal(normalizePhone('+79001234567'), '+79001234567');
});

test('normalizePhone: мусор вокруг цифр отбрасывается', () => {
  assert.equal(normalizePhone('тел. 900 123-45-67'), '+79001234567');
});

test('normalizePhone: международные номера с + сохраняют код страны', () => {
  assert.equal(normalizePhone('+375 29 123-45-67'), '+375291234567');
  assert.equal(normalizePhone('+1 (415) 555-2671'), '+14155552671');
});

test('normalizePhone: идемпотентна', () => {
  for (const phone of ['+7 900 123-45-67', '89001234567', '9001234567', '+375291234567']) {
    const once = normalizePhone(phone);
    assert.equal(normalizePhone(once), once);
  }
});

test('normalizePhone: некорректные номера отклоняются', () => {
  const invalid = [
    '',
    '   ',
    'abc',
    '+',
    '12345',
    '900123456', // 9 цифр
    '90012345678', // 11 цифр, но не 7/8
    '4951234567', // 10 цифр, но не мобильный (не 9)
    '+1234567890123456', // больше 15 цифр
  ];
  for (const phone of invalid) {
    assert.throws(() => normalizePhone(phone), /Некорректный номер телефона/, phone);
  }
});

test('normalizePhone: не строка — ошибка', () => {
  assert.throws(() => normalizePhone(null), /Некорректный номер телефона/);
  assert.throws(() => normalizePhone(79001234567), /Некорректный номер телефона/);
});

test('contactHashInput: точный формат строки', () => {
  assert.equal(CONTACT_HASH_PROTOCOL_VERSION, 'v1');
  assert.equal(contactHashInput('+7 900 123-45-67'), `v1:${CONTACT_HASH_SALT}:+79001234567`);
  // Разные записи одного номера дают одну и ту же строку.
  assert.equal(contactHashInput('8 900 123 45 67'), contactHashInput('9001234567'));
});

test('contactHashInput: sha256 в hex — эталонное значение', () => {
  // Значение зафиксировано, чтобы случайно не поменять формулу: клиент
  // и сервер обязаны считать одинаково.
  const expected = '3f142d02faa2c7da14ba9e31f4390a048b31007a6282d57f493abe35a7f84684';
  const actual = createHash('sha256').update(contactHashInput('+7 900 123-45-67')).digest('hex');
  assert.equal(actual, expected);
  assert.match(actual, /^[0-9a-f]{64}$/);
});
