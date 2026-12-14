import assert from "node:assert/strict";
import { test } from "node:test";
import {
  initialState,
  openOrder,
  makeTicket,
  advanceTicket,
  saveIngredient,
  saveRecipe,
  refundBill,
} from "./app/pos.mjs";
import { quickPurchase } from "./app/kitchen.mjs";
import {
  ensureDining,
  tableOrder,
  tableStatus,
  saveDiningTable,
  saveDiningSection,
  deleteDiningSection,
  deleteDiningTable,
  setDiningStatus,
  reserveDiningTable,
  cancelDiningReservation,
  seatDiningTable,
  addDiningItems,
  sendDiningKot,
  requestDiningBill,
  cancelEmptyDiningOrder,
  transferDiningOrder,
  settleDiningBill,
  moveDiningTable,
} from "./app/tables-model.mjs";

const fresh = () => {
  const state = initialState([
    { id: "dish", name: "Dish", active: true, price: 10001 },
  ]);
  ensureDining(state);
  return state;
};
const table = (state, id) => state.dining.tables.find((row) => row.id === id);
const seat = (state, id, guests = 1) =>
  seatDiningTable(state, id, guests, "Arun");
const add = (state, id, qty = 1) =>
  addDiningItems(state, id, [{ id: "dish", qty }]);

test("table and section editing persist stable identifiers and validate capacity and uniqueness", () => {
  const state = fresh();
  saveDiningSection(state, "", "Upstairs");
  const section = state.dining.sections.at(-1).id;
  saveDiningTable(state, "", {
    name: "Family booth",
    section,
    seats: 6,
    shape: "round",
  });
  const created = state.dining.tables.at(-1);
  assert.equal(created.id, "T13");
  assert.throws(() => deleteDiningSection(state, section), /Move or remove/);
  assert.throws(
    () =>
      saveDiningTable(state, "", {
        name: "t01",
        section,
        seats: 2,
        shape: "round",
      }),
    /already exists/,
  );
  seat(state, created.id, 5);
  assert.throws(
    () =>
      saveDiningTable(state, created.id, {
        name: "Family booth",
        section,
        seats: 4,
        shape: "round",
      }),
    /current party/,
  );
  assert.throws(() => deleteDiningTable(state, created.id), /Active tables/);
  cancelEmptyDiningOrder(state, created.id);
  deleteDiningTable(state, created.id);
  deleteDiningSection(state, section);
  saveDiningTable(state, "", {
    name: "New booth",
    section: "main",
    seats: 4,
    shape: "rectangle",
  });
  assert.equal(state.dining.tables.at(-1).id, "T14");
  moveDiningTable(state, "T14", -5, 120);
  assert.deepEqual([table(state, "T14").x, table(state, "T14").y], [0, 100]);
  assert.deepEqual(JSON.parse(JSON.stringify(state)).dining, state.dining);
});

test("reservation and seating guards cover party size, occupied tables, disabled tables and held tables", () => {
  const state = fresh(),
    reservation = {
      name: "Guest",
      guests: 2,
      time: new Date(Date.now() + 3600000).toISOString(),
      contact: "123",
    };
  reserveDiningTable(state, "T03", reservation);
  assert.equal(tableStatus(state, table(state, "T03")), "reserved");
  assert.throws(() => openOrder(state, "Dine-in", "T03"), /not ready/);
  assert.throws(() => seat(state, "T03", 3), /capacity/);
  seat(state, "T03", 2);
  assert.equal(table(state, "T03").reservation, undefined);
  assert.equal(tableStatus(state, table(state, "T03")), "occupied");
  assert.throws(() => seat(state, "T03"), /not available/);
  assert.throws(
    () => reserveDiningTable(state, "T03", reservation),
    /not available/,
  );
  setDiningStatus(state, "T01", "disabled");
  assert.throws(() => seat(state, "T01"), /not available/);
  reserveDiningTable(state, "T04", reservation);
  cancelDiningReservation(state, "T04");
  assert.equal(tableStatus(state, table(state, "T04")), "available");
  assert.throws(
    () => reserveDiningTable(state, "T04", { ...reservation, time: "invalid" }),
    /future date/,
  );
});

