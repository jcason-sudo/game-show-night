/* The host's recorded voice. Every line is a set of short sound files made in advance, so it sounds the same on any TV:
   nothing here depends on the browser having a voice of its own.
   plan() turns a line of text into a list of clips. A whole sentence is one clip when there is one; a sentence with a
   name or a score in it is put together from pieces. A name with no recording becomes "my dear friend". */
var RC = RC || {};
RC.host = (function () {
  var FRIEND = 'my dear friend', idx = null, ver = '', actx = null, cache = {}, order = [], token = 0, playing = [], base = 'voice/';

  function norm(s) { // what a clip is filed under: lower case words, no punctuation
    return String(s).toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/(\d),(?=\d{3})/g, '$1').replace(/[^a-z0-9'$%.\u00c0-\u024f]+/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/(^|\s)'+|'+(?=\s|$)/g, '$1').replace(/\s+/g, ' ').replace(/^ | $/g, '');
  }
  function hash(s) { // two small hashes side by side: 8 characters
    var a = 2166136261, b = 5381, i, c, o = '', n;
    for (i = 0; i < s.length; i++) { c = s.charCodeAt(i); a ^= c; a = (a + ((a << 1) + (a << 4) + (a << 7) + (a << 8) + (a << 24))) >>> 0; b = ((b << 5) + b + c) >>> 0; }
    var A = '0123456789abcdefghijklmnopqrstuv';
    n = a; for (i = 0; i < 5; i++) { o += A.charAt(n & 31); n = n >>> 5; }
    n = b; for (i = 0; i < 3; i++) { o += A.charAt(n & 31); n = n >>> 5; }
    return o;
  }
  function abbr(t) { return String(t).replace(/U\.S\.(?=\s+[a-z])/g, 'US').replace(/U\.S\./g, 'US.').replace(/\b(St|Mt|Dr|Mr|Mrs|Ms|Jr)\.(?=\s)/g, '$1'); }   // a full stop that does not end a sentence
  function sentences(t) { return (abbr(t).match(/(?:[^.!?]|[.](?=\d|[A-Za-z]))+[.!?]*["')]*\s*/g) || []).filter(function (x) { return norm(x); }); }
  function has(k) { return !!(idx && idx[hash(k)]); }
  /* mid = more words follow; end = the sentence stops here, so the voice comes down */
  function pick(k, end) { if (end && has(k + ' .')) { return hash(k + ' .'); } if (has(k)) { return hash(k); } return has(k + ' .') ? hash(k + ' .') : ''; }

  function number(w, end) { // 1 to 30,999, from the biggest pieces there are
    var n = parseInt(w, 10), out = [], h, r; if (String(n) !== w || n > 30999) { return null; }
    if (pick(w, end)) { return [pick(w, end)]; }
    if (n >= 1000) { h = Math.floor(n / 1000) * 1000; r = n % 1000; if (!pick(String(h))) { return null; } out.push(pick(String(h))); if (!r) { return out; } if (r >= 100) { var x = number(String(r), end); return x ? out.concat(x) : null; } n = r; }
    else if (n >= 100) { h = Math.floor(n / 100) * 100; r = n % 100; if (!pick(String(h))) { return null; } out.push(pick(String(h))); if (!r) { return out; } n = r; }
    return pick('and ' + n, end) ? out.concat(pick('and ' + n, end)) : null;
  }
  function nameClips(n, end) {
    var k = pick(n, end), w, out = [], i; if (k) { return [k]; }
    w = n.split(' '); for (i = 0; i < w.length; i++) { k = pick(w[i], end && i === w.length - 1) || (number(w[i], end) || [])[0]; if (!k) { return [pick(FRIEND, end)]; } out.push(k); }
    return out;
  }
  function pieces(words, end) { // the fewest clips that cover these words, or null
    var n = words.length, best = [[]], i, j, k, c;
    for (i = 1; i <= n; i++) {
      best[i] = null;
      for (j = 0; j < i; j++) {
        if (!best[j]) { continue; }
        k = pick(words.slice(j, i).join(' '), end && i === n); c = k ? [k] : (j === i - 1 ? number(words[j], end && i === n) : null);
        if (c && (!best[i] || best[j].length + c.length < best[i].length)) { best[i] = best[j].concat(c); }
      }
    }
    return best[n];
  }
  function sentence(s, names) { // clips for one sentence: [{id, gap after in ms}], or null when it cannot be said
    var k = norm(s), whole = pick(k, true), out = [], i, j, parts, tail;
    if (whole) { return [{ id: whole, g: 0 }]; }
    // mark the names first (longest first), then the punctuation, which is where a speaker breathes
    var t = ' ' + String(s).replace(/(\d),(?=\d{3})/g, '$1') + ' ', got = [];
    names.forEach(function (n, x) {
      var e = String(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      t = t.replace(new RegExp('(^|[^A-Za-z0-9\\u00c0-\\u024f\\u0001])' + e + '(?![A-Za-z0-9\\u00c0-\\u024f])', 'g'), function (m, a) { got.push(x); return a + '\u0001' + x + '\u0001'; });
    });
    parts = t.split(/(\u0001\d+\u0001|[,;:]\s|\s-\s)/);
    for (i = 0; i < parts.length; i++) {
      var p = parts[i], m = /^\u0001(\d+)\u0001$/.exec(p), c;
      if (/^([,;:]\s|\s-\s)$/.test(p)) { if (out.length) { out[out.length - 1].g = 170; } continue; }
      if (!m && !norm(p)) { continue; }
      tail = true; for (j = i + 1; j < parts.length; j++) { if (/^\u0001/.test(parts[j]) || norm(parts[j])) { tail = false; } }
      c = m ? nameClips(norm(names[+m[1]]), tail) : null;
      if (!m) { // words up to the next name or comma; try to run past commas, because longer clips sound better
        for (j = parts.length; j > i; j--) {
          var run = parts.slice(i, j); if (run.some(function (r) { return /^\u0001/.test(r); })) { continue; }
          var last = !parts.slice(j).some(function (r) { return /^\u0001/.test(r) || norm(r); }), rk = pick(norm(run.join('')), last);
          if (rk) { c = [rk]; tail = last; i = j - 1; break; }
        }
        if (!c) { c = pieces(norm(p).split(' '), tail); }
      }
      if (!c || !c[0]) { return null; }
      c.forEach(function (id) { out.push({ id: id, g: 15 }); });
    }
    return out.length ? out : null;
  }
  function plan(text, names) {
    var out = [], miss = [], total = 0;
    names = (names || []).filter(function (n) { return norm(n); }).sort(function (a, b) { return b.length - a.length; });
    String(text).split(/(\u0002[^\u0003]*\u0003)/).forEach(function (part) {
      var joke = part.charAt(0) === '\u0002', drop = false;
      sentences(part.replace(/[\u0002\u0003]/g, '')).forEach(function (s, i) {
        total++; if (drop) { return; }
        var c = sentence(s, names);
        if (!c) { miss.push(s); drop = joke; return; }                     // the joke lost its set-up, so leave out the punchline too
        if (out.length) { out[out.length - 1].g = joke && i ? 520 : (joke ? 420 : 300); }   // a butler takes his time
        out = out.concat(c);
      });
    });
    return { clips: out, miss: miss, total: total };
  }

  /* ---------- playing ---------- */
  function load(done) {
    get(base + 'index.txt?t=' + (window.GSN_BUILD || ''), '', function (t) {
      var i, m = /^(\w+)\n([0-9a-v]+)\s*$/.exec(t || ''); if (!m) { if (done) { done(false); } return; }
      ver = m[1]; idx = {}; for (i = 0; i < m[2].length; i += 8) { idx[m[2].substr(i, 8)] = 1; }
      if (done) { done(true); }
    });
  }
  function get(url, type, cb) {
    try {
      var x = new XMLHttpRequest(); x.open('GET', url, true); if (type) { x.responseType = type; } x.timeout = 9000;
      x.onload = function () { cb(x.status === 200 ? (type ? x.response : x.responseText) : null); }; x.onerror = x.ontimeout = function () { cb(null); }; x.send();
    } catch (e) { cb(null); }
  }
  function clip(id, cb) {
    var c = cache[id]; if (c) { if (c.wait) { c.wait.push(cb); } else { cb(c); } return; }
    c = cache[id] = { wait: [cb] }; order.push(id);
    if (order.length > 260) { var old = order.shift(); if (cache[old] && !cache[old].wait) { delete cache[old]; } }
    function fin(b) { var w = c.wait; c.wait = null; c.b = b; if (b) { trim(c); } else { delete cache[id]; } w.forEach(function (f) { f(c); }); }
    get(base + id.substr(0, 2) + '/' + id + '.mp3?v=' + ver, 'arraybuffer', function (d) {
      if (!d) { fin(null); return; }
      try { var r = actx.decodeAudioData(d, fin, function () { fin(null); }); if (r && r['catch']) { r['catch'](function () { }); } } catch (e) { fin(null); }
    });
  }
  function trim(c) { // MP3 files carry a little silence at both ends; cut it so the pieces join up
    var d = c.b.getChannelData(0), a = 0, z = d.length - 1, r = c.b.sampleRate;
    while (a < z && Math.abs(d[a]) < 0.006) { a++; } while (z > a && Math.abs(d[z]) < 0.004) { z--; }
    c.a = Math.max(0, a / r - 0.012); c.d = Math.min(c.b.duration - c.a, (z - a) / r + 0.03);
  }
  function stop() { token++; cur = null; playing.forEach(function (s) { try { s.stop(0); } catch (e) { } }); playing = []; }
  /* One line being spoken: a list of clips, some still loading. More can be added to the end while it plays (the live jokes). */
  var cur = null;
  function begin(ctx, on, open) { stop(); actx = ctx; cur = { my: token, ctx: ctx, on: on || {}, list: [], got: [], next: 0, at: 0, open: !!open, began: false, fails: 0 }; if (ctx.state === 'suspended' && ctx.resume) { ctx.resume(); } return cur; }
  function addClips(c, cs) { cs.forEach(function (x) { var i = c.list.length; c.list.push(x); if (x.c) { c.got[i] = x.c; } else { clip(x.id, function (b) { c.got[i] = b; go(c); }); } }); go(c); }
  function go(c) { // line up everything that has arrived, in order
    if (c !== cur || c.my !== token) { return; }
    while (c.next < c.list.length && c.got[c.next]) {
      var g = c.got[c.next], e = c.list[c.next];
      if (g.b) {
        var s = c.ctx.createBufferSource(); s.buffer = g.b; s.connect(c.ctx.destination);
        c.at = Math.max(c.at, c.ctx.currentTime + 0.03); s.start(c.at, g.a, g.d); playing.push(s);
        if (!c.began) { c.began = true; if (c.on.begin) { c.on.begin(); } }
        c.at += g.d + e.g / 1000;
      } else { c.fails++; }
      c.next++;
    }
    if (c.next >= c.list.length && c.list.length) {
      if (!c.open && c.fails === c.list.length) { if (c.on.fail) { c.on.fail(); } return; }
      if (c.on.start && c.tell !== c.list.length) { c.tell = c.list.length; c.on.start(left()); }
    }
  }
  function left() { return cur ? Math.max(0, cur.at - cur.ctx.currentTime) : 0; }        // seconds of speech still to come
  function pending() { return !!cur && cur.next < cur.list.length; }
  /* Says the line. on.start tells how many seconds are left to say. Returns false when there is nothing recorded for it. */
  function speak(ctx, text, names, on) {
    if (!idx || !ctx || !ctx.decodeAudioData) { return false; }
    var cs = plan(text, names).clips; if (!cs.length) { return false; }
    addClips(begin(ctx, on), cs); return true;
  }
  function start(ctx, on) { return begin(ctx, on, true); }                                 // an empty line, to be filled as it comes
  function moreText(c, text, names) { if (c === cur) { if (c.list.length) { c.list[c.list.length - 1].g = 420; } addClips(c, plan(text, names).clips); } }
  function moreClip(c, x, gap) { if (c === cur) { addClips(c, [{ c: x, g: gap }]); } }
  function decode(ctx, data, cb) { // sound from the live service: base64 text or raw bytes
    var i, bin, u; actx = ctx;
    try {
      if (typeof data === 'string') { bin = window.atob(data); u = new Uint8Array(bin.length); for (i = 0; i < bin.length; i++) { u[i] = bin.charCodeAt(i); } data = u.buffer; }
      if (!data || data.byteLength < 200) { cb(null); return; }
      var r = ctx.decodeAudioData(data, function (b) { var c = { b: b }; trim(c); cb(c); }, function () { cb(null); }); if (r && r['catch']) { r['catch'](function () { }); }
    } catch (e) { cb(null); }
  }
  function learn(key, c) { if (!idx || !c) { return; } var h = hash(key); idx[h] = 1; cache[h] = c; }   // a name the live voice has just read for us
  function knows(name) { name = norm(name); return pick(name, true) !== '' || nameClips(name, true)[0] !== pick(FRIEND, true); }
  return { norm: norm, abbr: abbr, hash: hash, sentences: sentences, plan: plan, speak: speak, stop: stop, load: load, start: start, moreText: moreText, moreClip: moreClip, left: left, pending: pending, turn: function () { return token; }, decode: decode, learn: learn, knows: knows, ready: function () { return !!idx; },
    _index: function (o) { idx = o; }, FRIEND: FRIEND };
})();
if (typeof module !== 'undefined') { module.exports = RC; }
