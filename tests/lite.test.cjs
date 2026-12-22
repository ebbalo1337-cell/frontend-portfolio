// Run from repository root: node --test tests/lite.test.cjs
// No browser or extra packages: DOM, keyboard defaults and animation timing are simulated.
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');

const source = readFileSync(process.env.LITE_HTML || resolve(__dirname, '../lite.html'), 'utf8');
const script = source.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script, 'The demo script must exist');

function createDemo(query) {
  const buttons = ['←', 'Старт', '→'].map(textContent => ({ textContent }));
  let draws = 0, sequence = 0;
  let frames = new Map();
  const canvas = new Proxy({
    fillRect(x, y, w, h) { if (x === 0 && y === 0 && w === 640 && h === 420) draws++; }
  }, {
    get: (object, key) => key in object ? object[key] : () => {},
    set: (object, key, value) => (object[key] = value, true)
  });
  const sandbox = vm.createContext({
    document: {
      querySelector: selector => selector === 'canvas' ? { getContext: () => canvas } : {},
      querySelectorAll: selector => selector === 'button' ? buttons : []
    },
    location: { search: query },
    requestAnimationFrame: fn => (frames.set(++sequence, fn), sequence),
    cancelAnimationFrame: id => frames.delete(id)
  });
  vm.runInContext(script, sandbox);
  const state = () => vm.runInContext('({lane, live, score, y, end, enemy, good})', sandbox);
  function tick(time) {
    const current = [...frames.values()];
    frames.clear();
    current.forEach(fn => fn(time));
  }
  function key(code, { button = -1, repeat = false } = {}) {
    let prevented = false;
    sandbox.onkeydown({
      code, repeat,
      target: { closest: () => button >= 0 ? buttons[button] : null },
      preventDefault: () => { prevented = true; }
    });
    // Model a focused button's native Space activation when not cancelled.
    if (!prevented && code === 'Space' && button >= 0 && !repeat) buttons[button].onclick();
    return { prevented, ...state() };
  }
  return { buttons, state, tick, key, queued: () => frames.size, draws: () => draws };
}

for (const mode of ['kairo', 'eclipse']) {
  test(mode + ': idle screen renders once without a continuous loop', () => {
    const demo = createDemo('?' + mode);
    assert.equal(demo.draws(), 1);
    assert.equal(demo.queued(), 0);
    demo.tick(1000);
    assert.equal(demo.draws(), 1);
  });

  test(mode + ': keyboard starts play, focused arrows move, and Space pauses', () => {
    const demo = createDemo('?' + mode);
    assert.equal(demo.key('Space').live, true);
    assert.equal(demo.queued(), 1);
    let state = demo.key('Space', { button: 0 });
    assert.equal(state.prevented, false);
    assert.equal(state.live, true);
    assert.equal(state.lane, 0);
    state = demo.key('Space', { button: 2 });
    assert.equal(state.lane, 1);
    assert.equal(state.live, true);
    assert.equal(demo.key('ArrowRight').lane, 2);
    assert.equal(demo.key('ArrowRight').lane, 2);
    assert.equal(demo.key('Space', { repeat: true }).live, true);
    assert.equal(demo.key('Space').live, false);
    assert.equal(demo.queued(), 0);
  });

  test(mode + ': pause stops drawing and resume does not jump', () => {
    const demo = createDemo('?' + mode);
    demo.buttons[1].onclick();
    demo.tick(100);
    demo.tick(116);
    assert.ok(demo.state().y > 0);
    demo.buttons[1].onclick();
    const before = { y: demo.state().y, frames: demo.draws() };
    demo.tick(10000);
    assert.equal(demo.queued(), 0);
    assert.equal(demo.draws(), before.frames);
    assert.equal(demo.state().y, before.y);
    demo.buttons[1].onclick();
    assert.equal(demo.queued(), 1);
    demo.tick(20000);
    assert.equal(demo.state().y, before.y);
    demo.tick(20016);
    assert.ok(demo.state().y > before.y);
  });

  test(mode + ': collision stops animation and restart resets game state', () => {
    const demo = createDemo('?' + mode);
    demo.buttons[1].onclick();
    demo.buttons[0].onclick();
    assert.equal(demo.state().lane, 0);
    for (let time = 0; time <= 10000 && demo.state().live; time += 45) demo.tick(time);
    assert.equal(demo.state().end, true);
    assert.equal(demo.state().live, false);
    assert.equal(demo.buttons[1].textContent, 'Заново');
    assert.equal(demo.queued(), 0);
    demo.buttons[1].onclick();
    const restarted = demo.state();
    assert.equal(restarted.live, true);
    assert.equal(restarted.end, false);
    assert.equal(restarted.lane, 1);
    assert.equal(restarted.enemy, 0);
    assert.equal(restarted.score, 0);
    assert.equal(restarted.y, 0);
    assert.equal(demo.queued(), 1);
  });
}