test("table transfers carry bills and active KOTs and require cleaning at the source", () => {
  const state = fresh(),
    order = seat(state, "T01", 3);
  add(state, "T01", 2);
  const ticket = sendDiningKot(state, "T01");
  assert.throws(() => transferDiningOrder(state, "T01", "T03"), /eligible/);
  transferDiningOrder(state, "T01", "T06");
  assert.equal(tableOrder(state, "T06").id, order.id);
  assert.equal(ticket.table, "T06");
  assert.equal(table(state, "T01").status, "cleaning");
  assert.equal(order.lines[0].sent, 2);
  assert.throws(() => seat(state, "T01"), /not available/);
  setDiningStatus(state, "T01", "available");
  seat(state, "T01");
});

test("merged prepared orders keep one product ledger, preparation costs and refundable quantities", () => {
  const state = fresh();
  saveIngredient(state, "Dough", "g");
  const ingredient = state.ingredients[0];
  quickPurchase(
    state,
    ingredient.id,
    "main",
    1000,
    10000,
    "Opening",
    "opening",
  );
  saveRecipe(state, "dish", [{ id: ingredient.id, qty: 100 }]);
  const source = seat(state, "T01");
  add(state, "T01", 2);
  const first = sendDiningKot(state, "T01");
  advanceTicket(state, first.id);
  advanceTicket(state, first.id);
  const destination = seat(state, "T02");
  add(state, "T02");
  const second = sendDiningKot(state, "T02");
  advanceTicket(state, second.id);
  advanceTicket(state, second.id);
  assert.equal(ingredient.stock, 700);
  transferDiningOrder(state, "T01", "T02", true);
  assert.equal(
    state.orders.some((row) => row.id === source.id),
    false,
  );
  assert.equal(first.orderId, destination.id);
  assert.equal(first.table, "T02");
  assert.equal(destination.lines.length, 1);
  assert.equal(destination.lines[0].qty, 3);
  assert.equal(destination.lines[0].sent, 3);
  assert.equal(destination.guests, 2);
  add(state, "T02");
  const pending = sendDiningKot(state, "T02");
  advanceTicket(state, pending.id);
  advanceTicket(state, pending.id);
  assert.equal(ingredient.stock, 600);
  const receipt = settleDiningBill(state, "T02", "UPI");
  assert.equal(ingredient.stock, 600);
  assert.equal(receipt.lines[0].qty, 4);
  assert.equal(
    receipt.lines[0].inventoryUses.reduce((sum, use) => sum + use.qty, 0),
    4,
  );
  refundBill(
    state,
    receipt.id,
    "Return",
    false,
    true,
    new Map([["dish", 1]]),
    "return",
    true,
  );
  assert.equal(ingredient.stock, 600);
  assert.equal(state.refunds[0].lines[0].qty, 1);
});

test("billing requires KOTs, preserves tax and discount totals, and records a receipt before cleaning", () => {
  const state = fresh(),
    order = seat(state, "T01");
  add(state, "T01", 3);
  order.discount = 101;
  order.taxBasisPoints = 500;
  assert.throws(() => requestDiningBill(state, "T01"), /pending KOT/);
  assert.throws(() => settleDiningBill(state, "T01", "UPI"), /pending KOT/);
  sendDiningKot(state, "T01");
  requestDiningBill(state, "T01");
  assert.equal(tableStatus(state, table(state, "T01")), "bill");
  requestDiningBill(state, "T01");
  assert.equal(tableStatus(state, table(state, "T01")), "occupied");
  const receipt = settleDiningBill(state, "T01", "Cash");
  assert.equal(receipt.total, 31397);
  assert.equal(receipt.discount, 101);
  assert.equal(receipt.tax, 1495);
  assert.equal(state.receipts[0], receipt);
  assert.equal(tableOrder(state, "T01"), undefined);
  assert.equal(tableStatus(state, table(state, "T01")), "cleaning");
  assert.throws(() => settleDiningBill(state, "T01", "Cash"), /no open order/);
});

test("payment locks and incompatible merging reject before moving tickets or quantities", () => {
  const state = fresh(),
    source = seat(state, "T01"),
    destination = seat(state, "T02");
  add(state, "T01");
  add(state, "T02");
  const ticket = makeTicket(state, source);
  destination.lines[0].price++;
  assert.throws(
    () => transferDiningOrder(state, "T01", "T02", true),
    /different prices/,
  );
  assert.equal(ticket.orderId, source.id);
  assert.equal(source.lines[0].qty, 1);
  assert.equal(destination.lines[0].qty, 1);
  source.gateway = { id: "pending" };
  assert.throws(() => add(state, "T01"), /online payment/);
  assert.throws(
    () => transferDiningOrder(state, "T01", "T04"),
    /online payment/,
  );
  assert.throws(() => cancelEmptyDiningOrder(state, "T01"), /online payment/);
});
