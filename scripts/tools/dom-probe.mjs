#!/usr/bin/env node
// Dev helper: inspect WorkBuddy main window DOM structure & computed backgrounds over CDP
// Usage: node scripts/tools/dom-probe.mjs [port]

const port = Number(process.argv[2] || 9342);
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && /\/renderer\/index\.html/i.test(t.url || ''));
if (!page) {
  console.error(`No WorkBuddy renderer page found on 127.0.0.1:${port}`);
  process.exit(1);
}

const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = ++id;
  pending.set(i, { res, rej });
  ws.send(JSON.stringify({ id: i, method, params }));
});

ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const p = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) p.rej(new Error(msg.error.message));
    else p.res(msg.result);
  }
};

await new Promise((r) => { ws.onopen = r; });

const expr = `(function(){
  function info(el){
    var c = getComputedStyle(el);
    var r = el.getBoundingClientRect();
    return {
      tag: el.tagName.toLowerCase(),
      cls: (typeof el.className === 'string' ? el.className : '').split(/\\s+/).filter(Boolean).slice(0, 6).join(' '),
      id: el.id || '',
      bg: c.backgroundColor,
      pos: c.position,
      z: c.zIndex,
      w: Math.round(r.width),
      h: Math.round(r.height)
    };
  }
  var out = [
    'html.class=' + document.documentElement.className,
    'body.class=' + (document.body ? document.body.className : ''),
    '---'
  ];
  function walk(el, depth){
    if (!el || depth > 5 || out.length > 140) return;
    var i = info(el);
    if (i.w < 180 && i.h < 180 && depth > 1) return;
    out.push('  '.repeat(depth) + i.tag + (i.id ? '#' + i.id : '') + ' [' + i.cls + '] bg=' + i.bg + ' pos=' + i.pos + ' z=' + i.z + ' ' + i.w + 'x' + i.h);
    for (var k = 0; k < el.children.length; k++) walk(el.children[k], depth + 1);
  }
  walk(document.getElementById('root') || document.body, 0);
  return out.join('\\n');
})()`;

const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(r?.result?.value ?? JSON.stringify(r, null, 2));
ws.close();
process.exit(0);
