/* Live Ace. When the owner's phone switches it on, the TV sends a short report of what just happened to a private service,
   which writes a joke about it and sends back sound in Ace's own voice. If it is slow or off, the recorded jokes are used.
   The service's address is not in this page: it comes from the owner's phone and must match C.aceId. */
RC.sha256 = function (str) {
  var K = [], H = [], i, j, n = 2, c = 0, f = function (x) { return ((x - Math.floor(x)) * 4294967296) | 0; };
  while (c < 64) { for (i = 2; i * i <= n; i++) { if (n % i === 0) { break; } } if (i * i > n) { if (c < 8) { H[c] = f(Math.pow(n, 0.5)); } K[c++] = f(Math.pow(n, 1 / 3)); } n++; }
  str = unescape(encodeURIComponent(str)); var L = str.length, W = [], N = ((L + 8) >> 6) + 1; for (i = 0; i < N * 16; i++) { W[i] = 0; }
  for (i = 0; i < L; i++) { W[i >> 2] |= str.charCodeAt(i) << (24 - (i % 4) * 8); } W[L >> 2] |= 0x80 << (24 - (L % 4) * 8); W[N * 16 - 1] = L * 8;
  function r(x, k) { return (x >>> k) | (x << (32 - k)); }
  for (i = 0; i < W.length; i += 16) {
    var w = W.slice(i, i + 16), a = H.slice(0), t1, t2;
    for (j = 0; j < 64; j++) {
      if (j > 15) { var x = w[j - 15], y = w[j - 2]; w[j] = (w[j - 16] + (r(x, 7) ^ r(x, 18) ^ (x >>> 3)) + w[j - 7] + (r(y, 17) ^ r(y, 19) ^ (y >>> 10))) | 0; }
      t1 = (a[7] + (r(a[4], 6) ^ r(a[4], 11) ^ r(a[4], 25)) + ((a[4] & a[5]) ^ (~a[4] & a[6])) + K[j] + w[j]) | 0;
      t2 = ((r(a[0], 2) ^ r(a[0], 13) ^ r(a[0], 22)) + ((a[0] & a[1]) ^ (a[0] & a[2]) ^ (a[1] & a[2]))) | 0;
      a = [(t1 + t2) | 0, a[0], a[1], a[2], (a[3] + t1) | 0, a[4], a[5], a[6]];
    }
    for (j = 0; j < 8; j++) { H[j] = (H[j] + a[j]) | 0; }
  }
  return H.map(function (h) { return ('00000000' + (h >>> 0).toString(16)).slice(-8); }).join('');
};

