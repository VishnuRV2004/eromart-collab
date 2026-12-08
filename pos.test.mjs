import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialState, createOrder, amount, addLine, makeTicket, settle } from './app/pos.mjs';

test('table order sends incremental tickets, records cash and preserves receipt prices', () => {
  const item = { id: 'M11', name: 'Idli plate', price: 6000, active: true };
  const state = initialState([item]);
  state.taxBasisPoints = 500;
  const order = createOrder('Dine-in', 'T01');
  state.orders.push(order);
  addLine(order, item);
  assert.equal(makeTicket(state, order).lines[0].qty, 1);
  assert.throws(() => makeTicket(state, order), /another kitchen ticket/);
  addLine(order, item);
  assert.equal(makeTicket(state, order).lines[0].qty, 1);
  assert.deepEqual(amount(order, 500), { subtotal: 12000, tax: 600, total: 12600 });
  assert.throws(() => settle(state, order, 'Cash', 12500), /cover the total/);
  const receipt = settle(state, order, 'Cash', 15000);
  assert.equal(receipt.change, 2400);
  assert.equal(receipt.table, 'T01');
  assert.equal(state.orders.length, 0);
  item.price = 7000;
  assert.equal(receipt.lines[0].price, 6000);
  assert.throws(() => settle(state, order, 'Cash', 15000), /already been paid/);
});
