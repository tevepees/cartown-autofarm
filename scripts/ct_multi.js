// Car Town multi-bay auto-farm
// Scan semua WorkBayFloorObj tiap cycle:
//   state 3/4 (ready collect) -> click -> Collect button
//   state 0 (idle car / empty) -> click -> Fuzzy Dice Start (popup Restoration -> close, skip)
//   state 1/2 (working) -> skip
// Usage: node ct_multi.js [cycles]   (0 = infinite)
const http = require('http');

const CDP = 'http://127.0.0.1:9222';
let ws, msgId = 0;
const pending = new Map();

function httpJson(path) {
  return new Promise((res, rej) => {
    http.get(CDP + path, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(JSON.parse(d))); }).on('error', rej);
  });
}
function send(method, params = {}) {
  return new Promise((res, rej) => {
    const id = ++msgId;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function evalJs(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300));
  return r.result && r.result.value;
}

const JS_SCAN = `(() => {
  const L = flashPlayer.layout;
  const out = [];
  const walk = (c, d) => { if (!c || d > 12) return; const cn = c.constructor && c.constructor.name || '';
    if (cn === 'WorkBayFloorObj') { try { const g = c.localToGlobal({ x: c._centroid.x, y: c._centroid.y }); out.push({ cssX: Math.round(g.x * L.scaleX + L.offsetX), cssY: Math.round(g.y * L.scaleY + L.offsetY), st: c._stateType, car: c._carSprite === null ? 0 : 1 }); } catch (e) {} }
    try { for (let i = 0; i < c.numChildren; i++) walk(c.getChildAt(i), d + 1); } catch (e) {} };
  walk(flashPlayer.stage.root, 0);
  out.sort((a, b) => b.cssX - a.cssX);
  return JSON.stringify(out);
})()`;

// click a bay given css coords (AS3 event on the exact bay object)
const JS_CLICK_BAY = (cssX, cssY) => `(() => {
  const L = flashPlayer.layout;
  const ME = getDefinitionByName('flash.events.MouseEvent');
  let bay = null;
  const walk = (c, d) => { if (!c || d > 12) return; const cn = c.constructor && c.constructor.name || '';
    if (cn === 'WorkBayFloorObj') { try { const g = c.localToGlobal({ x: c._centroid.x, y: c._centroid.y }); if (Math.abs(g.x * L.scaleX + L.offsetX - ${cssX}) < 4 && Math.abs(g.y * L.scaleY + L.offsetY - ${cssY}) < 4) bay = c; } catch (e) {} }
    try { for (let i = 0; i < c.numChildren; i++) walk(c.getChildAt(i), d + 1); } catch (e) {} };
  walk(flashPlayer.stage.root, 0);
  if (!bay) return 'NO_BAY';
  const cen = bay._centroid;
  for (const t of [ME.MOUSE_DOWN, ME.MOUSE_UP, ME.CLICK]) bay.dispatchEvent(new ME(t, true, false, cen.x, cen.y));
  return 'CLICKED';
})()`;

// after popup opens: if job list with FUZZY DICE -> Start; if Restoration -> close; returns what happened
const JS_HANDLE_POPUP = `(() => {
  const ME = getDefinitionByName('flash.events.MouseEvent');
  const act = (o) => { for (const t of [ME.MOUSE_DOWN, ME.MOUSE_UP, ME.CLICK]) o.dispatchEvent(new ME(t, true, false, 0, 0)); };
  let jobBtn = null, closeBtn = null;
  const walk = (c, d) => { if (!c || d > 22 || jobBtn) return; const cn = c.constructor && c.constructor.name || '';
    if (cn === 'WorkBayTaskSprite' && c.visible) {
      let hasFuzzy = false, startBtn = null;
      const w2 = (x, dd) => { if (!x || dd > 9) return; const xcn = x.constructor && x.constructor.name || '';
        if (x.text === 'FUZZY DICE') hasFuzzy = true;
        if (xcn === 'TextButton') { let hasStart = false; const w3 = (y) => { if (!y) return; if (y.text === 'Start') hasStart = true; try { for (let i = 0; i < y.numChildren; i++) w3(y.getChildAt(i)); } catch (e) {} }; w3(x); if (hasStart) startBtn = x; }
        try { for (let i = 0; i < x.numChildren; i++) w2(x.getChildAt(i), dd + 1); } catch (e) {} };
      w2(c, 0);
      if (hasFuzzy && startBtn) jobBtn = startBtn;
    }
    if (cn === 'PopupCloseButtonDecorator' && c.visible && !closeBtn) closeBtn = c;
    try { for (let i = 0; i < c.numChildren; i++) walk(c.getChildAt(i), d + 1); } catch (e) {} };
  walk(flashPlayer.stage.root, 0);
  if (jobBtn) { act(jobBtn); return 'STARTED'; }
  if (closeBtn) { act(closeBtn); return 'CLOSED_OTHER'; }
  return 'NO_POPUP';
})()`;

// after clicking a ready-to-collect bay: find collect/claim button and press it
const JS_HANDLE_COLLECT = `(() => {
  const ME = getDefinitionByName('flash.events.MouseEvent');
  const act = (o) => { for (const t of [ME.MOUSE_DOWN, ME.MOUSE_UP, ME.CLICK]) o.dispatchEvent(new ME(t, true, false, 0, 0)); };
  let collectBtn = null, closeBtn = null;
  const walk = (c, d) => { if (!c || d > 22 || collectBtn) return; const cn = c.constructor && c.constructor.name || '';
    if (cn === 'TextButton') { let lbl = null; const w2 = (y) => { if (!y || lbl) return; if (y.text && typeof y.text === 'string' && /^(Collect|OK|Claim)$/i.test(y.text)) lbl = y.text; try { for (let i = 0; i < y.numChildren; i++) w2(y.getChildAt(i)); } catch (e) {} }; w2(c); if (lbl && c.visible) collectBtn = c; }
    if (cn === 'PopupCloseButtonDecorator' && c.visible && !closeBtn) closeBtn = c;
    try { for (let i = 0; i < c.numChildren; i++) walk(c.getChildAt(i), d + 1); } catch (e) {} };
  walk(flashPlayer.stage.root, 0);
  if (collectBtn) { act(collectBtn); return 'COLLECTED'; }
  if (closeBtn) { act(closeBtn); return 'CLOSED_OTHER'; }
  return 'NO_COLLECT_BTN';
})()`;

const closeAnyPopup = `(() => {
  const ME = getDefinitionByName('flash.events.MouseEvent');
  let closeBtn = null;
  const walk = (c, d) => { if (!c || d > 22 || closeBtn) return; const cn = c.constructor && c.constructor.name || '';
    if (cn === 'PopupCloseButtonDecorator' && c.visible) closeBtn = c;
    try { for (let i = 0; i < c.numChildren; i++) walk(c.getChildAt(i), d + 1); } catch (e) {} };
  walk(flashPlayer.stage.root, 0);
  if (closeBtn) { for (const t of [ME.MOUSE_DOWN, ME.MOUSE_UP, ME.CLICK]) closeBtn.dispatchEvent(new ME(t, true, false, 0, 0)); return 'CLOSED'; }
  return 'NONE';
})()`;

const JS_COINS = `(() => { const coins = []; const w2 = (c, d) => { if (!c || d > 18) return; if (c.text && typeof c.text === 'string' && /^\\d[\\d,]{4,}$/.test(c.text)) coins.push(c.text); try { for (let i = 0; i < c.numChildren; i++) w2(c.getChildAt(i), d + 1); } catch (e) {} }; w2(flashPlayer.stage.root, 0); return coins[0] || '?'; })()`;

async function cycle(n) {
  if (!global.state) global.state = { lastCoins: null, stall: 0 };
  const state = global.state;
  const t0 = new Date().toISOString().slice(11, 19);
  const bays = JSON.parse(await evalJs(JS_SCAN));
  console.log(`[${t0}] cycle ${n}: coins=${await evalJs(JS_COINS)} bays=${bays.map(b => b.cssX + ':' + (b.car ? 'C' : 'E') + b.st).join(',')}`);

  let started = 0, collected = 0;
  for (const b of bays) {
    if (b.st === 1 || b.st === 2) continue; // working/restoration
    await evalJs(JS_CLICK_BAY(b.cssX, b.cssY));
    await sleep(1500);
    if (b.st === 3 || b.st === 4) {
      const r = await evalJs(JS_HANDLE_COLLECT);
      console.log(`  bay@${b.cssX} st${b.st}: ${r}`);
      if (r === 'COLLECTED') collected++;
    } else if (b.st === 0) {
      const r = await evalJs(JS_HANDLE_POPUP);
      console.log(`  bay@${b.cssX} st0: ${r}`);
      if (r === 'STARTED') started++;
    }
    await evalJs(closeAnyPopup);
    await sleep(500);
  }
  const coins = await evalJs(JS_COINS);
  console.log(`  done: started=${started} collected=${collected} coins=${coins}`);
  // stall guard: coins unchanged 5 cycles in a row = clicks silently failing -> stop
  if (state.lastCoins === coins && started === 0 && collected === 0) {
    state.stall++;
    console.log(`  STALL ${state.stall}/5 (coins unchanged, nothing started)`);
    if (state.stall >= 5) { console.error('STALL DETECTED: coins flat 5 cycles, no jobs started. STOP for human check.'); process.exit(3); }
  } else {
    state.stall = 0;
    state.lastCoins = coins;
  }
  // if something started, wait for its 2min duration
  await sleep(started > 0 ? 130000 : 25000);
}

async function main() {
  const maxCycles = parseInt(process.argv[2] || '0', 10);
  const targets = (await httpJson('/json/list')).filter(t => t.type === 'page' && t.url.includes('cartown.fbgamesweb.com'));
  if (!targets.length) throw new Error('no cartown tab');
  ws = new WebSocket(targets[0].webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id).res(m.result); pending.delete(m.id); } };

  let n = 0;
  while (!maxCycles || n < maxCycles) {
    n++;
    try { await cycle(n); }
    catch (e) { console.error('CYCLE ERROR:', e.message); console.error('STOP — need human check'); process.exit(2); }
  }
  console.log('all cycles done');
  process.exit(0);
}
main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });
