import {modernIcon} from './ui-icons.mjs';
import theme from "./billing-theme.mjs";
import {receiptWhatsapp,whatsappPhone} from "./sharing.mjs";
import {indianMobile} from './mobile-number.mjs';
import {watchPhoneFields} from './phone-fields.mjs';
import { amount, modes, tenders, customerDue, confirmPreparation, saveCustomer } from "./pos.mjs";
import { categoryNames } from "./categories.mjs";
import { listPhotoIds, loadVisiblePhotos, starterPhoto } from "./photos.mjs";
import { mainKitchen, stockedDish } from "./kitchen.mjs";
import { removeCombo } from "./combos.mjs";
import { receiptUpiQr, staticUpiQr, validUpiId, saleUpiQr } from "./upi-qr.mjs";
import {
  billingMoney,
  billingPaymentRows,
  selectBillingPayment,
  billingSplit,
  billingProducts,
  billingOrder,
  newBillingOrder,
  addBillingItem,
  decreaseBillingItem,
  clearBillingUnsent,
  setBillingDiscount,
  setBillingPrice,
  billingUnitPrice,
  setBillingTax,
  setBillingNote,
  sendBillingKot,
  cancelBillingSent,
  saveBillingCustomer,
  issueBillingBill,
  reopenBillingBill,
  changeBillingTable,
  billingCashOptions,
  payBillingOrder,
  billingAvailability,
  protectedBillingQty,
} from "./billing-model.mjs";

