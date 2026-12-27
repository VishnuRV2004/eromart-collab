import assert from "node:assert/strict";
import { test } from "node:test";
import {
  initialState,
  openOrder,
  addLine,
  settle,
  refundBill,
  saveCustomer,
  collectCredit,
  updateShift,
  drawerTotal,
  amount,
} from "./app/pos.mjs";
import { saveGst } from "./app/gst.mjs";
import { recordStaff } from "./app/staff.mjs";
import { saveCombo, addCombo } from "./app/combos.mjs";
import { saveCakeOrder, collectCake, cancelCake } from "./app/cakes.mjs";
import {
  addReportDays,
  validReportDay,
  presetReportRange,
  moneyInput,
  reportMoney,
  buildSalesReport,
  filterReportLedger,
  reportProducts,
  reportItemLines,
  reportProfitRows,
  reportDrawer,
  changeReportShift,
  reportExportRows,
  reportGstRows,
  reportCsv,
} from "./app/reports-model.mjs";

const day = "2026-12-15",
  options = { from: day, to: day, type: "All order types" };
const stamp = (date = day, time = "10:00") =>
  new Date(date + "T" + time + ":00").toISOString();
const shop = () =>
  initialState([
    {
      id: "A",
      name: "Bread",
      category: "Breads",
      price: 10001,
      active: true,
      hsn: "1905",
    },
    {
      id: "B",
      name: "Coffee",
      category: "Beverages",
      price: 5505,
      active: true,
      taxBasisPoints: 1800,
      hsn: "2101",
    },
  ]);
function order(state, ids = ["A"], mode = "Quick bill") {
  const draft = openOrder(state, mode);
  for (const id of ids)
    addLine(
      draft,
      state.menu.find((row) => row.id === id),
    );
  return draft;
}
function sale(state, ids = ["A"], method = "UPI", date = day) {
  const draft = order(state, ids),
    receipt = settle(state, draft, method, 1000000);
  receipt.createdAt = stamp(date);
  return receipt;
}
test("report profit uses recorded costs, return dates and GST-exclusive sales", () => {
  const state = shop();
  const prior = sale(state, ["A"], "Cash", "2026-12-14");
  const receipt = sale(state, ["A"]);
  receipt.mode = 'Pickup';
  receipt.total = 11800;
  receipt.tax = 1800;
  const refund = refundBill(state, prior.id, "Returned today", false, true);
  Object.assign(refund, {createdAt:stamp(), total:3000, tax:0});
  state.stockMovements.push(
    {createdAt:stamp(), channel:'Pickup', consumption:true, valueDelta:-4200},
    {createdAt:stamp(), channel:'Quick bill', consumption:true, valueDelta:1200},
    {createdAt:stamp(), channel:'Pickup', loss:'waste', valueDelta:-500},
    {createdAt:stamp('2026-12-14'), consumption:true, valueDelta:-9000},
  );
  state.kitchen.expenses.push({from:day,to:'2026-12-16',channel:'Pickup',value:2000});
  const all = Object.fromEntries(reportProfitRows(state, options));
  assert.equal(all["Net sales excluding GST"], "₹70.00");
  assert.equal(all["Cost of goods sold"], "₹30.00");
  assert.equal(all["Gross profit"], "₹40.00");
  assert.equal(all["Recorded expenses"], "₹10.00");
  assert.equal(all["Estimated net profit"], "₹25.00");
  const takeaway = Object.fromEntries(reportProfitRows(state, {...options,type:"Takeaway"}));
  assert.equal(takeaway["Estimated net profit"], "₹43.00");
  assert.ok(reportExportRows(state, options, 0).some(([label,value]) => label === "Estimated net profit" && value === "₹25.00"));
});
const cakeFields = {
  customerName: "Sample customer",
  phone: "9000012345",
  pickupAt: "2026-12-20T17:00",
  name: "Birthday cake",
  flavour: "Chocolate",
  weight: 1000,
  price: 100000,
};

