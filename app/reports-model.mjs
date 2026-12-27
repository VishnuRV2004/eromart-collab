import { receiptTenders, receiptPaymentChanges, creditDue, drawerTotal, updateShift } from "./pos.mjs";
import { gstReport } from "./gst.mjs";
import { staffSales } from "./staff.mjs";
import { kitchenProfit } from "./kitchen.mjs";

export const reportTabs = [
  "Overview",
  "Sales ledger",
  "Product & category sales",
  "Payments",
  "Customer credit",
  "Cash drawer shifts",
];
export const paymentMethods = ["Cash", "UPI", "Card", "Online", "Bank transfer", "Marketplace"];
export const paymentColors = ["#4b876b", "#5986bd", "#d6a15d", "#8392a5", "#7a6bb0", "#c0745c"];
const alwaysShown = 4;
const sum = (rows, key) =>
  rows.reduce(
    (value, row) =>
      value + (typeof key === "function" ? key(row) : (row[key] ?? 0)),
    0,
  );
export const reportDay = (value = new Date()) => {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime())
    ? [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map((n) => String(n).padStart(2, "0"))
        .join("-")
    : "";
};
export function validReportDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? "")) return false;
  const date = new Date(value + "T12:00:00Z");
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}
export function addReportDays(day, count) {
  if (!validReportDay(day)) throw new Error("Choose a valid date.");
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}
export function presetReportRange(preset, today = reportDay()) {
  const to = preset === "Yesterday" ? addReportDays(today, -1) : today;
  return {
    from:
      preset === "7 days"
        ? addReportDays(today, -6)
        : preset === "This month"
          ? today.slice(0, 7) + "-01"
          : to,
    to,
  };
}
export const reportType = (mode) => (mode === "Pickup" ? "Takeaway" : mode);
export const reportMoney = (value) => "₹" + ((value === 0 ? 0 : value) / 100).toLocaleString("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
export function validReportRange({ from, to }) {
  return validReportDay(from) && validReportDay(to) && from <= to;
}
export const moneyInput = (value) => {
  const text = String(value ?? "").trim();
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(text))
    throw new Error("Enter a valid amount with up to two decimal places.");
  const [whole, fraction = ""] = text.split("."),
    amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(amount))
    throw new Error("This amount is too large.");
  return amount;
};
const matchesType = (row, type) =>
  !type || type === "All order types" || reportType(row.mode) === type;