/* What just happened, in plain words, for the joke writer. */
RC.sceneReport = function (S, P, t0) {
  function nm(id) { return S.players[id] ? S.players[id].n : 'someone'; }
  var out = [], ph = S.phase, wrong = [], n = 0, i, best = 0;
  S.order.forEach(function (id) { if (S.players[id]) { n++; } });
  function head(a, w) { out.push('Game: ' + S.rt + (a && a.n ? ', ' + w + ' ' + a.n + ' of ' + a.of : '') + '. ' + (S.solo ? 'Everyone plays for themselves. ' : 'Teams. ') + n + ' players.'); }
  function sec(at) { return t0 && at > t0 ? ', took ' + Math.max(1, Math.round((at - t0) / 1000)) + ' s' : ''; }
  function votes(v, opts, right, skip) {
    out.push('What they did:');
    S.order.forEach(function (id) {
      if (!S.players[id] || id === skip) { return; } var x = v[id]; if (!x) { out.push('- ' + nm(id) + ': no answer'); return; }
      out.push('- ' + nm(id) + ': ' + opts[x.a] + (x.a === right ? ', right' : ', WRONG') + sec(x.at)); if (x.a !== right) { wrong.push([nm(id), opts[x.a]]); }
    });
  }
  if (ph === 'vote_reveal') { head(S.q, 'question'); out.push('Question: ' + (P.vkind === 'tf' ? 'True or false? ' : P.vkind === 'decade' ? 'Which decade? ' : '') + P.cur.q, 'Right answer: ' + P.cur.o[P.cur.a] + (P.cur.f ? ' (' + P.cur.f + ')' : '')); votes(P.votes, P.cur.o, P.cur.a); }
  else if (ph === 'board_reveal') { head(S.bq, 'pick'); out.push('Category: ' + S.q.cat + ' for ' + S.q.val, 'Question: ' + P.cur.q, 'Right answer: ' + P.cur.o[P.cur.a]); votes(P.bans, P.cur.o, P.cur.a); }
  else if (ph === 'fam_rv') { head(S.fq, 'person'); out.push('Everyone guessed which of four facts about ' + S.fq.name + ' is true. ' + S.fq.name + ' typed the true one.', 'True: ' + P.cur.o[P.cur.a], 'Made up by the game: ' + P.cur.o.filter(function (x, k) { return k !== P.cur.a; }).join(' / ')); votes(P.votes, P.cur.o, P.cur.a, S.fq.who); out.push('Be warm about the true fact: tease the ones who fell for a false one.'); wrong = []; }
  else if (ph === 'num_reveal') { var it = P.nq[S.ni]; head(S.nm, 'question'); out.push('Question: ' + it.q, 'Right answer: ' + S.rv.a, 'Closest wins: ' + (S.rv.who || 'nobody'), 'What they guessed:'); S.order.forEach(function (id) { if (S.players[id]) { var g = P.ng[id]; out.push('- ' + nm(id) + ': ' + (g ? g.v + sec(g.at) : 'no answer')); if (g && Math.abs(g.v - it.a) > Math.abs(it.a) * 0.6) { wrong.push([nm(id), g.v]); } } }); }
  else if (ph === 'cr_reveal') { head(S.cr, 'question'); out.push('The most obscure correct answer wins.', 'Question: ' + S.cr.text, 'What they typed:'); S.cr.rows.forEach(function (r) { out.push('- ' + r.n + ': ' + (r.name || r.text) + (r.st === 'ok' ? ', accepted, ' + (r.tier || '').toLowerCase() + ', ' + r.pts + ' points' + (r.crown ? ', the winner' : '') : ', NOT ACCEPTED' + (r.why ? ' (' + r.why + ')' : ''))); if (r.st !== 'ok') { wrong.push([r.n, r.text]); } }); }
  else if (ph === 'feud_reveal') { head(S.f, 'survey'); out.push('We asked 1,000 people: ' + S.f.q, 'Real top five in order: ' + S.f.slots.map(function (x) { return x.text; }).join(', '), 'What each put in their top five, in order:'); S.f.rows.forEach(function (r) { out.push('- ' + nm(r.p) + ': ' + r.a.map(function (a) { return S.f.o[a]; }).join(', ') + '. ' + r.on + ' on the board, ' + r.ex + ' in the exact place, ' + r.pts + ' points'); if (r.m[0] === 0) { wrong.push([nm(r.p), S.f.o[r.a[0]] + ' at number one']); } }); }
  else if (ph === 'ml_reveal') { head(S.ml, 'question'); out.push(S.ml.text, 'Votes:'); S.order.forEach(function (id) { if (S.players[id] && P.mv[id]) { out.push('- ' + nm(id) + ' voted for ' + (P.mv[id] === id ? 'THEMSELVES' : nm(P.mv[id]))); } }); out.push('The family chose: ' + (S.rv.win.join(' and ') || 'nobody') + '. Totals: ' + S.rv.top.map(function (x) { return x.n + ' ' + x.c; }).join(', ')); if (S.rv.win.length) { wrong.push([S.rv.win.join(' and '), S.ml.text.replace(/^Who is most likely to |\?$/g, ''), 'was voted most likely to']); } }
  else if (ph === 'zoom_reveal') { head(S.z, 'picture'); out.push('A blurry photo of a famous place slowly came into view. It was: ' + S.rv.text, S.rv.who ? S.rv.who + ' got it for ' + S.rv.val + ' points' : 'Nobody got it', 'Wrong places guessed out loud: ' + (S.wrong.map(function (a) { return P.cur.o[a]; }).join(', ') || 'none')); (P.liveWrong || []).forEach(function (x) { out.push('- ' + x[0] + ' ' + x[1]); wrong.push([x[0], x[1], '']); }); }
  else if (ph === 'phrase_reveal') { head(S.ph, 'puzzle'); out.push('A hangman phrase. It was: ' + S.rv.text.toLowerCase() + '. Hint: ' + S.ph.hint, S.rv.who ? S.rv.who + ' solved it' : 'Nobody solved it: five misses', 'Letters tried: ' + (S.used || 'none').split('').join(' ')); (P.liveWrong || []).forEach(function (x) { out.push('- ' + x[0] + ' tried to solve it and said: ' + x[1]); wrong.push(x); }); }
  else if (ph === 'scr_reveal') { head(S.ws, 'word'); out.push('Scrambled word: ' + S.ws.mix + '. It was ' + P.word.toLowerCase() + '. Hint: ' + S.ws.hint, 'Solved by, in order: ' + (S.ws.done.join(', ') || 'nobody at all')); }
  else if (ph === 'final') { out.push('The night is over. ' + n + ' players.', S.solo ? 'Winner: ' + S.fin.champ : 'Winning team: ' + (S.fin.winner < 0 ? 'a tie' : S.teams[S.fin.winner].name) + '. Best player: ' + S.fin.mvp, 'Give a closing toast that crowns the winner with a backhanded compliment and is kind to last place. One earlier moment from tonight, if you have one.'); }
  else if (ph === 'intro') { out.push('The show is about to start. The players in the room: ' + S.order.filter(function (id) { return S.players[id]; }).map(nm).join(', ') + '.', 'First game: ' + S.rt + '.', 'Greet the room, and pick on one or two of them by name for turning up. You know nothing about them except their names, so do not invent anything about them, and make no jokes about the names themselves.'); }
  // the table
  if (ph !== 'intro') {
    var rk = S.order.filter(function (id) { return S.players[id]; }).map(function (id) { return { id: id, n: nm(id), pts: S.players[id].pts }; }); rk.sort(function (a, b) { return b.pts - a.pts; });
    var tr = P.tr || {}; out.push('Leaderboard now:');
    rk.forEach(function (x, k) {
      var o = tr[x.id], g = o ? x.pts - o.pts : 0, ex = [];
      if (o) { ex.push((g >= 0 ? '+' : '') + g); if (o.rank !== k) { ex.push('was ' + (o.rank + 1) + ordi(o.rank + 1)); } if (g <= 0 && o.cold >= 1) { ex.push('nothing scored ' + (o.cold + 1) + ' times running'); } if (g > 0 && o.hot >= 2) { ex.push('scored ' + (o.hot + 1) + ' times running'); } if (k === rk.length - 1 && o.low >= 1) { ex.push('last ' + (o.low + 1) + ' times running'); } }
      out.push((k + 1) + '. ' + x.n + (S.solo ? '' : ' (' + S.teams[S.players[x.id].t].name + ')') + ' ' + x.pts + (ex.length ? ' (' + ex.join(', ') + ')' : ''));
    });
    if (!S.solo) { out.push('Team scores: ' + S.teams.map(function (t) { return t.name + ' ' + t.score; }).join(', ')); }
  }
  function ordi(k) { return k % 10 === 1 && k !== 11 ? 'st' : k % 10 === 2 && k !== 12 ? 'nd' : k % 10 === 3 && k !== 13 ? 'rd' : 'th'; }
  if (wrong.length) { var w = wrong[Math.floor(Math.random() * wrong.length)]; out.push('REMEMBER: in ' + S.rt + ', ' + w[0] + ' ' + (w[2] == null ? 'said ' : w[2] ? w[2] + ' ' : '') + w[1]); }
  return out.join('\n').substring(0, 5800);
};