test("returns use their posting date and order type, including refunds of older sales", () => {
  const state = shop(),
    old = sale(state, ["A"], "Cash", "2026-12-14"),
    today = sale(state, ["B"]);
  const refund = refundBill(state, old.id, "Returned today", false, true);
  refund.createdAt = stamp();
  const report = buildSalesReport(state, options);
  assert.equal(report.stats.gross, today.subtotal);
  assert.equal(report.stats.total, today.total - old.total);
  assert.equal(report.stats.refund, old.total);
  assert.equal(report.stats.refundCount, 1);
  assert.equal(report.documents.length, 2);
  assert.ok(
    report.documents.some(
      (row) => row.kind === "Refund" && row.total === -old.total,
    ),
  );
  assert.equal(
    buildSalesReport(state, { ...options, type: "Delivery" }).stats.refund,
    0,
  );
  refund.createdAt = stamp("2026-12-16");
  assert.equal(buildSalesReport(state, options).stats.refund, 0);
});

test("bill-wise exports group by receipt and item-wise rows retain historical products and returns", () => {
  const state = shop();
  const receipt = sale(state, ["A", "B"]);
  const returned = refundBill(state, receipt.id, "Return bread", false, true,
    new Map([[receipt.lines[0].id, 1]]));
  returned.createdAt = stamp(day, "11:00");
  const report = buildSalesReport(state, options);
  const bread = reportItemLines(report.documents, {search:"Bread"});
  assert.deepEqual(bread.map(row => [row.document.id, row.qty, row.gross]), [
    [returned.id, -1, -10001], [receipt.id, 1, 10001],
  ]);
  assert.equal(reportExportRows(state, options, 2, {mode:"Bill-wise"}).length, 3);
  assert.equal(reportExportRows(state, options, 2, {mode:"Item-wise"}).length, 4);
});

test("gross, discounts, tax, partial returns and average orders reconcile to the saved bill", () => {
  const state = shop();
  saveGst(state, { rate: "5", gstin: "27AAPFU0939F1ZV", fssai: "" });
  const draft = order(state, ["A", "A", "B"]);
  draft.discount = 777;
  const receipt = settle(state, draft, "Split", 10000, [
    { method: "Cash", amount: 10000 },
    {
      method: "UPI",
      amount: amount(draft, state.taxBasisPoints).total - 10000,
    },
  ]);
  receipt.createdAt = stamp();
  const partial = refundBill(
    state,
    receipt.id,
    "One item returned",
    false,
    true,
    new Map([["A", 1]]),
  );
  partial.createdAt = stamp();
  let report = buildSalesReport(state, options);
  assert.equal(report.stats.total, receipt.total - partial.total);
  assert.equal(
    report.stats.gross -
      report.stats.discount +
      report.stats.tax -
      report.stats.refund,
    report.stats.total,
  );
  assert.equal(report.stats.count, 1);
  assert.equal(report.stats.average, report.stats.total);
  assert.equal(report.stats.qty, 3);
  assert.equal(report.reconciliation.difference, 0);
  assert.equal(
    report.gst.rates.reduce((total, row) => total + row.tax, 0),
    receipt.tax - partial.tax,
  );
  assert.equal(reportGstRows(report).length, report.gst.documents.length + 1);
  const rest = refundBill(state, receipt.id, "Remaining items", false, true);
  rest.createdAt = stamp();
  report = buildSalesReport(state, options);
  assert.equal(report.stats.total, 0);
  assert.equal(report.stats.count, 0);
  assert.equal(report.stats.average, 0);
  assert.equal(report.stats.refundCount, 1);
  assert.equal(report.reconciliation.difference, 0);
});

