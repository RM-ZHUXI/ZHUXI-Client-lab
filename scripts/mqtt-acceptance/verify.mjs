import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { connect, delay, until } from './cdp.mjs';

const args = process.argv.slice(2);
const option = name => args.includes(name) ? args[args.indexOf(name) + 1] : undefined;
const output = option('--output');
if (!output || !path.isAbsolute(output)) throw new Error('--output requires an absolute path');
fs.mkdirSync(output, { recursive: true });
const repo = fileURLToPath(new URL('../..', import.meta.url));
const deps = createRequire(option('--deps-dir') ? path.join(path.resolve(option('--deps-dir')), 'package.json') : import.meta.url);
const { Aedes } = deps('aedes');
const mqtt = deps('mqtt');
const dependencyVersions = Object.fromEntries(['aedes', 'mqtt'].map(name => {
  let dir = path.dirname(deps.resolve(name));
  while (!fs.existsSync(path.join(dir, 'package.json'))) dir = path.dirname(dir);
  return [name, JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version];
}));
const dependencyLock = JSON.parse(fs.readFileSync(new URL('./package-lock.json', import.meta.url), 'utf8').replace(/^\uFEFF/, ''));
for (const [name, version] of Object.entries(dependencyVersions)) {
  assert.equal(version, dependencyLock.packages[`node_modules/${name}`].version, `${name} must match acceptance lockfile`);
}
const protobuf = createRequire(path.join(repo, 'package.json'))('protobufjs');
const root = protobuf.parse(fs.readFileSync(path.join(repo, 'UDP-MQTT Server/proto/messages.proto'), 'utf8')).root;
const Control = root.lookupType('KeyboardMouseControl');
const decodeControl = bytes => Control.toObject(Control.decode(bytes), { defaults: true });
const frames = [];
const subscriptions = new Set();
const exceptions = [];
const checks = {};
let c, ext, broker, server;
let bootstrapFailure;
let activeCheck;
const sockets = new Set();
const report = {
  startedAt: new Date().toISOString(), head: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim(),
  scope: '2026 localhost MQTT; real Tauri, no robot/referee network', node: process.version, dependencyVersions, checks
};
function log(type, data = {}) {
  const entry = { time: new Date().toISOString(), type, ...data };
  fs.appendFileSync(path.join(output, 'events.jsonl'), JSON.stringify(entry) + '\n');
  if (type !== 'frame' && type !== 'console' && type !== 'mqtt-publish') console.log(JSON.stringify(entry));
}
function save() { fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify(report, null, 2) + '\n'); }
// Phase markers consumed by an optional OS-action choreographer (manual
// operation still follows the console ACTION_REQUIRED prompts; the file is
// harmless without one).
const choreoFile = path.join(output, 'choreo.json');
function choreo(phase) { fs.writeFileSync(choreoFile, JSON.stringify({ phase, at: new Date().toISOString() }) + '\n'); }
function pass(name, evidence = {}) { checks[name] = { status: 'PASS', ...evidence }; log('PASS', { name, ...evidence }); save(); }
const timeout = (promise, ms, name) => Promise.race([promise, new Promise((_, reject) => { const t = setTimeout(() => reject(new Error(`${name} timeout`)), ms); t.unref(); })]);
async function startBroker() {
  broker = await Aedes.createBroker();
  broker.on('subscribe', (items, client) => {
    if (client?.id === '1') for (const item of items) subscriptions.add(item.topic);
    log('subscribe', { clientId: client?.id, topics: items.map(x => x.topic) });
  });
  broker.on('client', client => log('broker-connect', { clientId: client.id }));
  broker.on('publish', (packet, client) => { if(client) log('mqtt-publish', { clientId: client.id, topic: packet.topic, hex: packet.payload.toString('hex') }); });
  server = net.createServer(broker.handle);
  server.on('connection', socket => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(1884, '127.0.0.1', resolve); });
  log('broker-listening', { address: server.address() });
}
async function stopBroker() {
  for (const socket of sockets) socket.destroy();
  if (server) await new Promise(resolve => server.close(resolve));
  if (broker) await timeout(new Promise(resolve => broker.close(resolve)), 5000, 'broker close');
  broker = server = undefined;
}
const getGame = () => c.eval('JSON.parse(JSON.stringify(document.querySelector("#app").__vue_app__.config.globalProperties.$pinia.state.value.mqttData.gameStatus))');
const state = () => c.eval('({focus:document.hasFocus(),visible:document.visibilityState})');
const publish = hex => timeout(new Promise((resolve, reject) => ext.publish('GameStatus', Buffer.from(hex, 'hex'), { qos: 1 }, e => e ? reject(e) : resolve())), 5000, 'publish');
const key = (type, repeat = false) => c.send('Input.dispatchKeyEvent', { type, key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87, autoRepeat: repeat });
// Per CDP semantics the `button` field names the button whose state changed;
// for pure movement it must be 'none' so the renderer's pointer state machine
// cannot misread an injected move as a press transition (observed on WebView2
// as a lost mousedown after a native focus cycle).
const mouse = (type, buttons) => c.send('Input.dispatchMouseEvent', { type, x: 400, y: 250, button: type === 'mouseMoved' ? 'none' : 'left', buttons, clickCount: 1 });
const neutral = frame => Object.values(frame.data).every(v => v === 0 || v === false);
async function release() { await key('keyUp'); await mouse('mouseReleased', 0); }
async function arm() { await key('keyDown'); await mouse('mousePressed', 1); }

