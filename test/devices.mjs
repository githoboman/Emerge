// Controllers, phones held upright, and the third-person camera, all in one browser run.
import { KnownDevices } from 'puppeteer-core';
import { open, sleep } from './_shot.mjs';
let fail = 0; const ok = (n, v, x = '') => { if (!v) fail++; console.log((v ? 'ok   ' : 'FAIL ') + n, x); };
const errs = [];
const fakePad = () => {
  const mk = (id, mapping, nb, na) => ({ id, index: 0, connected: true, mapping, axes: Array(na).fill(0), buttons: Array.from({ length: nb }, () => ({ pressed: false, touched: false, value: 0 })), timestamp: 0, vibrationActuator: { playEffect: () => { window.__buzz = (window.__buzz || 0) + 1; return Promise.resolve(); } } });
  window.__mkPad = mk; window.__pad = null; navigator.getGamepads = () => [null, window.__pad];
  window.__press = async (i, ms = 90) => { const set = (v) => { window.__pad.buttons[i] = { pressed: !!v, touched: !!v, value: v }; }; set(1); await new Promise(r => setTimeout(r, ms)); set(0); await new Promise(r => setTimeout(r, 120)); };
};

// ------------------------------------------------------------------ controller
{
  const { b, p } = await open('about', 1280, 720); await p.evaluateOnNewDocument(fakePad); await p.goto('http://localhost:8123/index.html?test', { waitUntil: 'domcontentloaded' }); await sleep(9000);
  ok('no pad: hint in settings', await p.evaluate(() => /any button/i.test(document.getElementById('pad-status').textContent) && document.getElementById('pad-chip').hidden));
  await p.evaluate(() => { window.__pad = window.__mkPad('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)', 'standard', 17, 4); }); await sleep(300);
  ok('detected with a toast and chip', await p.evaluate(() => document.getElementById('pad-toast').classList.contains('on') && document.getElementById('pad-chip').textContent === 'Xbox controller'), await p.evaluate(() => document.getElementById('pad-toast').textContent));
  await p.evaluate(() => window.__press(13)); await p.shot('d_padmenu');
  const f0 = await p.evaluate(() => document.querySelectorAll('.padfocus').length); ok('d-pad shows the highlight', f0 === 1);
  const walk = await p.evaluate(async () => { const s = new Set(); for (const i of [12, 12, 14, 12, 12, 14, 12, 15, 13, 13, 15, 13]) { await window.__press(i); const e = document.querySelector('.padfocus'); s.add(e && (e.id || e.className + e.textContent.slice(0, 12))); } return [...s]; }); ok('highlight travels around the menu', walk.length > 5, walk.join(' | '));
  const tabs = await p.evaluate(async () => { const t = []; for (let i = 0; i < 5; i++) { await window.__press(5); t.push(document.querySelector('.tab.on').textContent); } return t; }); ok('bumpers change tabs', new Set(tabs).size === 5, tabs.join());
  const live = await p.evaluate(async () => { while (document.querySelector('.tab.on').dataset.tab !== 'settings') await window.__press(5); window.__pad.buttons[2] = { pressed: true, value: 1 }; await new Promise(r => setTimeout(r, 150)); const t = document.getElementById('pad-live').textContent; window.__pad.buttons[2] = { pressed: false, value: 0 }; return t; }); ok('button tester', live === 'X', live); await p.shot('d_settings');
  const sl = await p.evaluate(async () => { for (let i = 0; i < 4 && document.querySelector('.padfocus').type !== 'range'; i++) await window.__press(i % 2 ? 13 : 14); const r = document.querySelector('.padfocus'), v = +r.value; await window.__press(15); await window.__press(15); return r.type === 'range' ? +r.value > v : 'not reached: ' + r.textContent; }); ok('sliders move', sl === true, sl);
  await p.evaluate(async () => { await window.__press(1); }); ok('B returns to Play', await p.evaluate(() => document.querySelector('.tab.on').dataset.tab === 'play'));
  await p.evaluate(async () => { await window.__press(9); }); await sleep(2500);
  ok('Start launches a match', await p.evaluate(() => !!window.__hoptown.game)); await p.evaluate(() => { const g = window.__hoptown.game; g.setBotCount(0); const t = performance.now(); return new Promise(r => { const i = setInterval(() => { if (g.match.phase === 'play' || performance.now() - t > 15000) { clearInterval(i); r(); } }, 50); }); });
  const g1 = await p.evaluate(async () => {
    const g = window.__hoptown.game, L = g.local, o = {}, w = (ms) => new Promise(r => setTimeout(r, ms)); const a = [...L.ms.pos];
    window.__pad.axes = [0, -1, 0, 0]; await w(800); o.moved = Math.hypot(L.ms.pos[0] - a[0], L.ms.pos[2] - a[2]); const y = g.view.yaw; window.__pad.axes = [0, 0, 1, 0]; await w(300); o.look = Math.abs(g.view.yaw - y); window.__pad.axes = [0.12, 0.1, 0.1, -0.1]; const y2 = g.view.yaw; await w(300); o.drift = Math.abs(g.view.yaw - y2); window.__pad.axes = [0, 0, 0, 0];
    const m = L.mag[L.weapon]; window.__pad.buttons[7] = { pressed: true, value: 1 }; await w(350); window.__pad.buttons[7] = { pressed: false, value: 0 }; o.fired = m - L.mag[L.weapon]; o.buzz = window.__buzz;
    o.labels = g.hud.key('jump') + ' ' + g.hud.key('use'); await window.__press(13); o.tp = g.tp.on; await window.__press(13); o.fp = !g.tp.on;
    await window.__press(14); o.panel = g.panelOpen; await window.__press(13); await window.__press(0); o.pick = (L.pendingLoadout || L.loadout).primary + '/' + (L.pendingLoadout || L.loadout).secondary; await window.__press(1); o.closed = !g.panelOpen; await window.__press(12); o.map = getComputedStyle(document.getElementById('bigmap')).display; await window.__press(12);
    await window.__press(9); o.paused = g.paused; o.focus = document.querySelector('.padfocus')?.id; await window.__press(0); o.resumed = !g.paused; return o;
  });
  ok('move / look / no drift', g1.moved > 1 && g1.look > 0.1 && g1.drift < 0.001, JSON.stringify(g1)); ok('fire + rumble', g1.fired > 0 && g1.buzz > 0); ok('HUD shows pad buttons', g1.labels === 'A D-PAD →', g1.labels); ok('view toggle on the pad', g1.tp && g1.fp); ok('loadout panel by pad', g1.panel === 'loadout' && g1.closed, g1.pick); ok('map by pad', g1.map !== 'none'); ok('pause + resume by pad', g1.paused && g1.resumed && g1.focus === 'resume', g1.focus);
  await p.evaluate(() => { window.__pad = null; }); await sleep(250); ok('unplugging pauses and says so', await p.evaluate(() => window.__hoptown.game.paused && /disconnected/.test(document.getElementById('pad-toast').textContent)));
  // layouts the browser could not map
  const odd = await p.evaluate(async () => {
    const g = window.__hoptown.game, w = (ms) => new Promise(r => setTimeout(r, ms)), o = {}; document.getElementById('resume').click();
    window.__pad = window.__mkPad('054c-09cc-Wireless Controller', '', 14, 10); window.__pad.axes = [0, 0, 0, -1, -1, 0, 0, 0, 0, 1.28]; await w(200); o.name = document.getElementById('pad-chip').textContent; window.__pad.buttons[1] = { pressed: true, value: 1 }; await w(150); o.jump = g.input.keys.has('Space'); o.lab = g.hud.key('jump'); window.__pad.buttons[1] = { pressed: false, value: 0 }; const y = g.view.yaw; window.__pad.axes[2] = 1; await w(200); o.look = Math.abs(g.view.yaw - y) > 0.05; window.__pad.axes[2] = 0; o.fire0 = g.input.mouseL; window.__pad.axes[4] = 1; await w(120); o.fire = g.input.mouseL; window.__pad.axes[4] = -1; window.__pad.axes[9] = -0.428; await w(150); o.hat = g.input.keys.has('KeyF'); window.__pad.axes[9] = 1.28; await w(80); return o;
  }); ok('raw PlayStation layout', odd.name === 'PlayStation controller' && odd.jump && odd.look && !odd.fire0 && odd.fire && odd.hat && odd.lab === '✕', JSON.stringify(odd));
  const twin = await p.evaluate(async () => {
    const g = window.__hoptown.game, w = (ms) => new Promise(r => setTimeout(r, ms)), o = {}, set = (i, v) => { window.__pad.buttons[i] = { pressed: !!v, value: v }; };
    window.__pad = window.__mkPad(' USB Gamepad           (Vendor: 0810 Product: 0001)', '', 12, 10); window.__pad.axes = [-1, -1, 0.004, 0, 0, 0.004, 0, 0, 0, 3.286]; await w(300); const a = [...g.local.ms.pos], far = () => Math.hypot(g.local.ms.pos[0] - a[0], g.local.ms.pos[2] - a[2]); await w(500);
    o.stays = far() < 0.05; window.__pad.axes[0] = 0.004; window.__pad.axes[1] = 0.004; await w(80); window.__pad.axes[1] = 1; await w(500); o.walks = far() > 0.5; window.__pad.axes[1] = 0;
    set(2, 1); await w(120); o.jump = g.input.keys.has('Space'); set(2, 0); set(5, 1); await w(120); o.fire = g.input.mouseL; set(5, 0); await w(600); const y = g.view.yaw; window.__pad.axes[5] = 1; await w(200); o.yaw = Math.abs(g.view.yaw - y) > 0.1; window.__pad.axes[5] = 0; await w(80); return o;
  }); ok('PS2-style USB gamepad, with a stuck stick at first', Object.values(twin).every(Boolean), JSON.stringify(twin));
  await p.mouse.move(300, 300); await p.mouse.move(700, 500, { steps: 2 }); await p.mouse.down(); await p.mouse.up(); await sleep(100); ok('mouse takes the labels back', await p.evaluate(() => window.__hoptown.game.hud.key('jump')) === 'SPACE', await p.evaluate(() => window.__hoptown.game.hud.key('jump'))); errs.push(...p.errs); await b.close();
}

