/* The buzzer line, with 15 players: one lightning-fast, one hammering the button. Everyone should get a chance. */
var path = require('path'), fs = require('fs'), assert = require('assert');
var src = ['content.js', 'fruit.js', 'spell.js', 'engine.js'].map(function (f) { return fs.readFileSync(path.join(__dirname, '../src', f), 'utf8'); }).join('\n');
var RC = new Function('module', src + '\nreturn RC;')(undefined);
function night(N, teams, seed) {
  var x = seed; function rnd() { x = (x * 16807) % 2147483647; return x / 2147483647; }
  var E = RC.createEngine(RC.content, { rand: rnd }), now = 1e6, i; E.init('TEST', now);
  function hi(i) { var m = { p: 'p' + i, t: 'hello', name: 'P' + i, ep: 1, av: i % 10, col: i % 8 }; if (!i) { m.h = E.hostKey(); } E.handle(m, now); }
  for (i = 0; i < N; i++) { hi(i); }
  function ctl(c, a) { E.handle({ p: 'p0', t: 'ctl', c: c, a: a }, now); }
  if (teams) { ctl('nteams', { n: teams }); }
  return { E: E, N: N, rnd: rnd, S: function () { return E.state(); }, now: function () { return now; }, step: function (ms) { for (var t = 0; t < ms; t += 100) { now += 100; E.tick(now); } for (i = 0; i < N; i++) { hi(i); } }, ctl: ctl, say: function (p, m) { m.p = p; if (!m.k) { m.k = E.state().k; } E.handle(m, now); } };
}
/* 1. Order of the line, wrong votes, fresh clocks, getting in line late */
var g = night(15, 0, 7); g.ctl('play', { key: 'zoom' });
assert.ok(g.S().intro.ex && g.S().intro.ex.t, 'every game opens with an example');
g.step(1000); g.ctl('next'); assert.strictEqual(g.S().phase, 'zoom_q');
var before = g.S().players.p3.pts;
g.say('p3', { t: 'buzz', early: 1, n: 0 }); assert.strictEqual(g.S().players.p3.pts, before - 50, 'early tap costs 50');
g.say('p3', { t: 'buzz', early: 1, n: 0 }); assert.strictEqual(g.S().players.p3.pts, before - 50, 'one burst of tapping is one penalty');
while (g.now() < g.S().openAt) { g.step(100); }
g.say('p3', { t: 'buzz', dt: 1 }); g.say('p5', { t: 'buzz', dt: 300 }); g.step(700); g.say('p9', { t: 'buzz', dt: 900 }); g.step(600);
assert.strictEqual(g.S().phase, 'zoom_ans'); assert.strictEqual(g.S().turn, 'p5', 'the early tapper does not win even when quickest');
assert.deepStrictEqual(g.S().line, ['p9', 'p3'], 'the early tapper waits at the back');
g.say('p11', { t: 'buzz' }); assert.deepStrictEqual(g.S().line, ['p9', 'p11', 'p3'], 'others can still get in line');
var a = g.E._private().cur.a, wrong = (a + 1) % 4, k1 = g.S().k, pts = g.S().players.p5.pts;
g.say('p5', { t: 'ans', a: wrong });
assert.strictEqual(g.S().turn, 'p9', 'wrong vote: next in line'); assert.notStrictEqual(g.S().k, k1); assert.strictEqual(g.S().players.p5.pts, pts - 100);
assert.ok(g.S().deadline - g.now() === 12000, 'with a fresh clock'); assert.strictEqual(g.S().opts.length, 3, 'the wrong answer is gone');
g.step(12200); assert.strictEqual(g.S().turn, 'p11', 'too slow: next in line'); assert.strictEqual(g.S().players.p9.pts, -100);
g.say('p11', { t: 'ans', a: a }); assert.strictEqual(g.S().phase, 'zoom_reveal'); assert.ok(g.S().players.p11.pts > 0);
/* p5 has had a turn, so on the next picture somebody new goes first even if p5 is quicker */
g.step(1000); g.ctl('next'); while (g.now() < g.S().openAt) { g.step(100); }
g.say('p5', { t: 'buzz', dt: 5 }); g.say('p2', { t: 'buzz', dt: 800 }); g.step(1300); assert.strictEqual(g.S().turn, 'p2');
/* a buzz that was in the air when somebody got picked still joins the line */
g.say('p7', { t: 'buzz', dt: 1500, k: g.E._private().lineK }); assert.ok(g.S().line.indexOf('p7') >= 0);
/* the host can pull the plug at any moment */
g.ctl('menu'); assert.strictEqual(g.S().phase, 'menu');
/* 2. Who gets the floor over many nights: p1 always quickest, p2 hammers the button */
function spread(teams) {
  var up = {}, i, n; for (n = 1; n <= 40; n++) {
    var h = night(15, teams, n * 977); h.ctl('play', { key: 'zoom' }); h.step(1000); h.ctl('next');
    var guard = 0; while (/zoom/.test(h.S().phase) && guard++ < 3000) {
      var S = h.S();
      if (S.phase === 'zoom_q' && h.now() < S.openAt) { h.say('p2', { t: 'buzz', early: 1, n: 0 }); }
      if (S.phase === 'zoom_q' && h.now() >= S.openAt && !S.bzw) { for (i = 0; i < 15; i++) { if (i === 1 || i === 2 || h.rnd() < 0.35) { h.say('p' + i, { t: 'buzz', dt: i === 1 ? 20 : (i === 2 ? 1 : 200 + Math.floor(h.rnd() * 700)) }); } } }
      if (S.phase === 'zoom_ans' && S.k !== h.lk) { h.lk = S.k; up[S.turn] = (up[S.turn] || 0) + 1; h.say(S.turn, { t: 'ans', a: h.rnd() < 0.4 ? h.E._private().cur.a : S.opts[0].i }); }
      if (S.phase === 'zoom_reveal') { h.step(1000); h.ctl('next'); }
      h.step(200);
    }
    assert.ok(guard < 3000, 'zoom game got stuck');
  }
  return up;
}
[0, 3].forEach(function (t) {
  var up = spread(t), tot = 0, k; for (k in up) { tot += up[k]; }
  var share = function (p) { return Math.round(100 * (up[p] || 0) / tot); };
  console.log((t ? t + ' teams' : 'no teams') + ': ' + tot + ' turns; quickest finger ' + share('p1') + '%, button masher ' + share('p2') + '%, people who got turns: ' + Object.keys(up).length);
  assert.ok(Object.keys(up).length >= 14, 'everybody who waits for green gets turns'); assert.ok(share('p1') <= 20 && share('p2') <= 7, 'nobody hogs the floor');
});
/* 3. Weirdest Fruit */
var fr = night(4, 0, 5); fr.ctl('play', { key: 'fruit' }); fr.step(1000); fr.ctl('next');
[['p0', 'appel'], ['p1', 'rambootan'], ['p2', 'carrot'], ['p3', 'jabuticaba']].forEach(function (x) { fr.say(x[0], { t: 'cr', text: x[1] }); });
var S = fr.S(); assert.strictEqual(S.phase, 'cr_reveal'); assert.strictEqual(S.cr.rows[0].name, 'Jabuticaba'); assert.strictEqual(S.cr.rows[0].pts, 134);
S.cr.rows.forEach(function (r) { console.log('  ' + r.text + ' -> ' + (r.name || r.why) + ' ' + r.pts); });
fr.step(1000); fr.ctl('next'); [['p0', 'apple'], ['p1', 'lichi'], ['p2', 'tomatto'], ['p3', 'mangoo steen']].forEach(function (x) { fr.say(x[0], { t: 'cr', text: x[1] }); });
fr.S().cr.rows.forEach(function (r) { console.log('  ' + r.text + ' -> ' + (r.name || r.why) + ' ' + r.pts); });
assert.ok(/said already/.test(fr.S().cr.rows.filter(function (r) { return r.p === 'p0'; })[0].why), 'no repeats');
var sloppy = { 'pinapple': 'Pineapple', 'pomagranite': 'Pomegranate', 'canteloupe': 'Cantaloupe', 'guanabana': 'Soursop', 'durrian': 'Durian', 'strawbery': 'Strawberry', 'kumkwat': 'Kumquat', 'persimon': 'Persimmon', 'avacado': 'Avocado', 'lychees': 'Lychee', 'akai': 'Acai', 'cherrys': 'Cherry', 'dragonfruit': 'Dragon fruit', 'mangos': 'Mango', 'pears': 'Pear', 'maracuya': 'Passion fruit', 'tamarindo': 'Tamarind', 'buddas hand': 'Buddhas hand', 'carambolla': 'Starfruit', 'limes': 'Lime', 'figs': 'Fig', 'plums': 'Plum', 'jaca': 'Jackfruit' }, bad = [];
for (var q in sloppy) { var r = fr.E._crMatch(RC.content.fruit, q); if (r.name !== sloppy[q]) { bad.push(q + ' -> ' + (r.name || r.why || r.st)); } }
['dog', 'table', 'water', 'chicken', 'cheese', 'bread', 'banjo', 'james', 'france', 'lamp', 'spaghetti', 'coffee', 'sugar', 'burger'].forEach(function (w) { var r = fr.E._crMatch(RC.content.fruit, w); if (r.st === 'ok') { bad.push(w + ' accepted as ' + r.name); } });
console.log('spelling misses:', bad.length ? bad : 'none');
/* 4. Running order and score fixes belong to the host alone */
var o = night(3, 0, 9); o.ctl('queue', { op: 'add', key: 'fruit' }); o.ctl('queue', { op: 'add', key: 'zoom' }); o.ctl('queue', { op: 'up', key: 'zoom' });
o.E.handle({ p: 'p1', t: 'ctl', c: 'queue', a: { op: 'del', key: 'zoom' } }, o.now()); assert.deepStrictEqual(o.S().queue, ['zoom', 'fruit']);
o.ctl('play', { key: 'zoom' }); assert.deepStrictEqual(o.S().queue, ['fruit']); o.ctl('adjp', { p: 'p1', d: 50 }); assert.strictEqual(o.S().players.p1.pts, 50);
var looks = {}; var L = night(15, 0, 3); for (var i in L.S().players) { var p = L.S().players[i]; looks[p.av + '/' + p.col] = 1; } assert.strictEqual(Object.keys(looks).length, 15, 'fifteen different characters');
assert.strictEqual(bad.length, 0); console.log('buzzer, fruit, running order: all checks passed');