async function armAndWait(tag) {
  // Arm W + left press and wait for the armed frame. One bounded retry:
  // WebView2 can drop an injected mousePressed right after a native focus
  // cycle; a re-sent press is idempotent for held state.
  for (let attempt = 1; ; attempt++) {
    await arm();
    try {
      await until(() => frames.some(f => f.data.keyboardValue === 1 && f.data.leftButtonDown), 8000);
      return frames.find(f => f.data.keyboardValue === 1 && f.data.leftButtonDown);
    } catch (error) {
      if (attempt >= 2) {
        log('arm-failed', { tag, mouseTrace: await c.eval('window.__mouseTrace.slice(-15)') });
        throw error;
      }
      log('arm-retry', { tag, mouseTrace: await c.eval('window.__mouseTrace.slice(-15)') });
    }
  }
}

async function focusCycle(kind) {
  activeCheck = kind;
  checks[kind] = { status: 'RUNNING' }; save();
  if (kind === 'minimize') {
    // Use the application's existing window API, then wait for the native layout transition.
    await c.eval('window.api.setFullscreen(false)'); await delay(700);
  }
  choreo('need-focus');
  await until(async () => (await state()).focus, 120000);
  await release(); frames.length = 0;
  const held = await armAndWait(`initial-${kind}`);
  // An actual OS transition is required. Never override hasFocus/visibility or dispatch synthetic blur.
  const start = await c.eval('window.__acceptanceFocusEvents.length');
  console.log(`ACTION_REQUIRED ${kind}: switch away with Alt+Tab${kind === 'minimize' ? ' and minimize the app' : ''}.`);
  choreo(`away-${kind}`);
  let lost;
  try {
    // Pass condition is the safety invariant (trusted focus loss), NOT
    // document.visibilityState === 'hidden': Windows Tauri/WebView2 native
    // minimize does not flip the Page Visibility API (stays 'visible').
    lost = await until(async () => {
      const s = await state(); return !s.focus && s;
    }, 120000);
  } catch (error) {
    checks[kind] = { status: 'NOT_REVERIFIED', reason: 'No required native focus transition within timeout', observed: await state() };
    throw error;
  }
  await delay(150); // bounded allowance for the one in-flight MQTT packet
  const boundary = frames.length;
  await delay(1500); // minimized WebViews may throttle background timers to 1 Hz
  const offscreen = frames.slice(boundary);
  const sustained = await state();
  assert(!sustained.focus, 'window regained focus during offscreen observation');
  assert(offscreen.length > 0, 'must observe broker frames after loss');
  assert(offscreen.every(neutral), 'non-neutral frame persisted after loss');
  // Diagnostic only (platform semantics): record what the Page Visibility API
  // actually did during the native minimize, so a future platform change is visible.
  const visibility = await c.eval('({state: document.visibilityState, hidden: document.hidden})');
  if (kind === 'minimize') {
    log('visibility-diagnostic', {
      note: visibility.state === 'hidden'
        ? 'visibilityState entered hidden during native minimize'
        : 'visibilityState remained visible during native minimize (expected WebView2 platform behaviour)',
      ...visibility
    });
  }
  console.log(`ACTION_REQUIRED restore-${kind}: restore/focus the SharkClient window without control keys.`);
  choreo(`restore-${kind}`);
  await until(async () => { const s = await state(); return s.focus && s.visible === 'visible'; }, 120000);
  await delay(1000);
  const restored = await state();
  assert(restored.focus && restored.visible === 'visible', 'focus changed during restoration settling period');
  log('focus-phase', { kind, phase: 'stale', state: restored }); frames.length = 0;
  // Re-establish the injected mouse position after the native focus cycle,
  // then run the stale probes: a repeat keydown and a movement carrying the
  // old left-button bit must not resurrect held input.
  const probeAt = Date.now() - 1000;
  await mouse('mouseMoved', 0); await delay(150);
  await key('keyDown', true); await mouse('mouseMoved', 1); await delay(650);
  assert(frames.length > 0, 'need observed post-refocus frames');
  // The probes must actually reach the page, otherwise the stale-suppression
  // check below would pass vacuously.
  const probes = await c.eval(`window.__mouseTrace.filter(e => e.at > ${probeAt})`);
  assert(probes.some(e => e.t === 'mousemove' && e.bs === 1), 'stale mousemove probe was not delivered to the page');
  assert(probes.some(e => e.t === 'keydown' && e.k === 'w'), 'stale keydown probe was not delivered to the page');
  // Mouse delta from the new move is fresh; only held keys/buttons must stay clear.
  assert(frames.every(f => f.data.keyboardValue === 0 && !f.data.leftButtonDown && !f.data.rightButtonDown && !f.data.midButtonDown), 'stale held input resumed');
  const staleFrames = frames.map(f => f.hex);
  log('focus-phase', { kind, phase: 'fresh', state: await state() });
  await release(); frames.length = 0;
  const fresh = await armAndWait(`fresh-${kind}`);
  await release();
  const events = await c.eval(`window.__acceptanceFocusEvents.slice(${start})`);
  assert(events.some(e => e.trusted && (e.type === 'blur' || e.visible === 'hidden')), 'no trusted focus/visibility event');
  pass(kind, { lost, held, neutralFrames: offscreen.length, staleFrames, fresh, events, inFlightAllowanceMs: 150, visibilityDiagnostic: { ...visibility, visibilityChangeEvents: events.filter(e => e.type === 'visibilitychange').length } });
  activeCheck = undefined;
}

