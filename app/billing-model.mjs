import {validUpiId} from './upi-qr.mjs';
import {
  openOrder,
  addLine,
  amount,
  availableUnits,
  checkOrderStock,
  makeTicket,
  cancelSentItem,
  saveCustomer,
  assignCustomer,
  settle,
  tenders,
  changeTable,
} from "./pos.mjs";
import { categoryMatches } from "./categories.mjs";
import { mainKitchen } from "./kitchen.mjs";
import { checkGstin } from "./gst.mjs";
import {productSearchNames} from './locale.mjs';

export function billingMoney(value) {
  const text = String(value ?? "").trim();
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(text))
    throw new Error("Enter an amount with up to two decimal places.");
  const [whole, fraction = ""] = text.split("."),
    result = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(result))
    throw new Error("This amount is too large.");
  return result;
}
export const billingSplit = (amounts) => tenders
  .map((method) => ({ method, amount: billingMoney(amounts[method] || "0") }))
  .filter((row) => row.amount > 0);
export function selectBillingPayment(amounts, automatic, method, total) {
  const next = { ...amounts }, suggestions = {};
  for (const name of Object.keys(next)) {
    if (name === method) continue;
    let value;
    try { value = billingMoney(next[name] || "0"); } catch {}
    if (automatic[name] === next[name] || value === 0 || value >= total) next[name] = "";
  }
  let current;
  try { current = billingMoney(next[method] || "0"); } catch { return { amounts: next, automatic: suggestions }; }
  if (!current || automatic[method] === next[method]) {
    next[method] = "";
    if (method === "Credit") next[method] = "0";
    else if (method !== "Cash") {
      try {
        const used = Object.entries(next).filter(([name]) => name !== method)
          .reduce((sum, [, value]) => sum + billingMoney(value || "0"), 0);
        if (used < total) next[method] = ((total - used) / 100).toFixed(2);
      } catch {}
    }
    if (next[method]) suggestions[method] = next[method];
  }
  return { amounts: next, automatic: suggestions };
}
export function billingPaymentRows(amounts, total) {
  const payments = billingSplit(amounts);
  const credit = billingMoney(amounts.Credit || "0");
  if (credit && !payments.length && credit === total)
    return {method: "Credit", paymentAmount: amounts.Credit};
  if (credit) {
    if (payments.reduce((sum, row) => sum + row.amount, credit) !== total)
      throw new Error("Payments and credit must add up to the bill total.");
    return {method: "Split", split: amounts};
  }
  if (!payments.length && total !== 0) throw new Error("Enter a payment amount.");
  const sum = payments.reduce((value, row) => value + row.amount, 0);
  if (payments.length <= 1) {
    const method = payments[0]?.method ?? "Cash";
    if (sum < total || (method !== "Cash" && sum !== total))
      throw new Error("Payments must cover the bill total.");
    return {method, paymentAmount: amounts[method] || "0"};
  }
  if (!Number.isSafeInteger(sum) || sum !== total)
    throw new Error("Payments must add up to the bill total.");
  return {method: "Split", split: amounts};
}
export function billingOrder(state, id, editable = false) {
  const order = state.orders.find((row) => row.id === id);
  if (!order) throw new Error("This bill is no longer open.");
  if (editable && (order.gateway || order.external || order.billRequested))
    throw new Error(
      order.gateway
        ? "Resolve the pending online payment before editing this bill."
        : order.external
          ? "Customer orders must be amended in Customer orders."
          : "Reopen the issued bill before editing.",
    );
  return order;
}
export function newBillingOrder(
  state,
  mode = "Quick bill",
  location = mainKitchen,
) {
  return openOrder(state, mode, undefined, location);
}
export function billingProducts(
  state,
  { query = "", category = "All", vegOnly = false } = {},
) {
  const q = query.trim().toLocaleLowerCase();
  return state.menu.filter(
    (item) =>
      item.active &&
      (category === "All" || categoryMatches(item.category, category)) &&
      (!vegOnly || ["veg", "vegan"].includes(item.diet)) &&
      productSearchNames(item).some((value) =>
        String(value ?? "")
          .toLocaleLowerCase()
          .includes(q),
      ),
  );
}
export function addBillingItem(state, id, productId) {
  const order = billingOrder(state, id, true),
    product = state.menu.find((row) => row.id === productId);
  if (!product) throw new Error("This product is unavailable.");
  if (order.mode === "Dine-in") order.billingEntry ??= "direct";
  addLine(order, product);
  if (order.billingTaxOverride !== undefined)
    order.lines.find((row) => row.id === product.id).taxBasisPoints =
      order.billingTaxOverride;
  checkOrderStock(state, order);
  return order;
}
export const preparedBillingQty = (line) =>
  (line.prepared ?? []).reduce((total, row) => total + row.qty, 0);
export const protectedBillingQty = (line) =>
  Math.max(line.sent ?? 0, preparedBillingQty(line));
