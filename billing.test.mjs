import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import {
  initialState,
  openOrder,
  addLine,
  amount,
  confirmPreparation,
  saveIngredient,
  saveRecipe,
  saveCustomer,
} from "./app/pos.mjs";
import { sensitiveChanges } from "./app/staff.mjs";
import { ensureDining, seatDiningTable } from "./app/tables-model.mjs";
import { saveCombo, addCombo } from "./app/combos.mjs";
import { createBackup, readBackup } from "./app/backup.mjs";
import {
  billingMoney,
  billingProducts,
  billingOrder,
  newBillingOrder,
  addBillingItem,
  decreaseBillingItem,
  clearBillingUnsent,
  setBillingDiscount,
  setBillingTax,
  setBillingNote,
  sendBillingKot,
  cancelBillingSent,
  saveBillingCustomer,
  issueBillingBill,
  reopenBillingBill,
  billingCashOptions,
  payBillingOrder,
  billingAvailability,
} from "./app/billing-model.mjs";

const shop = () =>
  initialState([
    {
      id: "A",
      name: "Bread",
      price: 10001,
      stock: 10,
      active: true,
      category: "Breads",
      diet: "veg",
      barcode: "123456",
      printName: "Milk bread",
    },
    {
      id: "B",
      name: "Coffee",
      price: 5505,
      active: true,
      category: "Drinks",
      diet: "vegan",
      taxBasisPoints: 1800,
    },
    {
      id: "C",
      name: "Egg puff",
      price: 2500,
      active: true,
      category: "Snacks",
      diet: "egg",
    },
    {
      id: "D",
      name: "Chicken puff",
      price: 3000,
      active: true,
      category: "Snacks",
      diet: "nonveg",
    },
    { id: "E", name: "Paused", price: 3000, active: false, category: "Snacks" },
  ]);
const bill = (state, mode = "Quick bill") => {
  const o = newBillingOrder(state, mode);
  addBillingItem(state, o.id, "A");
  return o;
};