// ------------------------------------------------------------------ phone
{
  const dev = KnownDevices;
  for (const [name, land] of [['iPhone SE', 'iPhone SE landscape'], ['iPhone 13', 'iPhone 13 landscape'], ['Pixel 5', 'Pixel 5 landscape']]) {
    const { b, p } = await open('about'); await p.emulate(dev[name]); await p.goto('http://localhost:8123/index.html', { waitUntil: 'domcontentloaded' }); await sleep(5000);
    const up = await p.evaluate(() => ({ shown: getComputedStyle(document.getElementById('rotate-overlay')).display, touch: document.body.classList.contains('touch'), hint: document.getElementById('rot-hint').textContent, btn: !document.getElementById('rot-go').hidden })); ok(name + ' upright: asks to turn', up.shown === 'flex' && up.touch, JSON.stringify(up)); if (name !== 'iPhone 13') await p.shot('d_turn_' + name.replace(/\W/g, ''));
    await p.emulate(dev[land]); await sleep(1200); ok(name + ' sideways: gone', await p.evaluate(() => getComputedStyle(document.getElementById('rotate-overlay')).display) === 'none'); await p.shot('d_menu_' + name.replace(/\W/g, ''));
    const go = await p.$('#play-bots'); await go.tap(); await sleep(6000); const lap = await p.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), b = r('.t-topbar .t-top'), e = r('.t-topbar .t-top:last-child'); return [Math.round(r('#tl').right), Math.round(b.left), Math.round(e.right), Math.round(r('#minimap').left)]; }); ok(name + ' top buttons clear of the panels', lap[0] <= lap[1] && lap[2] <= lap[3], lap.join()); ok(name + ' Play by touch starts', await p.evaluate(() => !!window.__hoptown.game && document.body.classList.contains('ingame'))); await p.shot('d_play_' + name.replace(/\W/g, ''));
    const v = await p.$('[data-act="view"]'); await v.tap(); await sleep(900); ok(name + ' VIEW button', await p.evaluate(() => window.__hoptown.game.tp.on)); await p.shot('d_tp_' + name.replace(/\W/g, '')); await v.tap(); await sleep(200);
    const t = await p.evaluate(() => window.__hoptown.game.time); await p.emulate(dev[name]); await sleep(700); const t1 = await p.evaluate(() => window.__hoptown.game.time); await sleep(600); const t2 = await p.evaluate(() => window.__hoptown.game.time); ok(name + ' turning upright holds a solo match', t1 >= t && t2 === t1); await p.emulate(dev[land]); await sleep(500); ok(name + ' turning back carries on', await p.evaluate(() => window.__hoptown.game.time) > t2);
    await p.evaluate(() => { document.getElementById('quit').click(); }); await sleep(300);
    errs.push(...p.errs); await b.close();
  }
}