const E = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const M = (value) =>
  "₹" +
  (value / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const I = name => modernIcon(name);
const B = (label, action, cls = "", id = "", extra = "") =>
  `<button type="button" class="${cls}" data-billing="${action}" data-id="${E(id)}" ${extra}>${label}</button>`;
const field = (label, content) => `<label>${label}${content}</label>`;
const input = (name, value = "", type = "text", attrs = "") =>
  `<input name="${name}" value="${E(value)}" type="${type}" ${attrs}>`;
const badge = (label, cls = "") =>
  `<span class="badge ${cls}">${E(label)}</span>`;
const date = (value) =>
  new Date(value).toLocaleString((globalThis.document?.documentElement?.lang||"en-IN"), {
    dateStyle: "medium",
    timeStyle: "short",
  });

export function mountBilling(host, ctx) {
  const root = host.attachShadow({ mode: "open" }),
    prefs = ctx.preferences ?? {};
  const quick = ctx.quickBill;
  if (quick) host.setAttribute("data-quick-billing", "");
  if (quick) watchPhoneFields(root);
  const activeOrderKey = ctx.activeOrderKey ?? 'eromart.billing.active-order';
  const availableOrders = () => state().orders.filter(row => !quick || (
    row.mode === 'Quick bill' && !row.gateway && !row.external &&
    !row.lines.some(line => line.sent || line.prepared?.length)
  ));
  const ui = {
    query: "",
    category: "All",
    view: "grid",
    vegOnly: false,
    mobileCart: false,
    screen: "order",
    ...prefs,
  };
  let selected = ctx.getSelected?.() ?? ui.selectedId ?? null,
    photos = new Set(),
    disposed = false,
    toastTimer,
    dialogReturn,
    submitAction,
    priceScrollFrame,
    paymentMethod = "Cash",
    paymentTotal;
  const $ = (id) => root.getElementById(id),
    state = () => ctx.getState(),
    order = () => availableOrders().find((row) => row.id === selected);
  root.innerHTML = `<style>${theme}\n.qb-phone-field{position:relative;display:block;width:100%}.qb-phone-field>input{padding-left:55px!important}.qb-phone-prefix{position:absolute;left:13px;top:50%;transform:translateY(-50%);z-index:1;color:var(--muted);font:600 14px/1 system-ui,sans-serif;pointer-events:none;border-right:1px solid var(--line);padding-right:8px}@media(max-width:700px){.quick-billing~.toast{left:50%!important;right:auto!important;transform:translateX(-50%)!important;bottom:calc(92px + env(safe-area-inset-bottom))!important;text-align:center;width:max-content;max-width:calc(100vw - 32px)}}</style><div class="cashier${quick ? " quick-billing" : ""}"><main class="main" aria-label="Billing workspace" id="billing-main"></main></div><dialog id="billing-dialog" class="dialog-shell" aria-labelledby="billing-dialog-title"></dialog><div id="billing-toast" class="toast hidden" role="status"></div>`;
  const dialog = $("billing-dialog");
  function remember() {
    Object.assign(prefs, ui, { selectedId: selected });
    try {
      if (selected)
        localStorage.setItem(activeOrderKey, selected);
      else localStorage.removeItem(activeOrderKey);
    } catch {}
  }
  function select(id) {
    selected = id;
    ctx.onSelect?.(id);
    remember();
  }
  function ensure() {
    if (!order()) {
      const created = ctx.commit((next) =>
        newBillingOrder(next, "Quick bill", ctx.getLocation?.() ?? mainKitchen),
      );
      select(created.id);
    }
    return order();
  }
  function commit(fn) {
    const result = ctx.commit(fn);
    remember();
    return result;
  }
  function toast(message) {
    $("billing-toast").textContent = message;
    $("billing-toast").classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(
      () => $("billing-toast")?.classList.add("hidden"),
      3200,
    );
  }
  function title(text, actions = "", layout = "") {
    return `<header class="header ${layout}">${quick ? backButton() : ""}<div class="grow"><h1>${E(text)}</h1></div><div class="header-actions">${actions}</div></header>`;
  }
  const navigationButton = () =>
    B(I("menu"), "navigation", "navlaunch", "", 'aria-label="Open navigation" aria-haspopup="dialog"');
  const backButton = () => B(I("back"), "back", "quick-back", "", 'aria-label="Back" title="Back"');
  const historyButton = () => quick ? B("History", "history") : "";
  function resetOrderScreen() {
    Object.assign(ui, {
      screen: "order",
      receiptId: null,
      query: "",
      category: "All",
      mobileCart: false,
    });
  }
  function totals(o = order()) {
    return o
      ? amount(o, state().taxBasisPoints)
      : { subtotal: 0, total: 0, tax: 0 };
  }
  function count(o = order()) {
    return o?.lines.reduce((total, line) => total + line.qty, 0) ?? 0;
  }
  function editable(o = order()) {
    return !o?.gateway && !o?.external && !o?.billRequested;
  }
  function currentReceipt() {
    return state().receipts.find((row) => row.id === ui.receiptId);
  }
  function focusProduct() {
    root.querySelector("#billing-search")?.focus({ preventScroll: true });
  }
  function render() {
    if (disposed) return;
    const active = root.activeElement,
      focusAction = active?.dataset?.billing,
      focusId = active?.dataset?.id;
    const menuScroll = $("menuScroll")?.scrollTop ?? 0,
      categoryScroll = root.querySelector('.cats')?.scrollLeft ?? 0,
      cartScroll = $("cartItems")?.scrollTop ?? 0;
    if (
      order()?.billRequested &&
      ui.screen !== "receipt"
    )
      ui.screen = "bill";
    if (ui.screen === "receipt" && currentReceipt()) renderReceipt();
    else if (ui.screen === "bill" && order()) renderBill();
    else {
      ui.screen = "order";
      renderOrder();
    }
    if ($("menuScroll")) $("menuScroll").scrollTop = menuScroll;
    if (root.querySelector('.cats')) root.querySelector('.cats').scrollLeft = categoryScroll;
    if ($("cartItems")) $("cartItems").scrollTop = cartScroll;
    if (focusAction) {
      [...root.querySelectorAll("[data-billing]")]
        .find(
          (el) =>
            el.dataset.billing === focusAction && el.dataset.id === focusId,
        )
        ?.focus({ preventScroll: true });
    }
    remember();
    loadPhotos();
  }
  function renderOrder() {
    const o = order(),
      s = state(),
      t = totals(o),
      customer = s.customers.find((row) => row.id === o?.customerId),
      pending = o?.lines.some(
        (line) => !line.noKitchen && line.qty > line.sent,
      ),
      canEdit = editable(o),
      canSend = !o?.gateway && !o?.billRequested;
    const categories = ["All", ...categoryNames(s)],
      activeMode = o?.mode ?? "Quick bill";
    const rate =
      o?.untaxed || (!o && s.taxOff)
        ? "0"
        : new Set(
              o?.lines.map(
                (line) =>
                  line.taxBasisPoints ?? o.taxBasisPoints ?? s.taxBasisPoints,
              ) ?? [s.taxBasisPoints],
            ).size > 1
          ? "Item rates"
          : String(
              (o?.billingTaxOverride ?? o?.taxBasisPoints ?? s.taxBasisPoints) /
                100,
            );
    const location = o?.location ?? ctx.getLocation?.() ?? mainKitchen;
    const newBill = B(I("plus") + " New bill", "new", "primary");
    const navigation = quick
      ? navigationButton() + `<div class="quick-header-controls">${historyButton()}${newBill}</div>`
      : navigationButton() +
        B(I("tables") + " Tables", "navigate", "wide", "Floor") +
        B(I("kitchen") + " Kitchen", "navigate", "wide", "Kitchen") + newBill;
    const entries = count(o);
    const mobileActions = quick
      ? B(ui.mobileCart
        ? I("back") + "<span>Back to menu</span>"
        : `<span>View order</span><small>${entries} ${entries === 1 ? "item" : "items"}</small>`,
        "mobile-cart", "quick-cart-toggle") +
        B(`<span>Complete bill</span><strong id="mobile-pay-total">${M(t.total)}</strong>`,
          "payment", "primary quick-complete", "",
          'aria-label="Complete bill" aria-describedby="mobile-pay-total"' + (entries ? "" : " disabled"))
      : B(`<span>${ui.mobileCart ? "← Back to menu" : "View order · " + entries + " items"}</span><strong>${M(t.total)}</strong>`,
        "mobile-cart", "primary");
    $("billing-main").innerHTML =
      title("Billing", navigation, quick ? "quick-order-header" : "") +
      `<div class="orderbar">${quick ? '' : `<div class="modes" role="group" aria-label="Order type">${modes.map((mode) => B(E(mode), "mode", mode === activeMode ? "active" : "", mode, `aria-pressed="${mode === activeMode}"`)).join("")}</div>`}<div class="tabs" aria-label="Open bills">${availableOrders()
        .filter((row) => row.lines.length || row.id === selected || row.table)
        .map((row) =>
          B(
            E(
              row.table
                ? "Table " + tableName(row.table)
                : "Bill " + row.number,
            ) + (row.billRequested ? " · Unpaid" : ""),
            "activate",
            row.id === selected ? "active" : "",
            row.id,
            `aria-pressed="${row.id === selected}"`,
          ),
        )
        .join("")}</div></div>` +
      `<div class="workspace ${ui.mobileCart ? "cartopen" : ""}"><section class="menu" aria-label="Product catalogue"><div class="menutop"><div class="row"><div class="search">${I("search")}<input id="billing-search" type="search" aria-label="Search menu" placeholder="${quick ? "Search products" : "Name, code or barcode"}" value="${E(ui.query)}"></div>${B(ui.view === "grid" ? "List" : "Photos", "view", "", "", 'aria-label="Toggle menu view"')}<label class="row vegfilter"><input id="billing-veg" type="checkbox" style="width:16px;min-height:16px;accent-color:#193a6a" ${ui.vegOnly ? "checked" : ""}> Veg only</label></div><div class="cats" aria-label="Product categories">${categories.map((category) => B(E(category), "category", category === ui.category ? "active" : "", category, `aria-pressed="${category === ui.category}"`)).join("")}${!quick && s.combos?.some((row) => row.active) ? B("Meal combos", "category", ui.category === "Meal combos" ? "active" : "", "Meal combos") : ""}</div>${!quick && s.kitchen.locations.length > 1 ? `<label class="row note">Kitchen<select id="billing-location" aria-label="Kitchen" class="location" ${o?.lines.length || !canEdit ? "disabled" : ""}>${s.kitchen.locations.map((row) => `<option value="${E(row.id)}" ${row.id === location ? "selected" : ""}>${E(row.name)}</option>`).join("")}</select></label>` : ""}</div><div class="menu-scroll" id="menuScroll"><div id="billing-products" class="products ${ui.view === "list" ? "list" : ""}"></div></div></section>` +
      `<section class="cart" aria-label="Current order"><div class="cart-head"><div class="row spread"><h2>Current order <span class="itemcount">${count(o)} ${count(o) === 1 ? "item" : "items"}</span></h2>${badge(o?.table ? "Table " + tableName(o.table) : "Bill " + (o?.number ?? 1))}</div><div class="row spread cartmeta"><small>${E(activeMode)}${o?.mode === "Dine-in" ? " · " + (o.billingEntry === "order" ? "Take order" : "Direct billing") : ""}${o?.table ? " · " + (o.guests ?? 1) + " guests · " + E(o.server || "Counter staff") : ""}${o?.external ? " · " + E(o.external.reference || o.external.source) : ""}</small>${o?.table ? B("Change", "change-table", "textbtn", "", "" + (!canEdit ? "disabled" : "")) : ""}</div><div class="customer row spread"><div class="grow"><strong>${E(customer?.name || "Walk-in customer")}</strong>${customer?.phone ? " <small>" + E(customer.phone) + "</small>" : ""}</div>${B(customer ? "Edit" : "Add customer", "customer", "", "", canEdit ? "" : "disabled")}</div></div><div class="cart-columns"><span>${quick ? 'Product' : 'Item'}</span><span>Qty</span>${quick ? '<span>Rate</span>' : ''}<span>Amount</span></div><div class="cart-items" id="cartItems">${o?.lines.length ? o.lines.map(lineHTML).join("") : `<div class="empty">${I("cart")}<strong>No items yet</strong></div>`}</div><div class="cart-foot"><div class="row spread carttools">${B(o?.note ? "Edit note" : "+ Note", "note", "textbtn", "", "" + (!canEdit ? "disabled" : ""))}${B(o?.discount ? "Edit discount" : "+ Discount", "discount", "textbtn", "", "" + (!canEdit || !o?.lines.length ? "disabled" : ""))}${B(quick ? "Clear items" : "Clear unsent", "clear", "textbtn danger", "", "" + (!canEdit || !o?.lines.some((line) => line.qty > protectedBillingQty(line)) ? "disabled" : ""))}</div>${o?.note ? `<div class="note-preview">${E(o.note)}</div>` : ""}<div class="row spread subtotals"><span>Subtotal <strong id="billing-subtotal">${M(t.subtotal)}</strong></span><span>${B("Tax (" + E(rate) + (rate === "Item rates" ? "" : "%") + ")", "tax", "textbtn", "", "" + (!canEdit || !o?.lines.length ? "disabled" : ""))} <strong id="billing-tax">${M(t.tax)}</strong></span></div><div class="row spread" id="billing-discount-line" ${t.discount?"":"hidden"}><span>Discount</span><strong id="billing-discount-value">−${M(t.discount??0)}</strong></div><div class="total row spread"><span>Total</span><strong id="billing-total">${M(t.total)}</strong></div>${o?.external ? `<p class="note">${o.external.prepaid ? "Prepaid order · record marketplace settlement." : "Customer order · prices and items are reserved."}</p>` : ""}${o?.gateway ? '<p class="note">Online payment pending · stock is reserved.</p>' : ""}<div class="actions billing-actions">${quick ? '' : B("Send KOT", "send", "kot-action", "", !pending || !canSend ? "disabled" : "") + B("Send &amp; print KOT", "send-print", "kot-action", "", !pending || !canSend ? "disabled" : "")}${B(o?.gateway ? "Resume payment" : o?.external?.prepaid ? "Record settlement" : o?.mode === "Dine-in" ? I("print") + " Print bill" : quick ? "Complete bill" : "Take payment", o?.gateway || o?.external?.prepaid ? "legacy-payment" : o?.mode === "Dine-in" ? "issue" : "payment", "primary", "", "" + (!o?.lines.length ? "disabled" : ""))}</div>${!quick && needsPreparation(o) ? B("Confirm preparation", "prepare", "textbtn") : ""}</div></section><div class="mobilebar">${mobileActions}</div></div>`;
    renderProducts();
  }
  function tableName(id) {
    return state().dining?.tables.find((row) => row.id === id)?.name ?? id;
  }
  function needsPreparation(o) {
    return (
      o &&
      editable(o) &&
      state().kitchen.posting === "prepare" &&
      o.lines.some(
        (line) =>
          line.qty > (line.prepared ?? []).reduce((n, row) => n + row.qty, 0) &&
          state().menu.some(
            (item) =>
              item.id === (line.productId ?? line.id) && !stockedDish(item),
          ),
      )
    );
  }
  function renderProducts() {
    if (!$("billing-products")) return;
    const o = order();
    const comboView = ui.category === "Meal combos";
    const rows = comboView
      ? (state().combos ?? []).filter(
          (row) =>
            row.active &&
            row.name
              .toLocaleLowerCase()
              .includes(ui.query.trim().toLocaleLowerCase()),
        )
      : billingProducts(state(), ui);
    $("billing-products").innerHTML =
      rows
        .map((product) => {
          if (comboView)
            return B(
              `<div class="photo placeholder">${I("food")}<span>Meal combo</span></div><div class="pbody"><div class="pname">${E(product.name)}</div><div class="row spread"><span class="price">${M(product.price)}</span><span class="add">+</span></div><span class="stock">Choose your meal</span></div>`,
              "combo",
              "product combo-card",
              product.id,
              editable(o) ? "" : "disabled",
            );
          const available = billingAvailability(state(), product, o),
            qty =
              o?.lines
                .filter((line) => (line.productId ?? line.id) === product.id)
                .reduce((n, line) => n + line.qty, 0) ?? 0;
          const image = photos.has(product.id)
            ? `<img class="photo" data-item-photo="${E(product.id)}" alt="" decoding="async">`
            : starterPhoto(product)
              ? `<img class="photo" src="${E(starterPhoto(product))}" alt="" decoding="async" loading="lazy">`
              : `<img class="photo" src="/images/product-placeholder.svg" alt="" loading="lazy">`;
          const diet = product.diet === "na" ? "" : `<span class="veg ${product.diet === "nonveg" ? "non" : product.diet === "egg" ? "diet-egg" : product.diet === "vegan" ? "diet-vegan" : ""}" aria-label="${{ nonveg: "Non vegetarian", egg: "Egg", vegan: "Vegan" }[product.diet] || "Vegetarian"}"></span>`;
          const code = `<span class="code">${E(product.id)}</span>`;
          const price = `<span class="price">${M(product.price)}</span>`;
          const add = `<span class="add">${qty || "+"}</span>`;
          const stock = `<span class="stock">${available === undefined ? "Made to order" : available + " available"}</span>`;
          const details = quick && ui.view === "list"
            ? `<div class="pbody quick-list-body"><div class="quick-list-details"><div class="row">${diet}${code}</div><div class="pname">${E(product.name)}</div><div class="row quick-list-price">${price}${stock}</div></div>${add}</div>`
            : `<div class="pbody"><div class="row spread">${diet}${code}</div><div class="pname">${E(product.name)}</div><div class="row spread">${price}${add}</div>${stock}</div>`;
          return `<div class="catalog-item">${B(
            image + details,
            "add",
            "product",
            product.id,
            `aria-label="Add ${E(product.name)}" title="${E(product.name)}" ${available === 0 || !editable(o) ? "disabled" : ""}`,
          )}${quick&&qty?B('−','remove-catalog','catalog-remove',product.id,`aria-label="Remove one ${E(product.name)}"`):''}</div>`;
        })
        .join("") || '<div class="empty">No matching products.</div>';
    loadPhotos();
  }
  function lineHTML(line) {
    const o = order();
    const product = state().menu.find(row => row.id === (line.productId ?? line.id));
    const available = product ? billingAvailability(state(), product, o) : 0;
    const canEdit = editable(o);
    const quantity = line.comboGroup ? `<div class="qty locked">Qty ${line.qty}</div>` : `<div class="qty">${B("−", "decrease", "", line.id, `aria-label="Decrease ${E(line.name)}" ${!canEdit || line.qty <= protectedBillingQty(line) ? "disabled" : ""}`)}<span>${line.qty}</span>${B("+", "increase", "", line.id, `aria-label="Increase ${E(line.name)}" ${!canEdit || !product?.active || available === 0 ? "disabled" : ""}`)}</div>`;
    if (quick) {
      const priceEditable = canEdit && !line.comboGroup && !protectedBillingQty(line);
      const rate = priceEditable
        ? `<label class="price-edit"><span aria-hidden="true">₹</span><input type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" data-price="${E(line.id)}" value="${(line.price / 100).toFixed(2)}" aria-label="Unit price for ${E(line.name)} (₹)"></label>`
        : `<span>${M(line.price)}</span>`;
      return `<div class="line orderline"><div class="name">${E(line.name)}</div>${quantity}<div class="rate">${rate}</div><span class="amount" data-line-amount>${M(line.qty * line.price)}</span></div>`;
    }
    const status = [
      line.sent ? line.sent + " sent" : "",
      line.qty > line.sent ? line.qty - line.sent + " new" : "",
    ].filter(Boolean).join(" · ");
    return `<div class="line orderline"><div class="grow"><div class="name">${E(line.name)}</div><div class="line-meta"><small>${M(line.price) + (status ? " · " + E(status) : "")}</small>${B(line.note ? "Edit note" : "+ Note", "item-note", "link", line.id, `aria-label="Note for ${E(line.name)}" ${canEdit ? "" : "disabled"}`)}${line.sent ? B("Cancel sent", "cancel-sent", "link danger", line.id, canEdit ? "" : "disabled") : line.comboGroup && o.lines.find((row) => row.comboGroup === line.comboGroup) === line ? B("Remove meal", "remove-combo", "link danger", line.comboGroup, canEdit ? "" : "disabled") : ""}</div>${line.note || line.comboName ? `<div class="note-preview muted">${E(line.note || line.comboName)}</div>` : ""}</div>${quantity}<span class="amount">${M(line.qty * line.price)}</span></div>`;
  }
  function refreshPriceTotals(bill, control) {
    const line = bill.lines.find(row => row.id === control.dataset.price);
    const totals = amount(bill, state().taxBasisPoints);
    const lineAmount = control.closest(".orderline").querySelector("[data-line-amount]");
    if (lineAmount) lineAmount.textContent = M(line.qty * line.price);
    $("billing-subtotal").textContent = M(totals.subtotal);
    $("billing-tax").textContent = M(totals.tax);
    $("billing-discount-line").hidden = !totals.discount;
    $("billing-discount-value").textContent = "−" + M(totals.discount ?? 0);
    root.querySelector('[data-billing="discount"]').textContent = totals.discount ? "Edit discount" : "+ Discount";
    $("billing-total").textContent = root.querySelector(".mobilebar strong").textContent = M(totals.total);
  }
  function updatePrice(control, save = false) {
    const bill = order(), line = bill?.lines.find(row => row.id === control.dataset.price);
    if (!line) return false;
    try {
      const price = billingUnitPrice(control.value);
      if (save) {
        if (price !== line.price) commit(next => setBillingPrice(next, bill.id, line.id, control.value));
        control.value = (price / 100).toFixed(2);
        refreshPriceTotals(order(), control);
      } else {
        const lines = bill.lines.map(row => row === line ? {...line, price} : row);
        refreshPriceTotals({...bill, lines}, control);
      }
      control.removeAttribute("aria-invalid");
      return true;
    } catch (error) {
      control.setAttribute("aria-invalid", "true");
      refreshPriceTotals(bill, control);
      if (save) toast(error.message);
      return false;
    }
  }
  function billBody(data, paid = false) {
    const s = state(),
      customer = s.customers.find((row) => row.id === data.customerId),
      t = paid ? data : amount(data, s.taxBasisPoints);
    const qr = paid ? saleUpiQr(data, s.receiptSettings) : "";
    return `<div class="row spread"><div><h2>${E(s.receiptSettings?.name || "EROMART")}</h2><small>${E(s.receiptSettings?.address || "Bakery & restaurant · Counter 01")}</small>${(paid ? data.gstin : s.gst?.gstin) ? "<br><small>GSTIN " + E(paid ? data.gstin : s.gst.gstin) + "</small>" : ""}</div><span class="${paid ? "badge green" : "paystatus"}">${paid ? (data.method === "Credit" ? "CREDIT" : "PAID") : "UNPAID"}</span></div><div class="divider"></div><div class="row spread wrap"><div><strong>${paid ? "Receipt " + E(data.id) : "Bill " + data.number}</strong><br><small>${E(data.mode)}${data.table ? " · Table " + E(tableName(data.table)) + " · " + (data.guests ?? 1) + " guests" : ""}</small></div><small>${E(date(data.createdAt))}</small></div><p style="margin-top:8px">${E((paid ? data.customerName : customer?.name) || "Walk-in customer")}</p>${data.customerAddress || data.deliveryAddress ? "<small>" + E(data.customerAddress || data.deliveryAddress) + "</small>" : ""}<div class="receipt-table-wrap"><table class="receipt-table"><thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead><tbody>${data.lines.map((line) => `<tr><td>${E(line.printName || line.name)}</td><td>${line.qty}</td><td>${M(line.price)}</td><td>${M(line.price * line.qty)}</td></tr>`).join("")}</tbody></table></div><div class="stack" style="gap:7px"><div class="row spread"><span>Subtotal</span><strong>${M(t.subtotal)}</strong></div><div class="row spread"><span>Discount</span><strong>−${M(t.discount ?? 0)}</strong></div><div class="row spread"><span>Tax</span><strong>${M(t.tax)}</strong></div><div class="total row spread"><span>${paid ? (data.method === "Credit" ? "Amount on credit" : "Amount paid") : "Total payable"}</span><strong>${M(t.total)}</strong></div>${paid ? `<div class="row spread"><span>Payment</span><strong>${E(data.method)}</strong></div>${(data.tenders ?? []).length > 1 ? data.tenders.map((row) => `<div class="row spread"><span>${E(row.method)}</span><strong>${M(row.amount)}</strong></div>`).join("") : ""}${data.tenders?.some((row) => row.method === "Cash") ? `<div class="row spread"><span>Cash received</span><strong>${M(data.cashReceived ?? (data.tenders.find((row) => row.method === "Cash")?.amount ?? 0) + (data.change ?? 0))}</strong></div><div class="row spread"><span>Change</span><strong>${M(data.change ?? 0)}</strong></div>` : ""}${data.paymentReference ? `<div class="row spread"><span>Reference</span><strong>${E(data.paymentReference)}</strong></div>` : ""}` : ""}</div>${qr}`;
  }
  function renderBill() {
    const o = order();
    $("billing-main").innerHTML =
      title(
        "Billing",
        B(
          I("back") + " " + (o.table ? "Tables" : "Orders"),
          o.table ? "navigate" : "back-order",
          "",
          o.table ? "Floor" : "",
        ),
      ) +
      `<div class="page"><div class="billlayout"><article class="billpaper">${billBody(o)}</article><aside class="panel stack"><h2>Awaiting payment</h2><div class="row wrap">${badge(o.mode === "Dine-in" ? (o.billingEntry === "order" ? "Take order" : "Direct billing") : "Order reviewed", "green")}${badge("Bill issued", "green")}${badge("Payment", "grey")}</div><div class="stepbox"><small>Outstanding amount</small><h1 style="margin-top:5px">${M(totals(o).total)}</h1></div>${B("Record payment", "payment", "primary full")}${B(I("print") + " Print unpaid bill", "print-unpaid")}${B("Reopen order / amend bill", "reopen")}</aside></div></div>`;
  }
  function renderReceipt() {
    const r = currentReceipt();
    $("billing-main").innerHTML =
      title(
        r.method === "Credit" ? "Credit recorded" : "Payment complete",
        quick ? navigationButton() + historyButton() : B("Receipts", "navigate", "", "Receipts"),
      ) +
      `<div class="page"><div class="billlayout"><article class="billpaper">${billBody(r, true)}</article><aside class="panel stack">${badge(r.method === "Credit" ? "Customer account charged" : "Payment recorded", "green")}<h2>${M(r.total)}</h2>${r.table ? "<p>Table " + E(tableName(r.table)) + " is now marked Cleaning.</p>" : ""}${B(I("print") + " Print " + (r.method === "Credit" ? "credit" : "paid") + " receipt", "print-paid", "primary")}${B(r.table ? "Back to tables" : "New bill", r.table ? "navigate" : "new", "", r.table ? "Floor" : "")}${B(quick ? "View transactions" : "View receipts", "navigate", "", "Receipts")}${quick && ui.whatsappLink ? `<a class="link" href="${E(ui.whatsappLink)}" target="_blank" rel="noopener noreferrer">Open WhatsApp draft</a>` : ''}</aside></div></div>`;
  }
  function loadPhotos() {
    if (!disposed) loadVisiblePhotos(root);
  }
  function closeModal() {
    if (dialog.open) dialog.close();
    submitAction = undefined;
    dialogReturn?.isConnected && dialogReturn.focus({ preventScroll: true });
  }
  function modal(title, content, handler, label = "Save", actions, checkout = false) {
    dialogReturn = root.activeElement;
    submitAction = handler;
    dialog.classList.toggle("quick-checkout", checkout);
    const body = content + '<div id="billing-error" class="error" role="alert"></div>';
    const controls = actions ?? `${B("Cancel", "close")}<button type="submit" class="primary" id="billing-submit">${E(label)}</button>`;
    dialog.innerHTML = `<div class="dialog"><div class="row spread dialog-heading"><h2 id="billing-dialog-title">${E(title)}</h2>${B(I("close"), "close", "close", "", 'aria-label="Close dialog"')}</div><form id="billing-form">${checkout ? `<div class="checkout-body">${body}</div>` : body}<div class="actions ${checkout ? "checkout-footer" : ""}">${controls}</div></form></div>`;
    if (!dialog.open) dialog.showModal();
    (
      (!checkout && dialog.querySelector("input,select,textarea")) ||
      dialog.querySelector("button")
    )?.focus();
  }
  function confirm(title, text, handler) {
    modal(
      title,
      `<p>${E(text)}</p>`,
      () => {
        handler();
      },
      "Confirm",
    );
  }
  function note(lineId) {
    const o = ensure(),
      line = lineId && o.lines.find((row) => row.id === lineId);
    modal(
      line ? "Item note" : "Kitchen note",
      field(
        line ? "Instructions for new quantities" : "Order instructions",
        `<textarea name="note" maxlength="180">${E(line ? line.note : o.note)}</textarea>`,
      ),
      (data) => {
        commit((next) => setBillingNote(next, o.id, data.get("note"), lineId));
      },
      "Save",
    );
  }
  function customerForm() {
    const o = ensure(),
      current = state().customers.find((row) => row.id === o.customerId);
    const customerFields = (customer, initial = false) =>
      field(
        "Name",
        input("name", customer?.name ?? "", "text", 'required maxlength="100"'),
      ) +
      field(
        "Phone",
        input("phone", customer?.phone ?? "", "tel", 'maxlength="30"'),
      ) +
      (o.mode === "Delivery"
        ? field(
            "Delivery address",
            `<textarea name="address" required maxlength="500">${E((initial ? o.deliveryAddress : "") || customer?.address || "")}</textarea>`,
          )
        : `<input name="address" type="hidden" value="${E(customer?.address || "")}">`) +
      field(
        "GSTIN (optional)",
        input("gstin", customer?.gstin ?? "", "text", 'maxlength="20"'),
      );
    modal(
      "Customer details",
      field(
        "Customer account",
        `<select name="customerId" id="billing-customer-select" aria-label="Customer account"><option value="">New customer</option>${state()
          .customers.map(
            (row) =>
              `<option value="${E(row.id)}" ${row.id === current?.id ? "selected" : ""}>${E(row.name + (row.phone ? " · " + row.phone : ""))}</option>`,
          )
          .join("")}</select>`,
      ) +
        `<div id="billing-customer-fields" class="stack">${customerFields(current, true)}</div>`,
      (data) => {
        commit((next) =>
          saveBillingCustomer(next, o.id, Object.fromEntries(data)),
        );
      },
      "Save customer",
    );
    $("billing-customer-select").onchange = () => {
      const found = state().customers.find(
        (row) => row.id === $("billing-customer-select").value,
      );
      $("billing-customer-fields").innerHTML = customerFields(found);
    };
  }
  function printUnpaid() {
    const o = order();
    ctx.onPrintUnpaid?.(billBody(o));
  }
  function issueUnpaidBill(id) {
    commit((next) => issueBillingBill(next, id));
    ui.screen = "bill";
  }
  function setCheckoutUpi({full = false, splitAmount = 0} = {}) {
    const details = $("checkout-upi");
    const o = order();
    if (!details || !o) return;
    const key = full ? `full-${paymentTotal}` : splitAmount ? `split-${splitAmount}` : "";
    if (details.dataset.qrKey === key) return;
    details.dataset.qrKey = key;
    const config = state().receiptSettings;
    const qr = full ? receiptUpiQr(config, paymentTotal, o.id)
      : splitAmount ? staticUpiQr(config, splitAmount) : "";
    details.hidden = !qr;
    details.open = Boolean(qr);
    $("checkout-upi-qr").innerHTML = qr;
  }
  function payment() {
    const o = order();
    if (!o?.lines.length) return;
    const invalidPrice = root.querySelector('[data-price][aria-invalid="true"]');
    if (invalidPrice) {
      invalidPrice.focus();
      throw new Error("Enter a valid unit price before completing the bill.");
    }
    if (o.gateway || o.external?.prepaid) {
      ctx.onLegacyAction?.("payment");
      return;
    }
    if (o.mode === "Dine-in" && !o.billRequested)
      throw new Error("Print the unpaid bill before payment.");
    const customer = state().customers.find((row) => row.id === o.customerId);
    if (
      o.mode === "Delivery" &&
      !(o.deliveryAddress || customer?.address)?.trim()
    ) {
      toast("Add the customer delivery address before payment.");
      customerForm();
      return;
    }
    paymentMethod = quick ? "" : "Cash";
    paymentTotal = totals(o).total;
    const methods = [...tenders, "Split", ...(!o.external && customer ? ["Credit"] : [])];
    const controls = quick
      ? quickPaymentFields(customer, o.customerPhone)
      : `<label>Payment method</label><div class="methods">${methods.map(name => B(E(name), "method", "", name)).join("")}</div><div id="billing-payfields"></div>${state().sync?.paymentMode && paymentTotal >= 100 ? B("Online payment link", "online-payment", "textbtn") : ""}`;
    modal(
      quick ? "Complete bill" : o.mode === "Dine-in" ? "Record payment" : "Take payment",
      `<div class="total row spread"><span>Amount due</span><strong>${M(paymentTotal)}</strong></div>${controls}
        <details id="checkout-upi" class="stepbox" hidden><summary>Show UPI QR</summary><div id="checkout-upi-qr"></div></details>`,
      (data, delivery) => {
        if (quick && !paymentMethod) throw new Error("Choose a payment method.");
        const paymentAmounts = quick
          ? Object.fromEntries([...tenders, "Credit"].map(name => [name, data.get("payment-" + name)]))
          : undefined;
        const phone = delivery === 'whatsapp' ? whatsappPhone(quick?indianMobile(data.get('whatsapp'),'WhatsApp mobile number'):data.get('whatsapp')) : undefined;
        const receipt = commit(next => {
          const newCredit=quick && data.get('creditCustomer')==='__new__' && billingMoney(data.get('payment-Credit')||'0')>0;
          const added=newCredit?saveCustomer(next,{name:String(data.get('creditNewName')||'').trim(),phone:String(data.get('creditNewPhone')||'').trim(),limit:null}):null;
          return payBillingOrder(next, o.id, {
          method: paymentMethod,
          creditCustomerId: added?.id ?? (quick ? data.get("creditCustomer") : undefined),
          allowCreditOverLimit: false,
          paymentAmounts,
          received: data.get("received"),
          split: {
            Cash: data.get("split-Cash"),
            UPI: data.get("split-UPI"),
            Card: data.get("split-Card"),
          },
          reference: data.get("reference"),
          expectedTotal: paymentTotal,
          });
        });
        select(null);
        if (quick && delivery !== 'whatsapp') resetOrderScreen();
        else {
          ui.receiptId = receipt.id;
          ui.screen = "receipt";
        }
        toast(
          paymentMethod === "Credit"
            ? "Credit recorded"
            : "Payment recorded successfully",
        );
        ui.whatsappLink = phone ? receiptWhatsapp(receipt,state().receiptSettings,phone) : undefined;
        if (delivery === 'print') return () => {
          if (quick) $("menuScroll")?.scrollTo(0, 0);
          ctx.onPrintReceipt?.(receipt);
        };
        if (quick && delivery !== 'whatsapp') return () => $("menuScroll")?.scrollTo(0, 0);
        if (ui.whatsappLink) return () => window.open(ui.whatsappLink,'_blank','noopener,noreferrer');
      },
      "Confirm payment",
      quick ? `<div class="quick-payment-actions">
        <button type="submit" class="primary" id="billing-submit" value="save" data-payment-submit>Save</button>
        <button type="submit" value="print" data-payment-submit>Save &amp; print</button>
        <button type="submit" class="whatsapp-action" value="whatsapp" data-payment-submit>Send to WhatsApp</button>
      </div>` : undefined,
      quick,
    );
    if (quick) updateQuickPayment();
    else paymentFields();
  }
  function enablePayment(enabled) {
    for(const button of dialog.querySelectorAll('#billing-submit, [data-payment-submit]'))button.disabled=!enabled;
  }
  function quickPaymentFields(customer, phone) {
    const rows = [...tenders, "Credit"].map(name => `
      <div class="payment-row">
        <label class="payment-choice" for="quick-payment-${name}">${name}</label>
        <label class="payment-entry"><span aria-hidden="true">₹</span>
          ${input("payment-" + name, "", "text", `id="quick-payment-${name}" data-quick-amount="${name}" aria-label="${name} amount (₹)" inputmode="decimal" autocomplete="off"`)}
        </label>
      </div>`).join("");
    const accounts = state().customers.map(row =>
      `<option value="${E(row.id)}" ${row.id === customer?.id ? "selected" : ""}>${E(row.name + (row.phone ? " · " + row.phone : ""))}</option>`
    ).join("");
    return `<div class="quick-payment-heading">
        <span id="quick-payment-label">Payment method</span>
        ${B("Split payment", "quick-split", "", "", 'id="quick-split-toggle" aria-pressed="false" aria-controls="quick-payment-rows"')}
      </div>
      <fieldset class="payment-rows" id="quick-payment-rows" aria-labelledby="quick-payment-label">${rows}</fieldset>
      <div id="quick-payment-status" class="payment-feedback" aria-live="polite" hidden></div>
      <div id="upi-no-qr" class="stepbox" role="alert" hidden>
        No shop UPI ID is set. This receipt will print without a QR.
      </div>
      <div id="quick-credit-fields" class="quick-credit-fields" hidden>
        ${field("Customer for credit", `<select name="creditCustomer" id="credit-customer" disabled><option value="">Choose a registered customer</option>${accounts}<option value="__new__">+ Add new customer</option></select>`)}
        <div id="credit-new-fields" hidden>${field("Customer name",input("creditNewName","","text",'maxlength="100"'))}${field("Phone number",input("creditNewPhone","","tel",'maxlength="30"'))}</div>
        <small id="credit-summary" aria-live="polite"></small>
      </div>
      ${field("WhatsApp number (optional)", input("whatsapp", phone ?? customer?.phone ?? "", "tel", 'maxlength="30" autocomplete="off"'))}`;
  }
  function toggleQuickSplit() {
    const split = paymentMethod !== "Split";
    paymentMethod = split ? "Split" : "";
    $("quick-split-toggle").setAttribute("aria-pressed", String(split));
    for (const entry of dialog.querySelectorAll("[data-quick-amount]")) {
      if (!split || entry.dataset.autoAmount !== undefined) entry.value = "";
      delete entry.dataset.autoAmount;
    }
    $("billing-error").textContent = "";
    updateQuickPayment();
  }
  function selectQuickPayment(method) {
    if (paymentMethod === "Split") return;
    const entries = [...dialog.querySelectorAll("[data-quick-amount]")];
    const automatic = Object.fromEntries(entries.filter(entry => entry.dataset.autoAmount !== undefined)
      .map(entry => [entry.dataset.quickAmount, entry.dataset.autoAmount]));
    const selected = selectBillingPayment(quickPaymentAmounts(), automatic, method, paymentTotal);
    paymentMethod = method;
    for (const entry of entries) {
      const name = entry.dataset.quickAmount;
      entry.value = selected.amounts[name];
      delete entry.dataset.autoAmount;
      if (selected.automatic[name] !== undefined) entry.dataset.autoAmount = selected.automatic[name];
    }
    $("billing-error").textContent = "";
    updateQuickPayment();
  }
  function quickPaymentAmounts() {
    return Object.fromEntries([...dialog.querySelectorAll("[data-quick-amount]")].map(entry => [entry.dataset.quickAmount, entry.value]));
  }
  function updateQuickPayment() {
    $("upi-no-qr").hidden = true;
    const feedback = $("quick-payment-status");
    const amounts = quickPaymentAmounts();
    const split = paymentMethod === "Split";
    let paid, upiAmount = 0, creditAmount = 0, count = 0, validAmount = false, isCash = false;
    try {
      const payments = billingSplit(amounts);
      creditAmount = billingMoney(amounts.Credit || "0");
      count = payments.length + Number(creditAmount > 0);
      paid = payments.reduce((sum, row) => sum + row.amount, 0) + creditAmount;
      isCash = count === 1 && payments[0]?.method === "Cash";
      const payment = billingPaymentRows(amounts, paymentTotal);
      upiAmount = payments.find(row => row.method === "UPI")?.amount ?? 0;
      validAmount = Boolean(paymentMethod && (!split || payment.method === "Split"));
      setCheckoutUpi({full:payment.method === "UPI",splitAmount:payment.method === "Split" ? upiAmount : 0});
    } catch {}
    if (!validAmount) setCheckoutUpi();
    $("upi-no-qr").hidden = !validAmount || !upiAmount || validUpiId(state().receiptSettings?.upiId);
    const difference = paid === undefined ? undefined : paid - paymentTotal;
    feedback.hidden = !paymentMethod;
    feedback.classList.toggle("error", !validAmount);
    feedback.textContent = difference === undefined
      ? "Enter an amount with up to two decimal places."
      : split && count < 2 ? "Enter amounts for at least two payment methods."
      : difference < 0 ? "Remaining " + M(-difference)
      : difference === 0 ? "Payments match the total."
      : isCash && !split ? "Change to return " + M(difference)
      : "Payments exceed the total by " + M(difference) + ".";

    const account=$("credit-customer");
    const newCustomer=account.value === "__new__";
    $("quick-credit-fields").hidden = !creditAmount;
    $("credit-new-fields").hidden = !newCustomer;
    account.disabled = !creditAmount;
    if (!creditAmount) {
      enablePayment(validAmount);
      return;
    }
    const customer = state().customers.find(row => row.id === account.value);
    const available=customer?.limit==null?null:Math.max(0,customer.limit-customerDue(state(),customer.id));
    const withinLimit=available===null||creditAmount<=available;
    const approved = Boolean((newCustomer?dialog.querySelector('[name=creditNewName]').value.trim():customer) && creditAmount>0 && withinLimit);
    $("credit-summary").textContent = newCustomer ? "The new customer will be saved with this bill."
      : !customer ? "Choose a customer or add a new one."
      : available===null ? "Credit limit: Not set"
      : "Available credit "+M(available)+(withinLimit?"":" · Reduce the credit amount to continue.");
    enablePayment(validAmount && approved);
  }
  function paymentFields() {
    const due = paymentTotal;
    $("billing-payfields").innerHTML =
      paymentMethod === "Cash"
        ? field(
            "Amount received (₹)",
            input(
              "received",
              "",
              "number",
              'id="cash" min="0" step="0.01" inputmode="decimal" required placeholder="Enter amount"',
            ),
          ) +
          `<div class="cash-quick">${billingCashOptions(due)
            .map((value, index) =>
              B(
                (index === 0 ? "Exact · " : "") + M(value),
                "cash-quick",
                "",
                String(value),
              ),
            )
            .join(
              "",
            )}</div><div class="cash-summary"><div class="row spread"><span>Amount received</span><strong id="cashreceived">—</strong></div><div class="row spread"><span id="changelabel">Change to return</span><strong id="change">—</strong></div><small id="cashstatus">Enter cash received.</small></div>`
        : paymentMethod === "Split"
          ? `<div class="stack">${tenders.map((name) => field(name + " (₹)", input("split-" + name, "0", "number", 'min="0" step="0.01" inputmode="decimal"'))).join("")}<div class="row spread"><span>Remaining</span><strong id="split-remaining">${M(due)}</strong></div><small id="split-status" role="status"></small></div>`
          : paymentMethod === "Credit"
            ? `<p>${E(state().customers.find((row) => row.id === order()?.customerId)?.name)} · Available credit ${M(Math.max(0, (state().customers.find((row) => row.id === order()?.customerId)?.limit ?? 0) - customerDue(state(), order()?.customerId)))}</p>`
            : field(
                "Transaction reference (optional)",
                input(
                  "reference",
                  "",
                  "text",
                  'maxlength="100" placeholder="Reference / last 4 digits"',
                ),
              );
    setCheckoutUpi({full:paymentMethod === "UPI"});
    enablePayment(paymentMethod !== "Cash" && paymentMethod !== "Split");
    [...dialog.querySelectorAll('[data-billing="method"]')].forEach(
      (button) => {
        button.classList.toggle("active", button.dataset.id === paymentMethod);
        button.setAttribute(
          "aria-pressed",
          String(button.dataset.id === paymentMethod),
        );
      },
    );
    $("billing-error").textContent = "";
    dialog.querySelector("#billing-payfields input")?.focus();
  }
  function paymentInput() {
    if (!dialog.open || !$("billing-payfields")) return;
    if (paymentMethod === "Cash") {
      let cash;
      try {
        cash = billingMoney(dialog.querySelector("[name=received]").value);
      } catch {}
      const valid = cash !== undefined,
        diff = valid ? cash - paymentTotal : 0;
      $("cashreceived").textContent = valid ? M(cash) : "—";
      $("changelabel").textContent =
        valid && diff < 0 ? "Balance due" : "Change to return";
      $("change").textContent = valid ? M(Math.abs(diff)) : "—";
      $("cashstatus").textContent = !valid
        ? "Enter cash received."
        : diff < 0
          ? "Insufficient cash"
          : diff === 0
            ? "Exact amount received · No change"
            : "Return change to customer";
      $("cashstatus").className =
        valid && diff < 0 ? "error" : valid ? "cash-ok" : "";
      enablePayment(valid && diff >= 0);
    } else if (paymentMethod === "Split") {
      const remainingOutput = $("split-remaining");
      const status = $("split-status");
      try {
        const values = tenders.map((name) =>
          billingMoney(dialog.querySelector(`[name="split-${name}"]`).value || "0"),
          ),
          remaining = paymentTotal - values.reduce((a, b) => a + b, 0),
          multiple = values.filter((value) => value > 0).length >= 2;
        setCheckoutUpi({splitAmount:remaining === 0 && multiple ? values[tenders.indexOf("UPI")] : 0});
        remainingOutput.textContent = M(remaining);
        status.textContent = remaining < 0 ? "The split exceeds the total."
          : remaining === 0 && multiple ? "Payments match the total." : "Use at least two methods and cover the bill total.";
        enablePayment(remaining === 0 && multiple);
      } catch {
        setCheckoutUpi();
        remainingOutput.textContent = "—";
        status.textContent = "Enter valid amounts with up to two decimal places.";
        enablePayment(false);
      }
    }
  }
  function action(button) {
    const key = button.dataset.billing,
      id = button.dataset.id;
    switch (key) {
      case "close":
        closeModal();
        return;
      case "history":
        ctx.onHistory?.();
        return;
      case "back":
        ctx.onBack?.();
        return;
      case "new": {
        const created = commit((next) =>
          newBillingOrder(
            next,
            "Quick bill",
            order()?.location ?? ctx.getLocation?.() ?? mainKitchen,
          ),
        );
        select(created.id);
        resetOrderScreen();
        render();
        focusProduct();
        return;
      }
      case "navigation":
        modal(
          "Navigate",
          `<div class="stack">${(ctx.navigation ?? [
            ["Billing", "Register"],
            ["Tables", "Floor"],
            ["Kitchen", "Kitchen"],
            ["Receipts", "Receipts"],
            ["Customers", "Customers"],
            ["Reports", "Reports"],
          ])
            .map(([label, page]) => B(label, "navigate", "", page))
            .join("")}</div>`,
          null,
        );
        $("billing-submit").hidden = true;
        return;
      case "navigate":
        closeModal();
        ctx.onNavigate?.(id);
        return;
      case "activate":
        select(id);
        ui.screen = order()?.billRequested ? "bill" : "order";
        render();
        return;
      case "mode": {
        if (quick) return;
        if (id === "Dine-in") {
          ctx.onNavigate?.("Floor");
          return;
        }
        const o = order();
        if (
          !o ||
          (o.mode !== id &&
            (o.lines.length || o.mode === "Dine-in" || !editable(o)))
        ) {
          const created = commit((next) =>
            newBillingOrder(
              next,
              id,
              o?.location ?? ctx.getLocation?.() ?? mainKitchen,
            ),
          );
          select(created.id);
        } else if (o.mode !== id)
          commit((next) => {
            billingOrder(next, o.id, true).mode = id;
          });
        ui.screen = "order";
        render();
        return;
      }
      case "category":
        ui.category = id;
        render();
        return;
      case "view":
        ui.view = ui.view === "grid" ? "list" : "grid";
        render();
        return;
      case "mobile-cart":
        ui.mobileCart = !ui.mobileCart;
        render();
        return;
      case "add":
      case "increase": {
        const o = ensure(),
          productId =
            key === "increase"
              ? (o.lines.find((row) => row.id === id)?.productId ?? id)
              : id;
        commit((next) => addBillingItem(next, o.id, productId));
        render();
        return;
      }
      case "decrease":
        commit((next) => decreaseBillingItem(next, selected, id));
        render();
        return;
      case "remove-catalog": {
        const line=order()?.lines.find(row=>(row.productId??row.id)===id);
        if(line) commit(next=>decreaseBillingItem(next,selected,line.id));
        render();
        return;
      }
      case "clear":
        confirm(
          "Clear unsent items?",
          "Sent and prepared items will be kept.",
          () => commit((next) => clearBillingUnsent(next, selected)),
        );
        return;
      case "note":
        note();
        return;
      case "item-note":
        note(id);
        return;
      case "discount":
        modal(
          "Discount",
          field(
            "Amount (₹)",
            input(
              "discount",
              (order()?.discount ?? 0) / 100,
              "number",
              `min="0" max="${totals().subtotal / 100}" step="0.01" required`,
            ),
          ),
          (data) =>
            commit((next) =>
              setBillingDiscount(next, selected, data.get("discount")),
            ),
        );
        return;
      case "tax":
        modal(
          "Tax",
          field(
            "Tax rate (%)",
            input(
              "tax",
              (order().billingTaxOverride ??
                order().taxBasisPoints ??
                state().taxBasisPoints) / 100,
              "number",
              'min="0" max="100" step="0.01" required',
            ),
          ) +
            '<p class="note">Applies to all items on this bill. Other bills keep their rates.</p>',
          (data) =>
            commit((next) => setBillingTax(next, selected, data.get("tax"))),
        );
        return;
      case "customer":
        customerForm();
        return;
      case "send":
      case "send-print": {
        const ticket = commit((next) => sendBillingKot(next, selected));
        render();
        toast("KOT sent to kitchen");
        if (key === "send-print") ctx.onPrintKot?.(ticket);
        return;
      }
      case "cancel-sent": {
        const line = order().lines.find((row) => row.id === id);
        modal(
          "Cancel sent item",
          field(
            "Quantity",
            input(
              "qty",
              1,
              "number",
              `min="1" max="${line.sent}" step="1" required`,
            ),
          ) +
            field(
              "Cancellation reason",
              input("reason", "", "text", 'required maxlength="180"'),
            ),
          (data) => {
            commit((next) =>
              cancelBillingSent(
                next,
                selected,
                id,
                data.get("qty"),
                data.get("reason"),
              ),
            );
            toast("Cancellation sent to kitchen");
          },
          "Cancel sent item",
        );
        return;
      }
      case "issue":
        issueUnpaidBill(selected);
        closeModal();
        render();
        printUnpaid();
        toast("Unpaid bill issued");
        return;
      case "print-unpaid":
        printUnpaid();
        return;
      case "reopen":
        confirm(
          "Reopen issued bill?",
          "The previous unpaid bill is voided. Print an updated bill after amendments.",
          () => {
            commit((next) => reopenBillingBill(next, selected));
            ui.screen = "order";
          },
        );
        return;
      case "back-order":
        select(availableOrders().find((row) => !row.billRequested)?.id ?? null);
        ui.screen = "order";
        render();
        return;
      case "payment":
        payment();
        return;
      case "quick-split":
        toggleQuickSplit();
        return;
      case "method":
        paymentMethod = id;
        paymentFields();
        return;
      case "cash-quick":
        dialog.querySelector("[name=received]").value = (
          Number(id) / 100
        ).toFixed(2);
        paymentInput();
        return;
      case "print-paid":
        ctx.onPrintReceipt?.(currentReceipt());
        return;
      case "change-table":
        modal(
          "Change table",
          field(
            "Table",
            `<select name="table" aria-label="Table">${(
              state().dining?.tables ?? []
            )
              .filter(
                (row) =>
                  row.id === order().table ||
                  (row.status === "available" &&
                    !row.reservation &&
                    !state().orders.some((o) => o.table === row.id)),
              )
              .map(
                (row) =>
                  `<option value="${E(row.id)}" ${row.id === order().table ? "selected" : ""}>${E(row.name)} · ${row.seats} seats</option>`,
              )
              .join("")}</select>`,
          ),
          (data) =>
            commit((next) =>
              changeBillingTable(next, selected, data.get("table")),
            ),
          "Change table",
        );
        return;
      case "prepare":
        confirm(
          "Confirm preparation",
          "Post ingredients for unprepared items on this bill.",
          () =>
            commit((next) =>
              confirmPreparation(
                next,
                billingOrder(next, selected, true),
                "P-" + crypto.randomUUID(),
              ),
            ),
        );
        return;
      case "combo":
        ensure();
        ctx.onLegacyAction?.("combo-pick:" + id);
        return;
      case "remove-combo":
        commit((next) => removeCombo(billingOrder(next, selected, true), id));
        render();
        return;
      case "legacy-payment":
        ctx.onLegacyAction?.("payment");
        return;
      case "online-payment":
        closeModal();
        ctx.onLegacyAction?.("payment-start");
        return;
    }
  }
  function keepPriceVisible() {
    cancelAnimationFrame(priceScrollFrame);
    priceScrollFrame = requestAnimationFrame(() => {
      const field = root.activeElement;
      const list = $("cartItems");
      if (!list || !field?.matches("[data-price]")) return;
      const line = field.closest(".orderline").getBoundingClientRect();
      const view = list.getBoundingClientRect();
      if (line.top < view.top) list.scrollTop += line.top - view.top - 4;
      else if (line.bottom > view.bottom) list.scrollTop += line.bottom - view.bottom + 4;
    });
  }
  root.addEventListener("focusin", (event) => {
    if (event.target.matches("[data-price]")) {
      keepPriceVisible();
    }
    if (event.target.matches("[data-quick-amount]")) {
      selectQuickPayment(event.target.dataset.quickAmount);
    }
  });
  window.addEventListener("resize", keepPriceVisible);
  window.visualViewport?.addEventListener("resize", keepPriceVisible);
  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-billing]");
    if (!button || button.disabled) return;
    event.preventDefault();
    event.stopPropagation();
    ctx.onMutationEvent?.(event, button);
    try {
      const active = root.activeElement;
      if (active?.matches("[data-price]") && !updatePrice(active, true)) return;
      action(button);
    } catch (error) {
      if (dialog.open && $("billing-error"))
        $("billing-error").textContent = error.message;
      else toast(error.message);
    }
  });
  root.addEventListener("submit", (event) => {
    if (event.target.id !== "billing-form") return;
    event.preventDefault();
    event.stopPropagation();
    ctx.onMutationEvent?.(event, event.target);
    if (!submitAction || event.target.dataset.busy) return;
    const form = event.target;
    form.dataset.busy = "true";
    try {
      const afterSave=submitAction(new FormData(form),event.submitter?.value);
      closeModal();
      render();
      if(typeof afterSave==='function')afterSave();
    } catch (error) {
      if ($("billing-error")) $("billing-error").textContent = error.message;
    } finally {
      delete form.dataset.busy;
    }
  });
  root.addEventListener("input", (event) => {
    if (event.target.matches("[data-quick-amount]")) delete event.target.dataset.autoAmount;
    if (event.target.matches("[data-price]")) updatePrice(event.target);
    if (event.target.id === "billing-search") {
      ui.query = event.target.value;
      remember();
      renderProducts();
    }
    if (event.target.closest("#billing-payfields")) paymentInput();
    if (event.target.matches("[data-quick-amount]")) updateQuickPayment();
    if (event.target.matches('[name=creditNewName], [name=creditNewPhone]')) updateQuickPayment();
  });
  root.addEventListener("change", (event) => {
    if (event.target.matches("[data-price]")) updatePrice(event.target, true);
    if (event.target.id === "credit-customer") {
      dialog.querySelector("[name=whatsapp]").value = state().customers.find(row=>row.id===event.target.value)?.phone ?? "";
      updateQuickPayment();
    }
    if (event.target.id === "billing-veg") {
      ui.vegOnly = event.target.checked;
      remember();
      renderProducts();
    }
    if (event.target.id === "billing-location") {
      const location = event.target.value;
      try {
        if (order())
          commit((next) => {
            billingOrder(next, selected, true).location = location;
          });
        ctx.onLocation?.(location);
        render();
      } catch (error) {
        toast(error.message);
        render();
      }
    }
  });
  dialog.addEventListener("close", () => {
    if (disposed || dialog.open) return;
    submitAction = undefined;
    dialogReturn?.isConnected && dialogReturn.focus({ preventScroll: true });
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (
        event.clientX < r.left ||
        event.clientX > r.right ||
        event.clientY < r.top ||
        event.clientY > r.bottom
      )
        closeModal();
    }
  });
  root.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const active = root.activeElement,
      search = $("billing-search"),
      editing = active?.matches("input,select,textarea");
    if (active?.matches("[data-price]") && ["Enter", "Escape"].includes(event.key)) {
      event.preventDefault();
      if (event.key === "Escape") {
        const line = order()?.lines.find(row => row.id === active.dataset.price);
        if (line) active.value = (line.price / 100).toFixed(2);
      }
      if (updatePrice(active, true)) {
        if (host.clientWidth <= 740) active.blur();
        else active.focus();
      }
      return;
    }
    if (event.key === "/" && !editing && !dialog.open) {
      event.preventDefault();
      ui.mobileCart = false;
      render();
      focusProduct();
      return;
    }
    if (active === search && ["Enter", "ArrowDown"].includes(event.key)) {
      event.preventDefault();
      const first = root.querySelector(".product:not(:disabled)");
      first?.focus();
      if (event.key === "Enter") first?.click();
      return;
    }
    if (event.key === "Escape" && active === search) {
      event.preventDefault();
      event.stopPropagation();
      if (ui.query) {
        ui.query = "";
        search.value = "";
        renderProducts();
      } else search.blur();
      return;
    }
    if (
      !editing &&
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key) &&
      active?.matches(".product")
    ) {
      const items = [...root.querySelectorAll(".product:not(:disabled)")],
        a = active.getBoundingClientRect(),
        horizontal = ["ArrowLeft", "ArrowRight"].includes(event.key),
        positive = ["ArrowDown", "ArrowRight"].includes(event.key);
      const target = items
        .filter((el) => el !== active)
        .map((el) => {
          const b = el.getBoundingClientRect(),
            dx = b.x - a.x,
            dy = b.y - a.y;
          return {
            el,
            main: horizontal ? dx : dy,
            cross: horizontal ? dy : dx,
          };
        })
        .filter((item) => (positive ? item.main > 3 : item.main < -3))
        .sort(
          (a, b) =>
            Math.abs(a.main) +
            Math.abs(a.cross) * 2 -
            Math.abs(b.main) -
            Math.abs(b.cross) * 2,
        )[0];
      if (target) {
        event.preventDefault();
        target.el.focus();
      }
    }
  });
  if (!order() && ui.screen !== "receipt") {
    let previous;
    try {
      previous = localStorage.getItem(activeOrderKey);
    } catch {}
    selected =
      availableOrders().find((row) => row.id === previous)?.id ??
      availableOrders()[0]?.id ??
      null;
  }
  if (order()) ctx.onSelect?.(selected);
  render();
  listPhotoIds()
    .then((ids) => {
      if (!disposed) {
        photos = new Set(ids);
        renderProducts();
      }
    })
    .catch(() => {});
  return () => {
    disposed = true;
    remember();
    clearTimeout(toastTimer);
    cancelAnimationFrame(priceScrollFrame);
    window.removeEventListener("resize", keepPriceVisible);
    window.visualViewport?.removeEventListener("resize", keepPriceVisible);
    if (dialog.open) dialog.close();
  };
}
