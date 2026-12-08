export const modes = ['Quick bill', 'Dine-in', 'Pickup', 'Delivery'];
export const tenders = ['Cash', 'UPI', 'Card'];
export const tables = Array.from({length: 12}, (_, index) => 'T' + String(index + 1).padStart(2, '0'));

export function initialState(menu) {
  return { menu, orders: [], tickets: [], receipts: [], nextNumber: 1, nextTicket: 1, taxBasisPoints: 0 };
}

export function createOrder(mode, table = null) {
  if (!modes.includes(mode)) throw new Error('Choose an order type.');
  if (mode === 'Dine-in' && !tables.includes(table)) throw new Error('Choose a table.');
  return { id: crypto.randomUUID(), mode, table: mode === 'Dine-in' ? table : null, lines: [], note: '', createdAt: new Date().toISOString() };
}

export function amount(order, taxBasisPoints) {
  const subtotal = order.lines.reduce((total, line) => total + line.price * line.qty, 0);
  const tax = Math.round(subtotal * taxBasisPoints / 10000);
  return { subtotal, tax, total: subtotal + tax };
}

export function addLine(order, product) {
  if (!product.active) throw new Error('This menu item is paused.');
  const line = order.lines.find(item => item.id === product.id);
  if (line) { line.qty++; return; }
  order.lines.push({ id: product.id, name: product.name, price: product.price, qty: 1, sent: 0 });
}

export function makeTicket(state, order) {
  const lines = order.lines.filter(line => line.qty > line.sent).map(line => ({
    name: line.name, qty: line.qty - line.sent
  }));
  if (!lines.length) throw new Error('Add an item before sending another kitchen ticket.');
  const ticket = { id: 'K' + String(state.nextTicket++).padStart(4, '0'), orderId: order.id,
    mode: order.mode, table: order.table, lines, note: order.note, status: 'New', createdAt: new Date().toISOString() };
  order.lines.forEach(line => { line.sent = line.qty; });
  state.tickets.unshift(ticket);
  return ticket;
}

export function settle(state, order, method, received) {
  if (!order.lines.length) throw new Error('Add items before taking payment.');
  if (!tenders.includes(method)) throw new Error('Choose a payment method.');
  if (state.receipts.some(receipt => receipt.orderId === order.id)) throw new Error('This order has already been paid.');
  const totals = amount(order, state.taxBasisPoints);
  if (method === 'Cash' && (!Number.isSafeInteger(received) || received < totals.total)) throw new Error('Cash received must cover the total.');
  const receipt = { ...totals, id: 'E' + String(state.nextNumber++).padStart(5, '0'), orderId: order.id,
    mode: order.mode, table: order.table, lines: structuredClone(order.lines), method,
    change: method === 'Cash' ? received - totals.total : 0, createdAt: new Date().toISOString(), status: 'Paid' };
  state.receipts.unshift(receipt);
  state.orders = state.orders.filter(item => item.id !== order.id);
  return receipt;
}