export function decreaseBillingItem(state, id, lineId) {
  const order = billingOrder(state, id, true),
    line = order.lines.find((row) => row.id === lineId);
  if (!line) throw new Error("This item is no longer on the bill.");
  if (line.comboGroup) throw new Error("Remove the complete meal combo.");
  if (line.qty <= protectedBillingQty(line))
    throw new Error("Use Cancel sent for items already sent or prepared.");
  line.qty--;
  if (!line.qty) order.lines = order.lines.filter((row) => row !== line);
  order.discount = Math.min(
    order.discount ?? 0,
    amount({ ...order, discount: 0 }, state.taxBasisPoints).subtotal,
  );
}
export function clearBillingUnsent(state, id) {
  const order = billingOrder(state, id, true);
  // Keep complete sent/prepared combo groups to preserve their price allocation.
  const groups = new Set(
    order.lines
      .filter((line) => line.comboGroup && protectedBillingQty(line))
      .map((line) => line.comboGroup),
  );
  order.lines = order.lines
    .map((line) => ({
      ...line,
      qty: groups.has(line.comboGroup) ? line.qty : protectedBillingQty(line),
    }))
    .filter((line) => line.qty);
  order.discount = Math.min(
    order.discount ?? 0,
    amount({ ...order, discount: 0 }, state.taxBasisPoints).subtotal,
  );
}
export function setBillingDiscount(state, id, value) {
  const order = billingOrder(state, id, true),
    discount = billingMoney(value);
  if (
    discount > amount({ ...order, discount: 0 }, state.taxBasisPoints).subtotal
  )
    throw new Error("Discount cannot exceed the subtotal.");
  order.discount = discount;
}
export function billingUnitPrice(value) {
  const price = billingMoney(value);
  if (price > 99999900) throw new Error("Enter a unit price of ₹999,999 or less.");
  return price;
}
export function setBillingPrice(state, id, lineId, value) {
  const order = billingOrder(state, id, true);
  const line = order.lines.find((row) => row.id === lineId);
  if (!line) throw new Error("This item is no longer on the bill.");
  if (line.comboGroup || protectedBillingQty(line))
    throw new Error("Prices for prepared items and meal combos are locked.");
  line.price = billingUnitPrice(value);
  order.discount = Math.min(order.discount ?? 0, amount(order, state.taxBasisPoints).subtotal);
}
export function setBillingTax(state, id, value) {
  const order = billingOrder(state, id, true),
    rate = billingMoney(value);
  if (rate > 10000) throw new Error("Enter a tax rate between 0 and 100.");
  order.untaxed = false;
  order.taxBasisPoints = rate;
  order.billingTaxOverride = rate;
  for (const line of order.lines) line.taxBasisPoints = rate;
}
export function setBillingNote(state, id, value, lineId) {
  const order = billingOrder(state, id, true),
    note = String(value ?? "").trim();
  if (note.length > 180)
    throw new Error("Keep instructions within 180 characters.");
  if (!lineId) {
    order.note = note;
    return;
  }
  const line = order.lines.find((row) => row.id === lineId);
  if (!line) throw new Error("This item is no longer on the bill.");
  line.note = note;
  line.modifier = [line.comboName ? "Combo: " + line.comboName : "", note]
    .filter(Boolean)
    .join(" · ");
}
export function sendBillingKot(state, id) {
  const order = billingOrder(state, id);
  if (order.gateway || order.billRequested)
    throw new Error(
      "Resolve payment or reopen this bill before sending items.",
    );
  if (!order.external) checkOrderStock(state, order);
  return makeTicket(state, order);
}
export function cancelBillingSent(state, id, lineId, qty, reason) {
  const order = billingOrder(state, id, true);
  const ticket = cancelSentItem(
    state,
    order,
    lineId,
    Number(qty),
    String(reason ?? ""),
  );
  order.discount = Math.min(
    order.discount ?? 0,
    amount({ ...order, discount: 0 }, state.taxBasisPoints).subtotal,
  );
  return ticket;
}
export function saveBillingCustomer(state, id, fields) {
  const order = billingOrder(state, id, true),
    existing =
      fields.customerId &&
      state.customers.find((row) => row.id === fields.customerId);
  if (fields.customerId && !existing)
    throw new Error("Choose an existing customer.");
  const name = String(fields.name ?? "").trim(),
    phone = String(fields.phone ?? "").trim(),
    address = String(fields.address ?? "").trim();
  if (!name || name.length > 100 || phone.length > 30 || address.length > 500)
    throw new Error("Enter a customer name and valid contact details.");
  if (order.mode === "Delivery" && !address)
    throw new Error("Enter the delivery address.");
  const customer = saveCustomer(
    state,
    {
      name,
      phone,
      limit: existing ? existing.limit : null,
      gstin: checkGstin(fields.gstin ?? existing?.gstin ?? ""),
    },
    existing?.id,
  );
  customer.address = address;
  assignCustomer(state, order, customer.id);
  order.deliveryAddress = address;
  return customer;
}
export function issueBillingBill(state, id) {
  const order = billingOrder(state, id);
  if (order.gateway)
    throw new Error("Resolve the pending online payment first.");
  if (!order.lines.length) throw new Error("Add items before billing.");
  if (order.mode !== "Dine-in")
    throw new Error("Take payment directly for this order type.");
  if (
    order.billingEntry === "order" &&
    order.lines.some((line) => !line.noKitchen && line.qty > line.sent)
  )
    throw new Error(
      "Send pending KOT items before printing this take-order bill.",
    );
  checkOrderStock(state, order);
  if (!order.billRequested) {
    order.billRequested = true;
    order.billIssuedAt = new Date().toISOString();
  }
  return order;
}
export function reopenBillingBill(state, id) {
  const order = billingOrder(state, id);
  if (order.gateway || order.external)
    throw new Error("This bill cannot be amended here.");
  delete order.billRequested;
  delete order.billIssuedAt;
}
export function changeBillingTable(state, id, table) {
  return changeTable(state, billingOrder(state, id, true), table);
}
export function billingCashOptions(total) {
  return [
    ...new Set([
      total,
      ...[10000, 50000, 100000, 200000]
        .map((value) => Math.ceil(total / value) * value)
        .filter((value) => value > total),
    ]),
  ].slice(0, 4);
}
export function payBillingOrder(
  state,
  id,
  { method = "Cash", received = "", split = {}, reference = "", expectedTotal, creditCustomerId, paymentAmount, paymentAmounts, allowCreditOverLimit = false },
) {
  const order = billingOrder(state, id),
    total = amount(order, state.taxBasisPoints).total;
  if (expectedTotal !== undefined && total !== expectedTotal)
    throw new Error("The bill total changed. Review the payment again.");
  if (paymentAmounts) {
    const payment = billingPaymentRows(paymentAmounts, total);
    if (method === "Split" && payment.method !== "Split")
      throw new Error("Enter amounts for at least two payment methods.");
    method = payment.method;
    split = payment.split ?? {};
    paymentAmount = payment.paymentAmount;
  }
  const entered = paymentAmount === undefined ? undefined : billingMoney(paymentAmount);
  if (entered !== undefined) {
    if (!tenders.includes(method) && method !== "Credit")
      throw new Error("Choose one payment method.");
    if (method !== "Cash" && entered !== total)
      throw new Error("Enter the full bill amount for this payment method.");
  }
  if (order.mode === "Dine-in" && !order.billRequested)
    throw new Error("Print the unpaid bill before recording payment.");
  if (
    order.mode === "Dine-in" &&
    order.billingEntry === "order" &&
    order.lines.some((line) => !line.noKitchen && line.qty > line.sent)
  )
    throw new Error(
      "Send pending KOT items before settling this take-order bill.",
    );
  const hasCredit = method === "Credit" || method === "Split" && billingMoney(split.Credit || "0") > 0;
  const customerId = hasCredit ? creditCustomerId ?? order.customerId : order.customerId;
  const customer = state.customers.find((row) => row.id === customerId);
  const sale = customerId === order.customerId ? order : {
    ...order, customerId, customerName: undefined, customerPhone: undefined, deliveryAddress: undefined,
  };
  if (
    order.mode === "Delivery" &&
    !(sale.deliveryAddress || customer?.address)?.trim()
  )
    throw new Error("Add the customer delivery address before payment.");
  if (order.gateway || order.external?.prepaid)
    throw new Error("Use the existing online or marketplace settlement.");
  const payments = method === "Split" ? [...billingSplit(split), ...(billingMoney(split.Credit || "0") ? [{method:"Credit", amount:billingMoney(split.Credit)}] : [])] : [];
  const cashPart = payments.find((row) => row.method === "Cash")?.amount ?? 0;
  const cash =
    method === "Cash"
      ? entered ?? billingMoney(received)
      : method === "Split"
        ? cashPart
        : 0;
  const receipt = settle(
    state,
    sale,
    method,
    cash,
    payments,
    customerId,
    undefined,
    Boolean(paymentAmounts && hasCredit && allowCreditOverLimit),
  );
  if (validUpiId(state.receiptSettings?.upiId) && receipt.tenders?.some(row => row.method === 'UPI' && row.amount > 0)) {
    receipt.upiPayee = {upiId:state.receiptSettings.upiId, name:state.receiptSettings.name};
  }
  receipt.cashReceived = cash;
  receipt.paymentReference = String(reference ?? "")
    .trim()
    .slice(0, 100);
  receipt.note = order.note;
  receipt.guests = order.guests;
  receipt.server = order.server;
  if (order.mode === "Dine-in")
    receipt.billingEntry = order.billingEntry ?? "direct";
  receipt.customerAddress = sale.deliveryAddress || customer?.address || "";
  return receipt;
}
export function billingAvailability(state, product, order) {
  const available = availableUnits(
    state,
    product,
    order?.location ?? mainKitchen,
  );
  if (available === undefined) return undefined;
  const used =
    order?.lines
      .filter((line) => (line.productId ?? line.id) === product.id)
      .reduce(
        (total, line) => total + line.qty - preparedBillingQty(line),
        0,
      ) ?? 0;
  return Math.max(0, available - used);
}
