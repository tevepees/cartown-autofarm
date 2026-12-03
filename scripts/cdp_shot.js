#!/usr/bin/env node
// cdp_shot.js [outfile] — capture screenshot of CarTown tab
const PAGE = 'cartown.fbgamesweb.com';
async function main() {
  const out = process.argv[2] || '/tmp/ct_cdp.png';
  const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
  const page = list.find(t => t.type === 'page' && t.url.includes(PAGE));
  if (!page) { console.error('no cartown tab'); process.exit(2); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const d = await new Promise((res) => {
    ws.onmessage = (m) => { const r = JSON.parse(m.data); if (r.id === 1) res(r.result); };
    ws.send(JSON.stringify({ id: 1, method: 'Page.captureScreenshot', params: { format: 'png' } }));
  });
  const fs = await import('fs');
  fs.writeFileSync(out, Buffer.from(d.data, 'base64'));
  console.log(out);
  ws.close();
  process.exit(0);
}
main().catch(e => { console.error(e.message); process.exit(3); });
