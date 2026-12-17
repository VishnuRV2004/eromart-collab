import assert from "node:assert/strict";
import { test } from "node:test";
import {
  initialState,
  amount,
  advanceTicket,
  saveIngredient,
  saveRecipe,
} from "./app/pos.mjs";
import {
  ensureDining,
  seatDiningTable,
  tableOrder,
  previewDiningTake,
  saveDiningTake,
  setDiningBillingEntry,
  transferDiningOrder,
  sendDiningKot,
} from "./app/tables-model.mjs";
import {
  addBillingItem,
  issueBillingBill,
  reopenBillingBill,
  payBillingOrder,
  setBillingDiscount,
  setBillingTax,
  sendBillingKot,
} from "./app/billing-model.mjs";
import { createBackup, readBackup } from "./app/backup.mjs";

const shop = () => {
  const s = initialState([
    {
      id: "A",
      name: "Bread",
      price: 10001,
      stock: 10,
      active: true,
      category: "Breads",
    },
    {
      id: "B",
      name: "Coffee",
      price: 5505,
      active: true,
      category: "Drinks",
      taxBasisPoints: 1800,
    },
    { id: "C", name: "Paused", price: 1000, active: false, category: "Drinks" },
  ]);
  ensureDining(s);
  return s;
};
const seat = (s, id = "T01") => seatDiningTable(s, id, 2, "Arun");
const items = (qty) => [{ id: "A", qty }];

test("take-order estimates include the saved order, draft additions and exact tax without mutating any records", () => {
  const s = shop(),
    o = seat(s);
  saveDiningTake(s, "T01", items(1), "First note");
  setBillingDiscount(s, o.id, "1.01");
  setBillingTax(s, o.id, "5");
  const before = structuredClone(s);
  const estimate = previewDiningTake(
    s,
    "T01",
    [
      { id: "A", qty: 2 },
      { id: "B", qty: 1 },
    ],
    "New note",
    o.id,
  );
  assert.deepEqual(s, before);
  assert.equal(estimate.count, 4);
  assert.equal(estimate.order.note, "New note");
  assert.equal(estimate.order.billingEntry, "order");
  assert.equal(estimate.totals.subtotal, 35508);
  assert.equal(estimate.totals.discount, 101);
  assert.equal(estimate.totals.tax, 1770);
  assert.equal(estimate.totals.total, 37177);
  assert.equal(
    estimate.order.lines.find((l) => l.id === "B").taxBasisPoints,
    500,
  );
});
test("saving an order saves quantities and notes without tickets, receipts or premature stock deductions", () => {
  const s = shop(),
    o = seat(s),
    result = saveDiningTake(s, "T01", items(2), "Pack separately", false, o.id);
  assert.equal(result.ticket, undefined);
  assert.equal(result.order, o);
  assert.equal(o.lines[0].qty, 2);
  assert.equal(o.lines[0].sent, 0);
  assert.equal(o.billingEntry, "order");
  assert.equal(o.note, "Pack separately");
  assert.equal(s.tickets.length, 0);
  assert.equal(s.receipts.length, 0);
  assert.equal(s.menu[0].stock, 10);
});

