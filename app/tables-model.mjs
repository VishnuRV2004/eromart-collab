import {
  tables,
  openOrder,
  addLine,
  makeTicket,
  changeTable,
  amount,
  settle,
  checkOrderStock,
} from "./pos.mjs";

export const tableStatuses = {
  available: "Available",
  occupied: "Occupied",
  bill: "Bill requested",
  reserved: "Reserved",
  cleaning: "Cleaning",
  disabled: "Disabled",
};
export function diningRoom(state) {
  return (
    state.dining ?? {
      sections: [
        { id: "main", name: "Main dining" },
        { id: "patio", name: "Patio" },
      ],
      tables: tables.map((id, i) => ({
        id,
        name: id,
        section: i < 8 ? "main" : "patio",
        seats: [4, 4, 2, 4, 4, 6, 2, 4, 4, 2, 4, 6][i],
        shape: [2, 6, 9].includes(i) ? "round" : "rectangle",
        status: "available",
        x: 9 + (i % 4) * 24,
        y: 15 + Math.floor((i < 8 ? i : i - 8) / 4) * 44,
      })),
    }
  );
}
export function ensureDining(state) {
  return (state.dining ??= structuredClone(diningRoom(state)));
}
export function tableOrder(state, id) {
  return state.orders.find((order) => order.table === id);
}
function findTable(state, id) {
  const table = ensureDining(state).tables.find((table) => table.id === id);
  if (!table) throw new Error("This table no longer exists.");
  return table;
}
function editableOrder(state, id) {
  const order = tableOrder(state, id);
  if (!order) throw new Error("This table has no open order.");
  if (order.gateway)
    throw new Error("Resolve the online payment before changing this order.");
  return order;
}
export function tableStatus(state, table) {
  const order = tableOrder(state, table.id);
  return order
    ? order.billRequested
      ? "bill"
      : "occupied"
    : table.reservation
      ? "reserved"
      : table.status;
}
export function saveDiningTable(state, id, { name, section, seats, shape }) {
  const room = ensureDining(state),
    table = id ? findTable(state, id) : null;
  name = String(name).trim();
  if (
    !name ||
    name.length > 25 ||
    !room.sections.some((row) => row.id === section) ||
    !Number.isInteger(seats) ||
    seats < 1 ||
    seats > 40 ||
    !["round", "rectangle"].includes(shape)
  )
    throw new Error("Enter a table name, section and 1–40 seats.");
  if (
    room.tables.some(
      (row) => row.id !== id && row.name.toLowerCase() === name.toLowerCase(),
    )
  )
    throw new Error("Table name already exists.");
  if (
    Math.max(
      tableOrder(state, id)?.guests ?? 0,
      table?.reservation?.guests ?? 0,
    ) > seats
  )
    throw new Error("Capacity cannot be smaller than the current party.");
  if (tableOrder(state, id) && table.section !== section)
    throw new Error("An occupied table cannot change section.");
  if (table) Object.assign(table, { name, section, seats, shape });
  else {
    const count = room.tables.filter((row) => row.section === section).length;
    room.nextTable ??=
      Math.max(
        12,
        ...room.tables.map((row) => Number(/^T(\d+)$/.exec(row.id)?.[1]) || 0),
      ) + 1;
    const tableId = "T" + String(room.nextTable++).padStart(2, "0");
    room.tables.push({
      id: tableId,
      name,
      section,
      seats,
      shape,
      status: "available",
      x: 12 + (count % 4) * 24,
      y: Math.min(87, 15 + Math.floor(count / 4) * 26),
    });
  }
}
export function saveDiningSection(state, id, name) {
  const room = ensureDining(state);
  name = String(name).trim();
  if (
    !name ||
    name.length > 35 ||
    room.sections.some(
      (row) => row.id !== id && row.name.toLowerCase() === name.toLowerCase(),
    )
  )
    throw new Error("Enter a unique section name.");
  const section = room.sections.find((row) => row.id === id);
  if (id && !section) throw new Error("This section no longer exists.");
  if (section) section.name = name;
  else room.sections.push({ id: crypto.randomUUID(), name });
}
export function deleteDiningSection(state, id) {
  const room = ensureDining(state);
  if (room.tables.some((row) => row.section === id))
    throw new Error("Move or remove all tables in this section first.");
  room.sections = room.sections.filter((row) => row.id !== id);
}
export function deleteDiningTable(state, id) {
  const table = findTable(state, id);
  if (tableOrder(state, id) || table.reservation)
    throw new Error("Active tables cannot be deleted.");
  state.dining.tables = state.dining.tables.filter((row) => row.id !== id);
}
export function setDiningStatus(state, id, status) {
  const table = findTable(state, id);
  if (tableOrder(state, id) || table.reservation)
    throw new Error("Resolve the current order or reservation first.");
  if (!["available", "cleaning", "disabled"].includes(status))
    throw new Error("Choose a valid table status.");
  table.status = status;
}
export function reserveDiningTable(state, id, { name, guests, time, contact }) {
  const table = findTable(state, id);
  if (!["available", "reserved"].includes(tableStatus(state, table)))
    throw new Error("This table is not available for reservation.");
  if (
    !String(name).trim() ||
    !Number.isInteger(guests) ||
    guests < 1 ||
    guests > table.seats ||
    !Number.isFinite(Date.parse(time)) ||
    Date.parse(time) <= Date.now()
  )
    throw new Error(
      "Enter a guest name, valid party size and future date/time.",
    );
  table.reservation = {
    name: String(name).trim().slice(0, 60),
    guests,
    time,
    contact: String(contact ?? "")
      .trim()
      .slice(0, 25),
  };
  table.status = "reserved";
}
export function cancelDiningReservation(state, id) {
  const table = findTable(state, id);
  delete table.reservation;
  table.status = "available";
}
export function seatDiningTable(state, id, guests, server, edit = false) {
  const table = findTable(state, id);
  if (!Number.isInteger(guests) || guests < 1 || guests > table.seats)
    throw new Error("Guests must be within table capacity.");
  if (!["Arun", "Meena", "Kavya", "Counter staff"].includes(server))
    throw new Error("Choose an assigned server.");
  if (!edit && !["available", "reserved"].includes(tableStatus(state, table)))
    throw new Error("Table is not available.");
  if (!edit) delete table.reservation;
  const order = edit
    ? editableOrder(state, id)
    : openOrder(state, "Dine-in", id);
  Object.assign(order, { guests, server });
  table.status = "available";
  return order;
}
export function addDiningItems(state, id, items) {
  const order = editableOrder(state, id);
  if (
    !items.length ||
    items.some(
      (row) => !Number.isInteger(row.qty) || row.qty < 1 || row.qty > 99,
    )
  )
    throw new Error("Enter at least one valid quantity (1–99).");
  for (const row of items) {
    const product = state.menu.find((item) => item.id === row.id);
    if (!product) throw new Error("This menu item is no longer available.");
    for (let n = 0; n < row.qty; n++) addLine(order, product);
    if (order.billingTaxOverride !== undefined)
      order.lines.find((line) => line.id === product.id).taxBasisPoints =
        order.billingTaxOverride;
  }
  order.billingEntry ??= "order";
  delete order.billRequested;
}
export function setDiningBillingEntry(state, id, entry) {
  const order = editableOrder(state, id);
  if (!["direct", "order"].includes(entry))
    throw new Error("Choose a dine-in billing mode.");
  if (order.billRequested)
    throw new Error("Reopen the issued bill before changing its mode.");
  if (order.billingEntry && order.billingEntry !== entry && order.lines.length)
    throw new Error(
      "Continue the current billing mode, or clear the order before switching.",
    );
  order.billingEntry = entry;
  return order;
}
function applyDiningTake(state, id, items, note, expectedOrderId) {
  const order = editableOrder(state, id);
  if (expectedOrderId && order.id !== expectedOrderId)
    throw new Error("The table order changed. Close and reopen Take order.");
  if (order.billRequested)
    throw new Error("Reopen the issued bill before adding items.");
  if (order.external)
    throw new Error("Amend customer orders in Customer orders.");
  if (order.billingEntry === "direct" && order.lines.length)
    throw new Error("This is a direct-billing order. Continue in Billing.");
  if (
    !Array.isArray(items) ||
    new Set(items.map((row) => row.id)).size !== items.length ||
    items.some(
      (row) => !Number.isInteger(row.qty) || row.qty < 0 || row.qty > 99,
    )
  )
    throw new Error("Enter whole quantities from 0 to 99.");
  note = String(note ?? "").trim();
  if (note.length > 180)
    throw new Error("Keep the kitchen note within 180 characters.");
  const additions = items.filter((row) => row.qty > 0);
  if (additions.length) addDiningItems(state, id, additions);
  order.billingEntry = "order";
  order.note = note;
  checkOrderStock(state, order);
  return order;
}
export function previewDiningTake(
  state,
  id,
  items,
  note = "",
  expectedOrderId,
) {
  const copy = structuredClone(state);
  const order = applyDiningTake(copy, id, items, note, expectedOrderId);
  return {
    order,
    totals: amount(order, copy.taxBasisPoints),
    count: order.lines.reduce((total, line) => total + line.qty, 0),
    pending: order.lines.some(
      (line) => !line.service && !line.noKitchen && line.qty > line.sent,
    ),
  };
}
export function saveDiningTake(
  state,
  id,
  items,
  note = "",
  send = false,
  expectedOrderId,
) {
  // Validate the complete draft before touching the live order or creating a KOT.
  const preview = previewDiningTake(state, id, items, note, expectedOrderId);
  if (!preview.count) throw new Error("Add items first.");
  if (send && !preview.pending)
    throw new Error("No new items to send to the kitchen.");
  const order = applyDiningTake(state, id, items, note, expectedOrderId);
  return { order, ticket: send ? makeTicket(state, order) : undefined };
}
export function sendDiningKot(state, id) {
  const order = editableOrder(state, id);
  if (order.billRequested)
    throw new Error("Reopen the issued bill before sending items.");
  if (!order.external) checkOrderStock(state, order);
  return makeTicket(state, order);
}
export function requestDiningBill(state, id) {
  const order = editableOrder(state, id);
  if (order.billRequested) {
    delete order.billRequested;
    delete order.billIssuedAt;
    return;
  }
  if (!order.lines.length)
    throw new Error("Add items before requesting a bill.");
  if (
    order.billingEntry !== "direct" &&
    order.lines.some((line) => !line.noKitchen && line.qty > line.sent)
  )
    throw new Error("Send pending KOT items first.");
  order.billRequested = true;
  order.billIssuedAt = new Date().toISOString();
}
export function cancelEmptyDiningOrder(state, id) {
  const order = editableOrder(state, id);
  if (order.lines.length)
    throw new Error("Only an empty order can be cancelled here.");
  state.orders = state.orders.filter((row) => row.id !== order.id);
}
export function transferDiningOrder(state, id, targetId, merge = false) {
  const source = findTable(state, id),
    target = findTable(state, targetId),
    order = editableOrder(state, id),
    destination = tableOrder(state, targetId);
  if (
    id === targetId ||
    target.reservation ||
    target.status === "disabled" ||
    target.status === "cleaning"
  )
    throw new Error("Choose an eligible destination table.");
  if (merge) {
    if (!destination) throw new Error("Choose an occupied destination table.");
    editableOrder(state, targetId);
    if ((destination.guests ?? 1) + (order.guests ?? 1) > target.seats)
      throw new Error("The combined party exceeds the destination capacity.");
    if (
      order.location !== destination.location ||
      order.customerId !== destination.customerId ||
      order.taxBasisPoints !== destination.taxBasisPoints
    )
      throw new Error(
        "Only orders with the same kitchen, customer and tax rate can be merged.",
      );
    // Consolidate by product so preparation and refunds retain one quantity ledger.
    for (const line of order.lines) {
      const existing = destination.lines.find((row) => row.id === line.id);
      if (
        existing &&
        (existing.price !== line.price ||
          existing.modifier !== line.modifier ||
          existing.taxBasisPoints !== line.taxBasisPoints)
      )
        throw new Error(
          "Items with different prices, tax rates or instructions must be billed separately.",
        );
    }
    for (const line of order.lines) {
      const existing = destination.lines.find((row) => row.id === line.id);
      if (!existing) destination.lines.push(line);
      else {
        existing.qty += line.qty;
        existing.sent += line.sent;
        existing.prepared = [
          ...(existing.prepared ?? []),
          ...(line.prepared ?? []),
        ];
      }
    }
    destination.guests = (destination.guests ?? 1) + (order.guests ?? 1);
    destination.discount = (destination.discount ?? 0) + (order.discount ?? 0);
    destination.note = [destination.note, order.note]
      .filter(Boolean)
      .join(" · ");
    if (order.billingEntry === "order" || destination.billingEntry === "order")
      destination.billingEntry = "order";
    destination.createdAt = new Date(
      Math.min(Date.parse(destination.createdAt), Date.parse(order.createdAt)),
    ).toISOString();
    delete destination.billRequested;
    for (const ticket of state.tickets.filter(
      (row) => row.orderId === order.id,
    )) {
      ticket.orderId = destination.id;
      ticket.table = targetId;
    }
    state.orders = state.orders.filter((row) => row.id !== order.id);
  } else {
    if (
      destination ||
      target.status !== "available" ||
      target.seats < (order.guests ?? 1)
    )
      throw new Error("Destination is no longer eligible.");
    changeTable(state, order, targetId);
  }
  source.status = "cleaning";
}
export function settleDiningBill(state, id, method) {
  const order = editableOrder(state, id);
  if (
    order.billingEntry !== "direct" &&
    order.lines.some((line) => !line.noKitchen && line.qty > line.sent)
  )
    throw new Error("Send pending KOT items before settlement.");
  const receipt = settle(
    state,
    order,
    method,
    amount(order, state.taxBasisPoints).total,
  );
  receipt.billingEntry = order.billingEntry ?? "order";
  return receipt;
}
export function moveDiningTable(state, id, x, y) {
  if (![x, y].every(Number.isFinite))
    throw new Error("Choose a valid floor position.");
  Object.assign(findTable(state, id), {
    x: Math.max(0, Math.min(100, x)),
    y: Math.max(0, Math.min(100, y)),
  });
}