test("credit is not collected cash and collections of older bills reconcile on their own date", () => {
  const state = shop(),
    customer = saveCustomer(state, {
      name: "Customer",
      phone: "9000012345",
      limit: 1000000,
    });
  const draft = order(state, ["A", "B"]);
  draft.customerId = customer.id;
  const receipt = settle(state, draft, "Credit");
  receipt.createdAt = stamp("2026-12-14");
  const collection = collectCredit(
    state,
    receipt.id,
    "Cash",
    5000,
    "collection",
  );
  collection.createdAt = stamp();
  const report = buildSalesReport(state, options);
  assert.equal(report.stats.total, 0);
  assert.equal(report.payments.find((row) => row.name === "Cash").amount, 5000);
  assert.equal(report.reconciliation.collections, 5000);
  assert.equal(report.reconciliation.difference, 0);
  assert.equal(report.credit.outstanding, receipt.total - 5000);
  assert.equal(report.credit.accounts, 1);
  const filtered = buildSalesReport(state, { ...options, type: "Delivery" });
  assert.equal(filtered.reconciliation.collected, 0);
  assert.equal(filtered.credit.outstanding, receipt.total - 5000);
  assert.equal(filtered.credit.collected, 5000);
  const older = buildSalesReport(state, {
    from: "2026-12-14",
    to: "2026-12-14",
  });
  assert.equal(older.reconciliation.collected, 0);
  assert.equal(older.reconciliation.unpaidCredit, receipt.total);
  assert.equal(older.reconciliation.difference, 0);
});

test("cake advances, final tenders and advance refunds never count money twice", () => {
  const state = shop();
  updateShift(state, "open", 10000);
  const cake = saveCakeOrder(
    state,
    cakeFields,
    { advance: 30000, method: "Cash", operationId: "book" },
    new Date("2026-12-14T10:00"),
  );
  state.advances[0].createdAt = stamp("2026-12-14");
  const receipt = collectCake(state, cake.id, "UPI");
  receipt.createdAt = stamp();
  let report = buildSalesReport(state, { ...options, type: "Takeaway" });
  assert.equal(report.stats.total, 100000);
  assert.equal(report.reconciliation.collected, 70000);
  assert.equal(report.reconciliation.appliedAdvances, 30000);
  assert.equal(report.reconciliation.difference, 0);
  const cancelled = saveCakeOrder(
    state,
    { ...cakeFields, pickupAt: "2026-12-21T17:00" },
    { advance: 20000, method: "Card", operationId: "cancel-book" },
    new Date("2026-12-14T10:00"),
  );
  state.advances[0].createdAt = stamp();
  cancelCake(state, cancelled.id, "Cancelled", 15000, "Card");
  state.advances
    .filter((row) => row.orderId === cancelled.id)
    .forEach((row) => {
      row.createdAt = stamp();
    });
  report = buildSalesReport(state, options);
  assert.equal(report.reconciliation.collected, 75000);
  assert.equal(report.reconciliation.advances, 5000);
  assert.equal(report.reconciliation.difference, 0);
  const refund = refundBill(state, receipt.id, "Cake returned", false, true);
  refund.createdAt = stamp();
  report = buildSalesReport(state, options);
  assert.equal(report.stats.total, 0);
  assert.equal(report.reconciliation.collected, -25000);
  assert.equal(report.reconciliation.difference, 0);
  assert.equal(
    reportDrawer(state).expected,
    drawerTotal(state, state.shifts[0]),
  );
});

test('returns of partially collected credit reverse credit and cash without inventing collections',()=>{
  const state=shop(),customer=saveCustomer(state,{name:'Account',phone:'9000012345',limit:100000});
  const draft=order(state,['A','B']);draft.customerId=customer.id;
  const receipt=settle(state,draft,'Credit');receipt.createdAt=stamp('2026-12-14');
  const payment=collectCredit(state,receipt.id,'Cash',5000,'old-collection');payment.createdAt=stamp('2026-12-14');
  const refund=refundBill(state,receipt.id,'Return',false,true);refund.createdAt=stamp();
  const report=buildSalesReport(state,options);
  assert.equal(report.stats.total,-receipt.total);assert.equal(report.reconciliation.unpaidCredit,-(receipt.total-5000));
  assert.equal(report.reconciliation.collected,-5000);assert.equal(report.reconciliation.difference,0);
  assert.equal(report.credit.outstanding,0);assert.equal(report.credit.accounts,0);
});

