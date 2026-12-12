import { tenders } from './app/pos.mjs';

const model = process.env.EROMART_LOCAL_AI_MODEL?.trim();
const modelPort = Number(process.env.EROMART_LOCAL_AI_PORT || 8080);
const maxBody = 4096;
let pending = false;

function reply(res, status, body) {
  if (res.destroyed) return;
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  }).end(JSON.stringify(body));
}

function parseTotals(input) {
  const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    new Date(value).toISOString().slice(0, 10) === value;
  const integer = value => Number.isSafeInteger(value) && value >= 0;
  const { from, to, count, gross, tax, payments } = input;
  if (!date(from) || !date(to) || from > to || !integer(count) || !count ||
      !integer(gross) || !integer(tax) || tax > gross ||
      !Array.isArray(payments) || payments.length !== tenders.length || !payments.every(integer) ||
      payments.reduce((total, payment) => total + payment, 0) !== gross) {
    throw new Error('Invalid report totals');
  }
  return {
    from, to, paidReceipts: count, grossINR: (gross / 100).toFixed(2),
    taxINR: (tax / 100).toFixed(2),
    paymentsINR: Object.fromEntries(tenders.map((method, i) => [method, (payments[i] / 100).toFixed(2)]))
  };
}

export async function handleSalesRecap(req, res) {
  if (req.method !== 'POST') return reply(res, 405, { error: 'Use POST to generate a sales recap.' });
  const host = req.headers.host;
  const port = req.socket.localPort;
  if ((host !== '127.0.0.1:' + port && host !== 'localhost:' + port) || req.headers.origin !== 'http://' + host) {
    return reply(res, 403, { error: 'Open the recap from the local Eromart app.' });
  }
  if (!model) return reply(res, 503, { error: 'Local AI is off. See Local AI in the Eromart README to enable it.' });
  if (!Number.isInteger(modelPort) || modelPort < 1 || modelPort > 65535 || modelPort === port) {
    return reply(res, 503, { error: 'Set a valid port for your local model server.' });
  }
  if (req.headers['content-type'] !== 'application/json') {
    return reply(res, 415, { error: 'Send the report totals as JSON.' });
  }
  const length = Number(req.headers['content-length']);
  if (!Number.isSafeInteger(length) || length < 1 || length > maxBody) {
    return reply(res, 413, { error: 'The report request is too large or has no length.' });
  }
  if (pending) return reply(res, 429, { error: 'A recap is already running. Try again when it finishes.' });

  pending = true;
  const controller = new AbortController();
  res.once('close', () => controller.abort());
  const timeout = setTimeout(() => controller.abort(), 90_000);
  try {
    let totals;
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      totals = parseTotals(JSON.parse(Buffer.concat(chunks).toString('utf8')));
    } catch {
      return reply(res, 400, { error: 'Could not read these report totals.' });
    }

    const upstream = await fetch('http://127.0.0.1:' + modelPort + '/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      redirect: 'error',
      body: JSON.stringify({
        model,
        stream: false,
        temperature: 0.2,
        max_tokens: 384,
        messages: [
          { role: 'system', content: 'Write a plain-text sales recap of at most three short sentences in English. Use only the provided report figures and dates. Amounts are in Indian rupees. Do not invent reasons, comparisons or forecasts.' },
          { role: 'user', content: JSON.stringify(totals) }
        ]
      })
    });
    if (!upstream.ok) throw new Error('Model request failed');
    const result = await upstream.json();
    const choice = result.choices?.[0];
    const summary = choice?.message?.content?.trim();
    if (!summary || choice.finish_reason === 'length') {
      return reply(res, 502, { error: 'The model did not finish a recap. Try a faster model or turn off thinking mode.' });
    }
    return reply(res, 200, { summary: summary.slice(0, 2000) });
  } catch {
    return reply(res, 502, { error: controller.signal.aborted
      ? 'The local model took too long. Try a smaller model.'
      : 'The local model is unavailable. Check that its server is running and the model name and port match.' });
  } finally {
    clearTimeout(timeout);
    pending = false;
  }
}