// ------------------------------------------------------------------ third person
{
  const { b, p } = await open('test&nopreview');
  for (const map of ['garden', 'desk', 'maple', 'saltworks']) {
    const r = await p.evaluate(async (map) => {
      if (window.__hoptown.game) document.getElementById('quit').click(); document.querySelector('#mode-seg [data-m="ffa"]').click(); document.querySelector(`#map-sel [data-map="${map}"]`).click(); document.getElementById('bots').value = 1; document.querySelector('.view-seg [data-v="tp"]').click(); await window.__start('offline');
      const g = window.__hoptown.game, L = g.local, run = (s) => { for (let i = 0; i < s * 60; i++) g.update(1 / 60); }, o = {}; g.forceInput = true; run(8); for (const b of g.bots) { b.step = () => { }; b.think = () => { }; }
      // the camera must never end up inside something, wherever the player looks
      let inside = 0, n = 0, los = 0, far = 0; for (const s of g.map.spawns) for (let a = 0; a < 6; a++) for (const pt of [-0.5, 0, 0.6]) { L.ms.pos = [...s]; L.prevPos = [...s]; L.ms.vel = [0, 0, 0]; L.alive = true; L.hp = 100; g.view.yaw = a; g.view.pitch = pt; g.update(1 / 60); const c = g.camera.position; n++; if (g.world.overlaps([c.x - 0.05, c.y - 0.05, c.z - 0.05], [c.x + 0.05, c.y + 0.05, c.z + 0.05])) inside++; if (!g.world.lineOfSight(g.eyeOf(L), [c.x, c.y, c.z])) los++; if (g.tp.dist > 2) far++; }
      Object.assign(o, { n, inside, los, far });
      // what the crosshair is on is what gets hit
      const e = g.bots[0].p; let hit = 0, tries = 0; for (const s of g.map.spawns) for (let a = 0; a < 8; a++) { const d = 14, q = [s[0] - Math.sin(a) * d, s[1], s[2] - Math.cos(a) * d]; if (!g.world.lineOfSight([s[0], s[1] + 1.5, s[2]], [q[0], q[1] + 1, q[2]]) || g.world.overlaps([q[0] - 0.4, q[1] + 0.1, q[2] - 0.4], [q[0] + 0.4, q[1] + 1.8, q[2] + 0.4])) continue;
        L.ms.pos = [...s]; L.prevPos = [...s]; L.ms.vel = [0, 0, 0]; e.alive = true; e.hp = 100; e.protectUntil = 0; e.ms.pos = [...q]; e.prevPos = [...q]; L.mag.rifle = 30; L.nextShot = 0; L.bloom = 0; g.view.recoil = g.view.recoilYaw = 0; g.view.ads = 0;
        for (let k = 0; k < 4; k++) { const c = g.camera.position; g.view.yaw = Math.atan2(-(q[0] - c.x), -(q[2] - c.z)); g.view.pitch = Math.atan2(q[1] + 1 - c.y, Math.hypot(q[0] - c.x, q[2] - c.z)); g.tp.dist = 2.9; g.update(1 / 600); }
        if (!g.world.lineOfSight(g.eyeOf(L), [q[0], q[1] + 1, q[2]]) || !g.world.lineOfSight([g.camera.position.x, g.camera.position.y, g.camera.position.z], [q[0], q[1] + 1, q[2]])) continue;
        const [y, pi] = g.tp.aim(g.view.yaw, g.view.pitch), t = g._trace(L, g.eyeOf(L), g.forward(y, pi)); tries++; if (t.target === e) hit++; }
      o.hit = hit; o.tries = tries; o.body = !!L.avatar && L.avatar.root.visible; run(0.5); g.render(); return o;
    }, map);
    ok(`${map} camera stays out of walls`, r.inside === 0 && r.los === 0 && r.far > r.n * 0.3, JSON.stringify(r)); ok(`${map} shots land on the crosshair`, r.tries > 10 && r.hit >= r.tries * 0.98, `${r.hit}/${r.tries}`); ok(`${map} own body visible`, r.body);
  }
  const mv = await p.evaluate(() => { const run = (view) => { const g = window.__hoptown.game, L = g.local; g.settings.view = view; g.update(1 / 60); L.ms.pos = [...g.map.spawns[0]]; L.prevPos = [...L.ms.pos]; Object.assign(L.ms, { vel: [0, 0, 0], onGround: false, sliding: false, crouching: false }); L.zip = null; g.acc = 0; g.view.yaw = 0.7; g.view.pitch = 0; const out = []; for (let i = 0; i < 240; i++) { g.input.keys = new Set(['KeyW', ...(i % 50 < 6 ? ['Space'] : []), ...(i > 120 && i < 170 ? ['ShiftLeft'] : [])]); g.update(1 / 60); out.push(...L.ms.pos); } g.input.keys.clear(); return out.join(); }; return run('fp') === run('tp') && run('fp') === run('tp'); });
  ok('movement identical in both views', mv);
  const d = await p.evaluate(() => { const g = window.__hoptown.game, L = g.local; g.settings.view = 'tp'; g.update(1 / 60); L.protectUntil = 0; g.kill(L, L.id, 'fall', false); for (let i = 0; i < 30; i++) g.update(1 / 60); const dead = !L.alive && L.avatar.dead; for (let i = 0; i < 600 && !L.alive; i++) g.update(1 / 60); g.update(1 / 60); return [dead, L.alive, L.avatar.root.visible || g.tp.dist < 0.75]; }); ok('death and respawn in third person', d.every(Boolean), d.join()); errs.push(...p.errs); await b.close();
}
const real = errs.filter(e => !/favicon|AudioContext|Failed to load resource/.test(e)); ok('no console errors', !real.length, [...new Set(real)].slice(0, 6).join('\n')); console.log(fail ? fail + ' FAILED' : 'ALL PASSED'); process.exit(fail ? 1 : 0);