test("historical product prices, categories and HSNs survive menu edits and unusual category names", () => {
  const state = shop();
  state.menu[0].category = "__proto__";
  const receipt = sale(state, ["A", "A", "B"]);
  Object.assign(state.menu[0], {
    name: "Renamed",
    price: 999999,
    category: "Changed",
    hsn: "9999",
  });
  const products = reportProducts([receipt]),
    categories = reportProducts([receipt], { mode: "Categories" });
  assert.equal(products.find((row) => row.code === "A").name, "Bread");
  assert.equal(products.find((row) => row.code === "A").sales, 20002);
  assert.equal(products.find((row) => row.code === "A").hsn, "1905");
  assert.equal(categories.find((row) => row.name === "__proto__").qty, 2);
  assert.equal(reportProducts([receipt], { search: "1905" }).length, 1);
  assert.equal(reportProducts([receipt], { sort: "qty" })[0].qty, 2);
});

test("ledger filters and every CSV export use their matching records, and CSV text cannot become formulas", () => {
  const state = shop();
  for (let index = 0; index < 16; index++)
    sale(state, index % 2 ? ["A"] : ["B"], index % 2 ? "Cash" : "UPI");
  const report = buildSalesReport(state, options),
    controls = { search: "Quick bill", payment: "Cash" };
  assert.equal(filterReportLedger(report.documents, controls).length, 8);
  const rows = reportExportRows(state, options, 1, controls);
  assert.equal(rows.length, 9);
  assert.ok(
    rows.slice(1).every((row) => row[rows[0].indexOf("Payment")] === "Cash"),
  );
  assert.equal(rows[1][rows[0].indexOf("Date")], day);
  assert.equal(rows[1][rows[0].indexOf("Time")], "10:00");
  assert.equal(reportExportRows(state, options, 1).length, 17); // Export is not limited to the visible page.
  for (let tab = 0; tab < 6; tab++)
    assert.ok(reportExportRows(state, options, tab).length > 0);
  assert.equal(
    reportExportRows(state, options, 2, { search: "Coffee" }).length,
    2,
  );
  const csv = reportCsv([
    ["Name", "Amount"],
    ['  =HYPERLINK("bad")', -1.25],
    ["\t+1", 0],
    ['a,"b"\nline', 1],
  ]);
  assert.ok(csv.includes('"\'  =HYPERLINK(""bad"")"'));
  assert.ok(csv.includes('"-1.25"'));
  assert.ok(csv.includes('"\'\t+1"'));
  assert.ok(csv.startsWith("\ufeff"));
  assert.ok(csv.includes('a,""b""\nline'));
});

test("date validation and empty ranges stay deterministic without treating missing dates as sales", () => {
  assert.equal(validReportDay("2025-02-29"), false);
  assert.equal(validReportDay("2024-02-29"), true);
  assert.equal(addReportDays("2024-02-28", 1), "2024-02-29");
  assert.equal(addReportDays("2026-12-31", 1), "2027-01-01");
  assert.deepEqual(presetReportRange("7 days", day), {
    from: "2026-12-09",
    to: day,
  });
  assert.deepEqual(presetReportRange("Yesterday", day), {
    from: "2026-12-14",
    to: "2026-12-14",
  });
  assert.deepEqual(presetReportRange("This month", day), {
    from: "2026-12-01",
    to: day,
  });
  const state = shop(),
    invalid = { from: "2026-12-20", to: day };
  assert.equal(buildSalesReport(state, invalid).valid, false);
  assert.throws(() => reportExportRows(state, invalid, 0), /valid date/);
  assert.doesNotThrow(() => reportExportRows(state, invalid, 4));
  assert.doesNotThrow(() => reportExportRows(state, invalid, 5));
  assert.equal(buildSalesReport(state, options).stats.average, 0);
});

test("combo allocations group with historical product codes and reconcile to gross sales", () => {
  const state = shop(),
    combo = saveCombo(state, { name: "Breakfast", price: 15001, groups: [
      { label: "Bread", options: ["A"], qty: 2 },
      { label: "Drink", options: ["B"], qty: 1 },
    ] }),
    draft = order(state);
  addCombo(state, draft, combo.id, { "choice-0": "A", "choice-1": "B" });
  const receipt = settle(state, draft, "UPI", 1000000);
  receipt.createdAt = stamp();
  const products = reportProducts([receipt]);
  assert.deepEqual(products.map((row) => row.code).sort(), ["A", "B"]);
  assert.equal(products.find((row) => row.code === "A").qty, 3);
  assert.equal(products.reduce((total, row) => total + row.sales, 0), receipt.subtotal);
  assert.equal(buildSalesReport(state, options).stats.gross, receipt.subtotal);
  assert.equal(reportExportRows(state, options, 2).length, 3);
});

