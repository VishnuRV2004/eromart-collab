import tablesTheme from "./tables-theme.mjs";
import {
  diningRoom,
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
  previewDiningTake,
  saveDiningTake,
  setDiningBillingEntry,
  sendDiningKot,
  requestDiningBill,
  cancelEmptyDiningOrder,
  transferDiningOrder,
  moveDiningTable,
} from "./tables-model.mjs";
import { amount as orderAmount } from "./pos.mjs";
import { billingAvailability } from "./billing-model.mjs";

// Shadow styles preserve the supplied Tables theme without affecting the existing navigation.
export function mountTables(
  host,
  {
    getState,
    commit,
    onBilling,
    onReceipt,
    onPrintEstimate,
    onPrintKot,
    preferences = {},
  },
) {
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML =
    "<style>" +
    tablesTheme +
    "</style>" +
    '<main class="main"><header class="header"><div class="header-title"><h1>Tables</h1><p class="sub">Manage seating, dine-in orders and table availability.</p></div><div class="header-right"><div class="header-actions"><button data-click="manageSections()" id="sectionsBtn"></button><button class="primary" data-click="tableForm()" id="addBtn"></button></div><div class="legend" id="legend"></div></div></header><div id="metrics" class="metrics"></div><div class="workspace"><div class="topbar"><div class="tabs" id="tabs"></div><div class="tools"><div class="search" id="searchwrap"><input id="search" placeholder="Search tables" aria-label="Search tables" data-input="renderContent()"></div><select id="statusFilter" aria-label="Filter table status" data-change="render()"><option value="all">All statuses</option><option value="available">Available</option><option value="occupied">Occupied</option><option value="bill">Bill requested</option><option value="reserved">Reserved</option><option value="cleaning">Cleaning</option><option value="disabled">Disabled</option></select><div class="seg" id="views"></div></div></div><div class="content" id="content"></div></div><div class="footnote">Demo register · Changes are saved in this browser</div></main><div class="overlay" id="drawerOverlay" hidden><section class="drawer" role="dialog" aria-modal="true" aria-label="Table details" tabindex="-1"><div id="drawerHead" class="dialoghead"></div><div id="drawerBody" class="dialogbody"></div><div id="drawerFoot" class="dialogfoot"></div></section></div><div class="overlay center" id="modalOverlay" hidden style="z-index:20"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle" tabindex="-1"><div class="dialoghead"><div><h2 id="modalTitle"></h2><p class="sub" id="modalSub"></p></div><button class="close" data-click="closeModal()" aria-label="Close" id="modalClose"></button></div><div id="modalBody" class="dialogbody"></div><div id="modalFoot" class="dialogfoot"></div></section></div><div class="toast" id="toast" role="status" hidden></div>';

  const paths = {
    home: '<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/>',
    billing:
      '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2m4 0h2m-8 4h2m4 0h2"/>',
    table:
      '<rect x="5" y="7" width="14" height="10" rx="2"/><path d="M8 3v4m8-4v4M8 17v4m8-4v4"/>',
    kitchen:
      '<path d="M6 15a5 5 0 1 1 2-9 5 5 0 0 1 8 0 5 5 0 1 1 2 9v5H6zM6 17h12"/>',
    receipt:
      '<path d="M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2zM8 9h8m-8 4h8"/>',
    print:
      '<rect x="6" y="3" width="12" height="5"/><rect x="4" y="8" width="16" height="9" rx="2"/><path d="M7 14h10v7H7z"/>',
    chart: '<path d="M4 20v-7m5 7V9m5 11V4m5 16V7"/>',
    user: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
    users:
      '<circle cx="9" cy="7" r="3"/><path d="M2 20v-2a7 7 0 0 1 14 0v2M16 4a3 3 0 0 1 0 6m2 3a5 5 0 0 1 4 5v2"/>',
    stock:
      '<rect x="4" y="7" width="16" height="14" rx="1"/><path d="M3 3h18v4H3zm6 9h6"/>',
    settings:
      '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="white"/><circle cx="15" cy="17" r="2" fill="white"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    list: '<path d="M8 5h13M8 12h13M8 19h13M3 5h1m-1 7h1m-1 7h1"/>',
    map: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 13h8V3m0 10h10m-6 0v8"/>',
    x: '<path d="m6 6 12 12M18 6 6 18"/>',
    edit: '<path d="m4 16 12-12 4 4L8 20H4zM14 6l4 4"/>',
    arrow: '<path d="M4 8h16l-4-4m4 12H4l4 4M20 8l-4 4M4 16l4-4"/>',
    merge: '<path d="M4 4v5c0 3 8 2 8 7v5m8-17v5c0 3-8 2-8 7M8 17l4 4 4-4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6"/>',
    calendar:
      '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    refresh:
      '<path d="M20 7v5h-5M4 17v-5h5M5 7a8 8 0 0 1 14 3M19 17a8 8 0 0 1-14-3"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  };
  const ic = (n) =>
    `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[n] || paths.table}</svg>`;
  const $ = (id) => root.getElementById(id);
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const money = (n) =>
    "₹" +
    Number(n).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const statuses = {
    available: "Available",
    occupied: "Occupied",
    bill: "Bill requested",
    reserved: "Reserved",
    cleaning: "Cleaning",
    disabled: "Disabled",
  };

  let db,
    section = preferences.section ?? "all",
    view = preferences.view ?? "grid",
    selected = null,
    editPlan = false,
    toastTimer;
  let menu = [];
  const table = (id) => db.tables.find((row) => row.id === id);
  const sec = (id) =>
    db.sections.find((row) => row.id === id)?.name || "Unassigned";
  const busy = (table) => Boolean(table.order);
  const amount = (table) => table.order?.total ?? 0;
  const qty = (table) =>
    table.order?.items.reduce((sum, line) => sum + line.qty, 0) ?? 0;
  const minutes = (table) =>
    Math.max(0, Math.floor((Date.now() - table.order.start) / 60000));
  const tag = (table) =>
    `<span class="tag ${table.status}"><span class="dot"></span>${statuses[table.status]}</span>`;
  const cancel = '<button data-click="closeModal()">Cancel</button>';
  const action = (name, command, i = "arrow", cls = "", attributes = "") =>
    `<button class="${cls}" data-click="${command}" ${attributes}>${ic(i)}${name}</button>`;
  let drawerFocus, modalFocus, takeDraft;
  function project() {
    const state = getState();
    db = structuredClone(diningRoom(state));
    menu = state.menu
      .filter((item) => item.active)
      .map((item) => [item.name, item.price / 100, item.id]);
    for (const table of db.tables) {
      table.status = tableStatus(state, table);
      const order = tableOrder(state, table.id);
      if (order)
        table.order = {
          id: "BILL-" + order.number,
          realId: order.id,
          billingEntry: order.billingEntry,
          guests: order.guests ?? 1,
          server: order.server ?? "Counter staff",
          start: Date.parse(order.createdAt),
          total: orderAmount(order, state.taxBasisPoints).total / 100,
          items: order.lines.flatMap((line) => [
            ...(line.sent
              ? [
                  {
                    name: line.name,
                    qty: line.sent,
                    price: line.price / 100,
                    sent: true,
                    noKitchen: Boolean(line.noKitchen),
                  },
                ]
              : []),
            ...(line.qty > line.sent
              ? [
                  {
                    name: line.name,
                    qty: line.qty - line.sent,
                    price: line.price / 100,
                    sent: false,
                    noKitchen: Boolean(line.noKitchen),
                  },
                ]
              : []),
          ]),
        };
    }
    if (!db.sections.some((row) => row.id === section)) section = "all";
  }
  function saveChange(change, message) {
    commit(change);
    project();
    render();
    if (selected && !$("drawerOverlay").hidden) {
      if (table(selected)) openTable(selected);
      else closeDrawer();
    }
    if (message) toast(message);
  }
  function toast(message) {
    $("toast").textContent = message;
    $("toast").hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($("toast").hidden = true), 3300);
  }
  function err(message) {
    const error = $("error");
    if (error && !$("modalOverlay").hidden) {
      error.setAttribute("role", "alert");
      error.textContent = message;
    } else toast(message);
  }
  function updateInert() {
    const modalOpen = !$("modalOverlay").hidden,
      drawerOpen = !$("drawerOverlay").hidden;
    root.querySelector("main").inert = modalOpen || drawerOpen;
    $("drawerOverlay").inert = modalOpen;
  }
  function closeDrawer() {
    $("drawerOverlay").hidden = true;
    selected = null;
    updateInert();
    if (drawerFocus?.isConnected) drawerFocus.focus();
    else root.querySelector(".tabs button.active")?.focus();
  }
  function closeModal() {
    $("modalOverlay").hidden = true;
    root.querySelector(".modal").classList.remove("take-order");
    takeDraft = undefined;
    updateInert();
    if (modalFocus?.isConnected) modalFocus.focus();
    else if (!$("drawerOverlay").hidden)
      root.querySelector("#drawerHead .close")?.focus();
    else root.querySelector(".header-actions button")?.focus();
  }
  function modal(title, sub, body, foot) {
    root.querySelector(".modal").classList.remove("take-order");
    modalFocus = root.activeElement;
    $("modalTitle").textContent = title;
    $("modalSub").textContent = sub || "";
    $("modalBody").innerHTML = body;
    $("modalFoot").innerHTML = foot;
    $("modalOverlay").hidden = false;
    updateInert();
    (
      $("modalBody").querySelector(
        "input:not(:disabled),select:not(:disabled),textarea,button",
      ) ||
      root.querySelector("#modalFoot button") ||
      $("modalClose")
    ).focus();
  }
  function togglePlan() {
    editPlan = !editPlan;
    renderContent();
  }
  function planOpen(id) {
    if (!editPlan) openTable(id);
  }
  function openBilling(id) {
    const order = tableOrder(getState(), id);
    if (order && !order.billingEntry && !order.billRequested)
      commit((state) =>
        setDiningBillingEntry(
          state,
          id,
          order.lines.length ? "order" : "direct",
        ),
      );
    closeModal();
    closeDrawer();
    onBilling(tableOrder(getState(), id)?.id);
  }
  function saveTable(id) {
    const exists = Boolean(table(id));
    saveChange(
      (state) =>
        saveDiningTable(state, id, {
          name: $("tname").value,
          section: $("tsection").value,
          seats: Number($("tseats").value),
          shape: $("tshape").value,
        }),
      exists ? "Table updated" : "Table created",
    );
    closeModal();
  }
  function saveSection(id) {
    saveChange(
      (state) => saveDiningSection(state, id, $("sname").value),
      "Section saved",
    );
    manageSections();
  }
  function deleteSection(id) {
    saveChange((state) => deleteDiningSection(state, id), "Section deleted");
    manageSections();
  }
  function setStatus(id, status) {
    saveChange(
      (state) => setDiningStatus(state, id, status),
      "Table " + table(id).name + " is " + statuses[status].toLowerCase(),
    );
  }
  function deleteTable(id) {
    modal(
      "Delete table " + table(id).name + "?",
      "This removes the table from the floor plan.",
      "<p>This action cannot be undone.</p>",
      cancel +
        `<button class="danger" data-click="confirmDeleteTable('${id}')">Delete table</button>`,
    );
  }
  function confirmDeleteTable(id) {
    saveChange((state) => deleteDiningTable(state, id), "Table deleted");
    closeModal();
    closeDrawer();
  }
  function startOrder(id, edit, entry = "order") {
    saveChange(
      (state) => {
        const order = seatDiningTable(
          state,
          id,
          Number($("guests").value),
          $("server").value,
          edit,
        );
        if (!edit) order.billingEntry = entry;
      },
      edit ? "Service details updated" : "Dine-in order opened",
    );
    closeModal();
    if (!edit) {
      if (entry === "direct") openBilling(id);
      else addItems(id);
    }
  }
  function saveReserve(id) {
    saveChange(
      (state) =>
        reserveDiningTable(state, id, {
          name: $("rname").value,
          guests: Number($("rguests").value),
          time: $("rtime").value,
          contact: $("rcontact").value,
        }),
      "Reservation saved",
    );
    closeModal();
  }
  function confirmCancelReserve(id) {
    saveChange(
      (state) => cancelDiningReservation(state, id),
      "Reservation cancelled",
    );
    closeModal();
  }
  function takeItems() {
    if (!takeDraft) throw new Error("Reopen Take order.");
    return [...takeDraft.quantities].map(([id, qty]) => ({ id, qty }));
  }
  function takePreview() {
    for (const [index, row] of menu.entries()) {
      const input = $("m" + index),
        qty = takeDraft.quantities.get(row[2]) ?? 0;
      if (!Number.isInteger(qty) || qty < 0 || qty > Number(input.max))
        throw new Error(
          "Enter a whole quantity from 0 to " +
            input.max +
            " for " +
            row[0] +
            ".",
        );
    }
    return previewDiningTake(
      getState(),
      takeDraft.table,
      takeItems(),
      $("takeNote").value,
      takeDraft.orderId,
    );
  }
  function updateTake() {
    try {
      const preview = takePreview();
      $("takeCount").textContent =
        preview.count +
        (preview.count === 1 ? " item in order" : " items in order");
      $("takeTotal").textContent =
        "Estimated total " + money(preview.totals.total / 100);
      $("takeEstimate").disabled = !preview.count;
      $("takeSave").disabled = !preview.count;
      $("takeSend").disabled = $("takePrint").disabled = !preview.pending;
      $("error").textContent = "";
    } catch (error) {
      $("error").textContent = error.message;
      for (const id of ["takeEstimate", "takeSave", "takeSend", "takePrint"])
        $(id).disabled = true;
      $("takeTotal").textContent = "Check quantities";
    }
    for (const [index, row] of menu.entries()) {
      const input = $("m" + index);
      if (!input) continue;
      const qty = takeDraft.quantities.get(row[2]) ?? 0,
        max = Number(input.max);
      root.querySelector(`[data-take-minus="${index}"]`).disabled =
        !Number.isInteger(qty) || qty <= 0;
      root.querySelector(`[data-take-plus="${index}"]`).disabled =
        Number.isInteger(qty) && qty >= max;
    }
  }
  function takeQuantity(index, value) {
    const product = menu[index];
    if (!product || !takeDraft) return;
    const text = String(value).trim(),
      qty = /^\d+$/.test(text) ? Number(text) : NaN;
    takeDraft.quantities.set(product[2], qty);
    if (!Number.isInteger(qty) || qty < 0 || qty > Number($("m" + index).max)) {
      $("error").textContent =
        "Enter a whole quantity from 0 to " +
        $("m" + index).max +
        " for " +
        product[0] +
        ".";
      for (const id of ["takeEstimate", "takeSave", "takeSend", "takePrint"])
        $(id).disabled = true;
      return;
    }
    updateTake();
  }
  function adjustTake(index, delta) {
    const input = $("m" + index),
      current = takeDraft?.quantities.get(menu[index]?.[2]);
    if (!input) return;
    input.value = String(
      Math.min(
        Number(input.max),
        Math.max(0, (Number.isInteger(current) ? current : 0) + delta),
      ),
    );
    takeQuantity(index, input.value);
  }
  function estimateTake() {
    const preview = takePreview();
    if (!preview.count) throw new Error("Add items first.");
    onPrintEstimate?.(preview.order);
  }
  function commitTake(send = false, printTicket = false) {
    takePreview();
    const draft = takeDraft;
    const result = commit((state) =>
      saveDiningTake(
        state,
        draft.table,
        takeItems(),
        $("takeNote").value,
        send,
        draft.orderId,
      ),
    );
    closeModal();
    project();
    render();
    if (selected && !$("drawerOverlay").hidden) openTable(selected);
    toast(send ? "KOT sent to kitchen" : "Order saved · KOT pending");
    if (printTicket && result.ticket) onPrintKot?.(result.ticket);
  }
  function sendKot(id) {
    let ticket;
    saveChange((state) => {
      ticket = sendDiningKot(state, id);
    }, "Kitchen ticket sent");
    toast(ticket.id + " sent to kitchen");
  }
  function requestBill(id) {
    saveChange(
      (state) => requestDiningBill(state, id),
      table(id).status === "bill" ? "Service resumed" : "Bill requested",
    );
  }
  function cancelOrder(id) {
    saveChange(
      (state) => cancelEmptyDiningOrder(state, id),
      "Empty order cancelled",
    );
  }
  function doTransfer(id, merge) {
    const destination = $("target").value;
    saveChange(
      (state) => transferDiningOrder(state, id, destination, merge),
      merge ? "Orders merged" : "Order transferred",
    );
    closeModal();
    openTable(destination);
  }
  function bindDrag() {
    root.querySelectorAll(".planitem").forEach((el) => {
      el.onpointerdown = (event) => {
        event.preventDefault();
        el.focus();
        el.setPointerCapture(event.pointerId);
        const tableId = el.dataset.id,
          rect = el.parentElement.getBoundingClientRect();
        let position;
        const move = (event) => {
          const mx = ((el.offsetWidth / 2 + 2) / rect.width) * 100,
            my = ((el.offsetHeight / 2 + 2) / rect.height) * 100;
          position = {
            x: Math.max(
              mx,
              Math.min(
                100 - mx,
                ((event.clientX - rect.left) / rect.width) * 100,
              ),
            ),
            y: Math.max(
              my,
              Math.min(
                100 - my,
                ((event.clientY - rect.top) / rect.height) * 100,
              ),
            ),
          };
          el.style.setProperty("--x", position.x + "%");
          el.style.setProperty("--y", position.y + "%");
        };
        const finish = () => {
          el.onpointermove = null;
          el.onpointerup = null;
          el.onpointercancel = null;
          if (position)
            try {
              saveChange((state) =>
                moveDiningTable(state, tableId, position.x, position.y),
              );
              root.querySelector(`[data-id="${tableId}"]`)?.focus();
            } catch (error) {
              toast(error.message);
              renderContent();
            }
        };
        el.onpointermove = move;
        el.onpointerup = finish;
        el.onpointercancel = () => {
          position = null;
          finish();
          renderContent();
        };
      };
    });
  }

  function resetView() {
    section = "all";
    view = "grid";
    editPlan = false;
    $("statusFilter").value = "all";
    $("search").value = "";
    render();
  }
  function setSection(id) {
    section = id;
    editPlan = false;
    render();
  }
  function setView(v) {
    view = v;
    editPlan = false;
    render();
  }
  function setFilter(s) {
    $("statusFilter").value = s;
    section = "all";
    render();
  }
  function render() {
    let active = db.tables.filter((t) => t.status !== "disabled"),
      used = active.filter(busy),
      avail = active.filter((t) => t.status === "available"),
      reserved = active.filter((t) => t.status === "reserved"),
      bills = active.filter((t) => t.status === "bill"),
      filter = $("statusFilter").value;
    let metrics = [
      [
        "Total tables",
        active.length,
        `${active.reduce((a, t) => a + t.seats, 0)} seats`,
        "all",
        "",
      ],
      ["Available", avail.length, "Ready to seat", "available", "#237650"],
      [
        "In use",
        used.length,
        `${active.length ? Math.round((used.length / active.length) * 100) : 0}% occupancy`,
        "occupied",
        "#a25b18",
      ],
      ["Bill requested", bills.length, "Awaiting payment", "bill", "#315e9a"],
      ["Reserved", reserved.length, "Upcoming seating", "reserved", "#7751a3"],
    ];
    $("metrics").innerHTML = metrics
      .map(
        ([l, n, h, s, c]) =>
          `<button class="metric ${filter === s ? "active" : ""}" aria-pressed="${filter === s}" data-click="setFilter('${s}')"><span class="label">${c ? `<span class="dot" style="color:${c}"></span>` : ""}${l}</span><strong>${esc(n)}</strong><span class="hint">${h}</span></button>`,
      )
      .join("");
    $("tabs").innerHTML = [{ id: "all", name: "All sections" }, ...db.sections]
      .map(
        (s) =>
          `<button class="${section === s.id ? "active" : ""}" data-click="setSection('${s.id}')">${esc(s.name)} <span style="opacity:.7;font-size:11px">${db.tables.filter((t) => s.id === "all" || t.section === s.id).length}</span></button>`,
      )
      .join("");
    $("views").innerHTML = [
      ["grid", "Grid"],
      ["list", "List"],
      ["map", "Floor plan"],
    ]
      .map(
        ([v, n]) =>
          `<button title="${n}" aria-label="${n}" aria-pressed="${v === view}" class="${v === view ? "active" : ""}" data-click="setView('${v}')">${ic(v)}</button>`,
      )
      .join("");
    renderContent();
  }

  function filtered() {
    let f = $("statusFilter").value,
      q = $("search").value.trim().toLowerCase();
    return db.tables.filter(
      (t) =>
        (section === "all" || t.section === section) &&
        (f === "all" || (f === "occupied" ? busy(t) : t.status === f)) &&
        (!q ||
          `${t.name} ${sec(t.section)} ${t.order?.id || ""} ${t.order?.server || ""}`
            .toLowerCase()
            .includes(q)),
    );
  }
  function renderContent() {
    let ts = filtered();
    $("legend").innerHTML =
      Object.entries(statuses)
        .map(
          ([k, v]) =>
            `<span class="${k}" style="color:var(--state)"><i class="dot"></i>${v}</span>`,
        )
        .join("") +
      `<span class="count">${ts.length} table${ts.length === 1 ? "" : "s"}</span>`;
    if (!ts.length) {
      $("content").innerHTML =
        '<div class="empty">No tables match your filters.<br><button style="margin-top:12px" data-click="resetView()">Clear filters</button></div>';
      return;
    }
    if (view === "list") {
      $("content").innerHTML =
        `<div class="listwrap" tabindex="0" role="region" aria-label="Table list"><table><thead><tr><th>Table</th><th>Section</th><th>Status</th><th>Seats / guests</th><th>Server</th><th>Duration</th><th>Order value</th><th></th></tr></thead><tbody>${ts.map((t) => `<tr data-click="openTable('${t.id}')"><td><strong>${esc(t.name)}</strong></td><td>${esc(sec(t.section))}</td><td>${tag(t)}</td><td>${t.seats}${busy(t) ? " / " + t.order.guests : ""}</td><td>${esc(t.order?.server || "—")}</td><td>${busy(t) ? minutes(t) + " min" : "—"}</td><td>${busy(t) ? money(amount(t)) : "—"}</td><td><button data-click="openTable('${t.id}')">View</button></td></tr>`).join("")}</tbody></table></div>`;
      return;
    }
    if (view === "map") {
      let secs =
        section === "all"
          ? db.sections
          : db.sections.filter((s) => s.id === section);
      $("content").innerHTML =
        `<div class="floorhead"><p class="help">${editPlan ? "Drag tables to reposition. Changes are saved automatically." : "Select a table to manage service. Switch to edit mode to arrange your floor."}</p><button class="${editPlan ? "primary" : ""}" data-click="togglePlan()">${ic(editPlan ? "check" : "edit")}${editPlan ? "Done editing" : "Edit layout"}</button></div>` +
        secs
          .map(
            (s) =>
              `<div class="section"><div class="sectionhead"><h2>${esc(s.name)}</h2><span>${ts.filter((t) => t.section === s.id).length} tables</span></div><div class="plan ${editPlan ? "editing" : ""}" data-section="${s.id}">${ts
                .filter((t) => t.section === s.id)
                .map(
                  (t) =>
                    `<div tabindex="0" role="button" aria-label="${esc(t.name)} ${statuses[t.status]}" class="planitem ${t.status} ${t.shape}" style="--x:${t.x ?? 10}%;--y:${t.y ?? 10}%;transform:translate(-50%,-50%)" data-id="${t.id}" data-click="planOpen('${t.id}')"><strong>${esc(t.name)}</strong><span>${t.seats} seats · ${busy(t) ? money(amount(t)) : statuses[t.status]}</span></div>`,
                )
                .join("")}</div></div>`,
          )
          .join("");
      if (editPlan) bindDrag();
      return;
    }
    let secs =
      section === "all"
        ? db.sections
        : db.sections.filter((s) => s.id === section);
    $("content").innerHTML = secs
      .map((s) => {
        let list = ts.filter((t) => t.section === s.id);
        if (!list.length) return "";
        return `<section class="section"><div class="sectionhead"><h2>${esc(s.name)}</h2><span>${list.length} tables · ${list.filter(busy).length} in use</span></div><div class="tiles">${list.map(tile).join("")}</div></section>`;
      })
      .join("");
  }

  function tile(t) {
    let o = t.order;
    return `<article class="tile ${t.status}" tabindex="0" role="button" aria-label="Table ${esc(t.name)}, ${statuses[t.status]}" data-click="openTable('${t.id}')" ><div class="tiletop"><div class="tableicon">${ic("table")}</div>${tag(t)}</div><div class="tiletitle"><strong>Table ${esc(t.name)}</strong><span class="seats">${ic("users")}${o ? o.guests + "/" : ""}${t.seats}</span></div>${o ? `<div class="tilemeta">${esc(o.server)} · ${minutes(t)} min</div>` : t.reservation ? `<div class="tilemeta">${esc(t.reservation.name)} · ${esc(t.reservation.time.replace("T", " "))}</div>` : ""}<div class="tilebottom">${o ? `<span>${qty(t)} items${o.items.some((i) => !i.sent && !i.noKitchen) ? " · KOT pending" : ""}</span><strong>${money(amount(t))}</strong>` : t.status === "available" ? "<span>Ready to seat</span><span>›</span>" : `<span>${t.status === "reserved" ? "Reserved for " + t.reservation?.guests + " guests" : t.status === "cleaning" ? "Awaiting reset" : "Out of service"}</span>`}</div></article>`;
  }

  function openTable(id) {
    let t = table(id);
    if (!t) return;
    if ($("drawerOverlay").hidden) drawerFocus = root.activeElement;
    selected = id;
    let o = t.order;
    const pendingKot = tableOrder(getState(), id)?.lines.some(
      (line) => !line.service && !line.noKitchen && line.qty > line.sent,
    );
    $("drawerHead").innerHTML =
      `<div><div class="crumb">${esc(sec(t.section))}</div><h2>Table ${esc(t.name)}</h2></div><button class="close" data-click="closeDrawer()" aria-label="Close">${ic("x")}</button>`;
    let b = `<div class="detailtop">${tag(t)}<button data-click="tableForm('${id}')">${ic("edit")}Edit table</button></div><div class="facts"><div><span>Seating capacity</span><strong>${t.seats} seats</strong></div><div><span>Table shape</span><strong>${t.shape === "round" ? "Round" : "Rectangular"}</strong></div>${o ? `<div><span>Guests</span><strong>${o.guests}</strong></div><div><span>Server</span><strong>${esc(o.server)}</strong></div><div><span>Order</span><strong>${esc(o.id)}</strong></div><div><span>Time occupied</span><strong>${minutes(t)} min</strong></div>` : ""}</div>`;
    let f = "";
    if (o) {
      b += `<h3>Current order <span class="muted" style="font-weight:400;font-size:12px">· ${qty(t)} items</span></h3>${o.items.length ? o.items.map((i) => `<div class="orderline"><div>${esc(i.name)}<small>${i.qty} × ${money(i.price)} · ${i.noKitchen ? "Kitchen not required" : i.sent ? "KOT sent" : "Not sent"}</small></div><strong>${money(i.qty * i.price)}</strong></div>`).join("") : '<p class="notice">No items added yet.</p>'}<div class="total"><span>Order total</span><span>${money(amount(t))}</span></div><div class="actions">${action(o.billingEntry === "direct" ? "Direct bill" : "Open billing", `openBilling('${id}')`, "billing")}${t.status !== "bill" && (o.billingEntry !== "direct" || !o.items.length) ? action("Take order", `addItems('${id}')`, "plus") : ""}${action("Send KOT", `sendKot('${id}')`, "kitchen", "", pendingKot && t.status !== "bill" ? "" : "disabled")}${action("Transfer order", `transferForm('${id}',false)`, "arrow")}${action("Merge orders", `transferForm('${id}',true)`, "merge")}${action("Split bill", `splitForm('${id}')`, "receipt")}${action("Edit guests / server", `seatForm('${id}',true)`, "users")}${action(t.status === "bill" ? "Resume service" : "Request bill", `requestBill('${id}')`, "receipt")}${!o.items.length ? action("Cancel empty order", `cancelOrder('${id}')`, "x", "danger") : ""}</div><div class="notice">Orders, kitchen tickets and payments use this register. Sent items are retained when orders are transferred or merged.</div>`;
      f =
        action("Close", "closeDrawer()", "x") +
        `<button class="primary" data-click="payment('${id}')">${ic("billing")} Settle bill</button>`;
    } else if (t.status === "available") {
      b +=
        '<h3>Table actions</h3><div class="actions">' +
        action("Reserve table", `reserveForm('${id}')`, "calendar") +
        action(
          "Mark for cleaning",
          `setStatus('${id}','cleaning')`,
          "refresh",
        ) +
        action("Disable table", `setStatus('${id}','disabled')`, "lock") +
        action("Delete table", `deleteTable('${id}')`, "trash", "danger") +
        "</div>";
      f = `<button class="primary" data-click="seatForm('${id}')">${ic("plus")} Start dine-in order</button>`;
    } else if (t.status === "reserved") {
      let r = t.reservation;
      b += `<h3>Reservation</h3><div class="facts"><div><span>Guest name</span><strong>${esc(r.name)}</strong></div><div><span>Party size</span><strong>${r.guests}</strong></div><div><span>Date / time</span><strong>${esc(r.time.replace("T", " "))}</strong></div><div><span>Contact</span><strong>${esc(r.contact || "—")}</strong></div></div><div class="actions">${action("Edit reservation", `reserveForm('${id}')`, "edit")}${action("Cancel reservation", `cancelReserve('${id}')`, "x", "danger")}</div>`;
      f = `<button class="primary" data-click="seatForm('${id}')">${ic("users")} Seat guests</button>`;
    } else {
      b += `<p class="notice">${t.status === "cleaning" ? "Mark the table ready once cleaning is complete." : "This table is hidden from active seating operations until enabled."}</p>`;
      if (t.status === "disabled")
        b += `<button class="danger" data-click="deleteTable('${id}')">${ic("trash")}Delete table</button>`;
      f = `<button class="primary" data-click="setStatus('${id}','available')">${ic("check")}${t.status === "disabled" ? "Enable table" : "Mark available"}</button>`;
    }
    $("drawerBody").innerHTML = b;
    $("drawerFoot").innerHTML = f;
    const opening = $("drawerOverlay").hidden;
    $("drawerOverlay").hidden = false;
    updateInert();
    if (opening) root.querySelector("#drawerHead .close").focus();
  }

  function tableForm(id) {
    let t = table(id),
      s = t?.section || (section === "all" ? db.sections[0]?.id : section);
    if (!db.sections.length) {
      manageSections();
      return;
    }
    modal(
      t ? "Edit table" : "New table",
      "Configure the table and its seating capacity.",
      `<div class="formgrid"><div class="field"><label for="tname">Table name *</label><input id="tname" maxlength="25" placeholder="e.g. T13" value="${esc(t?.name || "")}"></div><div class="field"><label for="tsection">Section *</label><select id="tsection" ${t && busy(t) ? "disabled" : ""}>${db.sections.map((x) => `<option value="${x.id}" ${x.id === s ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></div><div class="field"><label for="tseats">Seating capacity *</label><input id="tseats" type="number" min="1" max="40" value="${t?.seats || 4}"></div><div class="field"><label for="tshape">Shape</label><select id="tshape"><option value="rectangle">Rectangular</option><option value="round" ${t?.shape === "round" ? "selected" : ""}>Round</option></select></div></div><p class="help">New tables are available by default. Position them in Floor plan → Edit layout.</p><div id="error" class="error"></div>`,
      cancel +
        `<button class="primary" data-click="saveTable('${id || ""}')">${t ? "Save changes" : "Create table"}</button>`,
    );
  }
  function manageSections() {
    modal(
      "Manage sections",
      "Organize tables by dining area or floor.",
      `<div id="sectionsList">${db.sections.map((s) => `<div class="sectionrow"><div><strong>${esc(s.name)}</strong><div class="help">${db.tables.filter((t) => t.section === s.id).length} tables</div></div><div class="tools"><button aria-label="Rename section ${esc(s.name)}" title="Rename section" data-click="sectionForm('${s.id}')">${ic("edit")}</button><button aria-label="Delete section ${esc(s.name)}" title="Delete section" class="danger" data-click="deleteSection('${s.id}')">${ic("trash")}</button></div></div>`).join("")}</div><div style="margin-top:18px"><button data-click="sectionForm()">${ic("plus")} Add section</button></div><div class="notice">Sections with tables cannot be deleted. Move or remove their tables first.</div>`,
      `<button data-click="closeModal()">Done</button>`,
    );
  }
  function sectionForm(id) {
    let s = db.sections.find((x) => x.id === id);
    modal(
      s ? "Rename section" : "New section",
      "Examples: Main dining, Patio, Upstairs.",
      `<div class="field"><label for="sname">Section name *</label><input id="sname" maxlength="35" value="${esc(s?.name || "")}" placeholder="Enter section name"></div><div class="error" id="error"></div>`,
      `<button data-click="manageSections()">Back</button><button class="primary" data-click="saveSection('${id || ""}')">Save section</button>`,
    );
  }
  function seatForm(id, edit = false) {
    let t = table(id);
    modal(
      edit ? "Edit service details" : "Start dine-in order",
      `Table ${t.name} · ${t.seats} seats`,
      `<div class="formgrid"><div class="field"><label for="guests">Guests *</label><input type="number" id="guests" min="1" max="${t.seats}" value="${t.order?.guests || t.reservation?.guests || 1}"></div><div class="field"><label for="server">Assigned server</label><select id="server">${["Arun", "Meena", "Kavya", "Counter staff"].map((s) => `<option ${t.order?.server === s ? "selected" : ""}>${s}</option>`).join("")}</select></div></div><div class="error" id="error"></div>`,
      cancel +
        (edit
          ? `<button class="primary" data-click="startOrder('${id}',true)">Save changes</button>`
          : `<button data-click="startOrder('${id}',false,'direct')">${ic("billing")}Direct bill</button><button class="primary" data-click="startOrder('${id}',false,'order')">Take order</button>`),
    );
  }
  function reserveForm(id) {
    let t = table(id),
      r = t.reservation;
    modal(
      r ? "Edit reservation" : "Reserve table",
      `Table ${t.name} · ${t.seats} seats`,
      `<div class="formgrid"><div class="field full"><label for="rname">Guest name *</label><input id="rname" maxlength="60" value="${esc(r?.name || "")}"></div><div class="field"><label for="rguests">Party size *</label><input id="rguests" type="number" min="1" max="${t.seats}" value="${r?.guests || 1}"></div><div class="field"><label for="rcontact">Contact (optional)</label><input id="rcontact" type="tel" maxlength="25" value="${esc(r?.contact || "")}"></div><div class="field full"><label for="rtime">Reservation date & time *</label><input id="rtime" type="datetime-local" value="${esc(r?.time || "")}"></div></div><p class="help">This simple reservation holds the table until guests are seated or the reservation is cancelled.</p><div class="error" id="error"></div>`,
      cancel +
        `<button class="primary" data-click="saveReserve('${id}')">Save reservation</button>`,
    );
  }
  function cancelReserve(id) {
    let t = table(id);
    modal(
      "Cancel reservation?",
      "Table " + t.name,
      "<p>The table will become available for seating.</p>",
      cancel +
        `<button class="danger" data-click="confirmCancelReserve('${id}')">Cancel reservation</button>`,
    );
  }

  function addItems(id) {
    const order = tableOrder(getState(), id);
    if (!order) throw new Error("Start the table order first.");
    if (order.billRequested || order.gateway)
      throw new Error(
        "Reopen the bill or resolve payment before taking more items.",
      );
    if (order.billingEntry === "direct" && order.lines.length)
      throw new Error("Continue this direct-billing order in Billing.");
    takeDraft = { table: id, orderId: order.id, quantities: new Map() };
    modal(
      "Add order items",
      `Table ${table(id).name} · ${order.guests ?? 1} guests · ${order.server || "Counter staff"}`,
      `<div class="take-search"><input id="menusearch" aria-label="Search menu" placeholder="Search food and drinks" data-input="filterMenu(this.value)"><div class="take-col"><span>Item / Rate</span><span>Qty to add</span></div></div><div id="menulist" class="take-list">${
        menu
          .map(([name, price, productId], index) => {
            const product = getState().menu.find((row) => row.id === productId),
              maximum = Math.min(
                99,
                billingAvailability(getState(), product, order) ?? 99,
              );
            const ordered = order.lines
              .filter((row) => (row.productId ?? row.id) === productId)
              .reduce((sum, row) => sum + row.qty, 0);
            return `<div class="menuitem take-row" data-name="${esc((name + " " + productId + " " + (product.barcode || "")).toLowerCase())}"><div class="take-item"><strong>${esc(name)}</strong><small>${money(price)}${ordered ? " · " + ordered + " ordered" : ""}</small></div><div class="take-qty"><button type="button" data-take-minus="${index}" data-click="adjustTake(${index},-1)" aria-label="Decrease ${esc(name)}" disabled>−</button><input aria-label="Quantity for ${esc(name)}" type="number" min="0" max="${maximum}" step="1" inputmode="numeric" value="0" id="m${index}" data-input="takeQuantity(${index},this.value)"><button type="button" data-take-plus="${index}" data-click="adjustTake(${index},1)" aria-label="Increase ${esc(name)}" ${maximum ? "" : "disabled"}>+</button></div></div>`;
          })
          .join("") || '<div class="empty">No matching items.</div>'
      }<div id="takeEmpty" class="empty" hidden>No matching items.</div></div>`,
      `<div class="take-footer"><label for="takeNote">Kitchen note</label><input id="takeNote" maxlength="180" placeholder="Optional" value="${esc(order.note)}" data-input="updateTake()"><div class="take-summary"><small id="takeCount" aria-live="polite"></small><strong id="takeTotal" aria-live="polite"></strong></div><div id="error" class="error" role="alert"></div><div class="take-actions"><button id="takeEstimate" data-click="estimateTake()">${ic("print")}Estimated bill</button><button id="takeSave" data-click="commitTake(false,false)">Save order</button><button id="takeSend" data-click="commitTake(true,false)">Send KOT</button><button id="takePrint" class="primary" data-click="commitTake(true,true)">${ic("print")}Send &amp; print KOT</button></div></div>`,
    );
    root.querySelector(".modal").classList.add("take-order");
    updateTake();
  }
  function filterMenu(q) {
    root
      .querySelectorAll(".menuitem")
      .forEach(
        (x) =>
          (x.style.display = x.dataset.name.includes(q.toLowerCase())
            ? "flex"
            : "none"),
      );
    if ($("takeEmpty"))
      $("takeEmpty").hidden = [...root.querySelectorAll(".menuitem")].some(
        (row) => row.style.display !== "none",
      );
  }
  function transferForm(id, merge) {
    let t = table(id),
      targets = db.tables.filter(
        (x) =>
          x.id !== id &&
          (merge
            ? busy(x) && x.seats >= x.order.guests + t.order.guests
            : x.status === "available" && x.seats >= t.order.guests),
      );
    modal(
      merge ? "Merge orders" : "Transfer order",
      `From table ${t.name}`,
      targets.length
        ? `<div class="field"><label for="target">Destination table</label><select id="target">${targets.map((x) => `<option value="${x.id}">${esc(x.name)} · ${esc(sec(x.section))} · ${x.seats} seats${merge ? " · " + money(amount(x)) : ""}</option>`).join("")}</select></div><div class="notice">${merge ? "Items and guests will be combined on the destination order. The source table will be released for cleaning." : "The complete order, guests and KOT history move to the destination table. The source table will require cleaning."}</div>`
        : '<p class="notice">No eligible destination tables. Check availability and seating capacity.</p>',
      cancel +
        (targets.length
          ? `<button class="primary" data-click="doTransfer('${id}',${merge})">${merge ? "Merge orders" : "Transfer order"}</button>`
          : ""),
    );
  }
  function splitForm(id) {
    let t = table(id);
    if (!t.order.items.length) return toast("Add items first.");
    modal(
      "Split bill",
      "Equal-share calculation · " + t.name,
      `<div class="field"><label for="splitn">Number of shares</label><input type="number" min="2" max="40" id="splitn" value="${Math.max(2, t.order.guests)}" data-input="splitPreview('${id}')"></div><div id="splitpreview"></div><p class="help">This is a split preview. Payments are recorded against the full order in Settle bill.</p>`,
      `<button data-click="closeModal()">Done</button>`,
    );
    splitPreview(id);
  }
  function splitPreview(id) {
    let n = Number($("splitn").value);
    if (!Number.isInteger(n) || n < 2 || n > 40) {
      $("splitpreview").innerHTML = '<p class="error">Enter 2–40 shares.</p>';
      return;
    }
    let total = Math.round(amount(table(id)) * 100),
      base = Math.floor(total / n),
      rem = total % n;
    $("splitpreview").innerHTML =
      `<div class="total"><span>Total</span><span>${money(total / 100)}</span></div><div class="notice">${n - rem} share(s) × ${money(base / 100)}${rem ? "<br>" + rem + " share(s) × " + money((base + 1) / 100) : ""}</div>`;
  }
  function payment(id) {
    openBilling(id);
  }

  const commands = {
    resetView,
    setSection,
    setView,
    setFilter,
    render,
    renderContent,
    openTable,
    tableForm,
    manageSections,
    sectionForm,
    seatForm,
    reserveForm,
    cancelReserve,
    addItems,
    filterMenu,
    transferForm,
    splitForm,
    splitPreview,
    payment,
    closeDrawer,
    closeModal,
    togglePlan,
    planOpen,
    openBilling,
    saveTable,
    saveSection,
    deleteSection,
    setStatus,
    deleteTable,
    confirmDeleteTable,
    startOrder,
    saveReserve,
    confirmCancelReserve,
    takeQuantity,
    adjustTake,
    updateTake,
    estimateTake,
    commitTake,
    sendKot,
    requestBill,
    cancelOrder,
    doTransfer,
  };
  function invoke(expression, event) {
    const match = /^(\w+)\((.*)\)$/.exec(expression);
    if (!match || !Object.hasOwn(commands, match[1]))
      throw new Error("Unknown Tables control.");
    const args = match[2].trim()
      ? (match[2].match(/'[^']*'|this\.value|true|false|-?\d+(?:\.\d+)?/g) ??
        [])
      : [];
    return commands[match[1]](
      ...args.map((arg) =>
        arg === "this.value"
          ? event.target.value
          : arg.startsWith("'")
            ? arg.slice(1, -1)
            : arg === "true"
              ? true
              : arg === "false"
                ? false
                : Number(arg),
      ),
    );
  }
  for (const [eventName, attribute] of [
    ["click", "data-click"],
    ["input", "data-input"],
    ["change", "data-change"],
  ])
    root.addEventListener(eventName, (event) => {
      const target = event.target.closest("[" + attribute + "]");
      if (target) {
        event.stopPropagation();
        try {
          const command = target.getAttribute(attribute);
          invoke(command, event);
          Object.assign(preferences, { section, view });
          if (!target.isConnected) {
            const surface = !$("modalOverlay").hidden
              ? $("modalOverlay")
              : !$("drawerOverlay").hidden
                ? $("drawerOverlay")
                : root;
            const replacement = [
              ...surface.querySelectorAll("[data-click]"),
            ].find((el) => el.getAttribute("data-click") === command);
            (replacement || surface.querySelector(".close,button"))?.focus({
              preventScroll: true,
            });
          }
        } catch (error) {
          err(error.message);
        }
      } else if (
        eventName === "click" &&
        event.target.classList.contains("overlay")
      ) {
        if (event.target.id === "modalOverlay") closeModal();
        else closeDrawer();
      }
    });
  root.addEventListener("keydown", (event) => {
    if (takeDraft && !$("modalOverlay").hidden) {
      if (
        event.key === "Escape" &&
        event.target.id === "menusearch" &&
        event.target.value
      ) {
        event.preventDefault();
        event.stopPropagation();
        event.target.value = "";
        filterMenu("");
        return;
      }
      if (
        (event.key === "Enter" || event.key === "ArrowDown") &&
        event.target.id === "menusearch"
      ) {
        event.preventDefault();
        const first = [...root.querySelectorAll(".take-row")].find(
          (row) => row.style.display !== "none",
        );
        const input = first?.querySelector("input");
        if (input) {
          if (event.key === "Enter")
            first.querySelector("[data-take-plus]")?.click();
          input.focus();
          input.select();
        }
        return;
      }
      if (event.key === "Enter" && event.target.matches("input")) {
        event.preventDefault();
        return;
      }
      if (event.key === "/" && !event.target.matches("input,textarea,select")) {
        event.preventDefault();
        $("menusearch").focus();
        return;
      }
    }
    if (event.key === "Escape") {
      event.preventDefault();
      if (!$("modalOverlay").hidden) closeModal();
      else if (!$("drawerOverlay").hidden) closeDrawer();
      return;
    }
    const overlay = !$("modalOverlay").hidden
      ? $("modalOverlay")
      : !$("drawerOverlay").hidden
        ? $("drawerOverlay")
        : null;
    if (event.key === "Tab" && overlay) {
      const nodes = [
        ...overlay.querySelectorAll(
          'button,input,select,textarea,[tabindex="0"]',
        ),
      ].filter((el) => !el.disabled && el.getClientRects().length);
      const first = nodes[0],
        last = nodes.at(-1);
      if (event.shiftKey && root.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && root.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    if (
      editPlan &&
      event.target.matches(".planitem") &&
      ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
    ) {
      event.preventDefault();
      const id = event.target.dataset.id,
        row = table(id),
        step = event.shiftKey ? 10 : 2;
      try {
        saveChange((state) =>
          moveDiningTable(
            state,
            id,
            row.x +
              (event.key === "ArrowRight"
                ? step
                : event.key === "ArrowLeft"
                  ? -step
                  : 0),
            row.y +
              (event.key === "ArrowDown"
                ? step
                : event.key === "ArrowUp"
                  ? -step
                  : 0),
          ),
        );
        root.querySelector(`[data-id="${id}"]`)?.focus();
      } catch (error) {
        err(error.message);
      }
      return;
    }
    if (
      ["Enter", " "].includes(event.key) &&
      event.target.matches('[role="button"][data-click]')
    ) {
      event.preventDefault();
      event.target.click();
    } else if (
      event.key === "Enter" &&
      event.target.matches("input") &&
      overlay?.id === "modalOverlay"
    ) {
      event.preventDefault();
      $("modalFoot").querySelector(".primary")?.click();
    }
  });
  project();
  $("sectionsBtn").innerHTML = ic("settings") + "Manage sections";
  $("addBtn").innerHTML = ic("plus") + "New table";
  $("searchwrap").insertAdjacentHTML("afterbegin", ic("search"));
  $("modalClose").innerHTML = ic("x");
  render();
  const timer = setInterval(() => {
    if (!host.isConnected) return;
    if (
      $("modalOverlay").hidden &&
      !root.activeElement?.matches("input,select,textarea") &&
      !editPlan
    ) {
      project();
      renderContent();
    }
  }, 60000);
  return () => {
    clearInterval(timer);
    clearTimeout(toastTimer);
  };
}
