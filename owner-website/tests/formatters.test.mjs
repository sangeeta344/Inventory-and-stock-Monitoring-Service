import test from 'node:test';
import assert from 'node:assert/strict';
import { formatMoney, formatPercent, DATE_PRESETS } from '../src/utils/formatters.js';

test('Owner formatters format positive, negative, and percentage values cleanly', () => {
  assert.equal(formatMoney(1250.5), '$1,250.50');
  assert.equal(formatMoney(-42.1), '-$42.10');
  assert.equal(formatPercent(24.567), '24.57%');
  assert.ok(DATE_PRESETS.some((p) => p.id === 'last30days'));
});