test("staff activity preserves signed-in history, date filters, order types and drawer attribution", () => {
  const state = shop(),
    old = sale(state, ["A"], "Cash", "2026-12-14"),
    current = sale(state, ["B"]);
  current.staff = "Cashier <A>";
  const draft = order(state, ["A"], "Pickup"),
    takeaway = settle(state, draft, "Card", 1000000);
  takeaway.createdAt = stamp();
  takeaway.staff = "Other cashier";
  const refund = refundBill(state, old.id, "Returned today", false, true);
  refund.createdAt = stamp();
  refund.staff = "Returns manager";
  state.approvals = [
    { id: "today", action: "Refund", reference: old.id, value: old.total,
      staff: refund.staff, approvedBy: "Manager", createdAt: stamp() },
    { id: "yesterday", action: "Discount", createdAt: stamp("2026-12-14") },
  ];
  const filtered = { ...options, type: "Quick bill" },
    activity = buildSalesReport(state, filtered).staffActivity;
  assert.equal(activity.enabled, true);
  assert.deepEqual(activity.rows, [
    { name: current.staff, bills: 1, sales: current.total, discounts: 0, refunds: 0 },
    { name: refund.staff, bills: 0, sales: 0, discounts: 0, refunds: refund.total },
  ]);
  assert.deepEqual(activity.approvals.map((row) => row.id), ["today"]);
  assert.equal(buildSalesReport(shop(), options).staffActivity.enabled, false);
  assert.equal(buildSalesReport(state, { from: day, to: "invalid" }).staffActivity.approvals.length, 0);
  const exported = reportExportRows(state, filtered, 1),
    staffColumn = exported[0].indexOf("Staff");
  assert.deepEqual(new Set(exported.slice(1).map((row) => row[staffColumn])),
    new Set([current.staff, refund.staff]));
  const member = { name: "Shift manager" };
  let before = structuredClone(state);
  changeReportShift(state, "open", "10.50");
  recordStaff(before, state, member, undefined, []);
  assert.equal(state.shifts[0].openedBy, member.name);
  before = structuredClone(state);
  changeReportShift(state, "close", "10.49", "", state.shifts[0].id);
  recordStaff(before, state, member, undefined, []);
  assert.equal(state.shifts[0].closedBy, member.name);
  const drawerRows = reportExportRows(state, options, 5);
  assert.equal(drawerRows.find((row) => row[0] === "Closed by")[1], member.name);
});

test("cash outside shifts remains visible before, during and after a reconciled shift", () => {
  const state = shop();
  const first = sale(state, ["A"], "Cash");
  sale(state, ["A"], "UPI");
  assert.equal(first.shiftId, undefined);
  let drawer = reportDrawer(state);
  assert.equal(drawer.shift, null);
  assert.equal(drawer.sales, first.total);
  assert.equal(drawer.expected, first.total);
  assert.equal(drawer.unassigned.count, 1);
  changeReportShift(state, "open", "50");
  const shift = state.shifts[0];
  const within = sale(state, ["B"], "Cash");
  drawer = reportDrawer(state);
  assert.equal(drawer.sales, within.total);
  assert.equal(drawer.expected, 5000 + within.total);
  assert.equal(drawer.unassigned.expected, first.total);
  assert.equal(first.shiftId, undefined);
  changeReportShift(state, "close", ((5000 + within.total) / 100).toFixed(2), "", shift.id);
  const later = sale(state, ["A"], "Cash");
  drawer = reportDrawer(state);
  assert.equal(drawer.expected, shift.expected);
  assert.equal(drawer.unassigned.expected, first.total + later.total);
  assert.equal(drawer.unassigned.count, 2);
  const rows = reportExportRows(state, options, 5);
  assert.equal(rows.find(row => row[0] === "Cash outside shifts")[1], (first.total + later.total) / 100);
  assert.equal(rows.find(row => row[0] === "Transactions outside shifts")[1], 2);
});