test("billing amounts reject nondecimal, negative, fractional-paise and unsafe input", () => {
  assert.equal(billingMoney("100.01"), 10001);
  assert.equal(billingMoney(".50"), 50);
  assert.equal(billingMoney("0"), 0);
  for (const value of [
    "",
    null,
    "-1",
    "1e2",
    "0.001",
    "Infinity",
    "900719925474099.00",
  ])
    assert.throws(() => billingMoney(value));
  assert.deepEqual(billingCashOptions(10001), [10001, 20000, 50000, 100000]);
});
test("explicit split checkout leaves the bill open until at least two tenders cover it", () => {
  const state = shop();
  const order = bill(state);
  const settle = paymentAmounts => payBillingOrder(state, order.id, {
    method: "Split", paymentAmounts, expectedTotal: 10001,
  });
  assert.throws(() => settle({UPI:"100.01"}), /at least two payment methods/);
  assert.throws(() => settle({Cash:"50",UPI:"40"}), /add up/);
  assert.equal(state.receipts.length,0);
  assert.equal(state.orders.length,1);
  const receipt = settle({Cash:"50",UPI:"50.01"});
  assert.equal(receipt.method,"Split");
  assert.deepEqual(receipt.tenders,[{method:"Cash",amount:5000},{method:"UPI",amount:5001}]);
  assert.equal(state.orders.length,0);
  assert.throws(() => settle({Cash:"50",UPI:"50.01"}), /no longer open/);
  assert.equal(state.receipts.length,1);
});
test("catalogue filters use saved barcodes, print names, categories, availability and diets", () => {
  const state = shop();
  assert.equal(billingProducts(state).length, 4);
  assert.deepEqual(
    billingProducts(state, { query: "123456" }).map((row) => row.id),
    ["A"],
  );
  assert.equal(billingProducts(state, { query: "Milk bread" })[0].id, "A");
  assert.deepEqual(
    billingProducts(state, { vegOnly: true }).map((row) => row.id),
    ["A", "B"],
  );
  assert.deepEqual(
    billingProducts(state, { category: "Snacks", query: "puff" }).map(
      (row) => row.id,
    ),
    ["C", "D"],
  );
});
test("stock limits and protected quantities prevent overselling or removing sent items", () => {
  const state = shop(),
    o = bill(state);
  state.menu[0].stock = 2;
  assert.equal(billingAvailability(state, state.menu[0], o), 1);
  addBillingItem(state, o.id, "A");
  assert.equal(billingAvailability(state, state.menu[0], o), 0);
  assert.throws(
    () => addBillingItem(structuredClone(state), o.id, "A"),
    /stock|available|enough/i,
  );
  sendBillingKot(state, o.id);
  assert.throws(() => decreaseBillingItem(state, o.id, "A"), /Cancel sent/);
  assert.equal(o.lines[0].qty, 2);
});
test("clearing unsent items preserves prepared/sent inventory and clamps the discount", () => {
  const state = shop(),
    o = bill(state);
  addBillingItem(state, o.id, "A");
  sendBillingKot(state, o.id);
  addBillingItem(state, o.id, "A");
  addBillingItem(state, o.id, "C");
  setBillingDiscount(state, o.id, "220.00");
  clearBillingUnsent(state, o.id);
  assert.equal(o.lines.length, 1);
  assert.equal(o.lines[0].qty, 2);
  assert.equal(o.discount, 20002);
  assert.equal(state.tickets[0].lines[0].qty, 2);
  assert.equal(state.menu[0].stock, 10);
});
test("order and line instructions reach new KOT snapshots without rewriting old tickets", () => {
  const state = shop(),
    o = bill(state);
  setBillingNote(state, o.id, "No bags");
  setBillingNote(state, o.id, "Toast lightly", "A");
  const ticket = sendBillingKot(state, o.id);
  assert.equal(ticket.note, "No bags");
  assert.equal(ticket.lines[0].modifier, "Toast lightly");
  setBillingNote(state, o.id, "Pack separately", "A");
  addBillingItem(state, o.id, "A");
  const next = sendBillingKot(state, o.id);
  assert.equal(next.lines[0].qty, 1);
  assert.equal(next.lines[0].modifier, "Pack separately");
  assert.equal(ticket.lines[0].modifier, "Toast lightly");
  assert.throws(() => setBillingNote(state, o.id, "x".repeat(181)), /180/);
});
test("sent cancellations preserve ticket history and reject stale quantities and missing reasons", () => {
  const state = shop(),
    o = bill(state);
  sendBillingKot(state, o.id);
  assert.throws(
    () => cancelBillingSent(state, o.id, "A", 2, "Too many"),
    /quantity|sent/i,
  );
  assert.throws(() => cancelBillingSent(state, o.id, "A", 1, ""), /reason/i);
  const ticket = cancelBillingSent(state, o.id, "A", 1, "Changed mind");
  assert.equal(ticket.kind, "Cancellation");
  assert.equal(o.lines.length, 0);
  assert.equal(state.tickets.length, 2);
  assert.throws(() =>
    cancelBillingSent(state, o.id, "A", 1, "Already cancelled"),
  );
});
test("discount and bill tax use paise, affect only this bill, and require manager approval", () => {
  const state = shop(),
    o = bill(state),
    other = bill(state),
    before = structuredClone(state);
  addBillingItem(state, o.id, "B");
  setBillingDiscount(state, o.id, "10.01");
  setBillingTax(state, o.id, "5.00");
  addBillingItem(state, o.id, "C");
  assert.equal(amount(o, state.taxBasisPoints).tax, 850);
  assert.equal(amount(other, state.taxBasisPoints).tax, 0);
  assert.ok(
    sensitiveChanges(before, state).some((row) => row.action === "Discount"),
  );
  assert.ok(
    sensitiveChanges(before, state).some(
      (row) => row.action === "Bill tax changed",
    ),
  );
  assert.throws(() => setBillingDiscount(state, o.id, "999.00"), /subtotal/);
  assert.throws(() => setBillingTax(state, o.id, "100.01"), /100/);
});
test("delivery customer validation, existing accounts and address snapshots survive checkout", () => {
  const state = shop(),
    o = bill(state, "Delivery");
  assert.throws(
    () => payBillingOrder(state, o.id, { method: "UPI" }),
    /address/,
  );
  assert.throws(
    () =>
      saveBillingCustomer(state, o.id, {
        name: "Anu",
        phone: "9000012345",
        address: "",
      }),
    /address/,
  );
  const customer = saveCustomer(state, {
    name: "Anu",
    phone: "9000012345",
    limit: 50000,
  });
  saveBillingCustomer(state, o.id, {
    customerId: customer.id,
    name: "Anu",
    phone: "9000012345",
    address: "10 Main Street",
  });
  assert.equal(state.customers.length, 1);
  assert.equal(customer.limit, 50000);
  const r = payBillingOrder(state, o.id, {
    method: "UPI",
    reference: "UPI-123",
  });
  assert.equal(r.customerAddress, "10 Main Street");
  assert.equal(r.paymentReference, "UPI-123");
  customer.address = "Other address";
  assert.equal(r.customerAddress, "10 Main Street");
});
test("cash validates the current total and stock is posted exactly once", () => {
  const state = shop(),
    o = bill(state);
  assert.throws(
    () => payBillingOrder(state, o.id, { method: "Cash", received: "100.00" }),
    /cover/,
  );
  assert.throws(
    () =>
      payBillingOrder(state, o.id, {
        method: "Cash",
        received: "200.00",
        expectedTotal: 10000,
      }),
    /changed/,
  );
  assert.equal(state.receipts.length, 0);
  assert.equal(state.menu[0].stock, 10);
  const r = payBillingOrder(state, o.id, {
    method: "Cash",
    received: "200.00",
    expectedTotal: 10001,
  });
  assert.equal(r.change, 9999);
  assert.equal(r.cashReceived, 20000);
  assert.equal(state.menu[0].stock, 9);
  assert.throws(
    () => payBillingOrder(state, o.id, { method: "Cash", received: "200.00" }),
    /no longer open/,
  );
  assert.equal(state.receipts.length, 1);
});
test("split payments require two positive tenders and match the total exactly", () => {
  const state = shop(),
    o = bill(state);
  assert.throws(
    () =>
      payBillingOrder(state, o.id, {
        method: "Split",
        split: { Cash: "100.01" },
      }),
    /two payments/,
  );
  assert.throws(
    () =>
      payBillingOrder(state, o.id, {
        method: "Split",
        split: { Cash: "50", UPI: "50" },
      }),
    /bill total/,
  );
  const r = payBillingOrder(state, o.id, {
    method: "Split",
    split: { Cash: "50", UPI: "50.01" },
  });
  assert.deepEqual(r.tenders, [
    { method: "Cash", amount: 5000 },
    { method: "UPI", amount: 5001 },
  ]);
  assert.equal(r.change, 0);
});
test("dine-in unpaid billing and amendment never record payment or deduct stock prematurely", () => {
  const state = shop();
  ensureDining(state);
  const o = seatDiningTable(state, "T01", 2, "Arun");
  addBillingItem(state, o.id, "A");
  assert.throws(
    () => payBillingOrder(state, o.id, { method: "UPI" }),
    /unpaid bill/,
  );
  issueBillingBill(state, o.id);
  const issued = o.billIssuedAt;
  issueBillingBill(state, o.id);
  assert.equal(o.billIssuedAt, issued);
  assert.equal(state.receipts.length, 0);
  assert.equal(state.menu[0].stock, 10);
  assert.throws(() => addBillingItem(state, o.id, "C"), /Reopen/);
  reopenBillingBill(state, o.id);
  addBillingItem(state, o.id, "C");
  issueBillingBill(state, o.id);
  const r = payBillingOrder(state, o.id, { method: "Card" });
  assert.equal(r.table, "T01");
  assert.equal(r.guests, 2);
  assert.equal(state.dining.tables[0].status, "cleaning");
});
test("credit limits and pending online orders retain their original safeguards", () => {
  const state = shop(),
    o = bill(state),
    customer = saveCustomer(state, {
      name: "Account",
      phone: "",
      limit: 10000,
    });
  o.customerId = customer.id;
  assert.throws(
    () => payBillingOrder(state, o.id, { method: "Credit" }),
    /available credit/,
  );
  customer.limit = 20000;
  const r = payBillingOrder(state, o.id, { method: "Credit" });
  assert.equal(r.status, "Credit");
  const next = bill(state);
  next.gateway = { id: "pending" };
  assert.throws(() => billingOrder(state, next.id, true), /online payment/);
  assert.throws(
    () => payBillingOrder(state, next.id, { method: "Cash", received: "200" }),
    /online/,
  );
});
test("clearing draft combo quantities retains complete prepared groups and historical allocations", () => {
  const state = shop(),
    o = newBillingOrder(state),
    combo = saveCombo(state, {
      name: "Meal",
      price: 15000,
      groups: [
        { label: "Main", options: ["A"], qty: 1 },
        { label: "Side", options: ["C"], qty: 1 },
      ],
    });
  addCombo(state, o, combo.id, { "choice-0": "A", "choice-1": "C" });
  sendBillingKot(state, o.id);
  addBillingItem(state, o.id, "B");
  clearBillingUnsent(state, o.id);
  assert.equal(o.lines.length, 2);
  assert.equal(amount(o, 0).subtotal, 15000);
  assert.throws(
    () => decreaseBillingItem(state, o.id, o.lines[0].id),
    /complete meal/,
  );
});
test("prepared recipe consumption is preserved through clear and not posted twice on payment", () => {
  const state = shop();
  saveIngredient(state, "Flour", "g");
  const ingredient = state.ingredients[0];
  ingredient.stock = 1000;
  saveRecipe(state, "B", [{ id: ingredient.id, qty: 20 }]);
  const o = newBillingOrder(state);
  addBillingItem(state, o.id, "B");
  confirmPreparation(state, o, "prepared");
  const remaining = ingredient.stock;
  addBillingItem(state, o.id, "C");
  clearBillingUnsent(state, o.id);
  assert.equal(o.lines.length, 1);
  payBillingOrder(state, o.id, { method: "UPI" });
  assert.equal(ingredient.stock, remaining);
});
test("open bill tax overrides, notes and delivery addresses remain in register backups", () => {
  const state = shop(),
    o = bill(state, "Delivery");
  setBillingTax(state, o.id, "5.00");
  setBillingNote(state, o.id, "Front door");
  saveBillingCustomer(state, o.id, {
    name: "Anu",
    phone: "",
    address: "10 Main Street",
  });
  const restored = readBackup(createBackup(state)).state;
  assert.equal(restored.orders[0].billingTaxOverride, 500);
  assert.equal(restored.orders[0].note, "Front door");
  assert.equal(restored.orders[0].deliveryAddress, "10 Main Street");
});

test("unpaid bills print from a loaded page, the only kind of frame Android can reach", async () => {
  const source = await readFile(new URL("./app/app.mjs", import.meta.url), "utf8");
  const body = source.slice(
    source.indexOf("function printUnpaidBilling"),
    source.indexOf("function viewReceipt"),
  );
  assert.match(body, /frame\.srcdoc=/);
  assert.match(body, /frame\.onload=/);
  assert.doesNotMatch(body, /doc\.write/);
});
