import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

async function startEromart(t, env) {
  const child = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url))], {
    env: { ...process.env, EROMART_PORT: '0', ...env },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  t.after(async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const closed = once(child, 'close');
    child.kill();
    await closed;
  });
  const lines = createInterface({ input: child.stdout });
  const [line] = await Promise.race([
    once(lines, 'line', { signal: AbortSignal.timeout(5000) }),
    once(child, 'exit').then(([code]) => { throw new Error('Eromart exited with ' + code); })
  ]);
  lines.close();
  return new URL(line.match(/http:\/\/127\.0\.0\.1:\d+/)[0]).origin;
}

const totals = { from: '2026-12-01', to: '2026-12-08', count: 2, gross: 12500, tax: 500, payments: [6500, 6000, 0] };
function recap(origin, body = totals, headers = {}) {
  return fetch(origin + '/api/sales-recap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin, ...headers },
    body: JSON.stringify(body)
  });
}

test('recaps require explicit setup and the register is available with AI off', async t => {
  const origin = await startEromart(t, { EROMART_LOCAL_AI_MODEL: '' });
  assert.equal((await recap(origin)).status, 503);
  assert.match(await fetch(origin).then(r => r.text()), /Eromart POS/);
});

test('recaps send only validated aggregate figures to the configured local server', async t => {
  const calls = [];
  const upstream = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    calls.push([req.url, JSON.parse(Buffer.concat(chunks))]);
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
      choices: [{ message: { content: 'Two receipts totalled ₹125.00.' }, finish_reason: 'stop' }]
    }));
  }).listen(0, '127.0.0.1');
  await once(upstream, 'listening');
  t.after(() => new Promise(resolve => {
    upstream.close(resolve);
    upstream.closeAllConnections();
  }));

  const modelPort = String(upstream.address().port);
  const origin = await startEromart(t, { EROMART_LOCAL_AI_MODEL: 'test-model', EROMART_LOCAL_AI_PORT: modelPort });
  assert.equal((await recap(origin, totals, { Origin: 'https://unrelated.example' })).status, 403);
  assert.equal((await recap(origin, { ...totals, from: '2026-02-30' })).status, 400);
  assert.equal((await recap(origin, { ...totals, payments: [10, 0, 0] })).status, 400);
  assert.equal((await recap(origin, { ...totals, extra: 'x'.repeat(4096) })).status, 413);
  assert.equal(calls.length, 0);

  const response = await recap(origin, { ...totals, note: 'private order note', extra: 'ignored' });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { summary: 'Two receipts totalled ₹125.00.' });
  const [[path, payload]] = calls;
  assert.equal(path, '/v1/chat/completions');
  assert.equal(payload.model, 'test-model');
  assert.equal(payload.tools, undefined);
  assert.deepEqual(JSON.parse(payload.messages[1].content), {
    from: totals.from, to: totals.to, paidReceipts: 2,
    grossINR: '125.00', taxINR: '5.00', paymentsINR: { Cash: '65.00', UPI: '60.00', Card: '0.00' }
  });

  upstream.close();
  upstream.closeAllConnections();
  assert.equal((await recap(origin)).status, 502);
  assert.equal((await fetch(origin)).status, 200);
});