test("unassigned cash includes collections, advances, refunds and signed payment corrections", () => {
  const state = shop();
  const receipt = sale(state, ["A"], "Cash");
  state.collections.push({id:"collection", method:"Cash", total:1500});
  state.advances.push({id:"advance", kind:"Advance", method:"Cash", total:2000});
  state.advances.push({id:"advance-refund", kind:"Refund", method:"Cash", total:-500});
  state.refunds.push({id:"refund", method:"Cash", total:1000});
  receipt.edits = [{id:"edit", createdAt:stamp(), paymentChange:{returned:[{method:"Cash",amount:700}],method:"UPI",collected:700}}];
  const drawer = reportDrawer(state);
  assert.equal(drawer.unassigned.count, 6);
  assert.equal(drawer.sales, receipt.total);
  assert.equal(drawer.collections, 1500);
  assert.equal(drawer.advances, 1500);
  assert.equal(drawer.refunds, 1000);
  assert.equal(drawer.corrections, -700);
  assert.equal(drawer.expected, receipt.total + 1300);
});

test("report money normalizes negative zero and preserves real negative adjustments", () => {
  assert.equal(reportMoney(0), "₹0.00");
  assert.equal(reportMoney(-0), "₹0.00");
  assert.equal(reportMoney(-1), "₹-0.01");
  assert.equal(reportMoney(-500), "₹-5.00");
  assert.equal(reportMoney(123456), "₹1,234.56");
});

test("cash drawer actions preserve exact cents, guard overdrafts and stale shifts, and keep closed snapshots", () => {
  const state = shop();
  changeReportShift(state, "open", "100.01");
  const id = state.shifts[0].id;
  assert.equal(moneyInput("0.10"), 10);
  assert.equal(moneyInput(".50"), 50);
  assert.throws(() => moneyInput("1e3"), /valid amount/);
  assert.throws(() => moneyInput("0.001"), /valid amount/);
  changeReportShift(state, "in", "10.09", "Change float", id);
  changeReportShift(state, "out", "5.10", "Supplies", id);
  assert.equal(reportDrawer(state).expected, 10500);
  assert.throws(
    () => changeReportShift(state, "out", "105.01", "Too much", id),
    /exceeds/,
  );
  const draft = order(state);
  assert.throws(
    () => changeReportShift(state, "close", "105.00", "", id),
    /open bills/,
  );
  state.orders = [];
  changeReportShift(state, "close", "104.99", "", id);
  assert.equal(state.shifts[0].expected, 10500);
  assert.equal(reportDrawer(state).expected, 10500);
  assert.throws(
    () => changeReportShift(state, "in", "1", "Stale", id),
    /shift changed/,
  );
  changeReportShift(state, "open", "0");
  assert.notEqual(state.shifts[0].id, id);
  assert.throws(
    () => changeReportShift(state, "out", "0.01", "Wrong shift", id),
    /shift changed/,
  );
  assert.ok(draft.lines.length);
  assert.equal(reportDrawer(state).expected, 0);
});

test("bank transfer collections and marketplace settlements stay in the payment totals", () => {
  const state = initialState([
    { id: "A", name: "Bun", category: "Breads", price: 10000, active: true },
  ]);
  const customer = saveCustomer(state, { name: "Anu", phone: "9000012345", limit: 50000 });
  const bill = () => {
    const order = openOrder(state, "Pickup");
    addLine(order, state.menu[0]);
    return order;
  };
  const credit = settle(state, bill(), "Credit", 0, [], customer.id);
  const online = bill();
  online.external = { source: "Swiggy", prepaid: true };
  const market = settle(state, online, "Marketplace");
  const collection = collectCredit(state, credit.id, "Bank transfer", 4000, "op");
  for (const row of [credit, market, collection]) row.createdAt = stamp();
  const report = buildSalesReport(state, options);
  const amounts = Object.fromEntries(report.payments.map((row) => [row.name, row.amount]));
  assert.deepEqual(amounts, { Cash: 0, UPI: 0, Card: 0, Online: 0, "Bank transfer": 4000, Marketplace: 10000 });
  assert.equal(report.reconciliation.difference, 0);
});
