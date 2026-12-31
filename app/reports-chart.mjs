const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (n) =>
  "₹" +
  ((n === 0 ? 0 : n) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export function profitWaterfall({ net, foodCost, waste, expenses, profit }) {
  if (![net, foodCost, waste, expenses, profit].some(Boolean)) {
    return '<p class="muted">No sales or recorded costs in this period.</p>';
  }

  let balance = net;
  const steps = [{ label: "Net sales", start: 0, end: net, value: net }];
  for (const [label, cost] of [["Stock cost", foodCost], ["Waste", waste], ["Expenses", expenses]]) {
    steps.push({ label, start: balance, end: balance - cost, value: -cost });
    balance -= cost;
  }
  steps.push({ label: profit < 0 ? "Net loss" : "Net profit", start: 0, end: profit, value: profit });
  const endpoints = steps.flatMap(step => [step.start, step.end]);
  const low = Math.min(0, ...endpoints);
  const high = Math.max(0, ...endpoints);
  const position = value => 100 * (value - low) / (high - low);
  return `<div class="profit-waterfall">
    <div class="profit-waterfall-plot">
      <i class="profit-waterfall-zero" aria-hidden="true" style="bottom:${position(0)}%"></i>
      ${steps.map((step, index) => `<div class="profit-waterfall-slot">
        ${step.value ? `<span class="profit-waterfall-bar ${step.value < 0 ? "loss" : index === steps.length - 1 ? "gain" : ""}"
          aria-hidden="true" style="bottom:${position(Math.min(step.start, step.end))}%;height:${Math.abs(position(step.end) - position(step.start))}%"></span>` : ""}
      </div>`).join("")}
    </div>
    <div class="profit-waterfall-labels">
      ${steps.map(step => `<div><span>${step.label}</span><strong>${money(step.value)}</strong></div>`).join("")}
    </div>
  </div>`;
}

export function columnChart(data, unit = "items") {
  if (!data.length) return '<div class="empty">No sales in this period.</div>';
  const values = data.map((a) => a.sales),
    highest = Math.max(0, ...values),
    lowest = Math.min(0, ...values),
    span = Math.max(1, highest - lowest),
    base = 10 ** Math.floor(Math.log10(span / 4)),
    step =
      [1, 2, 2.5, 5, 10].map((x) => x * base).find((x) => x >= span / 4) ||
      10 * base;
  const lo = Math.floor(lowest / step) * step,
    hi = Math.max(lo + step, Math.ceil(highest / step) * step),
    ticks = Array.from(
      { length: Math.round((hi - lo) / step) + 1 },
      (_, i) => lo + i * step,
    ),
    pct = (n) => ((n - lo) / (hi - lo)) * 100;
  const palette = ["#5783b5", "#64a18a", "#d6a361", "#78aab0", "#9aa9c4"];
  const shortMoney = (n) => {
    let a = Math.abs(n) / 100;
    return (
      (n < 0 ? "−" : "") +
      "₹" +
      (a >= 100000
        ? Number((a / 100000).toFixed(2)) + "L"
        : a >= 1000
          ? Number((a / 1000).toFixed(2)) + "k"
          : Number(a.toFixed(2)))
    );
  };
  const qty = (a) =>
    `${a.qty} ${unit === "orders" ? (a.qty === 1 ? "order" : "orders") : a.qty === 1 ? "item" : "items"}`;
  const bars = data
    .map((a, i) => {
      const v = pct(a.sales),
        z = pct(0),
        h = Math.abs(v - z),
        label =
          a.sales < 0
            ? `top:calc(${100 - v}% + 4px)`
            : `bottom:calc(${v}% + 4px)`;
      return `<div class="sales-bar-slot"><div class="sales-bar ${a.sales < 0 ? "negative" : ""}" style="bottom:${Math.min(v, z)}%;height:${h}%;--bar-color:${palette[i % palette.length]}" tabindex="0" role="img" aria-label="${esc(a.name)}: ${money(a.sales)}, ${qty(a)}" title="${esc(a.name)} · ${money(a.sales)} · ${qty(a)}"></div><span class="sales-bar-value" style="${label}" title="${money(a.sales)}">${shortMoney(a.sales)}</span></div>`;
    })
    .join("");
  return `<div class="sales-columns" role="group" aria-label="Sales comparison column chart"><div class="sales-axis-title">Sales amount (₹)</div><div class="sales-columns-scroll" tabindex="0" role="region" aria-label="Sales chart"><div class="sales-columns-inner" style="--count:${data.length}"><div class="sales-columns-plot"><div class="sales-yaxis">${ticks.map((n) => `<span style="bottom:${pct(n)}%">${shortMoney(n)}</span>`).join("")}</div><div class="sales-plot">${ticks.map((n) => `<i class="sales-gridline ${n === 0 ? "zero" : ""}" style="bottom:${pct(n)}%"></i>`).join("")}<div class="sales-bars">${bars}</div></div></div><div class="sales-labels">${data.map((a) => `<div class="sales-label" title="${esc(a.name)} · ${money(a.sales)}">${esc(a.name)}<small>${qty(a)}</small></div>`).join("")}</div></div></div></div>`;
}