try {
  await startBroker();
  ext = mqtt.connect('mqtt://127.0.0.1:1884', { clientId: 'acceptance-external', connectTimeout: 5000 });
  ext.on('error', error => log('external-error', { message: error.message }));
  ext.on('connect', () => ext.subscribe('KeyboardMouseControl', { qos: 1 }));
  ext.on('message', (topic, payload) => {
    const frame = { topic, hex: payload.toString('hex'), data: decodeControl(payload) };
    frames.push(frame); log('frame', frame);
  });
  await until(() => ext.connected);
  c = await connect();
  c.on('Runtime.consoleAPICalled', p => log('console', { level: p.type, args: p.args.map(a => a.value ?? a.description) }));
  c.on('Runtime.exceptionThrown', p => { exceptions.push(p); log('exception', p); });
  const original = '<script type="module" src="/src/main.ts"></script>';
  const replacement = `<script type="module">
import {DEFAULT_MQTT_CONFIG} from '/src/components/Dashboard/constants.ts';
DEFAULT_MQTT_CONFIG.brokerUrl='mqtt://127.0.0.1:1884'; DEFAULT_MQTT_CONFIG.port=1884;
window.__acceptanceFocusEvents=[];
for(const type of ['blur','focus','visibilitychange']) (type==='visibilitychange'?document:window).addEventListener(type,e=>window.__acceptanceFocusEvents.push({type,trusted:e.isTrusted,focus:document.hasFocus(),visible:document.visibilityState,time:Date.now()}));
window.__mouseTrace=[];
for(const type of ['mousedown','mouseup','pointerdown','mousemove','keydown','keyup'])document.addEventListener(type,e=>{window.__mouseTrace.push({t:e.type,k:e.key,b:e.button,bs:e.buttons,tr:e.isTrusted,at:Date.now()});if(window.__mouseTrace.length>300)window.__mouseTrace.splice(0,150);},true);
await import('/src/main.ts');</script>`;
  c.on('Fetch.requestPaused', p => {
    void (async () => {
      const html = await (await fetch('http://127.0.0.1:1420/', { signal: AbortSignal.timeout(5000) })).text();
      assert(html.includes(original), 'entry HTML changed; refuse unsafe startup');
      await c.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }], body: Buffer.from(html.replace(original, replacement)).toString('base64') });
    })().catch(error => { bootstrapFailure = error; log('bootstrap-error', { message: error.message }); });
  });
  // Keep the guarded entry response active for the lifetime of this test, including accidental reloads.
  await c.send('Fetch.enable', { patterns: [{ urlPattern: 'http://localhost:1420/', resourceType: 'Document', requestStage: 'Request' }] });
  await c.send('Page.navigate', { url: 'http://localhost:1420/' });
  await until(async () => {
    if (bootstrapFailure) throw bootstrapFailure;
    return c.eval('Boolean(document.querySelector("#app")?.__vue_app__ && window.api?.mqtt)');
  });
  await until(async () => (await c.eval('window.api.mqtt.getStatus()')).connected);
  const expectedTopics = await c.eval('(async()=> [...(await import("/src/protocol/season2026.ts")).season2026.mqtt.topics].sort())()');
  await until(() => subscriptions.size === expectedTopics.length);
  assert.deepEqual([...subscriptions].sort(), expectedTopics);
  pass('connect-subscribe', { topics: [...subscriptions].sort() });
  const first = { currentRound: 2, totalRounds: 3, redScore: 10, blueScore: 20, currentStage: 4, stageCountdownSec: 300, stageElapsedSec: 120, isPaused: false };
  const second = { currentRound: 3, totalRounds: 3, redScore: 55, blueScore: 66, currentStage: 5, stageCountdownSec: 42, stageElapsedSec: 478, isPaused: true };
  await publish('08021003180a2014280430ac023878');
  await until(async () => (await getGame()).redScore === 10); assert.deepEqual(await getGame(), first);
  pass('inbound-first', { store: await getGame() });
  for (const hex of ['ffffffffffff', 'deadbeefcafebabe']) {
    await publish(hex); await delay(500); assert.deepEqual(await getGame(), first);
  }
  assert((await c.eval('window.api.mqtt.getStatus()')).connected);
  await publish('08031003183720422805302a38de034001');
  await until(async () => (await getGame()).redScore === 55); assert.deepEqual(await getGame(), second);
  pass('malformed-and-recovery', { store: await getGame() });
  await c.send('Page.bringToFront');
  await until(async () => (await state()).focus);
  frames.length = 0; await arm();
  await until(() => frames.some(f => f.data.keyboardValue === 1 && f.data.leftButtonDown));
  const held = frames.find(f => f.data.keyboardValue === 1 && f.data.leftButtonDown);
  frames.length = 0; await release(); await until(() => frames.some(neutral));
  pass('outbound-control', { held, neutral: frames.find(neutral) });
  await stopBroker();
  await until(async () => !(await c.eval('window.api.mqtt.getStatus()')).connected);
  pass('disconnect', { raw: await c.eval('window.__TAURI_INTERNALS__.invoke("mqtt_get_status")'), shim: await c.eval('window.api.mqtt.getStatus()') });
  subscriptions.clear(); await startBroker();
  await until(async () => (await c.eval('window.api.mqtt.getStatus()')).connected, 45000);
  await until(() => subscriptions.size === expectedTopics.length && ext.connected);
  assert.deepEqual([...subscriptions].sort(), expectedTopics);
  await publish('08021003180a2014280430ac023878');
  await until(async () => (await getGame()).redScore === 10); assert.deepEqual(await getGame(), first);
  pass('reconnect-resubscribe-inbound', { topics: [...subscriptions].sort(), store: await getGame() });
  if (args.includes('--focus')) { await focusCycle('alt-tab'); await focusCycle('minimize'); }
  else checks.focus = { status: 'NOT_REVERIFIED', reason: 'Run with -Focus and perform the requested OS transitions' };
  assert.equal(exceptions.length, 0, 'page runtime exceptions');
  report.status = args.includes('--focus') ? 'PASS' : 'TRANSPORT_PASS_FOCUS_NOT_REVERIFIED';
} catch (error) {
  if (activeCheck) {
    const details = { ...checks[activeCheck], status: checks[activeCheck]?.status === 'NOT_REVERIFIED' ? 'NOT_REVERIFIED' : 'FAILED', error: error.message };
    try {
      details.observed = await state();
      details.events = await c.eval('window.__acceptanceFocusEvents.slice(-50)');
      details.mouseTrace = await c.eval('window.__mouseTrace.slice(-20)');
      details.lastFrames = frames.slice(-8);
    } catch { /* Preserve the original failure if the window exited. */ }
    checks[activeCheck] = details;
  }
  report.status = 'FAILED'; report.error = error.stack; log('FAILED', { error: error.message }); process.exitCode = 1;
} finally {
  try { choreo('done'); } catch { /* evidence dir always exists */ }
  if (c) {
    try { await release(); await c.eval('window.api.mqtt.disconnect()'); } catch (error) { log('cleanup-error', { error: error.message }); }
    c.close();
  }
  if (ext) ext.end(true);
  try { await stopBroker(); } catch (error) { log('cleanup-error', { error: error.message }); }
  report.finishedAt = new Date().toISOString(); save(); console.log(`RESULT ${report.status}: ${path.join(output, 'result.json')}`);
}
