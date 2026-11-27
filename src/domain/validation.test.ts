import assert from 'node:assert/strict';
import test from 'node:test';
import { validateScanInput } from './validation';

test('accepts valid P2PKH target and hex range when authorized', () => {
  const outcome = validateScanInput({
    label: 'Vector Test',
    addressInput: '1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH',
    startHexInput: '1',
    endHexInput: '10',
    mode: 'NORMAL',
    workerCount: 2,
    maxCores: 4,
    authorizationConfirmed: true,
    source: 'USER_CUSTOM',
  });

  assert.equal(outcome.isValid, true);
  assert.ok(outcome.request !== null);
  assert.equal(outcome.feasibilityWarning, null);
});

test('rejects inverted range and missing authorization', () => {
  const outcome = validateScanInput({
    label: 'Bad Range',
    addressInput: '1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH',
    startHexInput: '20',
    endHexInput: '10',
    mode: 'TURBO',
    workerCount: 4,
    maxCores: 4,
    authorizationConfirmed: false,
    source: 'USER_CUSTOM',
  });

  assert.equal(outcome.isValid, false);
  assert.ok(outcome.endHexError !== null);
  assert.ok(outcome.authorizationError !== null);
});

test('emits feasibility warning for large ranges', () => {
  const outcome = validateScanInput({
    label: 'Puzzle 71',
    addressInput: '1PWo3JeB9jrGwfHDNpdGK54CRas7fsVzXU',
    startHexInput: '400000000000000000',
    endHexInput: '7fffffffffffffffff',
    mode: 'ULTRA',
    workerCount: 4,
    maxCores: 4,
    authorizationConfirmed: true,
    source: 'BUNDLED_ACTIVE',
  });

  assert.equal(outcome.isValid, true);
  assert.ok(outcome.feasibilityWarning !== null);
});
