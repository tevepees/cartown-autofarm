#!/usr/bin/env node
// Minimal CDP eval: node cdp_eval.js "<javascript>"
// Uses Node 22 built-in WebSocket. Prints Runtime.evaluate result.
const PAGE = 'cartown.fbgamesweb.com';
async function main() {
  const expr = process.argv[2];
  if (!expr) { console.error('usage: cdp_eval.js "<js>"'); process.exit(1); }
  const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
  const page = list.find(t => t.type === 'page' && t.url.includes(PAGE));
  if (!page) { console.error('no carown tab'); process.exit(2); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const result = await new Promise((res) => {
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id === 1) res(d.result);
    };
    ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } }));
  });
  console.log(JSON.stringify(result.result ?? result, null, 2));
  ws.close();
  process.exit(0);
}
main().catch(e => { console.error(e.message); process.exit(3); });
