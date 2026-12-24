/* Lists everything Ace can say, as short pieces to record. Prints JSON: [{k: key, t: text to read}]. See host.js for how they are joined up. */
var fs = require('fs'), path = require('path');
var C = require('../src/content.js').content, H = require('../src/host.js').host, RC = { host: H };
var out = {}, order = [];
function put(key, text) { if (!key || out[key]) { return; } out[key] = text; order.push(key); }
function tidy(t) { return H.abbr(t).replace(/\s+/g, ' ').replace(/^[\s,;:]+|[\s]+$/g, ''); }
function whole(text) { H.sentences(text).forEach(function (s) { put(H.norm(s), tidy(s)); }); }        // fixed text: one clip a sentence
function mid(t) { t = tidy(t).replace(/[,;:.!?]+$/, ''); put(H.norm(t), t + ','); }                    // more words follow
function end(t) { t = tidy(t); if (!/[.!?]$/.test(t)) { t += '.'; } put(H.norm(t) + ' .', t); }        // last words of a sentence
function both(t) { mid(t); end(t); }
function tpl(text) { // a line with {n}, {k}... in it: record what is between them
  H.sentences(text).forEach(function (s) {
    if (!/\{/.test(s)) { return whole(s); }
    var p = s.split(/\{\w+\}/);
    p.forEach(function (x, i) { if (!H.norm(x)) { return; } if (i === p.length - 1) { end(x.replace(/^[\s,;:]+/, '')); } else { mid(x); } });
  });
}
var SMALL = { stuckLast: [3, 15], coldStreak: [3, 15], hotStreak: [3, 15], dropped: [3, 14], climbed: [3, 14], headcount: [1, 24], nagMany: [4, 24], closeRace: 0 };
var TURNS = ['pick a category', 'pick a letter', 'vote'];
whole('Sound check. I am Ace, your host. If you can hear me, we are good to go. This is a sound test. If you can hear me, the sound works. Hello! Ace here. This is how I sound now. Oh dear, somebody just answered carrot. I shall be speaking from this phone. Do turn me up.');
Object.keys(C.lines).forEach(function (key) {
  C.lines[key].forEach(function (t) {
    var i;
    if (key === 'askMore') { [5, 3].forEach(function (k) { C.rounds.forEach(function (r) { tpl(t.replace(/\{k\}/g, k).replace(/\{t\}/g, r.title)); }); }); }
    else if (key === 'nagTurn') { TURNS.forEach(function (d) { tpl(t.replace(/\{do\}/g, d)); }); }
    else if (SMALL[key] && /\{k\}/.test(t)) { tpl(t); for (i = SMALL[key][0]; i <= SMALL[key][1]; i++) { tpl(t.replace(/\{k\}/g, i)); } }
    else if (key === 'closeRace' || key === 'belowZero') { tpl(t); for (i = 10; i <= (key === 'closeRace' ? 60 : 500); i += (key === 'closeRace' || i < 100 ? 10 : 50)) { tpl(t.replace(/\{k\}/g, i)); } }
    else { tpl(t); }
  });
});
mid(H.FRIEND); end(H.FRIEND); mid('Host'); end('Host'); mid('Nobody'); end('Nobody');
// the engine's own sentences
['In last place, {n}.', '{n}, start it when you are ready.', '{n}, pick the next game.', '{n}, pick the first game.', '{n} wins!', '{n} win!', 'It is a tie at the top!', 'It is a tie!', 'Nobody voted.', 'Type your best guess.',
  'Exactly right, {n}.', 'Closest: {n}.', 'First in: {n}.', 'Type one answer.', 'The most obscure right answer wins.', 'Some answers are not on my sheet.', 'The judge decides.', 'Everybody said {a}.',
  'The most obscure answer: {a}, from {n}.', 'A tie for most obscure: {n}, with {p} points each.', '{n}, you got that right, so the board is yours.', 'Pick a category on your phone.', '{n}, you start.', 'Nobody got that one.',
  '{n}, it is your turn.', 'Everyone, answer on your phone.', 'Everyone else, keep looking.', 'Where in the world is this?', 'Wait for green, then buzz.', 'Five misses. Oh dear, oh dear.', 'Pick your top five on your phone, most popular first.',
  'This one is worth double.', 'Survey says!', '{n} tie for the best ballot.', '{n} and {n} tie for the best ballot.', 'Nobody sent a fact, so we skip this one.', 'Four things about {n}.', 'Only one is true.', '{n}, keep a straight face.',
  '{n} fooled every single one of you!', 'Do you people even talk to each other?', 'Everybody knew it.', '{n}, you are an open book, darling.', '{n} got it first!', 'Ten seconds for everyone else.', '{n} wants to solve!',
  'The family says: {n}!', 'The family says: {n} and {n}!', 'The answer is {a}.', 'True or false?', 'Which decade?', 'The rest is on the screen.', 'Read all four on the screen, then vote.'].forEach(tpl);
whole('Everybody, look at your phone. Type one true thing about yourself that most people in this room do not know. Start it with the word I. Keep it short, and keep it secret.');
var i, j;
for (i = 1; i <= 24; i++) { whole(i + ' of you got it.'); whole(i + (i === 1 ? ' player' : ' players') + ' got it.'); whole(i + (i === 1 ? ' person' : ' people') + ' knew it.'); tpl('{n} fooled ' + i + '.'); whole('The points are split ' + i + ' ways.'); if (i > 3) { whole(i + ' of you tie for the best ballot.'); mid(i + ' players'); } }
for (i = 0; i <= 5; i++) { tpl('{n} has the best ballot, with ' + i + ' in exactly the right place.'); whole('Picture ' + (i + 1) + '.'); whole('Puzzle ' + (i + 1) + '.'); }
'ABCD'.split('').forEach(function (x) { whole('The true one is ' + x + '.'); whole(x + '.'); });
// every game's rules and example
C.rounds.forEach(function (r) { whole(r.title + '.'); whole('Coming up next: ' + r.title + '.'); whole(r.how.join(' ')); if (r.ex) { whole(r.ex.q); whole(r.ex.q + ' ' + (r.ex.t || '')); if (r.ex.t) { whole(r.ex.t); } } });
// every question and answer
function fmt(n, y) { return y ? String(n) : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
C.votes.concat(C.decades).concat([].concat.apply([], C.board.map(function (b) { return [].concat.apply([], b.levels); }))).forEach(function (q) { whole(q.q); whole('The answer is ' + q.o[0] + '.'); if (q.f) { whole(q.f); } });
C.tf.forEach(function (q) { whole(q.q); if (q.f) { whole(q.f); } }); whole('The answer is True.'); whole('The answer is False.');
C.board.forEach(function (b) { [100, 200, 300, 400].forEach(function (v) { whole(b.name + ' for ' + v + '.'); }); });
C.likely.forEach(function (t) { whole('Who is most likely to ' + t + '?'); });
C.numbers.forEach(function (q) { whole(q.q); whole('The answer is ' + fmt(q.a, q.y) + '.'); });
C.words.forEach(function (w) { whole('The hint is: ' + w.h + '.'); whole('The word was ' + w.w.toLowerCase() + '.'); }); whole('Unscramble the word.');
C.phrases.forEach(function (p) { whole('The hint is: ' + p.h + '.'); whole(p.t.toLowerCase() + '!'); whole('The phrase was: ' + p.t.toLowerCase() + '.'); });
C.zoom.forEach(function (z) { whole(z.o[0] + '.'); whole('The answer: ' + z.o[0] + '.'); });
C.surveys.forEach(function (s) { whole('We asked 1,000 people: ' + s.q); var a = s.a.slice().sort(function (x, y) { return y[1] - x[1]; }); ['And the top answer', 'Two', 'Three', 'Four', 'Number five'].forEach(function (w, n) { whole(w + ': ' + a[n][0] + (n ? '.' : '!')); }); });
C.crillion.forEach(function (c) { whole(c.q); });
// numbers
for (i = 0; i <= 100; i++) { both(String(i)); if (i && i < 100) { both('and ' + i); } }
for (i = 110; i <= 1500; i += 10) { both(String(i)); } for (i = 1; i <= 9; i++) { both(String(i * 100)); both(String(i * 1000)); }
for (i = 10; i <= 30; i++) { both(String(i * 1000)); }
for (i = 10; i <= 1500; i += 10) { end(i + ' points'); }
both('points');
// names
var N = path.join(__dirname, 'names_extra.txt'), names = fs.readFileSync(N, 'utf8').split(/\s+/).filter(Boolean);
if (process.argv[2]) { ['female', 'male'].forEach(function (s) { names = names.concat(fs.readFileSync(process.argv[2] + '/dist.' + s + '.first', 'utf8').split('\n').slice(0, 420).map(function (l) { return l.split(/\s+/)[0].toLowerCase(); })); }); }
var OK = { ed: 1 };
names.filter(Boolean).forEach(function (n) { both(n.charAt(0).toUpperCase() + n.substring(1)); });
// answers people give, for the jokes
C.votes.concat(C.decades).concat([].concat.apply([], C.board.map(function (b) { return [].concat.apply([], b.levels); }))).forEach(function (q) { q.o.slice(1).forEach(both); }); both('True'); both('False');
C.surveys.forEach(function (s) { s.a.forEach(function (a) { mid(a[0]); }); });
C.crillion.forEach(function (c) { c.a.forEach(function (a) { mid(a[0]); if (a[1] >= 8) { end(a[0]); } }); });
var seen = {}; order.forEach(function (k) { var h = H.hash(k); if (seen[h]) { throw new Error('two pieces share a name: ' + k + ' / ' + seen[h]); } seen[h] = k; });
module.exports = order.map(function (k) { return { k: k, id: H.hash(k), t: out[k] }; });
if (require.main === module) { console.log(JSON.stringify(module.exports)); }
