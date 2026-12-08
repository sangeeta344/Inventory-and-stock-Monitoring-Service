import test from 'node:test';
import assert from 'node:assert/strict';
import { formatMoney } from '../src/utils/csvExport.js';

test('Store money formatter formats currency values consistently', () => {
  assert.equal(formatMoney(15.5), '$15.50');
  assert.equal(formatMoney(0, '₹'), '₹0.00');
});