test("both KOT entry points recheck stock when availability changes after saving a draft", () => {
  const s = shop(),
    o = seat(s);
  saveDiningTake(s, "T01", items(3), "");
  s.menu[0].stock = 2;
  const before = structuredClone(s);
  assert.throws(() => sendDiningKot(s, "T01"));
  assert.deepEqual(s, before);
  assert.throws(() => sendBillingKot(s, o.id));
  assert.deepEqual(s, before);
});
test("sending from Take order includes saved unsent items and new additions exactly once", () => {
  const s = shop(),
    o = seat(s);
  saveDiningTake(s, "T01", items(2), "Saved");
  const first = saveDiningTake(s, "T01", items(1), "First KOT", true, o.id);
  assert.equal(first.ticket.lines[0].qty, 3);
  assert.equal(first.ticket.note, "First KOT");
  assert.equal(o.lines[0].sent, 3);
  const second = saveDiningTake(s, "T01", items(2), "Second KOT", true, o.id);
  assert.equal(second.ticket.lines[0].qty, 2);
  assert.equal(second.ticket.note, "Second KOT");
  assert.equal(first.ticket.lines[0].qty, 3);
  assert.equal(first.ticket.note, "First KOT");
  assert.equal(o.lines[0].qty, 5);
  assert.equal(s.tickets.length, 2);
  const before = structuredClone(s);
  assert.throws(
    () => saveDiningTake(s, "T01", [], "No new quantities", true, o.id),
    /No new items/,
  );
  assert.deepEqual(s, before);
});
test("invalid draft quantities, paused products, overdrafts and notes leave the live table untouched", () => {
  const s = shop(),
    o = seat(s),
    before = structuredClone(s);
  for (const qty of [-1, 0.5, 100, NaN, Infinity]) {
    assert.throws(
      () => saveDiningTake(s, "T01", items(qty), "", false, o.id),
      /whole quantities/,
    );
    assert.deepEqual(s, before);
  }
  for (const row of [
    { id: "A", qty: 11 },
    { id: "missing", qty: 1 },
    { id: "C", qty: 1 },
  ]) {
    assert.throws(() => saveDiningTake(s, "T01", [row], "", false, o.id));
    assert.deepEqual(s, before);
  }
  assert.throws(
    () =>
      saveDiningTake(
        s,
        "T01",
        [
          { id: "A", qty: 1 },
          { id: "A", qty: 2 },
        ],
        "",
        false,
        o.id,
      ),
    /whole quantities/,
  );
  assert.throws(
    () => saveDiningTake(s, "T01", items(1), "x".repeat(181), false, o.id),
    /180/,
  );
  assert.deepEqual(s, before);
  assert.throws(
    () => saveDiningTake(s, "T01", items(0), "", false, o.id),
    /Add items/,
  );
});
test("a draft cannot be applied to a new party, an issued bill, or a locked payment", () => {
  const s = shop(),
    o = seat(s);
  assert.throws(
    () => saveDiningTake(s, "T01", items(1), "", false, "older-order"),
    /order changed/,
  );
  assert.equal(o.lines.length, 0);
  saveDiningTake(s, "T01", items(1), "", true, o.id);
  issueBillingBill(s, o.id);
  const before = structuredClone(s);
  assert.throws(
    () => saveDiningTake(s, "T01", items(1), "", false, o.id),
    /Reopen/,
  );
  assert.deepEqual(s, before);
  reopenBillingBill(s, o.id);
  o.gateway = { id: "pending" };
  assert.throws(
    () => saveDiningTake(s, "T01", items(1), "", false, o.id),
    /online payment/,
  );
});
test("direct billing issues and settles without a KOT while retaining the unpaid-bill step", () => {
  const s = shop(),
    o = seat(s);
  setDiningBillingEntry(s, "T01", "direct");
  addBillingItem(s, o.id, "A");
  assert.throws(
    () => payBillingOrder(s, o.id, { method: "Cash", received: "200" }),
    /unpaid bill/,
  );
  issueBillingBill(s, o.id);
  assert.equal(s.tickets.length, 0);
  assert.throws(() => sendDiningKot(s, "T01"), /Reopen/);
  assert.equal(s.receipts.length, 0);
  assert.equal(s.menu[0].stock, 10);
  const r = payBillingOrder(s, o.id, { method: "Cash", received: "200" });
  assert.equal(r.billingEntry, "direct");
  assert.equal(r.change, 9999);
  assert.equal(s.menu[0].stock, 9);
  assert.equal(s.dining.tables[0].status, "cleaning");
  assert.throws(
    () => payBillingOrder(s, o.id, { method: "Cash", received: "200" }),
    /no longer open/,
  );
});
test("take-order billing cannot bypass unsent kitchen items by opening Billing or toggling the issued flag", () => {
  const s = shop(),
    o = seat(s);
  saveDiningTake(s, "T01", items(1), "");
  assert.throws(() => issueBillingBill(s, o.id), /pending KOT/);
  o.billRequested = true;
  assert.throws(
    () => payBillingOrder(s, o.id, { method: "UPI" }),
    /pending KOT/,
  );
  delete o.billRequested;
  assert.throws(
    () => setDiningBillingEntry(s, "T01", "direct"),
    /billing mode/,
  );
  saveDiningTake(s, "T01", items(1), "Send together", true, o.id);
  issueBillingBill(s, o.id);
  const r = payBillingOrder(s, o.id, {
    method: "Split",
    split: { Cash: "100", UPI: "100.02" },
  });
  assert.equal(r.billingEntry, "order");
  assert.equal(r.total, 20002);
  assert.equal(s.tickets.length, 1);
  assert.equal(s.tickets[0].lines[0].qty, 2);
  assert.equal(s.menu[0].stock, 8);
  assert.equal(s.dining.tables[0].status, "cleaning");
});
test("direct and take-order modes can be chosen on an empty table without converting existing direct items", () => {
  const s = shop(),
    o = seat(s);
  setDiningBillingEntry(s, "T01", "direct");
  setDiningBillingEntry(s, "T01", "order");
  setDiningBillingEntry(s, "T01", "direct");
  addBillingItem(s, o.id, "A");
  const before = structuredClone(s);
  assert.throws(
    () => saveDiningTake(s, "T01", items(1), "", false, o.id),
    /direct-billing/,
  );
  assert.deepEqual(s, before);
  assert.throws(() => setDiningBillingEntry(s, "T01", "order"), /billing mode/);
});
test("recipe ingredients are issued on kitchen readiness and not again when a take-order bill is paid", () => {
  const s = shop();
  saveIngredient(s, "Coffee beans", "g");
  const ingredient = s.ingredients[0];
  ingredient.stock = 1000;
  saveRecipe(s, "B", [{ id: ingredient.id, qty: 20 }]);
  const o = seat(s);
  const { ticket } = saveDiningTake(
    s,
    "T01",
    [{ id: "B", qty: 2 }],
    "No sugar",
    true,
    o.id,
  );
  assert.equal(ingredient.stock, 1000);
  advanceTicket(s, ticket.id);
  advanceTicket(s, ticket.id);
  assert.equal(ingredient.stock, 960);
  const preview = previewDiningTake(s, "T01", [], "No sugar", o.id);
  assert.equal(preview.count, 2);
  assert.equal(ingredient.stock, 960);
  issueBillingBill(s, o.id);
  payBillingOrder(s, o.id, { method: "Card" });
  assert.equal(ingredient.stock, 960);
});
test("combined ingredient demand is validated across every selected product before save or KOT creation", () => {
  const s = shop();
  delete s.menu[0].stock;
  saveIngredient(s, "Shared flour", "g");
  s.ingredients[0].stock = 100;
  saveRecipe(s, "A", [{ id: s.ingredients[0].id, qty: 20 }]);
  saveRecipe(s, "B", [{ id: s.ingredients[0].id, qty: 20 }]);
  const o = seat(s),
    before = structuredClone(s);
  assert.throws(() =>
    saveDiningTake(
      s,
      "T01",
      [
        { id: "A", qty: 3 },
        { id: "B", qty: 3 },
      ],
      "",
      true,
      o.id,
    ),
  );
  assert.deepEqual(s, before);
});
test("items excluded from kitchen preparation remain billable through Take order without an empty KOT", () => {
  const s = shop();
  s.menu[0].station = "No kitchen ticket";
  const o = seat(s);
  saveDiningTake(s, "T01", items(1), "");
  const preview = previewDiningTake(s, "T01", [], "", o.id);
  assert.equal(preview.pending, false);
  assert.throws(
    () => saveDiningTake(s, "T01", [], "", true, o.id),
    /No new items/,
  );
  issueBillingBill(s, o.id);
  payBillingOrder(s, o.id, { method: "UPI" });
  assert.equal(s.tickets.length, 0);
});
test("transfers, merges and backups retain the take-order mode and do not offer a KOT bypass", () => {
  const s = shop(),
    source = seat(s),
    destination = seat(s, "T02");
  saveDiningTake(s, "T01", items(1), "");
  setDiningBillingEntry(s, "T02", "direct");
  addBillingItem(s, destination.id, "A");
  transferDiningOrder(s, "T01", "T02", true);
  assert.equal(destination.billingEntry, "order");
  assert.throws(() => issueBillingBill(s, destination.id), /pending KOT/);
  assert.equal(tableOrder(s, "T01"), undefined);
  const restored = readBackup(createBackup(s)).state;
  assert.equal(restored.orders[0].billingEntry, "order");
  assert.equal(restored.orders[0].id, destination.id);
  assert.equal(amount(destination, 0).total, 20002);
});