const inRange = (row, options) => {
  const day = reportDay(row.createdAt);
  return day && day >= options.from && day <= options.to;
};
export function reportReceiptMethod(receipt) {
  return receipt.method === "Advance"
    ? "Advance"
    : (receipt.method ??
        (receiptTenders(receipt).length > 1
          ? "Split"
          : (receiptTenders(receipt)[0]?.method ?? "—")));
}
export function reportProducts(
  receipts,
  { mode = "Products", search = "", sort = "sales" } = {},
) {
  const groups = new Map();
  for (const receipt of receipts)
    for (const line of receipt.lines) {
      const category = line.category || "Uncategorized";
      // Historical names, rates and HSN codes come from the completed bill, never today's menu.
      const key =
        mode === "Categories"
          ? category
          : JSON.stringify([line.productId ?? line.id, line.name, category, line.hsn ?? ""]);
      const row = groups.get(key) ?? {
        name: mode === "Categories" ? category : line.name,
        code: line.productId ?? line.id,
        cat: category,
        hsn: line.hsn ?? "",
        qty: 0,
        sales: 0,
      };
      row.qty += line.qty;
      row.sales += line.price * line.qty;
      groups.set(key, row);
    }
  const query = search.trim().toLocaleLowerCase();
  return [...groups.values()]
    .filter((row) =>
      [row.name, row.code, row.cat, row.hsn].some((value) =>
        String(value).toLocaleLowerCase().includes(query),
      ),
    )
    .sort(
      (a, b) =>
        b[sort === "qty" ? "qty" : "sales"] -
          a[sort === "qty" ? "qty" : "sales"] || a.name.localeCompare(b.name),
    );
}
export function buildSalesReport(state, options) {
  const valid = validReportRange(options),
    byId = new Map(state.receipts.map((row) => [row.id, row]));
  const receipts = valid
    ? state.receipts.filter(
        (row) => inRange(row, options) && matchesType(row, options.type),
      )
    : [];
  // Returns belong to their own posting date, including returns of bills sold before the selected period.
  const refunds = valid
    ? (state.refunds ?? []).filter(
        (row) =>
          inRange(row, options) &&
          matchesType(byId.get(row.receiptId) ?? row, options.type),
      )
    : [];
  const refundAmounts = new Map();
  for (const refund of refunds)
    refundAmounts.set(
      refund.receiptId,
      (refundAmounts.get(refund.receiptId) ?? 0) + refund.total,
    );
  const stats = {
    gross: sum(
      receipts,
      (row) => row.subtotal ?? sum(row.lines, (line) => line.price * line.qty),
    ),
    discount: sum(receipts, "discount"),
    tax: sum(receipts, "tax"),
    refund: sum(refunds, "total"),
    total: sum(receipts, "total") - sum(refunds, "total"),
    count: receipts.filter(
      (row) => row.total > (refundAmounts.get(row.id) ?? 0),
    ).length,
    qty: sum(receipts, (row) => sum(row.lines, "qty")),
    refundCount: new Set(refunds.map((row) => row.receiptId)).size,
  };
  stats.average = stats.count ? Math.round(stats.total / stats.count) : 0;
  const documents = [
    ...receipts.map((row) => ({
      id: row.id,
      receiptId: row.id,
      date: reportDay(row.createdAt),
      createdAt: row.createdAt,
      type: reportType(row.mode),
      method: reportReceiptMethod(row),
      kind: "Sale",
      total: row.total,
      customer: row.customerName ?? "",
      table: row.table ?? "",
      source: row,
    })),
    ...refunds.map((row) => {
      const receipt = byId.get(row.receiptId),
        tenders = receiptTenders(row);
      return {
        id: row.id,
        receiptId: row.receiptId,
        date: reportDay(row.createdAt),
        createdAt: row.createdAt,
        type: reportType(receipt?.mode ?? row.mode ?? "—"),
        method: tenders.length > 1 ? "Split" : (tenders[0]?.method ?? "—"),
        kind: "Refund",
        total: -row.total,
        customer: receipt?.customerName ?? "",
        table: receipt?.table ?? "",
        source: row,
      };
    }),
  ].sort(
    (a, b) =>
      Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
      b.id.localeCompare(a.id),
  );
  const movements = [];
  const movement = (
    source,
    method,
    amount,
    kind,
    receiptId = "",
    reference = source.id,
  ) => {
    if (!amount || !paymentMethods.includes(method)) return;
    movements.push({
      id: source.id,
      reference,
      receiptId,
      createdAt: source.createdAt,
      date: reportDay(source.createdAt),
      method,
      amount,
      kind,
    });
  };
  for (const row of receipts)
    for (const tender of receiptTenders(row))
      movement(row, tender.method, tender.amount, "Receipt", row.id);
  for (const row of refunds)
    for (const tender of receiptTenders(row))
      movement(row, tender.method, -tender.amount, "Refund", row.receiptId);
  const collections = valid
    ? (state.collections ?? []).filter(
        (row) =>
          inRange(row, options) &&
          matchesType(byId.get(row.receiptId) ?? row, options.type),
      )
    : [];
  for (const row of collections)
    movement(row, row.method, row.total, "Credit collection", row.receiptId);
  const cakeOrders = new Map(
    (state.cakeOrders ?? []).map((row) => [row.id, row]),
  );
  const advances = valid
    ? (state.advances ?? []).filter(
        (row) =>
          row.kind !== "Kept" &&
          inRange(row, options) &&
          matchesType({ mode: "Pickup" }, options.type),
      )
    : [];
  for (const row of advances)
    movement(
      row,
      row.method,
      row.total,
      row.total < 0 ? "Advance refund" : "Cake advance",
      "",
      cakeOrders.get(row.orderId)?.number ?? row.id,
    );
  for(const row of valid?receiptPaymentChanges(state).filter(row=>inRange(row,options)&&matchesType(row,options.type)):[])
    for(const tender of receiptTenders(row)) movement(row,tender.method,tender.amount,"Payment correction",row.receiptId);
  movements.sort(
    (a, b) =>
      Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
      b.id.localeCompare(a.id),
  );
  // Bank transfer and Marketplace appear only when the period has some.
  const payments = paymentMethods.map((name, i) => ({
    name,
    color: paymentColors[i],
    amount: sum(
      movements.filter((row) => row.method === name),
      "amount",
    ),
    count: movements.filter((row) => row.method === name).length,
  })).filter((row, i) => i < alwaysShown || row.count);
  const collected = sum(payments, "amount");
  const unpaidCredit =
    sum(
      receipts,
      row=>sum(receiptTenders(row).filter(tender=>tender.method==="Credit"),"amount"),
    ) -
    sum(refunds, (row) =>
      sum(
        receiptTenders(row).filter((tender) => tender.method === "Credit"),
        "amount",
      ),
    );
  const appliedAdvances = sum(receipts, (row) =>
    sum(
      receiptTenders(row).filter((tender) => tender.method === "Advance"),
      "amount",
    ),
  );
  const collectionTotal = sum(collections, "total"),
    advanceTotal = sum(
      advances.filter((row) => paymentMethods.includes(row.method)),
      "total",
    );
  const reconciliation = {
    collected,
    unpaidCredit,
    appliedAdvances,
    collections: collectionTotal,
    advances: advanceTotal,
    expected:
      stats.total -
      unpaidCredit -
      appliedAdvances +
      collectionTotal +
      advanceTotal,
  };
  reconciliation.difference = collected - reconciliation.expected;
  const outstanding = state.receipts
    .filter((row) => receiptTenders(row).some(tender=>tender.method==="Credit"))
    .map((receipt) => ({ receipt, due: creditDue(state, receipt) }))
    .filter((row) => row.due > 0);
  const credit = {
    outstanding: sum(outstanding, "due"),
    accounts: new Set(
      outstanding.map((row) => row.receipt.customerId ?? row.receipt.id),
    ).size,
    rows: outstanding,
    bills: receipts.filter(row=>receiptTenders(row).some(tender=>tender.method==="Credit")).map(receipt=>{
      const due=creditDue(state,receipt);
      const paid=sum((state.collections??[]).filter(row=>row.receiptId===receipt.id),"total");
      const billed=sum(receiptTenders(receipt).filter(tender=>tender.method==="Credit"),"amount");
      return {receipt,billed,due,paid,returned:billed-due-paid};
    }),
    collected: valid
      ? sum(
          (state.collections ?? []).filter((row) => inRange(row, options)),
          "total",
        )
      : 0,
  };
  const gst = valid
    ? gstReport(state, receipts, refunds)
    : { rates: [], hsn: [], documents: [], excluded: 0 };
  const approvals = valid
    ? (state.approvals ?? []).filter((row) => inRange(row, options))
    : [];
  const staffActivity = {
    enabled: Boolean(
      state.staff?.length || approvals.length ||
      [...receipts, ...refunds].some((row) => row.staff),
    ),
    rows: staffSales(receipts, refunds),
    approvals,
  };
  return {
    valid,
    receipts,
    refunds,
    documents,
    stats,
    payments,
    movements,
    reconciliation,
    credit,
    gst,
    staffActivity,
    showGst: Boolean(
      state.gst?.gstin ||
      receipts.some((row) => row.gstin) ||
      refunds.some((row) => byId.get(row.receiptId)?.gstin),
    ),
  };
}
export function reportProfit(state, options) {
  const type = options.type;
  const channel = type === "Takeaway" ? "Pickup" : !type || type === "All order types" ? "" : type;
  return kitchenProfit(state, {
    from: options.from, to: options.to, channel,
  });
}
export function reportProfitRows(state, options, profitData) {
  if (!validReportRange(options)) return [];
  const {net, foodCost, waste, expenses, profit} = profitData ?? reportProfit(state, options);
  return [
    ["Net sales excluding GST", reportMoney(net)],
    ["Cost of goods sold", reportMoney(foodCost)],
    ["Gross profit", reportMoney(net - foodCost)],
    ["Stock losses and waste", reportMoney(waste)],
    ["Recorded expenses", reportMoney(expenses)],
    ["Estimated net profit", reportMoney(profit)],
    ["Net profit margin", net > 0 ? new Intl.NumberFormat("en-IN", {
      style: "percent", maximumFractionDigits: 1,
    }).format(profit / net) : "—"],
  ];
}
export function filterReportLedger(
  documents,
  { search = "", payment = "All" } = {},
) {
  const query = search.trim().toLocaleLowerCase();
  return documents.filter(
    (row) =>
      (payment === "All" || row.method === payment) &&
      [
        row.id,
        row.receiptId,
        row.date,
        row.type,
        row.method,
        row.customer,
        row.table,
        row.kind,
      ]
        .join(" ")
        .toLocaleLowerCase()
        .includes(query),
  );
}
export function reportItemLines(documents, { search = "" } = {}) {
  const query = search.trim().toLocaleLowerCase();
  return documents.flatMap(document =>
    (document.source.lines ?? []).filter(line =>
      !query || [line.name, line.printName, line.productId ?? line.id, document.id, document.receiptId, document.kind]
        .join(" ").toLocaleLowerCase().includes(query),
    ).map(line => {
      const sign = document.kind === "Refund" ? -1 : 1;
      return {
        document,
        name: line.printName || line.name,
        code: line.productId ?? line.id,
        qty: line.qty * sign,
        gross: (line.subtotal ?? line.price * line.qty) * sign,
      };
    }),
  );
}
export function reportDrawer(state) {
  const shift = state.shifts.find((row) => !row.closedAt) ?? state.shifts[0];
  const sources = {
    sales: state.receipts,
    collections: state.collections ?? [],
    advances: state.advances ?? [],
    corrections: receiptPaymentChanges(state),
    refunds: state.refunds ?? [],
  };
  const unassigned = { count: 0, sales: 0, collections: 0, advances: 0, corrections: 0, refunds: 0 };
  for (const [kind, rows] of Object.entries(sources)) {
    for (const row of rows.filter((row) => !row.shiftId)) {
      const cash = sum(receiptTenders(row).filter((tender) => tender.method === "Cash"), "amount");
      if (cash) unassigned.count++;
      unassigned[kind] += cash;
    }
  }
  unassigned.expected = unassigned.sales + unassigned.collections + unassigned.advances + unassigned.corrections - unassigned.refunds;
  if (!shift)
    return {
      shift: null,
      expected: unassigned.expected,
      opening: 0,
      sales: unassigned.sales,
      collections: unassigned.collections,
      advances: unassigned.advances,
      corrections: unassigned.corrections,
      refunds: unassigned.refunds,
      cashIn: 0,
      cashOut: 0,
      unassigned,
    };
  const cash = (rows) =>
    sum(
      rows.filter((row) => row.shiftId === shift.id),
      (row) =>
        sum(
          receiptTenders(row).filter((tender) => tender.method === "Cash"),
          "amount",
        ),
    );
  return {
    shift,
    unassigned,
    expected: shift.closedAt ? shift.expected : drawerTotal(state, shift),
    opening: shift.opening,
    sales: cash(state.receipts),
    collections: cash(state.collections ?? []),
    advances: cash(state.advances ?? []),
    corrections: cash(receiptPaymentChanges(state)),
    refunds: cash(state.refunds ?? []),
    cashIn: sum(
      shift.movements.filter((row) => row.amount > 0),
      "amount",
    ),
    cashOut: -sum(
      shift.movements.filter((row) => row.amount < 0),
      "amount",
    ),
  };
}
export function changeReportShift(
  state,
  action,
  value,
  reason = "",
  expectedShiftId,
) {
  const amount = moneyInput(value),
    shift = state.shifts.find((row) => !row.closedAt);
  if (action !== "open" && (!shift || shift.id !== expectedShiftId))
    throw new Error("The shift changed. Reopen this form and try again.");
  if (action === "out" && amount > drawerTotal(state, shift))
    throw new Error("Cash out exceeds expected cash.");
  if (reason.length > 120)
    throw new Error("Use a reason of 120 characters or fewer.");
  updateShift(state, action, amount, reason);
}
const currency = (value) => Number((value / 100).toFixed(2));
export function reportCreditBills(report, search = "") {
  const query = search.trim().toLowerCase();
  return report.credit.bills.filter(({receipt}) =>
    !query || [receipt.id, receipt.customerName, receipt.customerPhone].join(" ").toLowerCase().includes(query))
    .sort((a,b)=>b.receipt.createdAt.localeCompare(a.receipt.createdAt));
}
export function reportExportRows(state, options, tab, controls = {}) {
  const report = buildSalesReport(state, options),
    s = report.stats;
  if (tab < 4 && !report.valid) throw new Error("Select a valid date range.");
  if (tab === 0)
    return [
      ["Metric", "Value"],
      ["From", options.from],
      ["To", options.to],
      ["Order type", options.type || "All order types"],
      ["Gross item sales", currency(s.gross)],
      ["Discounts", currency(s.discount)],
      ["Tax", currency(s.tax)],
      ["Refunds", currency(s.refund)],
      ["Net receipt sales", currency(s.total)],
      ["Orders", s.count],
      ["Average order value", currency(s.average)],
      ...reportProfitRows(state, options),
      ...report.payments.map((row) => [row.name, currency(row.amount)]),
    ];
  if (tab === 1 || (tab === 2 && controls.mode === "Bill-wise"))
    return [
      [
        "Reference",
        "Original receipt",
        "Date",
        "Time",
        "Order type",
        "Payment",
        "Record type",
        "Amount",
        "Staff",
      ],
      ...filterReportLedger(report.documents, controls).map((row) => [
        row.id,
        row.receiptId,
        row.date,
        new Date(row.createdAt).toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }),
        row.type,
        row.method,
        row.kind,
        currency(row.total),
        row.source.staff ?? "",
      ]),
    ];
  if (tab === 2 && controls.mode === "Item-wise")
    return [
      ["Reference", "Original receipt", "Date", "Record type", "Item", "Code", "Qty", "Gross sales (INR)"],
      ...reportItemLines(report.documents, controls).map(({document, name, code, qty, gross}) => [
        document.id, document.receiptId, document.date, document.kind, name, code, qty, currency(gross),
      ]),
    ];
  if (tab === 2) {
    const category = controls.mode === "Categories";
    return [
      category
        ? ["Category", "Qty", "Gross sales"]
        : ["Item", "Code", "Category", "HSN", "Qty", "Gross sales"],
      ...reportProducts(report.receipts, controls).map((row) =>
        category
          ? [row.name, row.qty, currency(row.sales)]
          : [
              row.name,
              row.code,
              row.cat,
              row.hsn,
              row.qty,
              currency(row.sales),
            ],
      ),
    ];
  }
  if (tab === 3)
    return [
      ["Reference", "Receipt", "Date", "Method", "Record type", "Amount"],
      ...report.movements.map((row) => [
        row.reference,
        row.receiptId,
        row.date,
        row.method,
        row.kind,
        currency(row.amount),
      ]),
    ];
  if (tab === 4)
    return [
      ["Customer", "Receipt", "Bill date", "Billed (INR)", "Collected (INR)", "Credit returned (INR)", "Outstanding (INR)"],
      ...reportCreditBills(report, controls.search).map(({ receipt, billed, due, paid, returned }) => [
        receipt.customerName || "Customer account",
        receipt.id,
        reportDay(receipt.createdAt),
        currency(billed),
        currency(paid),
        currency(returned),
        currency(due),
      ]),
    ];
  const drawer = reportDrawer(state),
    shift = drawer.shift;
  return [
    ["Metric", "Value"],
    ["Opening cash", currency(drawer.opening)],
    ["Cash sales", currency(drawer.sales)],
    ["Credit collections", currency(drawer.collections)],
    ["Cake advances / refunds", currency(drawer.advances)],
    ...(drawer.corrections?[["Payment corrections", currency(drawer.corrections)]]:[]),
    ["Cash refunds", currency(drawer.refunds)],
    ["Expected cash", currency(drawer.expected)],
    ["Cash outside shifts", currency(drawer.unassigned.expected)],
    ["Transactions outside shifts", drawer.unassigned.count],
    ["Status", !shift ? "No shift" : shift.closedAt ? "Closed" : "Open"],
    ["Opened by", shift?.openedBy ?? ""],
    ["Closed by", shift?.closedBy ?? ""],
    ["Counted cash", shift?.closedAt ? currency(shift.counted) : ""],
    [
      "Variance",
      shift?.closedAt ? currency(shift.counted - drawer.expected) : "",
    ],
    [],
    ["Date", "Reason", "Amount"],
    ...(shift?.movements ?? []).map((row) => [
      row.createdAt,
      row.reason,
      currency(row.amount),
    ]),
  ];
}
export function reportGstRows(report) {
  return [
    [
      "Date",
      "Document type",
      "Document number",
      "Original invoice",
      "Seller GSTIN",
      "Customer",
      "Customer GSTIN",
      "GST rate %",
      "Taxable value",
      "CGST",
      "SGST",
      "Total GST",
      "Total",
    ],
    ...report.gst.documents.map((row) => [
      reportDay(row.createdAt),
      row.type,
      row.id,
      row.original,
      row.gstin,
      row.customerName,
      row.customerGstin,
      row.rate / 100,
      currency(row.taxable),
      currency(row.tax / 2),
      currency(row.tax / 2),
      currency(row.tax),
      currency(row.taxable + row.tax),
    ]),
  ];
}
export function reportCsv(rows) {
  return (
    "\ufeff" +
    rows
      .map((row) =>
        row
          .map((value) => {
            let text = String(value ?? "");
            if (
              typeof value === "string" &&
              /^(?:\s*[=+@-]|[\t\r\n])/.test(text)
            )
              text = "'" + text;
            return '"' + text.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n")
  );
}