/* The TV's side. o: {E, state(), ctx(), names(), changed()} */
RC.liveTV = function (o) {
  var C = RC.content, H = RC.host, me = '', st = 'off', host = '', last = null, t0 = 0, k0 = '', learned = {}, seenWrong = 0, misses = 0, wakeT = 0, lastUse = 0, lastPing = 0;
  (function () { var a = 'abcdefghijkmnpqrstuvwxyz23456789', i, r = []; try { r = window.crypto.getRandomValues(new Uint8Array(32)); } catch (e) { } for (i = 0; i < 32; i++) { me += a.charAt((r[i] == null ? Math.floor(Math.random() * 256) : r[i]) % 32); } })();
  var mine = RC.sha256(me);
  function set(x) { if (st !== x) { st = x; o.changed(); } }
  function call(path, body, type, ms, cb) {
    try {
      var x = new XMLHttpRequest(); x.open(body ? 'POST' : 'GET', 'https://' + host + path, true); if (type) { x.responseType = type; } x.timeout = ms;
      x.onload = function () { if (x.status === 402) { set('cap'); } else if (x.status === 503) { set('wake'); ping(); } cb(x.status === 200 ? (type ? x.response : x.responseText) : null); };
      x.onerror = x.ontimeout = function () { cb(null); }; x.send(body ? JSON.stringify(body) : null);    // sent as plain text, so old browsers need no permission round trip
    } catch (e) { cb(null); }
  }
  function ping() {
    if (wakeT) { return; }
    wakeT = setTimeout(function () { wakeT = 0; if (st !== 'wake') { return; } call('/health', null, '', 60000, function (t) { var j = null; try { j = JSON.parse(t); } catch (e) { } if (j && j.ready) { misses = 0; set('on'); lastUse = Date.now(); names(); } else if (j && j.boot === 'failed') { set('err'); } else { ping(); } }); }, 2500);
  }
  function names() { // names that were never recorded: ask for them once
    var S = o.state(), ctx = o.ctx(), want = []; if (st !== 'on' || !ctx || !H.ready() || !S) { return; }
    o.names().forEach(function (n) { if (!learned[n] && !H.knows(n) && want.length < 4) { learned[n] = 1; want.push(n); } }); if (!want.length) { return; }
    var items = []; want.forEach(function (n) { items.push(n + ',', n + '.'); });
    call('/say', { s: me, items: items }, '', 30000, function (t) {
      var j; try { j = JSON.parse(t); } catch (e) { return; } if (!j) { return; }
      want.forEach(function (n, i) { H.decode(ctx, j.a[2 * i], function (c) { H.learn(H.norm(n), c); }); H.decode(ctx, j.a[2 * i + 1], function (c) { H.learn(H.norm(n) + ' .', c); }); });
    });
  }
  function fakes(id, f) {
    var text = f.text, S = o.state(); lastUse = Date.now();
    call('/fakes', { s: me, name: S.players[id] ? S.players[id].n : '', fact: text, kid: f.kid }, '', 20000, function (t) { var j; try { j = JSON.parse(t); } catch (e) { } if (j && j.f) { o.E.fakes(id, text, j.f); } });
  }
  function ask(kind) { // one report out, one or two jokes back; each arrives sentence by sentence
    var S = o.state(), ctx = o.ctx(), job = { q: S.phase, round: S.round, now: null, table: null, dead: false, w: [] };
    lastUse = Date.now();
    function poke() { job.w.forEach(function (f) { f(); }); }
    call('/joke', { s: me, kind: kind, r: RC.sceneReport(S, o.E._private(), t0) }, '', 16000, function (t) {
      var j; try { j = JSON.parse(t); } catch (e) { } if (!j || !j.n || !j.n.now) { job.dead = true; if (st === 'on' && ++misses >= 4) { misses = 0; set('wake'); ping(); } poke(); return; }
      misses = 0; job.now = []; job.nowN = j.n.now; job.tableN = j.n.table || 0; job.table = [];
      function part(k, i) {
        if (i >= j.n[k]) { return; }
        call('/part?s=' + me + '&id=' + j.id + '&k=' + k + '&i=' + i, null, 'arraybuffer', 16000, function (d) { H.decode(ctx, d, function (c) { job[k][i] = c || { b: null }; poke(); part(k, i + 1); }); });
      }
      H.decode(ctx, j.first, function (c) { job.now[0] = c || { b: null }; poke(); part('now', 1); if (j.n.table) { part('table', 0); } });
    });
    return job;
  }
  /* put a joke on the end of the line being spoken; "late" runs once if it does not come in time */
  function play(line, job, k, waitMs, late, done) {
    var i = 0, over = false, timer = null, quiet = 0;
    function more() {
      if (over || !job[k]) { return; }
      while (job[k][i]) { if (job[k][i].b) { H.moreClip(line, job[k][i], i + 1 < job[k + 'N'] ? 380 : 250); } i++; }
      if (i && i >= job[k + 'N']) { fin(true); }
    }
    function fin(ok) { if (over) { return; } over = true; clearInterval(timer); if (!ok && !i) { late(); } if (done) { done(); } }
    job.w.push(function () { if (job.dead) { fin(false); } else { more(); } }); more(); if (job.dead) { fin(false); }
    if (!over) { timer = setInterval(function () { if (line.my !== H.turn()) { over = true; clearInterval(timer); return; } if (H.left() > 0.15 || H.pending()) { quiet = 0; return; } quiet += 200; if (quiet >= (i ? 5000 : waitMs)) { fin(false); } }, 200); }
  }
  return {
    pub: function () { return { h: mine, st: st }; },
    turnOn: function (u) { if (!/^[a-z0-9.-]{10,120}$/.test(String(u)) || RC.sha256(String(u)) !== C.aceId) { return; } host = String(u); if (st !== 'on') { set('wake'); wakeT = 0; ping(); } },
    turnOff: function () { set('off'); },
    watch: function () { // called on every state change: remembers when the question went up and who guessed what out loud
      var S = o.state(), P = o.E._private(); if (!S || !P) { return; }
      if (S.k !== k0) { k0 = S.k; if (/_q$|^feud_vote$/.test(S.phase)) { t0 = Date.now(); } if (/^(zoom_q|phrase_turn)$/.test(S.phase) && P.lwN !== (S.phase === 'zoom_q' ? 'z' + S.zi : 'p' + S.pi) + S.round) { P.lwN = (S.phase === 'zoom_q' ? 'z' + S.zi : 'p' + S.pi) + S.round; P.liveWrong = []; } }
      if (S.toastN && S.toastN.id !== seenWrong) { seenWrong = S.toastN.id; var m = /^(.*?) (said .*|ran out of time): minus/.exec(S.toastN.text); if (m && P.liveWrong) { P.liveWrong.push([m[1], m[2]]); } }
      if (S.phase !== 'zoom_q' && S.last && S.last.bad && S.last !== P.lastBad) { P.lastBad = S.last; if (P.liveWrong) { P.liveWrong.push([S.last.who, S.last.bad]); } }
      if (S.phase === 'fam_in' && st === 'on') { // three false facts for every true one, written to fit it
        for (var id in P.fam) { if (P.fam.hasOwnProperty(id) && !P.fam[id].asked) { P.fam[id].asked = 1; fakes(id, P.fam[id]); } }
      }
      if (st === 'on') { names(); if (Date.now() - lastUse < 1500000 && Date.now() - lastPing > 100000) { lastPing = Date.now(); call('/health', null, '', 20000, function (t) { if (t && !/"ready": true/.test(t)) { set('wake'); ping(); } }); } }   // keep it awake while people are playing, let it sleep when they stop
    },
    /* Takes over the line when there is something to joke about. Returns false to let the recordings do it. */
    speak: function (raw, on) {
      var S = o.state(), ctx = o.ctx(), ph = S.phase, line, facts, jokes; if (st !== 'on' || !ctx || !H.ready()) { return false; }
      facts = raw.replace(/\u0002[^\u0003]*\u0003/g, ' '); jokes = (raw.match(/\u0002[^\u0003]*\u0003/g) || []).join(' ');
      if (/_reveal$|^fam_rv$/.test(ph)) {
        line = H.start(ctx, on); last = ask('round'); H.moreText(line, facts, o.names()); o.E.spoke(Date.now(), 7000);
        play(line, last, 'now', 4000, function () { H.moreText(line, jokes, o.names()); }); return true;
      }
      if ((ph === 'standings' || ph === 'round_end') && last && last.round === S.round && !last.dead) {
        var job = last; last = null; line = H.start(ctx, on); o.E.spoke(Date.now(), 6000);
        play(line, job, 'table', 3500, function () { H.moreText(line, jokes, o.names()); }, function () { if (H.norm(facts)) { H.moreText(line, facts, o.names()); } }); return true;
      }
      if (ph === 'final' || (ph === 'intro' && S.round === 1)) {
        line = H.start(ctx, on); var j2 = ask('one'), cut = ph === 'intro' ? facts.indexOf(S.intro.title + '. ') : -1;
        H.moreText(line, cut > 0 ? facts.substring(0, cut) : facts, o.names());
        play(line, j2, 'now', 4000, function () { }, function () { if (cut > 0) { H.moreText(line, facts.substring(cut), o.names()); } }); return true;
      }
      return false;
    }
  };
};
if (typeof module !== 'undefined') { module.exports = RC; }
