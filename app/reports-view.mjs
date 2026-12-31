import {modernIcon} from './ui-icons.mjs';
import theme from "./reports-theme.mjs";
import { columnChart, profitWaterfall } from "./reports-chart.mjs";
import { receiptTenders } from "./pos.mjs";
import { downloadReportPdf } from "./reports-pdf.mjs";
import { savedPrinter } from "./bluetooth-printer.mjs";
import {
  reportTabs,
  reportDay,
  reportType,
  presetReportRange,
  addReportDays,
  buildSalesReport,
  filterReportLedger,
  reportProducts,
  reportProfit,
  reportCreditBills,
  reportDrawer,
  changeReportShift,
  moneyInput,
  reportMoney,
} from "./reports-model.mjs";

const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
const money = reportMoney;
const dateLabel = (day) =>
  new Date(day + "T12:00:00").toLocaleDateString((globalThis.document?.documentElement?.lang||"en-IN"), {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const compactMoney = (value) => {
  const rupees = Math.abs(value) / 100;
  return rupees < 1000
    ? money(value).replace(".00", "")
    : "₹" +
        (value < 0 ? "-" : "") +
        Number((rupees / (rupees >= 100000 ? 100000 : 1000)).toFixed(2)) +
        (rupees >= 100000 ? "L" : "k");
};
const dateTime = value => {
  const date=new Date(value);
  return Number.isFinite(date.getTime())?dateLabel(reportDay(date))+' · '+date.toLocaleTimeString((globalThis.document?.documentElement?.lang||"en-IN"),{hour:'2-digit',minute:'2-digit',hour12:false}):'—';
};
const sum = (rows, key) =>
  rows.reduce(
    (value, row) =>
      value + (typeof key === "function" ? key(row) : (row[key] ?? 0)),
    0,
  );
const icon = name => modernIcon(name);
const btn = (label, command, cls = "", attrs = "") =>
  `<button type="button" class="${cls}" data-command="${command}" ${attrs}>${label}</button>`;
const td = (value, numeric = false) =>
  `<td${numeric ? ' class="num"' : ""}>${value}</td>`;
const reportReference = (label, command, id) =>
  btn(esc(label), command, "link", `data-id="${esc(id)}"`) +
  `<span class="printonly">${esc(label)}</span>`;
const tr = (...cells) => `<tr>${cells.join("")}</tr>`;
const table = (heads, rows, label = "Report records") =>
  `<div class="tablewrap" tabindex="0" role="region" aria-label="${esc(label)}"><table><thead><tr>${heads.map((head) => `<th scope="col" class="${head.startsWith("#") ? "num" : ""}">${head.replace(/^#/, "")}</th>`).join("")}</tr></thead><tbody>${rows.length ? rows.join("") : `<tr><td colspan="${heads.length}" class="empty">No records for this selection.</td></tr>`}</tbody></table></div>`;
const panel = (title, description, content, action = "") =>
  `<section class="panel"><div class="panelhead"><div><h2>${title}</h2>${description ? `<p>${description}</p>` : ""}</div>${action}</div>${content}</section>`;
const reportDetails = (label, content, key, note = "") =>
  `<details class="report-detail" data-report-detail="${key}">
    <summary>${label}${note}</summary>
    <div class="report-detail-body">${content}</div>
  </details>`;
const body = (content) => `<div class="panelbody">${content}</div>`;
const tag = (text, color = "") =>
  `<span class="tag ${color}">${esc(text)}</span>`;
const lineRow = (label, value, cls = "") =>
  `<div class="summaryline ${cls}"><span>${label}</span><strong>${value}</strong></div>`;
const paperSizes = new Map([
  ["58 mm", "2-inch roll (58 mm)"],
  ["80 mm", "3-inch roll (80 mm)"],
  ["A4", "A4"],
]);
const profitNote = "Uses recorded costs and expenses. Missing costs can overstate profit.";
const reportRow = (label, value, detail = "") => ({ label: String(label), value: String(value), detail });
const jump = (index, label) =>
  btn(label, "tab", "link", `data-value="${index}"`);

export function mountSalesReports(
  host,
  { getState, commit, preferences = {}, onClosing, quickBill = false, ownerAccess = () => true },
) {
  const root = host.attachShadow({ mode: "open" }),
    today = reportDay();
  const ui = {
    ...presetReportRange("Today", today),
    type: "All order types",
    tab: 0,
    preset: "Today",
    search: "",
    payment: "All",
    mode: "Products",
    productView: preferences.mode === "Categories" ? "categories" : "items",
    sort: "sales",
    page: 1,
    ...preferences,
  };
  const quickSections = new Map([
    [0, "Overview"], [1, "Bills"], [2, "Products sold"], [3, "Payments"],
    [4, "Credit"], [5, "Drawer"], [6, "Deleted bills"],
  ]);
  const productViews = new Map([["items", "Item wise"], ["bills", "Bill wise"], ["categories", "Category wise"]]);
  const tabOrder = () => quickBill
    ? [...quickSections.keys()].filter(index => index !== 6 || ownerAccess())
    : reportTabs.map((_, index) => index);
  if (!tabOrder().includes(ui.tab)) ui.tab = 0;
  if (!productViews.has(ui.productView)) ui.productView = "items";
  let report, modalFocus, toastTimer, printFrame;
  const sectionName = index => quickBill ? quickSections.get(index) : reportTabs[index];
  const printTitle = () => {
    if (ui.tab === 2) {
      if (quickBill && ui.productView === "bills") return "Bill wise";
      return (quickBill ? ui.productView === "categories" : ui.mode === "Categories")
        ? "Category wise" : "Product wise";
    }
    return ui.tab === 5 ? "Cash drawer" : sectionName(ui.tab);
  };
  const reportTitle = () => `Sales report - ${printTitle()}`;
  const invalidDate = () => !report.valid && (ui.tab < 4 || ui.tab === 6);
  const requireReportAccess = () => {
    if (!tabOrder().includes(ui.tab)) throw new Error("This report is not available for the current staff member.");
  };
  const $ = (id) => root.getElementById(id);
  const dates = `<label class="field">From <input type="date" id="from" aria-label="From date" data-change="range" value="${esc(ui.from)}"></label>
    <label class="field">To <input type="date" id="to" aria-label="To date" data-change="range" value="${esc(ui.to)}"></label>`;
  root.innerHTML = `<style>${theme}</style>
    <main class="main${quickBill ? " quick-reports" : ""}">
      <header class="header">
        <h1>${quickBill ? "Reports" : "Sales reports"}</h1>
        <div class="header-right">
          ${quickBill ? "" : '<div class="register-label"><span class="dot" style="color:#3973a3"></span> Local register · Counter 01</div>'}
          <div class="header-actions">
            ${btn(icon("receipt") + " Print", "print", "", 'id="print" aria-label="Print selected report section"')}
            ${btn("Download PDF", "pdf", "", 'id="report-pdf" aria-label="Download selected report section as PDF"')}
          </div>
        </div>
      </header>
      <div class="toolbar" id="report-toolbar">
        <div class="filters">
          <div class="quick" id="presets" role="group" aria-label="Date presets"></div>
          ${quickBill ? `<details id="custom-dates" class="report-dates"${ui.preset === "Custom" ? " open" : ""}>
            <summary>Custom dates<span id="report-date-label"></span></summary><div class="report-date-fields">${dates}</div>
          </details>${btn("Reset filters", "reset", "link", 'id="report-reset" hidden')}` : dates}
        </div>
        <div class="right">
          <select ${quickBill ? "hidden" : ""} id="orderType" aria-label="Order type" data-change="type">${["All order types", "Quick bill", "Dine-in", "Takeaway", "Delivery"].map(type =>
            `<option ${type === ui.type ? "selected" : ""}>${type}</option>`
          ).join("")}</select>
          ${quickBill ? "" : btn(icon("refresh") + " Reset", "reset", "", 'title="Reset filters"')}
        </div>
      </div>
      <div id="period" class="period" role="status"></div>
      <div class="tabs" id="tabs" role="tablist" aria-label="Sales report views"></div>
      <div id="report" role="tabpanel"></div>
      ${quickBill ? "" : '<div class="foot">Local register · Sales amounts in INR · Drawer and credit balances are separate from sales filters.</div>'}
    </main>
    <div class="overlay" id="overlay" hidden>
      <section class="modal" role="dialog" aria-modal="true" aria-labelledby="mt" tabindex="-1">
        <div class="modalhead"><div><h2 id="mt"></h2><p class="muted" id="ms"></p></div>${btn("✕", "close", "", 'aria-label="Close dialog"')}</div>
        <div class="modalbody" id="mb"></div><div class="modalfoot" id="mf"></div>
      </section>
    </div>
    <div class="toast" id="toast" role="status" hidden></div>`;

  function render() {
    const tabs = tabOrder();
    if (!tabs.includes(ui.tab)) ui.tab = 0;
    const activeTab = "report-tab-" + ui.tab;
    const openDetails = $("report").getAttribute("aria-labelledby") === activeTab
      ? new Set([...$("report").querySelectorAll("[data-report-detail][open]")].map(item => item.dataset.reportDetail))
      : new Set();
    report = buildSalesReport(getState(), ui);
    if (quickBill) {
      $("report-date-label").textContent = ui.preset === "Custom" && report.valid
        ? dateLabel(ui.from) + (ui.from === ui.to ? "" : " – " + dateLabel(ui.to))
        : "";
      $("report-reset").hidden = ui.preset === "Today" && !ui.search && ui.payment === "All" &&
        (ui.tab !== 2 || ui.productView === "bills" || ui.sort === "sales");
    }
    $("presets").innerHTML = ["Today", "Yesterday", "7 days", "This month"]
      .map((preset) =>
        btn(
          preset,
          "preset",
          preset === ui.preset ? "active" : "",
          `data-value="${preset}" aria-pressed="${preset === ui.preset}"`,
        ),
      )
      .join("");
    $("period").innerHTML = report.valid || quickBill
      ? ""
      : '<span class="error">Choose a valid date range.</span>';
    $("tabs").innerHTML = tabs
      .map(i =>
        btn(
          sectionName(i),
          "tab",
          i === ui.tab ? "active" : "",
          `data-value="${i}" id="report-tab-${i}" role="tab" aria-selected="${i === ui.tab}" aria-controls="report" tabindex="${i === ui.tab ? "0" : "-1"}"`,
        ),
      )
      .join("");
    $("report").setAttribute("aria-labelledby", activeTab);
    $("report").innerHTML =
      invalidDate()
        ? '<div class="callout" role="status">Select a valid date range to view reports.</div>'
        : [overview, ledger, quickBill ? productsWorkspace : products, payments, credit, drawer, deletedBills][ui.tab]();
    for (const item of $("report").querySelectorAll("[data-report-detail]")) {
      item.open = openDetails.has(item.dataset.reportDetail);
    }
    $("print").disabled = invalidDate();
    $("report-pdf").disabled = $("print").disabled;
    Object.assign(preferences, ui);
  }
  function trend() {
    const single = ui.from === ui.to,
      points = [];
    if (single)
      for (let hour = 0; hour < 24; hour += 3)
        points.push({
          name: String(hour).padStart(2, "0") + ":00",
          qty: report.receipts.filter(
            (row) =>
              new Date(row.createdAt).getHours() >= hour &&
              new Date(row.createdAt).getHours() < hour + 3,
          ).length,
          sales: sum(
            report.documents.filter(
              (row) =>
                new Date(row.createdAt).getHours() >= hour &&
                new Date(row.createdAt).getHours() < hour + 3,
            ),
            "total",
          ),
        });
    else {
      const days =
          Math.round(
            (Date.parse(ui.to + "T12:00:00Z") -
              Date.parse(ui.from + "T12:00:00Z")) /
              86400000,
          ) + 1,
        step = Math.max(1, Math.ceil(days / 14));
      for (let index = 0; index < days; index += step) {
        const start = addReportDays(ui.from, index),
          end = addReportDays(ui.from, Math.min(days - 1, index + step - 1));
        points.push({
          name: dateLabel(start).split(" ").slice(0, 2).join(" "),
          qty: report.receipts.filter((row) => {
            const day = reportDay(row.createdAt);
            return day >= start && day <= end;
          }).length,
          sales: sum(
            report.documents.filter(
              (row) => row.date >= start && row.date <= end,
            ),
            "total",
          ),
        });
      }
    }
    const heading = quickBill ? "" : `<div class="chartsummary"><span class="bignum">${money(report.stats.total)}</span><span class="muted">${single ? "3-hour intervals" : "By date"}</span></div>`;
    if (points.some((row) => row.sales < 0))
      return heading + columnChart(points, "orders");
    const max = Math.max(1, ...points.map((row) => row.sales));
    return (
      heading +
      `<div class="trend-scroll" role="region" aria-label="Sales trend" tabindex="0"><div class="chart" aria-label="Sales trend chart">${points.map((point) => `<div class="chartcol"><span class="chartlabel">${point.sales ? money(point.sales).replace(".00", "") : ""}</span><div class="column" tabindex="0" role="img" aria-label="${esc(point.name)}: ${money(point.sales)}" title="${esc(point.name)}: ${money(point.sales)}" style="height:${(point.sales / max) * 125}px;${point.sales === 0 ? "background:#e1e6ee" : ""}"></div><small>${esc(point.name)}</small></div>`).join("")}</div></div>`
    );
  }
  function payChart() {
    const ps = report.payments,
      total = sum(ps, (row) => Math.max(0, row.amount));
    let position = 0;
    const stops = ps
      .filter((row) => row.amount > 0)
      .map((row) => {
        const start = position;
        position += (row.amount / total) * 100;
        return `${row.color} ${start}% ${position}%`;
      })
      .join(",");
    return `${ps.some((row) => row.amount < 0) ? '<p class="muted negative-note">Negative amounts are net refunds. Ring segments show positive net amounts.</p>' : ""}<div class="paychart"><div class="donut" title="${money(report.reconciliation.collected)}" role="img" aria-label="Payment mix; net collected ${money(report.reconciliation.collected)}" style="background:${total ? `conic-gradient(${stops})` : "#e8edf3"}"><div><strong>${compactMoney(report.reconciliation.collected)}</strong><small>Collected</small></div></div><div class="paylist">${ps.map((row) => `<div class="payrow"><span class="payname"><span class="dot" style="color:${row.color}"></span>${row.name}</span><strong>${money(row.amount)}</strong></div>`).join("")}</div></div>`;
  }
  function documentStatus(row) {
    if (row.kind === "Refund") return tag("Refund", "red");
    const refunded = sum(
      getState().refunds.filter((refund) => refund.receiptId === row.id),
      "total",
    );
    if (refunded >= row.source.total && refunded > 0)
      return tag("Refunded", "red");
    if (refunded > 0) return tag("Part refunded", "amber");
    return tag(
      row.method === "Credit" ? "Credit" : "Paid",
      row.method === "Credit" ? "amber" : "green",
    );
  }
  const documentRows = (rows) =>
    rows.map((row) =>
      tr(
        td(
          `<strong>${esc(row.id)}</strong>${row.kind === "Refund" ? `<small>Return · ${esc(row.receiptId)}</small>` : ""}`,
        ),
        td(esc(row.type)),
        td(esc(dateTime(row.createdAt))),
        td(
          tag(
            row.method,
            { Cash: "green", UPI: "blue", Credit: "amber" }[row.method] ?? "",
          ),
        ),
        td(documentStatus(row)),
        td(`<strong>${money(row.total)}</strong>`, true),
        td(
          btn(
            "View",
            "receipt",
            "link no-print",
            `data-id="${esc(row.receiptId)}"`,
          ),
        ),
      ),
    );
  function overviewSummary() {
    const s = report.stats;
    return [
      ["Net sales", money(s.total)], ["Bills", s.count], ["Items sold", s.qty],
      ["Total collected", money(report.reconciliation.collected)],
      ["Credit outstanding", money(sum(report.credit.bills, "due"))],
      ["Refunds", money(s.refund)],
    ];
  }
  function profitSummary(costs) {
    const margin = costs.net > 0 ? new Intl.NumberFormat("en-IN", {
      style: "percent", maximumFractionDigits: 1,
    }).format(costs.profit / costs.net) : "—";
    const breakdown = [
      ["Net sales excluding GST", costs.net], ["Cost of goods sold", costs.foodCost],
      ["Gross profit", costs.net - costs.foodCost], ["Stock losses and waste", costs.waste],
      ["Recorded expenses", costs.expenses],
    ].map(([label, value]) => reportRow(label, money(value)));
    return { breakdown, margin };
  }
  function overview() {
    if (quickBill) {
      const sales = panel("Sales summary", "", body(`<dl class="report-summary-grid">
        ${overviewSummary().map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}
      </dl>`));
      const costs = reportProfit(getState(), ui);
      const { breakdown, margin } = profitSummary(costs);
      const profit = panel("Profit calculator", profitNote,
        body(`<div class="report-profit-grid">
          <div>${breakdown.map(({ label, value }) => lineRow(label, value)).join("")}</div>
          <div class="report-profit-result">
            <span>Estimated net profit</span><strong>${money(costs.profit)}</strong>
            <small>Net profit margin · ${margin}</small>
          </div>
        </div>
        <section class="report-profit-chart" aria-labelledby="profit-chart-title">
          <h3 id="profit-chart-title">Sales to estimated profit</h3>
          ${profitWaterfall(costs)}
        </section>`));
      return `<div class="report-stack">${sales}${profit}</div>`;
    }
    const categories = reportProducts(report.receipts, { mode: "Categories" }),
      types = ["Quick bill", "Dine-in", "Takeaway", "Delivery"].map((name) => ({
        name,
        sales: sum(
          report.documents.filter((row) => row.type === name),
          "total",
        ),
        qty: report.receipts.filter((row) => reportType(row.mode) === name)
          .length,
      })),
      s = report.stats,
      d = reportDrawer(getState());
    return `<div class="overviewgrid">${panel("Sales trend", "Net receipt sales over the selected period", body(trend()))}${panel("Payment breakdown", "Net tender amounts, including split payments", body(payChart()), jump(3, "View payments →"))}</div><div class="overviewgrid">${panel("Top selling categories", "Gross item sales before adjustments", body(columnChart(categories.slice(0, 5))), jump(2, "View product sales →"))}${panel("Sales summary", "Reconciliation of sales amounts", body(lineRow("Gross item sales", money(s.gross)) + lineRow("Discounts", "− " + money(s.discount)) + lineRow("Tax", "+ " + money(s.tax)) + lineRow("Refunds", "− " + money(s.refund)) + lineRow("Net receipt sales", money(s.total), "total")))}</div><div class="overviewgrid">${panel("Recent receipts", "Latest sales and returns in this period", table(["Receipt", "Order type", "Date & time", "Payment", "Status", "#Total", ""], documentRows(report.documents.slice(0, 5))), jump(1, "View ledger →"))}${panel("Sales by order type", "Net sales and number of receipts", body(columnChart(types, "orders")))}</div><div class="two">${panel("Customer credit", "Current outstanding balance · all dates", body(`<div class="bignum">${money(report.credit.outstanding)}</div><div class="muted">${money(report.credit.collected)} collected in selected period</div>`), jump(4, "View credit →"))}${panel("Cash drawer", "Counter 01 · current shift", body(`<div class="bignum">${money(d.expected)}</div><div class="muted">Expected cash · ${!d.shift ? "No shift" : d.shift.closedAt ? "Closed" : "Open"} shift</div>`), jump(5, "View shift →"))}</div>`;
  }
  const reportPageSize = 12;
  function reportPage(rows, showSinglePage = false) {
    const pages = Math.max(1, Math.ceil(rows.length / reportPageSize));
    ui.page = Math.max(1, Math.min(ui.page, pages));
    const start = (ui.page - 1) * reportPageSize;
    const pager = showSinglePage || pages > 1
      ? `<div class="panelhead no-print"><span class="muted" aria-live="polite">Page ${ui.page} of ${pages}</span>
          <div class="row">${btn("Previous", "previous", "", ui.page === 1 ? "disabled" : "")}${btn("Next", "next", "", ui.page === pages ? "disabled" : "")}</div></div>`
      : "";
    return { visible: rows.slice(start, start + reportPageSize), pager };
  }
  function ledger(forPrint = false) {
    const rows = filterReportLedger(report.documents, ui);
    const { visible, pager } = reportPage(rows, !quickBill);
    const paymentFilter = `<select data-change="payment" aria-label="Payment filter">${["All", "Cash", "UPI", "Card", "Credit", "Split", "Online", "Bank transfer", "Marketplace", "Advance"].map((method) => `<option ${method === ui.payment ? "selected" : ""} value="${method}">${method === "All" ? "All payments" : method}</option>`).join("")}</select>`;
    const filters = `<div class="panelbody report-filters row no-print">
      <input type="search" id="ledgerSearch" aria-label="Search receipts" placeholder="Search receipts" data-input="search" value="${esc(ui.search)}">
      ${paymentFilter}
    </div>`;
    const description = `${rows.length} matching records · Net ${money(sum(rows, "total"))}`;
    const staff = staffActivity();
    if (quickBill) {
      const billRows = (forPrint ? rows : visible).map(row => tr(
        td(reportReference(row.id, "receipt", row.receiptId) + `<small>${esc(dateTime(row.createdAt))}</small>` +
          (row.kind === "Refund" ? `<small>Return · ${esc(row.receiptId)}</small>` : "")),
        td(documentStatus(row) + (row.method === "Credit" && row.kind !== "Refund" &&
          !getState().refunds.some(refund => refund.receiptId === row.id) ? "" : `<small>${esc(row.method)}</small>`)),
        td(`<strong>${money(row.total)}</strong>`, true),
      ));
      return `<div class="report-stack">${panel("Bill wise", description,
        filters + table(["Receipt", "Payment", "#Net total"], billRows, "Sales ledger") + pager)}
        ${staff ? reportDetails("Staff activity", staff, "staff") : ""}</div>`;
    }
    return panel(
      "Sales ledger",
      description,
      filters + table(["Receipt", "Order type", "Date & time", "Payment", "Status", "#Net total", ""],
        documentRows(visible), "Sales ledger") + pager,
    ) + staff;
  }
  function staffActivity() {
    const activity = report.staffActivity;
    if (!activity.enabled) return "";
    return `<div style="margin-top:14px">${panel(
      "Staff activity",
      "Bills, discounts and refunds by staff · selected dates and order type",
      table(
        ["Name", "#Bills", "#Sales", "#Discounts", "#Refunds"],
        activity.rows.map((row) => tr(
          td(esc(row.name || "Not recorded")), td(row.bills, true),
          td(money(row.sales), true), td(money(row.discounts), true),
          td(money(row.refunds), true),
        )),
        "Staff activity",
      ),
    )}</div><div style="margin-top:14px">${panel(
      "Manager actions and approvals",
      "All actions in the selected dates",
      table(
        ["Time", "Action", "Reference", "#Amount", "Done by", "Approved by"],
        activity.approvals.map((row) => tr(
          td(esc(dateTime(row.createdAt))), td(esc(row.action)),
          td(esc(row.reference)), td(row.value ? money(row.value) : "—", true),
          td(esc(row.staff)), td(esc(row.approvedBy)),
        )),
        "Manager actions and approvals",
      ),
    )}</div>`;
  }
  function productsWorkspace(forPrint = false) {
    const content = ui.productView === "bills" ? ledger(forPrint) : products();
    return `<div class="report-stack">
      <div class="report-view-picker no-print">
        <div class="quick" role="group" aria-label="Products sold view">
          ${[...productViews].map(([value, label]) => btn(label, "product-view", value === ui.productView ? "active" : "",
            `data-value="${value}" aria-pressed="${value === ui.productView}"`)).join("")}
        </div>
      </div>
      ${content}
    </div>`;
  }
  function products() {
    const category = quickBill ? ui.productView === "categories" : ui.mode === "Categories";
    const rows = reportProducts(report.receipts, { ...ui, mode: category ? "Categories" : "Products" });
    const searchLabel = category ? "Search categories" : quickBill ? "Search items" : "Search products";
    const controls = `<div class="report-filters row no-print">
      ${quickBill ? "" : `<div class="quick" role="group" aria-label="Product grouping">
        ${["Products", "Categories"].map(mode => btn(mode, "product-mode", mode === ui.mode ? "active" : "",
          `data-value="${mode}" aria-pressed="${mode === ui.mode}"`)).join("")}
      </div>`}
      <input type="search" id="productSearch" aria-label="${searchLabel}" placeholder="${searchLabel}" data-input="search" value="${esc(ui.search)}">
      <select aria-label="Sort products" data-change="sort">
        <option value="sales" ${ui.sort === "sales" ? "selected" : ""}>Highest sales</option>
        <option value="qty" ${ui.sort === "qty" ? "selected" : ""}>Highest quantity</option>
      </select>
    </div>`;
    const quantity = sum(rows, "qty");
    const sales = money(sum(rows, "sales"));
    const compact = category || quickBill;
    const results = table(
      compact ? [category ? "Category" : "Item", "#Qty", "#Gross sales"] : ["Item", "Code", "Category", "HSN", "#Qty", "#Gross sales"],
      rows.map(row => tr(
        td(esc(row.name)),
        ...(compact ? [] : [td(esc(row.code)), td(esc(row.cat)), td(esc(row.hsn || "—"))]),
        td(row.qty, true),
        td(money(row.sales), true),
      )), "Product sales",
    );
    if (quickBill) return panel(productViews.get(ui.productView),
      rows.length ? `${quantity} items sold · ${sales} gross sales` : "", results, controls);
    return `<div class="overviewgrid">
      ${panel("Best sellers", "Top five products by gross sales", body(columnChart(reportProducts(report.receipts).slice(0, 5))))}
      ${panel("Category performance", "Gross sales by category", body(columnChart(reportProducts(report.receipts, { mode: "Categories" }).slice(0, 5))))}
    </div>${panel("Product & category sales", "Items sold before discounts, tax and refunds",
      body(controls) + results + `<div class="panelhead"><strong>Total</strong><strong>${quantity} items · ${sales}</strong></div>`)}`;
  }
  function gstPanel() {
    if (!report.showGst) return "";
    const data = report.gst,
      values = (row) =>
        [row.taxable, row.tax / 2, row.tax / 2, row.tax].map((value) =>
          td(money(value), true),
        );
    return panel(
      "GST report",
      "GST invoices less returns posted in the selected period",
      (data.excluded
        ? body(
            `<p class="muted">${data.excluded} ${data.excluded === 1 ? "bill has" : "bills have"} no GST details and ${data.excluded === 1 ? "is" : "are"} excluded from this GST section.</p>`,
          )
        : "") +
        table(
          ["GST rate", "#Taxable value", "#CGST", "#SGST", "#Total GST"],
          data.rates.map((row) => tr(td(row.rate / 100 + "%"), ...values(row))),
          "GST rates",
        ) +
        body('<h3 style="margin-top:14px">By HSN</h3>') +
        table(
          [
            "HSN",
            "GST rate",
            "#Qty",
            "#Taxable value",
            "#CGST",
            "#SGST",
            "#Total GST",
          ],
          data.hsn.map((row) =>
            tr(
              td(esc(row.hsn || "Not set")),
              td(row.rate / 100 + "%"),
              td(row.qty, true),
              ...values(row),
            ),
          ),
          "GST by HSN",
        ),
      "",
    );
  }
  function payments() {
    const r = report.reconciliation;
    const bridge =
      lineRow("Net receipt sales", money(report.stats.total)) +
      lineRow("Credit issued / reversed", money(-r.unpaidCredit)) +
      lineRow("Advances applied to bills", money(-r.appliedAdvances)) +
      lineRow("Credit collections", money(r.collections)) +
      lineRow("Cake advances / advance refunds", money(r.advances)) +
      lineRow("Expected collections", money(r.expected), "total") +
      lineRow(
        "Difference",
        `<span class="${r.difference ? "error" : ""}">${money(r.difference)}</span>`,
      );
    const transactions = panel("Payment transactions",
      "One row per tender, collection, advance or refund",
      table(["Receipt / reference", "Date", "Method", "#Amount"],
        report.movements.map(row => tr(
          td(reportReference(row.reference, row.receiptId ? "receipt" : "movement", row.receiptId || row.id) +
            `<small>${esc(row.kind)}</small>`),
          td(esc(dateLabel(row.date))),
          td(esc(row.method)),
          td(money(row.amount), true),
        )), "Payment transactions",
      ),
    );
    const totals = report.payments.map(row => lineRow(row.name, money(row.amount))).join("");
    return `<div class="overviewgrid">
      ${panel("Payment mix", "Actual collections and refunds by payment method", body(payChart()))}
      ${panel("Payment reconciliation", "Credit and previously paid advances are reconciled separately",
        body(totals + lineRow("Total collected", money(r.collected), "total") + bridge))}
    </div>${transactions}${report.showGst ? `<div style="margin-top:14px">${gstPanel()}</div>` : ""}`;
  }
  function credit() {
    const bills = reportCreditBills(report, ui.search);
    const creditRows = bills.map(({ receipt, billed, due, paid, returned }) => {
      const reference = reportReference(receipt.id, "receipt", receipt.id);
      const date = esc(dateLabel(reportDay(receipt.createdAt)));
      const customer = esc(receipt.customerName || "Customer account");
      if (quickBill) return tr(
        td(reference + `<small>${date}</small>`),
        td(customer),
        td(money(billed) + (paid ? `<small>Collected ${money(paid)}</small>` : "") +
          (returned ? `<small>Credit returned ${money(returned)}</small>` : ""), true),
        td(`<strong>${money(due)}</strong>`, true),
      );
      return tr(td(date), td(reference), td(customer), td(money(billed), true),
        td(money(paid), true), td(money(returned), true), td(money(due), true));
    });
    const columns = quickBill ? ["Receipt", "Customer", "#Billed", "#Outstanding"]
      : ["Bill date", "Receipt", "Customer", "#Billed", "#Collected", "#Credit returned", "#Outstanding"];
    return panel("Customer credit", "Bills in the selected period with current balances",
      `<div class="panelbody report-filters row no-print"><input type="search" id="creditSearch" aria-label="Search customer or receipt" placeholder="Search customer or receipt" data-input="search" value="${esc(ui.search)}"></div>`
      + table(columns, creditRows, "Credit bills"));
  }
  function drawer() {
    const d = reportDrawer(getState()),
      shift = d.shift,
      closed = Boolean(shift?.closedAt);
    const actions =
      !shift || closed
        ? btn("Open shift", "cash", "primary", 'data-value="open"')
        : [
            btn("Cash in", "cash", "", 'data-value="in"'),
            btn("Cash out", "cash", "", 'data-value="out"'),
            onClosing ? btn("Daily closing", "daily-closing") : "",
            btn("Close shift", "cash", "primary", 'data-value="close"'),
          ].join("");
    const outside = d.unassigned.count
      ? `<div class="callout" role="status"><strong>Cash outside shifts</strong>: ${money(d.unassigned.expected)} · ${d.unassigned.count} <span>transactions</span>. <span>${shift ? "Review separately; not included in this shift." : "Included in the reconciliation below."}</span></div>`
      : "";
    const cashLines = lineRow("Opening cash", money(d.opening)) +
      lineRow("Cash sales", money(d.sales)) +
      lineRow("Credit collections", money(d.collections)) +
      lineRow("Cake advances / advance refunds", money(d.advances)) +
      (d.corrections ? lineRow("Payment corrections", money(d.corrections)) : "") +
      lineRow("Cash refunds", "− " + money(d.refunds)) +
      lineRow("Cash in", money(d.cashIn)) +
      lineRow("Cash out", "− " + money(d.cashOut));
    const counted = closed ? lineRow("Counted cash", money(shift.counted)) +
      lineRow("Variance", money(shift.counted - d.expected)) : "";
    const movements = table(["Date & time", "Type", "Reason", "#Amount"],
      (shift?.movements ?? []).map(row => tr(
        td(esc(dateTime(row.createdAt))),
        td(tag(row.amount > 0 ? "Cash in" : "Cash out", row.amount > 0 ? "green" : "amber")),
        td(esc(row.reason)),
        td(money(row.amount), true),
      )), "Cash movements");
    const closedShifts = getState().shifts.filter(row => row.closedAt);
    const history = closedShifts.length ? table(["Opened", "Closed", "#Expected", "#Counted", "#Variance"],
      closedShifts.map(row => tr(
        td(esc(dateTime(row.openedAt)) + (row.openedBy ? `<small>${esc(row.openedBy)}</small>` : "")),
        td(esc(dateTime(row.closedAt)) + (row.closedBy ? `<small>${esc(row.closedBy)}</small>` : "")),
        td(money(row.expected), true), td(money(row.counted), true), td(money(row.counted - row.expected), true),
      )), "Closed shifts") : "";
    return `${outside}<div class="callout">Cash drawer operations apply to the current register shift, independently of the sales report filters.</div>
      <div class="overviewgrid">
        ${panel("Cash reconciliation", "Counter 01 · current register",
          body(cashLines + lineRow("Expected cash", money(d.expected), "total") + counted))}
        ${panel("Shift actions", "Record drawer movements or reconcile counted cash",
          body(`<div class="row">${actions}</div><p class="muted" style="margin-top:12px">Cash movements require an amount and reason. Closing preserves the reconciled shift.</p>`))}
      </div>
      ${panel("Cash movement history", "Current shift · opening float and payments shown in reconciliation", movements)}
      ${history ? `<div style="margin-top:14px">${panel("Closed shifts", "Saved cash reconciliations", history)}</div>` : ""}`;
  }
  function deletedRows() {
    requireReportAccess();
    if (!ownerAccess()) throw new Error("Only an owner or manager can view deleted bills.");
    return getState().receipts
      .filter(row => row.deletedAt && reportDay(row.deletedAt) >= ui.from && reportDay(row.deletedAt) <= ui.to)
      .sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  }
  function deletedBills() {
    const rows = deletedRows();
    return panel("Deleted bills", `${rows.length} deleted bill${rows.length === 1 ? "" : "s"} in this period`, rows.length
      ? table(["Bill", "Deleted on", "Customer", "#Total", "Reason", "Action"], rows.map(row => tr(
        td(esc(row.id)), td(esc(dateTime(row.deletedAt))), td(esc(row.customerName || "Walk-in customer")),
        td(money(row.total), true), td(esc(row.deletedReason)),
        td(btn("View", "receipt", "", `data-id="${esc(row.id)}"`)),
      )), "Deleted bills")
      : '<div class="callout">No deleted bills in this period.</div>');
  }
  function modal(title, subtitle, content, footer) {
    modalFocus = root.activeElement;
    $("mt").textContent = title;
    $("ms").textContent = subtitle;
    $("mb").innerHTML = content;
    $("mf").innerHTML = footer;
    $("overlay").hidden = false;
    root.querySelector("main").inert = true;
    root.querySelector("main").setAttribute("aria-hidden", "true");
    (
      $("mb").querySelector("input,select,textarea,button") ||
      $("mf").querySelector("button") ||
      root.querySelector(".modalhead button")
    ).focus();
  }
  function closeModal() {
    $("overlay").hidden = true;
    root.querySelector("main").inert = false;
    root.querySelector("main").removeAttribute("aria-hidden");
    if (modalFocus?.isConnected) modalFocus.focus({ preventScroll: true });
    else
      $("tabs")
        .querySelector("[aria-selected=true]")
        ?.focus({ preventScroll: true });
  }
  function receiptDetail(id) {
    const receipt = getState().receipts.find((row) => row.id === id);
    if (!receipt) throw new Error("This receipt is no longer available.");
    if (receipt.deletedAt && !ownerAccess()) throw new Error("Only an owner or manager can view deleted bills.");
    const refunds = getState().refunds.filter((row) => row.receiptId === id),
      gross =
        receipt.subtotal ?? sum(receipt.lines, (row) => row.price * row.qty);
    modal(
      "Receipt " + receipt.id,
      `${dateTime(receipt.createdAt)} · ${reportType(receipt.mode)}`,
      table(
        ["Item", "#Qty", "#Rate", "#Total"],
        receipt.lines.map((row) =>
          tr(
            td(esc(row.name)),
            td(row.qty, true),
            td(money(row.price), true),
            td(money(row.price * row.qty), true),
          ),
        ),
        "Receipt items",
      ) +
        `<div style="margin-top:14px">${lineRow("Gross", money(gross))}${lineRow("Discount", money(receipt.discount ?? 0))}${lineRow("Tax", money(receipt.tax ?? 0))}${lineRow("Refunds to date", money(sum(refunds, "total")))}${lineRow("Net total", money(receipt.total - sum(refunds, "total")), "total")}${receipt.deletedAt?lineRow("Status","Deleted")+lineRow("Deleted on",esc(dateTime(receipt.deletedAt)))+lineRow("Reason",esc(receipt.deletedReason||"—"))+lineRow("Deleted by",esc(receipt.deletedBy||"Owner")):""}${receiptTenders(
          receipt,
        )
          .map((row) => lineRow(esc(row.method), money(row.amount)))
          .join(
            "",
          )}${receipt.gstin ? lineRow("Seller GSTIN", esc(receipt.gstin)) : ""}</div>` +
        (refunds.length
          ? table(
              ["Return", "Date", "#Amount"],
              refunds.map((row) =>
                tr(
                  td(esc(row.id)),
                  td(esc(dateTime(row.createdAt))),
                  td(money(row.total), true),
                ),
              ),
              "Receipt refunds",
            )
          : ""),
      btn("Close", "close", "primary"),
    );
  }
  function movementDetail(id) {
    const row = report.movements.find((row) => row.id === id);
    if (!row) throw new Error("This payment is unavailable.");
    modal(
      row.kind,
      row.reference,
      lineRow("Date", esc(dateTime(row.createdAt))) +
        lineRow("Payment method", esc(row.method)) +
        lineRow("Amount", money(row.amount), "total"),
      btn("Close", "close", "primary"),
    );
  }
  function cashDialog(action) {
    const d = reportDrawer(getState());
    const title = {
      open: "Open shift",
      in: "Cash in",
      out: "Cash out",
      close: "Close shift",
    }[action];
    const content = `<form id="report-cash-form" class="formgrid" data-action="${action}" data-shift="${esc(d.shift?.id ?? "")}">${action === "close" ? lineRow("Expected cash", money(d.expected)) : ""}<label>${{ open: "Opening cash (₹)", in: "Amount (₹)", out: "Amount (₹)", close: "Counted cash (₹)" }[action]}<input id="cashAmount" name="amount" type="number" min="${["in", "out"].includes(action) ? "0.01" : "0"}" step="0.01" required data-input="variance"></label>${["in", "out"].includes(action) ? '<label>Reason<input name="reason" required maxlength="120" placeholder="e.g. Change float"></label>' : ""}${action === "close" ? lineRow("Variance", '<span id="variance">—</span>') + '<p class="muted">Finish or clear open bills before closing the shift. The counted cash and variance will be saved.</p>' : ""}<span class="error" id="formError" role="alert"></span></form>`;
    modal(
      title,
      action === "close"
        ? "Verify the cash actually present in the drawer."
        : "Counter 01 · Current register",
      content,
      btn("Cancel", "close") +
        `<button type="submit" class="primary" form="report-cash-form">${action === "close" ? "Confirm close" : action === "open" ? "Open shift" : "Save movement"}</button>`,
    );
  }
  function toast(text) {
    $("toast").textContent = text;
    $("toast").hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($("toast").hidden = true), 3000);
  }
  function printPeriod() {
    return report.valid ? dateLabel(ui.from) + " – " + dateLabel(ui.to) : "Current balances";
  }
  function printContext() {
    return printPeriod() +
      (quickBill ? "" : " · " + ui.type) +
      (ui.search ? " · Search: " + ui.search : "") +
      (ui.payment !== "All" ? " · Payment: " + ui.payment : "");
  }
  function printOptions() {
    requireReportAccess();
    const printer = window.eromartAndroid?.printer ? savedPrinter() : null;
    const receiptPaper = getState().receiptSettings?.paper;
    const preferred = printer?.width ?? (paperSizes.has(receiptPaper) ? receiptPaper : "A4");
    modal("Print report", printTitle(),
      `<div class="formgrid"><label>Paper size <select id="report-paper" aria-label="Paper size">
        ${[...paperSizes].map(([value, label]) => `<option value="${value}" ${value === preferred ? "selected" : ""}>${label}</option>`).join("")}
      </select></label></div>`,
      btn("Cancel", "close") + btn("Print", "confirm-print", "primary"));
  }
  function thermalReport(paper) {
    const width = paper === "58 mm" ? 58 : 80;
    const title = esc(reportTitle());
    const sections = reportSections().map(({ title, rows, note }) => {
      const parts = [];
      // Limit the height of each raster without interrupting the printer job.
      for (let start = 0; start < Math.max(rows.length, 1); start += 16) {
        parts.push(`<section class="report-slip-part">${start === 0 ? `<h2>${esc(title)}</h2>` : ""}
          ${rows.slice(start, start + 16).map(({ label, value, detail }) => `<div class="report-print-row">
            <div><strong>${esc(label)}</strong><span>${esc(value)}</span></div>
            ${detail ? `<small>${esc(detail)}</small>` : ""}
          </div>`).join("") || "<p>No records for this selection.</p>"}
          ${note && start + 16 >= rows.length ? `<p><small>${esc(note)}</small></p>` : ""}
        </section>`);
      }
      return parts.join("");
    }).join("");
    const html = `<article class="report-slip" data-report-slip="true">
      <header class="receipt-business"><h1>${esc(getState().receiptSettings?.name || "Eromart")}</h1>
        <strong>${title}</strong><p>${esc(printContext())}</p></header>
      ${sections}
    </article>`;
    const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Eromart ${title}</title>
      <style>@page{size:${width}mm 250mm;margin:3mm}
        *{box-sizing:border-box}
        body{margin:0;max-width:${width - 6}mm;color:#111;font:11px/1.4 Arial,sans-serif;overflow-wrap:anywhere}
        header{text-align:center;margin-bottom:8px}h1{font-size:16px;margin:0}
        h2{font-size:12px;margin:8px 0 4px;border-bottom:1px solid;padding-bottom:3px}
        p{margin:4px 0}.report-print-row{border-bottom:1px dashed;padding:3px 0;break-inside:avoid}
        .report-print-row div{display:flex;justify-content:space-between;gap:6px}
        .report-print-row div>*{min-width:0}.report-print-row span{text-align:right}.report-print-row small{display:block}
      </style></head><body>${html}</body></html>`;
    return { page, html };
  }
  function a4Report() {
    const clone = root.querySelector("main").cloneNode(true);
    clone.querySelector(".header h1").textContent = reportTitle();
    if (quickBill && ui.tab === 2) clone.querySelector("#report").innerHTML = productsWorkspace(true);
    for (const item of clone.querySelectorAll("[data-report-detail]")) item.open = true;
    clone.inert = false;
    clone.removeAttribute("aria-hidden");
    const context = document.createElement("p");
    context.className = "printonly";
    context.textContent = printTitle() + " · " + printContext();
    clone.querySelector(".header").after(context);
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Eromart ${esc(reportTitle())}</title><style>${theme.replaceAll(":host", "body")} @page{size:A4;margin:12mm}body{container-type:normal}.main{width:100%;padding:0;max-width:none}.printonly{margin-bottom:14px}.no-print{display:none!important}@media print{button,input,select,textarea{display:none!important}.panel{break-inside:auto;page-break-inside:auto;overflow:visible}.tablewrap{overflow:visible}.panelhead{break-after:avoid;page-break-after:avoid}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}}</style></head><body>${clone.outerHTML}</body></html>`;
  }
  function printReport(paper) {
    requireReportAccess();
    if (invalidDate()) throw new Error("Select a valid date range.");
    if (!paperSizes.has(paper)) throw new Error("Choose a paper size.");
    const { page, html } = paper === "A4" ? { page: a4Report(), html: "" } : thermalReport(paper);
    if (window.eromartAndroid?.printReport) {
      const direct = paper !== "A4" && savedPrinter()?.width === paper;
      window.eromartAndroid.printReport({ page, title: printTitle(), paper, receiptHtml: direct ? html : "" });
      return;
    }
    printFrame?.remove();
    printFrame = document.createElement("iframe");
    printFrame.name = "eromart-sales-report";
    printFrame.title = "Sales report print document";
    printFrame.setAttribute("aria-hidden", "true");
    printFrame.style.cssText = "position:fixed;left:-100000px;top:0;width:1100px;height:800px;border:0";
    printFrame.srcdoc = page;
    printFrame.onload = async (event) => {
      const frame = event.currentTarget;
      await frame.contentDocument.fonts.ready;
      if (!frame.isConnected) return;
      frame.contentWindow.addEventListener(
        "afterprint",
        () => {
          frame.remove();
          $("print")?.focus({ preventScroll: true });
        },
        {
          once: true,
        },
      );
      frame.contentWindow.focus();
      frame.contentWindow.print();
    };
    document.body.append(printFrame);
  }
  function reportSections() {
    requireReportAccess();
    const row = reportRow;
    const bills = () => filterReportLedger(report.documents, ui).map(item =>
      row(item.id, money(item.total), `${dateTime(item.createdAt)} · ${item.method} · ${item.type}`));
    const mode = quickBill ? (ui.productView === "categories" ? "Categories" : "Products") : ui.mode;
    const products = () => reportProducts(report.receipts, { ...ui, mode }).map(item =>
      row(item.name, `${item.qty} sold · ${money(item.sales)}`, mode === "Categories" ? "" : `${item.code} · ${item.cat}`));
    if (quickBill && ui.tab === 0) {
      const costs = reportProfit(getState(), ui);
      const { breakdown, margin } = profitSummary(costs);
      return [
        { title: "Sales summary", rows: overviewSummary().map(([label, value]) => row(label, value)) },
        { title: "Profit calculator", rows: [...breakdown, row("Estimated net profit", money(costs.profit)),
          row("Net profit margin", margin)], note: profitNote },
      ];
    }
    if (quickBill && ui.tab === 2) return [
      { title: printTitle(), rows: ui.productView === "bills" ? bills() : products() },
    ];
    return [
      () => [
        { title: "Sales totals", rows: [
          row("Bills", report.stats.count), row("Net sales", money(report.stats.total)),
          row("Gross item sales", money(report.stats.gross)), row("Discounts", money(report.stats.discount)),
          row("Tax", money(report.stats.tax)), row("Refunds", money(report.stats.refund)),
        ] },
        { title: "Products sold", rows: reportProducts(report.receipts).map(item =>
          row(item.name, `${item.qty} sold · ${money(item.sales)}`, `${item.code} · ${item.cat}`)) },
      ],
      () => [{ title: "Bills", rows: bills() }],
      () => [{ title: ui.mode === "Categories" ? "Category sales" : "Products sold", rows: products() }],
      () => [
        { title: "Payment totals", rows: report.payments.map(item => row(item.name, money(item.amount))) },
        { title: "Payment transactions", rows: report.movements.map(item =>
          row(item.reference, money(item.amount), `${dateLabel(item.date)} · ${item.method} · ${item.kind}`)) },
      ],
      () => [{ title: "Customer credit", rows: reportCreditBills(report, ui.search).map(item =>
        row(item.receipt.customerName || "Customer account", money(item.due),
          `${dateLabel(reportDay(item.receipt.createdAt))} · ${item.receipt.id} · Billed ${money(item.billed)}`)) }],
      () => {
        const drawer = reportDrawer(getState());
        return [
          { title: "Cash drawer", rows: [
            row("Opening cash", money(drawer.opening)), row("Cash sales", money(drawer.sales)),
            row("Credit collections", money(drawer.collections)), row("Cash in", money(drawer.cashIn)),
            row("Cash out", money(drawer.cashOut)), row("Expected cash", money(drawer.expected)),
            ...(drawer.unassigned.count ? [row("Cash outside shifts", money(drawer.unassigned.expected), "Transactions outside shifts: " + drawer.unassigned.count)] : []),
          ] },
          { title: "Cash movements", rows: (drawer.shift?.movements ?? []).map(item =>
            row(item.reason || (item.amount >= 0 ? "Cash in" : "Cash out"), money(item.amount), dateTime(item.createdAt))) },
        ];
      },
      () => [{ title: "Deleted bills", rows: deletedRows().map(item =>
        row(item.id, money(item.total), `${dateTime(item.deletedAt)} · ${item.customerName || "Walk-in customer"} · ${item.deletedReason || ""}`)) }],
    ][ui.tab]();
  }
  async function pdfReport() {
    requireReportAccess();
    if (invalidDate()) throw new Error("Select a valid date range.");
    const title = printTitle();
    await downloadReportPdf({
      title: reportTitle(), period: printContext(), sections: reportSections(),
      filename: `eromart-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${ui.from}-${ui.to}.pdf`,
    });
  }
  function command(button) {
    const key = button.dataset.command,
      value = button.dataset.value;
    if (key === "close") {
      closeModal();
      return;
    }
    if (key === "receipt") {
      receiptDetail(button.dataset.id);
      return;
    }
    if (key === "movement") {
      movementDetail(button.dataset.id);
      return;
    }
    if (key === "cash") {
      cashDialog(value);
      return;
    }
    if (key === "print") {
      printOptions();
      return;
    }
    if (key === "confirm-print") {
      const paper = $("report-paper").value;
      closeModal();
      printReport(paper);
      return;
    }
    if (key === "pdf") {
      pdfReport().catch(error => toast(error.message));
      return;
    }
    if (key === "daily-closing") {
      onClosing?.();
      return;
    }
    if ((key === "preset" || key === "reset") && quickBill) $("custom-dates").open = false;
    if (key === "preset") {
      Object.assign(ui, presetReportRange(value), { preset: value, page: 1 });
      $("from").value = ui.from;
      $("to").value = ui.to;
    } else if (key === "reset") {
      Object.assign(ui, presetReportRange("Today"), {
        preset: "Today",
        search: "",
        payment: "All",
        mode: "Products",
        sort: "sales",
        page: 1,
        type: "All order types",
      });
      $("from").value = ui.from;
      $("to").value = ui.to;
      $("orderType").selectedIndex = 0;
    } else if (key === "tab") {
      const tab = Number(value);
      if (!tabOrder().includes(tab)) throw new Error("This report is not available for the current staff member.");
      ui.tab = tab;
      ui.search = "";
      ui.payment = "All";
      ui.page = 1;
    } else if (key === "product-view") {
      ui.productView = value;
      ui.search = "";
      ui.payment = "All";
      ui.page = 1;
    } else if (key === "product-mode") {
      ui.mode = value;
      ui.search = "";
    } else if (key === "previous") ui.page--;
    else if (key === "next") ui.page++;
    render();
  }
  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-command]");
    if (button) {
      event.preventDefault();
      event.stopPropagation();
      const key = button.dataset.command,
        value = button.dataset.value;
      try {
        command(button);
        if (key === "reset" && quickBill && button.hidden) {
          $("presets").querySelector(".active")?.focus({ preventScroll: true });
        }
        if (!button.isConnected && $("overlay").hidden)
          [...root.querySelectorAll("[data-command]")]
            .find(
              (row) =>
                row.dataset.command === key && row.dataset.value === value,
            )
            ?.focus({ preventScroll: true });
      } catch (error) {
        toast(error.message);
      }
    } else if (event.target === $("overlay")) closeModal();
  });
  root.addEventListener("change", (event) => {
    const element = event.target,
      key = element.dataset.change;
    if (!key) return;
    event.stopPropagation();
    if (key === "range") {
      ui.from = $("from").value;
      ui.to = $("to").value;
      ui.preset = "Custom";
    } else if (key === "type") ui.type = element.value;
    else if (key === "payment") ui.payment = element.value;
    else if (key === "sort") ui.sort = element.value;
    ui.page = 1;
    render();
    if (!element.isConnected)
      root
        .querySelector(`[data-change="${key}"]`)
        ?.focus({ preventScroll: true });
  });
  root.addEventListener("input", (event) => {
    const element = event.target,
      key = element.dataset.input;
    if (!key) return;
    event.stopPropagation();
    if (key === "search") {
      ui.search = element.value;
      ui.page = 1;
      const start = element.selectionStart,
        end = element.selectionEnd,
        id = element.id;
      render();
      const replacement = $(id);
      replacement?.focus({ preventScroll: true });
      replacement?.setSelectionRange(start, end);
    } else if (key === "variance" && $("variance")) {
      try {
        $("variance").textContent =
          element.value === ""
            ? "—"
            : money(
                moneyInput(element.value) - reportDrawer(getState()).expected,
              );
      } catch {
        $("variance").textContent = "—";
      }
    }
  });
  root.addEventListener("submit", (event) => {
    if (event.target.id !== "report-cash-form") return;
    event.preventDefault();
    event.stopPropagation();
    const form = event.target;
    if (form.dataset.busy) return;
    form.dataset.busy = "true";
    try {
      commit((state) =>
        changeReportShift(
          state,
          form.dataset.action,
          form.elements.amount.value,
          form.elements.reason?.value ?? "",
          form.dataset.shift,
        ),
      );
      render();
      closeModal();
      toast(
        form.dataset.action === "close"
          ? "Shift closed"
          : form.dataset.action === "open"
            ? "Shift opened"
            : "Cash movement saved",
      );
    } catch (error) {
      $("formError").textContent = error.message;
      delete form.dataset.busy;
    }
  });
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !$("overlay").hidden) {
      event.preventDefault();
      closeModal();
      return;
    }
    if (
      event.target.getAttribute("role") === "tab" &&
      ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)
    ) {
      event.preventDefault();
      const tabs = tabOrder();
      const count = tabs.length;
      const current = tabs.indexOf(ui.tab);
      const position =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? count - 1
            : (current + (event.key === "ArrowRight" ? 1 : count - 1)) % count;
      const index = tabs[position];
      ui.tab = index;
      ui.search = "";
      ui.payment = "All";
      ui.page = 1;
      render();
      $("report-tab-" + index).focus();
      return;
    }
    if (event.key === "Tab" && !$("overlay").hidden) {
      const focusable = [
          ...$("overlay").querySelectorAll(
            'input,button,select,textarea,[tabindex="0"]',
          ),
        ].filter((row) => !row.disabled && row.getClientRects().length),
        first = focusable[0],
        last = focusable.at(-1);
      if (event.shiftKey && root.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && root.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
  });
  render();
  return () => {
    clearTimeout(toastTimer);
    printFrame?.remove();
  };
}
