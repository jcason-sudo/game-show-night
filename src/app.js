/* James's Game Show page logic: relay connection, TV screen, phone controller. */
(function () {
  var qs = {};
  location.search.replace(/^\?/, '').split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) { qs[kv.substring(0, i)] = decodeURIComponent(kv.substring(i + 1)); } });
  function codeOf(s) { return String(s || '').toUpperCase().replace(/[^A-Z]/g, '').substring(0, 4); }
  var ROOM = codeOf(qs.screen || qs.r);
  var ROLE = (qs.screen && ROOM.length === 4) ? 'screen' : ((qs.r && ROOM.length === 4) ? 'play' : 'home');
  var app = document.getElementById('app');
  var C = RC.content;
  var LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  var HERE = location.protocol + '//' + location.host + location.pathname;
  var SHORT = (location.host + location.pathname).replace(/index\.html$/, '').replace(/\/$/, '');

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { } }
  function rid(n) { var s = ''; for (var i = 0; i < n; i++) { s += 'abcdefghjkmnpqrstuvwxyz23456789'.charAt(Math.floor(Math.random() * 31)); } return s; }
  function closest(el, attr) { while (el && el !== document) { if (el.getAttribute && el.getAttribute(attr) != null) { return el; } el = el.parentNode; } return null; }
  var cache = {};
  function put(id, html) { if (cache[id] === html) { return false; } var el = document.getElementById(id); if (!el) { return false; } cache[id] = html; el.innerHTML = html; return true; }

  /* ---------------- relay (public MQTT brokers over secure websockets) ---------------- */
  var BROKERS = [
    { h: 'broker.emqx.io', p: 8084, path: '/mqtt', ssl: true },
    { h: 'mqtt.eclipseprojects.io', p: 443, path: '/mqtt', ssl: true },
    { h: 'broker.hivemq.com', p: 8884, path: '/mqtt', ssl: true },
    { h: 'test.mosquitto.org', p: 8081, path: '/mqtt', ssl: true }
  ];
  if (qs.relay) { var rp = qs.relay.split(':'); BROKERS = [{ h: rp[0], p: parseInt(rp[1], 10) || 80, path: '/', ssl: false }]; }
  var net = { conns: [], up: 0, onUp: null };
  function netStart(room, sub, onMsg) {
    var base = 'raincheck1/' + room + '/';
    net.base = base;
    BROKERS.forEach(function (b, idx) {
      var c = { up: false, client: null, timer: null, open: null };
      net.conns.push(c);
      function retry(ms) { if (c.timer) { return; } c.timer = setTimeout(function () { c.timer = null; open(); }, ms); }
      function open() {
        var cl;
        try { cl = new Paho.Client(b.h, b.p, b.path, 'rc' + rid(10)); } catch (e) { return; }
        c.client = cl;
        cl.onConnectionLost = function () { if (c.client !== cl) { return; } c.up = false; count(); retry(2500); };
        cl.onMessageArrived = function (m) { try { onMsg(m.destinationName.substring(base.length), m.payloadString); } catch (e) { if (window.console) { console.error(e); } } };
        try {
          cl.connect({
            useSSL: b.ssl, timeout: 8, keepAliveInterval: 25, cleanSession: true, mqttVersion: 4,
            onSuccess: function () { c.up = true; try { cl.subscribe(base + sub); } catch (e) { } count(); if (net.onUp) { net.onUp(); } },
            onFailure: function () { if (c.client !== cl) { return; } c.up = false; count(); retry(5000 + idx * 500); }
          });
        } catch (e) { retry(6000); }
      }
      c.open = open;
      open();
    });
    function count() { var n = 0; net.conns.forEach(function (c) { if (c.up) { n++; } }); net.up = n; if (net.onCount) { net.onCount(); } }
    net.count = count;
  }
  /* Drop every relay connection and dial again. Used when a connection looks alive but nothing arrives,
     which is what happens after a phone's browser was in the background. */
  function netKick() {
    net.conns.forEach(function (c) {
      var old = c.client; c.client = null; c.up = false;
      if (c.timer) { clearTimeout(c.timer); c.timer = null; }
      try { if (old) { old.disconnect(); } } catch (e) { }
      if (c.open) { c.open(); }
    });
    if (net.count) { net.count(); }
  }
  function netSend(topic, str, retained) {
    net.conns.forEach(function (c) {
      if (!c.up) { return; }
      try { var m = new Paho.Message(str); m.destinationName = net.base + topic; m.qos = 0; m.retained = !!retained; c.client.send(m); } catch (e) { }
    });
  }
  function dotsHtml() { var s = '<span class="dots">'; net.conns.forEach(function (c) { s += '<i class="' + (c.up ? 'on' : '') + '"></i>'; }); return s + '</span>'; }

  /* ---------------- the host's voice (whatever this device's browser offers) ---------------- */
  var VOICE_DEMO = 'Hello! Ace here. This is how I sound now. Oh dear, somebody just answered carrot.';
  function voiceScore(v) { // British first, and the natural-sounding ones before the robotic ones
    var n = (v.name || '') + ' ' + (v.voiceURI || ''), t = 0;
    if (/en[-_]GB/i.test(v.lang)) { t += 60; } else if (/en[-_](AU|IE|NZ|ZA)/i.test(v.lang)) { t += 30; } else if (/^en/i.test(v.lang)) { t += 20; } else { return -1; }
    if (/natural|neural|online|premium|enhanced|siri|-network/i.test(n)) { t += 100; }   // a natural American beats a robotic Brit
    if (/ryan|thomas|daniel|oliver|arthur/i.test(n)) { t += 20; }
    if (/google/i.test(n)) { t += 8; }
    if (/compact|espeak|robot|undefined/i.test(n)) { t -= 30; }
    return t;
  }
  function voiceName(v) { return String(v.name || '').replace(/Microsoft |Google | - English.*| Online \(Natural\).*/g, '') + (/US$/i.test(v.lang) ? ', American' : ''); }
  function voiceChoices() {
    var out = [], vs, i;
    try { vs = window.speechSynthesis.getVoices(); for (i = 0; i < vs.length; i++) { if (voiceScore(vs[i]) >= 0) { out.push(vs[i]); } } } catch (e) { }
    out.sort(function (x, y) { return voiceScore(y) - voiceScore(x); });
    if (RC.host.ready()) { out.unshift(GEORGE); }
    return out;
  }
  var GEORGE = { name: 'Ace the butler', voiceURI: 'butler', lang: 'en-GB', rec: 1 };   // the recorded voice: works on any TV
  function savedVoice(list) { var k = lsGet('gn_voice2') || ''; for (var i = 0; i < list.length; i++) { if (k && (list[i].voiceURI === k || list[i].name === k)) { return i; } } return list.length ? 0 : -1; }
  /* Say it a sentence or two at a time: some voices stop dead after about 14 seconds of one long line, and short pieces sound livelier. */
  function shown(t) { return String(t).replace(/\u0002[^\u0003]*\u0003/g, '').replace(/\s+/g, ' ').replace(/^ | $/g, ''); }   // what the TV writes: everything but the roasts
  function aloud(t) { return String(t).replace(/[\u0002\u0003]/g, ''); }
  function sayParts(text) {
    text = aloud(text);
    var bits = String(text).match(/[^.!?]+[.!?]*\s*/g) || [String(text)], out = [], cur = '';
    bits.forEach(function (b) { if (cur && (cur + b).length > 140) { out.push(cur); cur = ''; } cur += b; });
    if (cur) { out.push(cur); } return out;
  }
  function sayWith(syn, text, v, onStart, onError) {
    RC._utt = [];   // keep a reference, or some browsers lose the queue half way
    sayParts(text).forEach(function (t, i) {
      var u = new window.SpeechSynthesisUtterance(t);
      u.rate = 1; u.pitch = 1; u.volume = 1; u.lang = v ? v.lang : 'en-GB'; if (v) { u.voice = v; }
      if (!i && onStart) { u.onstart = onStart; } if (onError) { u.onerror = onError; }
      RC._utt.push(u); syn.speak(u);
    });
  }

  /* ---------------- shared ---------------- */
  if (qs.ace && C.aceId && RC.sha256(qs.ace) === C.aceId) { lsSet('gn_ace', qs.ace); }   // the owner's private link: remember where live Ace lives
  var VERSION = 7;         // must match the engine's state version
  var S = null;            // latest public state
  var clockOff = 0;        // my clock minus the TV's clock
  function hnow() { var n = Date.now() - clockOff; if (S && S.paused && S.pat) { return S.pat; } return n; }
  function tname(t) { return S.teams[t] ? S.teams[t].name : ''; }
  function gameTitle(key) { for (var i = 0; i < C.rounds.length; i++) { if (C.rounds[i].key === key) { return C.rounds[i].title; } } return key; }
  function gameNote(key) { for (var i = 0; i < C.rounds.length; i++) { if (C.rounds[i].key === key) { return C.rounds[i].note || ''; } } return ''; }
  function allNames() { var a = []; if (S) { S.order.forEach(function (id) { if (S.players[id]) { a.push(S.players[id].n); } }); (S.teams || []).forEach(function (t) { a.push(t.name); }); } return a; }
  function rankList() { var out = []; S.order.forEach(function (id) { var p = S.players[id]; if (p) { out.push({ p: id, n: p.n, pts: p.pts, t: p.t }); } }); out.sort(function (a, b) { return b.pts - a.pts; }); return out; }
  function pname(pid) { return pid && S.players[pid] ? S.players[pid].n : 'Someone'; }
  function pteam(pid) { return pid && S.players[pid] ? S.players[pid].t : 0; }
  function NT() { return S.teams.length; }
  function nth(n) { return n + (n === 1 ? 'st' : (n === 2 ? 'nd' : (n === 3 ? 'rd' : 'th'))); }
  function teamRank(t) { var r = 1; for (var i = 0; i < S.teams.length; i++) { if (S.teams[i].score > S.teams[t].score) { r++; } } return r; }
  function secs(ms) { return (Math.max(0, ms) / 1000).toFixed(2) + ' s'; }
  function clockHtml() { return S.deadline ? '<div class="clock" data-secs="' + S.deadline + '" role="timer"></div>' : ''; }
  function face(id, mood) { var p = S.players[id]; return p ? RC.charSvg(p.av, p.col, mood) : ''; }
  function timerHtml(len) { return S.deadline ? '<div class="timer"><i data-dl="' + S.deadline + '" data-len="' + len + '"></i></div>' : ''; }

  /* Zoom Out: a real photograph that starts as a tight, blurry close-up, then pulls back slowly and comes into focus.
     Four copies of the photo sit on top of each other, from a smear to sharp, and fade in one after another, so only
     transform and opacity change from frame to frame (smooth even on a slow TV browser).
     Two styles: 'out' only pulls back; 'tease' creeps back in (and blurs again) a few times on the way out. */
  var ZLAYERS = [['zb', 0.05, 0.28], ['zs', 0.28, 0.54], ['zsharp', 0.54, 0.80]];   // when each clearer copy fades in, as a share of the way
  function smooth(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  function zoomEase(f, mode) { return mode === 'tease' ? Math.max(0, Math.min(1, f + 0.13 * Math.sin(f * Math.PI * 2 * 3.5) * Math.min(1, f * 3) * Math.min(1, (1 - f) * 2.5))) : f; }
  var zrev = { key: '', t0: 0 };
  function zoomF(now) {
    var t = S.paused && S.pat ? S.pat : now;
    return S.zfrozen != null ? S.zfrozen : Math.max(0, Math.min(1, (t - S.zt0) / S.zdur));
  }
  function zoomDraw() {
    var el = document.getElementById('zimg');
    if (!el || !S || !S.z) { return; }
    var now = Date.now(), z = S.z, f = zoomEase(zoomF(now), z.mode), fr = el.parentNode;
    if (S.phase === 'zoom_reveal') {
      // pull back to the whole picture over two seconds instead of jumping
      var from = S.zfrom != null ? zoomEase(S.zfrom, z.mode) : 1;
      if (zrev.key !== S.k) { zrev.key = S.k; zrev.t0 = now; }
      var u = Math.min(1, (now - zrev.t0) / 2000); u = 1 - (1 - u) * (1 - u) * (1 - u);
      f = from + (1 - from) * u;
    }
    var FW = fr.clientWidth, FH = fr.clientHeight;
    if (!FW || !FH) { return; }
    var a = z.w / z.h, F = FW / FH, Z = 7 * Math.max(F / a, a / F);
    var sc = Math.pow(Z, 1 - f), g = (sc - 1) / (Z - 1);
    var tx = (FW / 2 - (el.offsetLeft + el.offsetWidth * z.fx / 100)) * g, ty = (FH / 2 - (el.offsetTop + el.offsetHeight * z.fy / 100)) * g;
    var tr = 'translate3d(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px,0) scale(' + sc.toFixed(4) + ')';
    el.style.webkitTransformOrigin = el.style.transformOrigin = z.fx + '% ' + z.fy + '%';
    el.style.webkitTransform = el.style.transform = tr;
    var sh = document.getElementById('zsharp');
    if (sh) {
      for (var zi = 0; zi < ZLAYERS.length; zi++) {
        var L = document.getElementById(ZLAYERS[zi][0]); if (!L) { continue; }
        L.style.opacity = (L.complete && L.naturalWidth > 0 ? smooth((f - ZLAYERS[zi][1]) / (ZLAYERS[zi][2] - ZLAYERS[zi][1])) : 0).toFixed(3);
      }
      var zc = document.getElementById('zcredit'); if (zc) { zc.style.visibility = S.phase === 'zoom_reveal' ? 'visible' : 'hidden'; }
      var ld = document.getElementById('zload');
      if (ld) { ld.style.display = (sh.complete && sh.naturalWidth === 0) ? '' : 'none'; }
    }
  }
  function zoomPreload(list) {
    var i; RC._zpre = RC._zpre || {};
    for (i = 0; i < list.length; i++) {
      if (!RC._zpre[list[i].id]) { RC._zpre[list[i].id] = ['_a', '_b', '_s', ''].map(function (x) { var im = new Image(); im.src = 'img/zoom/' + list[i].id + x + '.jpg'; return im; }); }
    }
  }
  (function zoomLoop() {
    try { zoomDraw(); } catch (e) {}
    if (window.requestAnimationFrame) { window.requestAnimationFrame(zoomLoop); } else { setTimeout(zoomLoop, 40); }
  })();
  /* Little emoji bursts: on the TV when something good or bad happens, on a phone when that player scores */
  var BURST = { right: ['🎉', '⭐', '👏', '✨', '🎊', '💥'], ding: ['✨', '⭐', '👍'], win: ['🏆', '🎉', '🎊', '🥳', '⭐', '👑'], wrong: ['😬', '🙈', '💨'], strike: ['❌', '😬'], buzz: ['🔔'], join: ['👋'] };
  function burst(kind, label) {
    try {
      var set = BURST[kind]; if (!set) { return; }
      var n = kind === 'win' ? 26 : (kind === 'right' ? 16 : (kind === 'wrong' || kind === 'strike' ? 5 : 6)), box = document.createElement('div'), i;
      box.className = 'burst';
      for (i = 0; i < n; i++) {
        var s = document.createElement('span');
        s.innerHTML = set[Math.floor(Math.random() * set.length)];
        s.style.left = (6 + Math.random() * 88) + '%';
        s.style.fontSize = (4 + Math.random() * 5) + 'vh';
        s.style.webkitAnimationDelay = s.style.animationDelay = (Math.random() * 0.5) + 's';
        box.appendChild(s);
      }
      if (label) { var b = document.createElement('b'); b.innerHTML = label; box.appendChild(b); }
      document.body.appendChild(box);
      setTimeout(function () { try { document.body.removeChild(box); } catch (e) { } }, 2600);
    } catch (e2) { }
  }
  /* Ace's face: a base mood set by what just happened, and a moving mouth while he talks */
  var aceMood = 'happy', aceUntil = 0;
  function setMood(m, ms) { aceMood = m; aceUntil = Date.now() + (ms || 3500); }
  function drawMood() {
    var now = Date.now(), h = document.getElementById('host'), b = document.getElementById('avbox'), m = now < aceUntil ? aceMood : 'happy';
    var talking = (h && h.className.indexOf('talk') >= 0) || (b && b.className.indexOf('talk') >= 0);
    if (talking && m !== 'shocked' && m !== 'ko') { m = Math.floor(now / 230) % 2 ? 'excited' : (m === 'sad' ? 'sad' : 'happy'); }
    if (h && h.getAttribute('data-mood') !== m) { h.setAttribute('data-mood', m); }
    if (b && b.getAttribute('data-mood') !== m) { b.setAttribute('data-mood', m); }
  }
  function tickUI() {
    if (!S) { return; }
    window.RCS = S;
    try { drawMood(); } catch (e8) { }
    try { if (RC.avatar) { RC.avatar.tick(S); } } catch (e) { }
    var now = hnow(), i, el, els;
    els = document.querySelectorAll('[data-dl]');
    for (i = 0; i < els.length; i++) { el = els[i]; var dl = +el.getAttribute('data-dl'), len = +el.getAttribute('data-len') || 1; el.style.width = Math.max(0, Math.min(100, 100 * (dl - now) / len)) + '%'; }
    els = document.querySelectorAll('[data-open]');
    for (i = 0; i < els.length; i++) {
      el = els[i]; var open = now >= +el.getAttribute('data-open');
      var on = el.getAttribute('data-on'), off = el.getAttribute('data-off');
      if (open && el.className.indexOf('isopen') < 0) { el.className = el.className.replace(' wait', '') + ' isopen' + (el.getAttribute('data-go') ? ' go' : ''); if (on) { el.innerHTML = on; } }
      else if (!open && off && el.innerHTML !== off) { el.innerHTML = off; }
    }
    els = document.querySelectorAll('[data-secs]');
    for (i = 0; i < els.length; i++) { var sec = String(Math.max(0, Math.ceil((+els[i].getAttribute('data-secs') - now) / 1000))); if (els[i].innerHTML !== sec) { els[i].innerHTML = sec; els[i].className = 'clock' + (+sec <= 3 ? ' low' : ''); } }
    zoomDraw();
    if (S.z) {
      var zf = zoomF(now), zv = document.getElementById('zval');
      if (zv) { zv.innerHTML = String(S.phase === 'zoom_q' ? Math.max(100, Math.round((500 - 400 * zf) / 10) * 10) : (S.zval || '')); }
    }
  }

  /* The worked example that opens every game: a pretend question, the answers, and what happens */
  function exampleHtml(ex) {
    if (!ex) { return ''; }
    var h = '<div class="ex"><h3>For example</h3><div class="exq">' + esc(ex.q) + '</div>';
    if (ex.big) { h += '<div class="exbig">' + esc(ex.big) + '</div>'; }
    if (ex.o) { h += '<div class="exo">'; for (var i = 0; i < ex.o.length; i++) { h += '<span' + (i === ex.ok ? ' class="ok"' : '') + '>' + esc(ex.o[i]) + '</span>'; } h += '</div>'; }
    return h + '<p>' + esc(ex.t) + '</p></div>';
  }
  /* ================================================================== */
  /* HOME                                                               */
  /* ================================================================== */
  function home() {
    app.innerHTML = '<div class="home"><h1>' + esc(C.show) + '</h1><p>The TV is the stage. Every phone is a buzzer.</p>' +
      '<button class="big red" data-a="tv" autofocus>This is the TV screen</button>' +
      '<p style="margin-top:26px">Playing on a phone?</p>' +
      '<input class="field" id="code" maxlength="4" placeholder="ROOM CODE" autocapitalize="characters" autocomplete="off">' +
      '<button class="big" data-a="joinhome">Join the game</button>' +
      '<p class="note">Open this page on the TV first. The TV shows one code for the host, then a code and a 4-letter room for everyone else.</p></div>';
    app.addEventListener('click', function (e) {
      var b = closest(e.target, 'data-a'); if (!b) { return; }
      var a = b.getAttribute('data-a');
      if (a === 'tv') { var code = ''; for (var i = 0; i < 4; i++) { code += 'ABCDEFGHJKLMNPQRSTUVWXYZ'.charAt(Math.floor(Math.random() * 24)); } location.href = HERE + '?screen=' + code + (qs.relay ? '&relay=' + qs.relay : ''); }
      if (a === 'joinhome') { var c = codeOf(document.getElementById('code').value); if (c.length === 4) { location.href = HERE + '?r=' + c + (qs.relay ? '&relay=' + qs.relay : ''); } }
    });
    try { app.querySelector('[autofocus]').focus(); } catch (e) { }
  }

  /* ================================================================== */
  /* TV SCREEN (also runs the game engine)                              */
  /* ================================================================== */
  function screen() {
    var usedSaved = null; try { usedSaved = JSON.parse(lsGet('gn_used') || 'null'); } catch (e) { }
    var E = RC.createEngine(C, { used: usedSaved || {} });   // remembers which questions this TV has already shown
    var saved = lsGet('rc_host_' + ROOM);
    if (!(saved && E.load(saved) && E.state().room === ROOM && E.state().v === VERSION)) { E.init(ROOM, Date.now()); } // a room saved by an older version starts fresh
    S = E.state();
    var seen = {}, seenList = [], dirty = true, lastPub = 0, lastSeq = 0, lastIn = Date.now(), lastKick = 0;
    var unlocked = false, soundOn = true, menuOpen = false, lastSay = S.say.id, lastFx = S.fx.id, talkTimer = null;
    var qrMade = {};
    function qrFor(url) { if (!qrMade[url]) { try { var qr = qrcode(0, 'M'); qr.addData(url); qr.make(); qrMade[url] = qr.createSvgTag(6, 12); } catch (e) { qrMade[url] = ''; } } return qrMade[url]; }
    var JOINURL = HERE + '?r=' + ROOM + (qs.relay ? '&relay=' + qs.relay : '');
    var lastFs = S.fs ? S.fs.id : 0, lastTn = S.toastN ? S.toastN.id : 0;

    var bulbs = '<div class="bulbs">'; for (var bi = 0; bi < 24; bi++) { bulbs += '<i></i>'; } bulbs += '</div>';
    var rays = '<svg class="rays" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" preserveAspectRatio="none"><path fill="#4A2D1B" d="M640 300L-200 -40H80ZM640 300L300 -200H520ZM640 300L760 -200H980ZM640 300L1200 -40H1480ZM640 300L1500 260V480ZM640 300L1400 800H1120ZM640 300L840 900H560ZM640 300L160 800H-120ZM640 300L-220 480V260Z"/></svg>';
    app.innerHTML = '<div class="scr">' + rays + '<div class="top" id="top"></div><div class="stagewrap"><div class="frame">' + bulbs + '<div class="stage" id="stage"></div>' + bulbs + '</div></div>' +
      '<div class="stripes"><i class="s0"></i><i class="s1"></i><i class="s2"></i></div>' +
      '<div class="foot"><div class="host" id="host">' + RC.art.host + '</div><div class="bubble" id="bubble"></div><div class="joinbox" id="joinbox"></div></div>' +
      '<div class="avbox off" id="avbox"><video id="avvideo" autoplay playsinline muted></video><audio id="avaudio" autoplay></audio><div class="avdemo">' + RC.art.host + '</div><div class="avtag" id="avtag"></div></div>' +
      '<button class="menubtn" data-a="s_menu">Menu</button><div id="menu"></div><div id="pausel"></div><div id="xl"></div><div id="toast"></div>' +
      '<div class="overlay" id="ov"><div class="ovcast">' + [0, 1, 3, 9, 2].map(function (x, i) { return RC.charSvg(x, i, i === 2 ? 'joy' : 'happy'); }).join('') + '</div><h1>' + esc(C.show) + '</h1><p>Turn the volume up and grab your phone.</p><button data-a="s_unlock" id="ovb">Start the show</button></div></div>';
    try { document.getElementById('ovb').focus(); } catch (e) { }

    function publish() {
      dirty = false; lastPub = Date.now();
      S = E.state();
      S.novox = unlocked && soundOn && voiceState !== 'ok' && (voiceState === 'fail' || (!window.speechSynthesis && !RC.host.ready())) ? 1 : 0;   // tells the host's phone that this TV cannot talk
      if (S.vstep && S.vstep.id !== lastVs) { if (lastVs !== 0 || Date.now() - S.vstep.at < 5000) { stepVoice(S.vstep.d); } lastVs = S.vstep.id; }
      S.lv = live.pub();
      S.vname = voice ? voiceName(voice) : ''; S.vpos = voiceIdx + 1; S.vof = voiceList.length;
      S.now = Date.now(); lastSeq = Math.max(lastSeq + 1, S.now); S.seq = lastSeq;
      var json = JSON.stringify(S);
      netSend('state', json, true);
      lsSet('rc_host_' + ROOM, E.dump());
      if (S.phase === 'intro' && cache.usedK !== S.k) { cache.usedK = S.k; lsSet('gn_used', JSON.stringify(E.used())); }
      render();
    }
    netStart(ROOM, 'in', function (topic, str) {
      if (topic !== 'in') { return; }
      var m = JSON.parse(str);
      if (!m || !m.i || seen[m.i]) { return; }
      seen[m.i] = 1; seenList.push(m.i); if (seenList.length > 800) { delete seen[seenList.shift()]; }
      lastIn = Date.now();
      if (m.t === 'ctl' && m.c === 'live') { if (m.p === S.boss) { if (m.a && m.a.off) { live.turnOff(); } else if (m.a) { live.turnOn(m.a.u); } } return; }   // the owner's phone switches the live host on or off
      E.handle(m, Date.now()); dirty = true; live.watch();
    });
    net.onUp = function () { dirty = true; };
    net.onCount = function () { cache.joinbox = null; render(); };
    setInterval(function () {
      var now = Date.now();
      if (E.tick(now)) { dirty = true; } live.watch();
      if (dirty || now - lastPub > 2000) { publish(); }
      // phones say hello every 4 seconds; long silence with players in the room means our own connections went stale
      if (S.order.length && now - lastIn > 15000 && now - lastKick > 15000) { lastKick = now; netKick(); }
      tickUI();
    }, 100);
    /* Optional live judge for Crillion. Off unless content.js sets judgeUrl. The TV asks it about answers that
       are not on the sheet; if it does not answer in time, the host decides on their phone as usual. */
    var judgedK = '';
    function askJudge() {
      if (!C.judgeUrl || S.phase !== 'cr_judge' || judgedK === S.k) { return; }
      judgedK = S.k;
      var k = S.k, asks = [];
      S.cr.rows.forEach(function (r) { if (r.st === 'ask') { asks.push({ p: r.p, text: r.text }); } });
      try {
        var x = new XMLHttpRequest();
        x.open('POST', C.judgeUrl, true); x.timeout = 20000;
        x.setRequestHeader('Content-Type', 'application/json');
        x.onload = function () {
          if (S.k !== k || x.status !== 200) { return; }
          try {
            var res = JSON.parse(x.responseText).results || [];
            res.forEach(function (j) { if (j && S.k === k) { E.cmd('crj', { p: j.p, ok: !!j.ok, said: j.said, why: j.why, by: 'the AI judge' }, Date.now()); } });
            dirty = true;
          } catch (e) { }
        };
        x.send(JSON.stringify({ room: ROOM, question: S.cr.text, answers: asks }));
      } catch (e) { }
    }
    setInterval(askJudge, 500);
    function wake() { if (!document.hidden && Date.now() - lastIn > 6000 && S.order.length) { lastKick = Date.now(); netKick(); } }
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', function () { lastKick = Date.now(); netKick(); });

    /* sound */
    var live = RC.liveTV({ E: E, state: function () { return E.state(); }, ctx: function () { return unlocked && soundOn ? actx : null; }, names: allNames, changed: function () { dirty = true; } });
    var actx = null, voice = null, speakTimer = null, voiceState = 'wait';   // wait | ok | fail
    function soundLine() { // one plain line on the TV about whether this browser can make sound
      if (!unlocked) { return ''; }
      if (!soundOn) { return 'Sound is off (Menu)'; }
      if (!RC.host.ready() && (!window.speechSynthesis || !window.SpeechSynthesisUtterance)) { return 'No voice in this browser'; }
      if (voiceState === 'fail') { return 'Voice is not working here'; }
      return voiceState === 'ok' ? 'Voice on' : 'Checking voice...';
    }
    function tone(freq, start, dur, type, vol) {
      if (!actx || !soundOn) { return; }
      try {
        var o = actx.createOscillator(), g = actx.createGain();
        o.type = type || 'sine'; o.frequency.value = freq; g.gain.value = vol || 0.18;
        o.connect(g); g.connect(actx.destination);
        var t = actx.currentTime + start; o.start(t); g.gain.setValueAtTime(vol || 0.18, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur); o.stop(t + dur + 0.02);
      } catch (e) { }
    }
    function sfx(name) {
      if (name === 'buzz') { tone(190, 0, 0.45, 'square', 0.22); }
      else if (name === 'right') { tone(660, 0, 0.14); tone(880, 0.14, 0.14); tone(1320, 0.28, 0.3); }
      else if (name === 'wrong') { tone(160, 0, 0.6, 'sawtooth', 0.2); }
      else if (name === 'strike') { tone(120, 0, 0.25, 'square', 0.25); tone(100, 0.3, 0.45, 'square', 0.25); }
      else if (name === 'ding') { tone(990, 0, 0.12); tone(1320, 0.1, 0.25); }
      else if (name === 'join') { tone(520, 0, 0.1); tone(780, 0.1, 0.12); }
      else if (name === 'fanfare') { tone(523, 0, 0.16); tone(659, 0.16, 0.16); tone(784, 0.32, 0.16); tone(1047, 0.48, 0.4); }
      else if (name === 'win') { [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) { tone(f, i * 0.17, 0.3); }); }
      burst(name);
      if (name === 'right' || name === 'ding') { setMood('blissful', 3000); } else if (name === 'win' || name === 'fanfare') { setMood('excited', 6000); } else if (name === 'wrong') { setMood('shocked', 1600); setTimeout(function () { setMood('sad', 2600); }, 1600); } else if (name === 'strike' || name === 'buzz') { setMood('shocked', 2200); }
      var hr = document.getElementById('host');   // Ace reacts: a hop for good news, a wobble for bad
      if (hr && (name === 'right' || name === 'win' || name === 'wrong' || name === 'strike')) { var good = name === 'right' || name === 'win'; hr.className = 'host ' + (good ? 'yay' : 'oops'); setTimeout(function () { if (hr.className.indexOf(good ? 'yay' : 'oops') >= 0) { hr.className = 'host'; } }, 1300); }
    }
    var voiceList = [], voiceIdx = -1, lastVs = 0;
    function pickVoice() {
      voiceList = voiceChoices(); voiceIdx = savedVoice(voiceList); voice = voiceIdx >= 0 ? voiceList[voiceIdx] : null;
    }
    function stepVoice(d) { // the owner is flipping through voices, from the TV menu or from the phone
      if (!voiceList.length) { pickVoice(); } if (!voiceList.length) { return; }
      voiceIdx = (voiceIdx + d + voiceList.length) % voiceList.length; voice = voiceList[voiceIdx]; lsSet('gn_voice2', voice.voiceURI || voice.name);
      speak(VOICE_DEMO);
    }
    function hush() { RC.host.stop(); if (speakTimer) { clearTimeout(speakTimer); speakTimer = null; } try { if (window.speechSynthesis) { window.speechSynthesis.cancel(); } } catch (e) { } }
    function speak(raw) {
      var text = aloud(raw);
      var host = document.getElementById('host');
      if (host) { host.className = 'host talk'; }
      if (talkTimer) { clearTimeout(talkTimer); }
      talkTimer = setTimeout(function () { if (host) { host.className = 'host'; } }, Math.min(9000, 900 + text.length * 60));
      // with a live avatar the avatar says the line; otherwise the browser's own voice does
      if (unlocked && soundOn && RC.avatar && RC.avatar.speak(text)) { try { if (window.speechSynthesis) { window.speechSynthesis.cancel(); } } catch (e0) { } return; }
      if (!unlocked || !soundOn) { return; }
      if (!voice || voice.rec) { // the recorded butler
        var heard = { begin: function () { voiceState = 'ok'; }, start: function (sec) {
          if (talkTimer) { clearTimeout(talkTimer); } talkTimer = setTimeout(function () { if (host) { host.className = 'host'; } }, sec * 1000);
          E.spoke(Date.now(), sec * 1000);
        }, fail: function () { voiceState = 'fail'; browserVoice(text); } };
        if (live.speak(raw, heard) || RC.host.speak(actx, raw, allNames(), heard)) { try { if (window.speechSynthesis) { window.speechSynthesis.cancel(); } } catch (e1) { } return; }
      }
      RC.host.stop(); browserVoice(text);
    }
    function browserVoice(text) { // only when the recordings cannot be reached, or the owner picks another voice
      if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { return; }
      try {
        var syn = window.speechSynthesis;
        if (syn.speaking || syn.pending) { syn.cancel(); }
        if (speakTimer) { clearTimeout(speakTimer); }
        // some browsers drop a line that is queued in the same instant as a cancel, so wait a moment
        speakTimer = setTimeout(function () {
          try {
            if (syn.resume) { syn.resume(); }
            sayWith(syn, text, voice && voice.rec ? voiceList[1] : voice, function () { voiceState = 'ok'; }, function (ev) { if (voiceState !== 'ok' && ev && ev.error !== 'interrupted' && ev.error !== 'canceled') { voiceState = 'fail'; } });
            if (voiceState === 'wait') { setTimeout(function () { if (voiceState === 'wait') { voiceState = 'fail'; render(); } }, 4000); }
          } catch (e2) { voiceState = 'fail'; }
        }, 80);
      } catch (e) { voiceState = 'fail'; }
    }

    /* drawing */
    function stepText() { // how far through the game we are; it lives in the top bar, not above every headline
      var ph = S.phase, a = null, w = 'question';
      if (/^vote_/.test(ph)) { a = S.q; } else if (/^ml_/.test(ph)) { a = S.ml; } else if (/^num_/.test(ph)) { a = S.nm; }
      else if (/^cr_/.test(ph)) { a = S.cr;  } else if (/^scr_/.test(ph)) { a = S.ws; w = 'word'; }
      else if (/^zoom_/.test(ph)) { a = S.z; w = 'picture'; } else if (/^phrase_/.test(ph)) { a = S.ph; w = 'puzzle'; }
      else if (/^feud_/.test(ph)) { a = S.f; w = 'survey'; } else if (ph === 'fam_q' || ph === 'fam_rv') { a = S.fq; w = 'person'; }
      else if (/^board_[qr]/.test(ph)) { a = S.bq; w = 'pick'; }
      var np = 0, nw = S.now || Date.now(); S.order.forEach(function (id) { if (S.players[id] && nw - S.players[id].seen < 30000) { np++; } });
      return (a ? ', ' + w + ' ' + a.n + ' of ' + a.of : '') + '. ' + np + (np === 1 ? ' player' : ' players');
    }
    function topHtml() {
      var sub = S.phase === 'lobby' ? 'Join on your phone' : (S.phase === 'menu' ? 'Pick a game' : (S.phase === 'final' ? 'Final score' : esc(S.rt || '') + stepText()));
      var mid = '<div class="logo">' + esc(C.show) + '</div><div class="sub">' + sub + '</div>';
      function tm(t, small) { var ctrl = (S.turn && pteam(S.turn) === t) ? ' ctrl' : ''; return '<div class="tm t' + t + ctrl + (small ? ' sm' : '') + '"' + (small ? ' style="width:' + small + 'vw"' : '') + '><div class="tn">' + esc(tname(t)) + '</div><div class="ts">' + S.teams[t].score + '</div></div>'; }
      if (S.solo) { // no teams: the top bar shows who is first and second
        var rk = rankList();
        var sp = function (i, t) { var r = rk[i]; return '<div class="tm t' + t + (r && S.turn === r.p ? ' ctrl' : '') + '"><div class="tn">' + (r ? (i + 1) + '. ' + esc(r.n) : (i ? '2nd place' : '1st place')) + '</div><div class="ts">' + (r ? r.pts : 0) + '</div></div>'; };
        return sp(0, 0) + '<div class="mid">' + mid + '</div>' + sp(1, 1);
      }
      if (NT() === 2) { return tm(0) + '<div class="mid">' + mid + '</div>' + tm(1); }
      var h = '<div class="mid msm">' + mid + '</div>', w = NT() === 3 ? 22 : (NT() === 4 ? 17.5 : 14.2);
      for (var t = 0; t < NT(); t++) { h += tm(t, w); }
      return h;
    }
    function who(pid) { return '<span class="t' + (S.solo ? 0 : pteam(pid)) + 'c">' + esc(pname(pid)) + '</span>'; }
    function gainsHtml(rv) { // what a round just paid out: per team, or a head count in solo play
      if (S.solo) { return (rv.nok || 0) + (rv.nok === 1 ? ' player scores' : ' players score'); }
      var h = '';
      for (var t = 0; t < NT(); t++) { h += (t ? ' &nbsp; ' : '') + '<span class="t' + t + 'c">' + esc(tname(t)) + ' +' + (rv.gains[t] || 0) + '</span>'; }
      return h;
    }
    function ranksHtml(max, moves) { // every player's own points, best first; last place is always on the list
      var rk = rankList(), n = rk.length, h = '<div class="ranks' + (Math.min(max, n) > 12 ? ' many' : (moves && n <= 6 ? ' few' : '')) + '">', i;
      for (i = 0; i < n; i++) {
        if (n > max && i >= max - 1 && i < n - 1) { continue; }
        var mv = moves && S.sb && S.sb.rows[rk[i].p], last = i === n - 1 && n > 2 && rk[0].pts !== rk[i].pts;
        h += '<div class="rk' + (moves && i === 0 ? ' first' : '') + (moves && last ? ' last' : '') + '"><b>' + (i + 1) + '</b>' + face(rk[i].p, i === 0 ? 'joy' : (last ? 'sad' : 'happy')) + '<span class="t' + (S.solo ? (i === 0 ? 0 : 1) : rk[i].t) + 'c">' + esc(rk[i].n) + '</span>' +
          (mv && mv.up ? '<u class="' + (mv.up > 0 ? 'up' : 'dn') + '">' + (mv.up > 0 ? 'up ' : 'down ') + Math.abs(mv.up) + '</u>' : '') + '<i>' + rk[i].pts + '</i></div>';
      }
      return h + '</div>';
    }
    function hostStepHtml() { // nobody runs the night yet: only the host code is shown
        return '<div class="lobby"><div class="qr">' + qrFor(JOINURL + '&h=' + E.hostKey()) + '<div class="url">Host code: <b>' + esc(E.hostKey()) + '</b></div></div>' +
          '<div class="hoststep"><div class="h2">Step 1: the host scans this code</div><p>Only the person running game night scans it. That phone picks the games, starts and stops them, and manages players and teams.</p>' +
          '<p>Everyone else: wait. Your code comes next.</p>' + (S.order.length ? '<p>' + S.order.length + ' already in the room.</p>' : '') + '</div></div>';
    }
    function lobbyHtml() {
      var n = S.solo ? 1 : NT(), cols = [], t;
      for (t = 0; t < n; t++) { cols.push(''); }
      S.order.forEach(function (pid) { var p = S.players[pid]; if (!p) { return; } var t2 = S.solo || !(p.t < n) ? 0 : p.t; cols[t2] += '<div class="chip' + ((Date.now() - p.seen) > 30000 ? ' off' : '') + '">' + face(pid, 'happy') + '<span>' + esc(p.n) + (pid === S.boss ? ' <small>host</small>' : '') + '</span></div>'; });
      var h = '<div class="lobby"><div class="qr">' + qrFor(JOINURL) + '<div class="url">' + esc(SHORT) + '</div><div class="code">' + ROOM + '</div></div>';
      if (S.solo) { h += '<div class="cast' + (S.order.length > 9 ? ' many' : '') + '"><h3>' + (S.order.length === 1 ? '1 player so far' : S.order.length + ' players') + '</h3><div class="chips">' + cols[0] + '</div></div>'; }
      else { h += '<div class="teams' + (S.order.length > 10 || n > 3 ? ' many' : '') + '">'; for (t = 0; t < n; t++) { h += '<div class="col t' + t + '"><h3>' + esc(tname(t)) + '</h3>' + cols[t] + '</div>'; } h += '</div>'; }
      return h + '</div><div class="lineup">Scan, pick a character, and you are in. <b>' + esc(pname(S.boss)) + '</b> starts the first game.</div>';
    }
    function gmenuHtml() {
      var h = '<div class="h2">Pick a game</div><div class="gmenu">';
      for (var i = 0; i < C.order.length; i++) { var k = C.order[i], n = S.played[k] || 0, qn = S.queue.indexOf(k); h += '<button class="gtile' + (n ? ' done' : '') + (qn === 0 ? ' nextg' : '') + '" data-a="s_game" data-v="' + k + '">' + esc(gameTitle(k)) + (qn >= 0 ? '<small>' + (qn === 0 ? 'up next' : 'number ' + (qn + 1)) + '</small>' : (n ? '<small>played</small>' : (gameNote(k) ? '<small>for close family</small>' : ''))) + '</button>'; }
      return h + '</div><div class="lineup">' + (S.boss ? '<b>' + esc(pname(S.boss)) + '</b> (the host) picks the game' : 'Pick here') + (S.short ? ' &middot; short games' : '') + ' &middot; ' + S.round + ' played so far</div>';
    }
    function waitHtml() { // names of players who are here but have not answered yet
      var miss = [], now = S.now || Date.now();
      for (var i = 0; i < S.order.length; i++) { var p = S.players[S.order[i]]; if (p && now - p.seen < 30000 && !S.acted[S.order[i]]) { miss.push(p.n); } }
      return S.nv + ' answered' + (miss.length && miss.length <= 4 ? '. Waiting for ' + esc(miss.join(', ')) : '');
    }
    /* Everyone in the room, side by side: bright and grinning once they have answered, dim until then */
    function castHtml() {
      var h = '', now = S.now || Date.now(), n = 0;
      S.order.forEach(function (id) { var p = S.players[id]; if (!p || now - p.seen > 30000) { return; } n++; h += '<span class="' + (S.acted[id] ? 'in' : '') + '">' + face(id, S.acted[id] ? 'joy' : 'happy') + '<i>' + esc(p.n) + '</i></span>'; });
      return '<div class="castrow' + (n > 10 ? ' many' : '') + '">' + h + '</div>';
    }
    function voteHtml() {
      var q = S.q, rv = S.phase === 'vote_reveal' ? S.rv : null, h = '<div class="h2">' + esc(q.text) + '</div><div class="opts">';
      for (var i = 0; i < q.o.length; i++) { h += '<div class="opt o' + i + (rv ? (rv.a === i ? ' win' : ' dim') : '') + '"><span class="l">' + 'ABCD'.charAt(i) + '</span>' + esc(q.o[i]) + (rv ? '<span class="n">' + rv.counts[i] + '</span>' : '') + '</div>'; }
      h += '</div>';
      if (rv) { h += '<div class="status">' + gainsHtml(rv) + (rv.fast ? ' &nbsp; Fastest: ' + esc(rv.fast) : '') + '</div>'; }
      else { h += castHtml() + '<div class="status">' + waitHtml() + '</div>' + timerHtml(q.kind === 'tf' ? 16000 : 26000); }
      return h;
    }
    function boardHtml() {
      var h = '<div class="board">';
      for (var c = 0; c < S.board.cats.length; c++) {
        h += '<div class="bcol"><div class="bhead">' + esc(S.board.cats[c]) + '</div>';
        for (var l = 0; l < 4; l++) { h += '<div class="bcell' + (S.board.used[c][l] ? ' used' : '') + '">' + ((l + 1) * 100) + '</div>'; }
        h += '</div>';
      }
      var why = S.pickWhy === 'fast' ? 'You got the last one right, so you pick.' : (S.pickWhy === 'first' ? 'You start us off.' : 'Your turn to pick.');
      return h + '</div><div class="status go">' + face(S.turn, 'joy') + esc(pname(S.turn)) + ', pick a square</div><div class="pickwhy">' + why + ' Pick a category and points on your phone.</div>' + timerHtml(25000);
    }
    function clueHtml() {
      var q = S.q, rv = S.phase === 'board_reveal' ? S.rv : null, h = '<div class="hint">' + esc(q.cat) + ' for ' + q.val + '</div><div class="h2">' + esc(q.text) + '</div><div class="opts">';
      for (var i = 0; i < q.o.length; i++) { h += '<div class="opt o' + i + (rv ? (rv.a === i ? ' win' : ' dim') : '') + '"><span class="l">' + 'ABCD'.charAt(i) + '</span>' + esc(q.o[i]) + (rv ? '<span class="n">' + rv.counts[i] + '</span>' : '') + '</div>'; }
      h += '</div>';
      if (rv) { h += '<div class="status">' + (rv.nok ? gainsHtml(rv) + ' &nbsp; Fastest: ' + esc(rv.fast) + ' +' + rv.bonus : 'Nobody got it') + '</div>'; }
      else { h += castHtml() + '<div class="status">Everyone answers on their phone. ' + waitHtml() + '</div>' + timerHtml(26000); }
      return h;
    }
    /* The green panel: who has the floor, the question "vote?", a clock, and who is next in line */
    function votePanel(extra) {
      var next = ''; (S.line || []).slice(0, 4).forEach(function (id) { next += '<span class="nx">' + face(id, 'happy') + esc(pname(id)) + '</span>'; });
      return '<div class="floor"><div class="fface">' + face(S.turn, 'shocked') + '</div><div class="fname">' + esc(pname(S.turn)) + ',</div><div class="fvote">vote?</div>' + clockHtml() + (extra ? '<div class="fextra">' + extra + '</div>' : '') + '</div>' +
        '<div class="nextup">' + (next ? '<b>Next in line</b>' + next : 'Nobody else in line yet') + '</div>';
    }
    function zoomSide() {
      var z = S.z, side;
      if (S.phase === 'zoom_reveal') { side = '<div class="answer">' + esc(S.rv.text) + '</div><div class="status">' + (S.rv.who ? '<span class="t' + S.rv.team + 'c">' + esc(S.rv.who) + '</span> +' + S.rv.val : 'No points') + '</div>'; }
      else if (S.phase === 'zoom_ans') { side = votePanel('for <b id="zval"></b> points'); }
      else if (S.bzw) { side = '<div class="zval" id="zval"></div><div class="status go">BUZZ!</div><div class="pickwhy">Still time to get in line.</div>'; }
      else { side = '<div class="zval" id="zval"></div><div class="zunit">points</div><div class="status wait" data-open="' + S.openAt + '" data-go="1" data-on="Green! Buzz!" data-off="Wait for green...">Wait for green...</div><div class="pickwhy">Before green: minus 50 and back of the line.</div>'; }
      return side;
    }
    function zoomPic() {
      var z = S.z, F = 1.6, a = z.w / z.h, wp = a >= F ? 100 : 100 * a / F, hp = a >= F ? 100 * F / a : 100;
      var base = 'img/zoom/' + z.img;
      var box = 'left:' + ((100 - wp) / 2).toFixed(3) + '%;top:' + ((100 - hp) / 2).toFixed(3) + '%;width:' + wp.toFixed(3) + '%;height:' + hp.toFixed(3) + '%';
      return '<div class="zf"><div class="zbg" style="background-image:url(' + base + '_a.jpg)"></div>' +
        '<div class="zi" id="zimg" style="' + box + '"><img class="zphoto" src="' + base + '_a.jpg" alt=""><img class="zphoto" id="zb" src="' + base + '_b.jpg" alt="" style="opacity:0"><img class="zphoto" id="zs" src="' + base + '_s.jpg" alt="" style="opacity:0"><img class="zphoto zsharp" id="zsharp" src="' + base + '.jpg" alt="" style="opacity:0"></div>' +
        '<div class="zload" id="zload" style="display:none">The picture did not load. Host: tap Skip.</div></div>' +
        '<div class="zcredit" id="zcredit" style="visibility:hidden">Photo: ' + esc(z.by) + (z.lic ? ', ' + esc(z.lic) : '') + ', via Wikimedia Commons</div>';
    }
    // the shell stays the same for the whole picture, so the photo is never rebuilt while it zooms
    function zoomHtml() { return '<div class="zwrap" data-img="' + S.z.img + S.z.n + '"><div class="zcol" id="zpic"></div><div class="zside" id="zsidebox"></div></div>'; }
    function phraseHtml() {
      var m = S.ph.mask, h = '<div class="hint">Hint: ' + esc(S.ph.hint) + '</div><div class="phrase"><span class="word">';
      for (var i = 0; i < m.length; i++) {
        var ch = m[i];
        if (ch === ' ') { h += '</span> <span class="word">'; }
        else if (ch === '_') { h += '<span class="lt">&nbsp;</span>'; }
        else if (LETTERS.indexOf(ch) < 0) { h += '<span class="lt p">' + esc(ch) + '</span>'; }
        else { h += '<span class="lt' + (S.last && S.last.l === ch && S.phase !== 'phrase_reveal' ? ' new' : '') + '">' + ch + '</span>'; }
      }
      h += '</span></div>';
      if (S.phase === 'phrase_reveal') { return h + '<div class="status">' + (S.rv.how === 'bust' ? 'Five misses. Nobody gets it.' : 'Solved by ' + esc(S.rv.who) + '!') + '</div>'; }
      var miss = '<div class="miss">Misses ';
      for (var k = 0; k < 5; k++) { miss += '<i class="' + (k < S.miss ? 'x' : '') + '">' + (k < S.miss ? 'X' : '') + '</i>'; }
      h += '<div class="used">Used: ' + (S.used ? esc(S.used.split('').join(' ')) : 'none yet') + '</div>' + miss + '</div>';
      if (S.phase === 'phrase_solve') { h += '<div class="status go">' + who(S.solver) + ' is solving...</div>' + timerHtml(30000); }
      else {
        var lastTxt = '';
        if (S.last && S.last.l) { lastTxt = S.last.n ? esc(S.last.who) + ' found ' + S.last.n + ' ' + S.last.l + (S.last.n > 1 ? "'s" : '') + '. ' : 'No ' + S.last.l + '. '; }
        else if (S.last && S.last.who) { lastTxt = esc(S.last.who) + ' guessed wrong. '; }
        h += '<div class="status">' + lastTxt + (S.solo ? who(S.turn) + ', pick a letter' : '<span class="t' + S.pteam + 'c">' + esc(tname(S.pteam)) + '</span>: anyone on the team, tap a letter') + '<br><small>Anyone in the room can hit SOLVE at any time</small></div>' + timerHtml(14000);
      }
      return h;
    }
    function feudHtml() {
      var f = S.f, i, h = '<div class="h2">' + esc(f.q) + (f.mult > 1 ? ' <span class="dbl">Double points</span>' : '') + '</div>';
      if (S.phase === 'feud_vote') {
        h += '<div class="fopts">'; for (i = 0; i < f.o.length; i++) { h += '<span>' + esc(f.o[i]) + '</span>'; }
        return h + '</div>' + castHtml() + '<div class="status">Pick your top 5 on your phone, most popular first. ' + waitHtml() + '</div>' + timerHtml(f.ms);
      }
      h += '<div class="fwrap"><div class="slots">';   // the board turns over from number 5 up to number 1
      for (i = 0; i < 5; i++) { var s = f.slots[i]; h += '<div class="slot shown turn" style="-webkit-animation-delay:' + ((4 - i) * 1.3).toFixed(1) + 's;animation-delay:' + ((4 - i) * 1.3).toFixed(1) + 's"><span class="no">' + (i + 1) + '</span>' + esc(s.text) + '<span class="pt">' + s.votes + '</span></div>'; }
      h += '</div><div class="ballots' + (f.rows.length > 8 ? ' two' : '') + '">';
      f.rows.slice(0, 16).forEach(function (r) {
        var dots = ''; for (var d = 0; d < 5; d++) { dots += '<i class="m' + (r.m[d] || 0) + '"></i>'; }
        h += '<div class="bal' + (r.crown ? ' crown' : '') + '">' + face(r.p, r.crown ? 'joy' : (r.pts ? 'happy' : 'sad')) + '<span>' + esc(pname(r.p)) + '</span><em>' + dots + '</em><b>' + r.pts + '</b></div>';
      });
      return h + (f.rows.length ? '' : '<div class="status">Nobody voted</div>') + '</div></div><div class="status small2">' + (S.rv.who ? 'Best ballot: ' + esc(S.rv.who) + '. ' : '') + '<i class="m2"></i> right place <i class="m1"></i> on the board' + (S.solo ? '' : '. Each team scores its average.') + '</div>';
    }
    function barsHtml() {
      var max = 1, t, h = '<div class="bars' + (NT() > 3 ? ' many' : '') + '">';
      for (t = 0; t < NT(); t++) { if (S.teams[t].score > max) { max = S.teams[t].score; } }
      for (t = 0; t < NT(); t++) { h += '<div class="bar"><div class="bn t' + t + 'c">' + esc(tname(t)) + '</div><div class="bt"><div class="bf t' + t + '" style="width:' + Math.max(8, Math.round(100 * Math.max(0, S.teams[t].score) / max)) + '%">' + S.teams[t].score + '</div></div></div>'; }
      return h + '</div>';
    }
    function stageHtml() {
      var ph = S.phase;
      if (!S.boss && (ph === 'lobby' || ph === 'menu')) { return hostStepHtml(); }
      if (ph === 'lobby') { return lobbyHtml(); }
      if (ph === 'menu') { return gmenuHtml(); }
      if (ph === 'intro') {
        var how = ''; S.intro.how.forEach(function (x) { how += '<div>' + esc(x) + '</div>'; });
        return '<div class="h1">' + esc(S.intro.title) + '</div><div class="intro"><div class="how">' + how + '</div>' + exampleHtml(S.intro.ex) + '</div>' + timerHtml(S.intro.ms || 20000);
      }
      if (ph === 'vote_q' || ph === 'vote_reveal') { return voteHtml(); }
      if (ph === 'ml_q') { return '<div class="h2 lone">' + esc(S.ml.text) + '</div>' + castHtml() + '<div class="status">Vote on your phone. ' + waitHtml() + '</div>' + timerHtml(26000); }
      if (ph === 'ml_reveal') {
        var tl = ''; S.rv.top.forEach(function (x) { tl += (tl ? ', ' : '') + esc(x.n) + ' ' + x.c; });
        return '<div class="h2">' + esc(S.ml.text) + '</div><div class="answer">' + (S.rv.win.length ? esc(S.rv.win.join(' and ')) : 'No votes') + '</div><div class="tally">' + tl + '</div>' +
          '<div class="status">' + gainsHtml(S.rv) + '</div>';
      }
      if (ph === 'fam_in') {
        var fd = S.fam && S.fam.done ? S.fam.done : [], fdh = '';
        for (var fi = 0; fi < fd.length; fi++) { fdh += '<span class="famin">' + esc(fd[fi]) + '</span>'; }
        return '<div class="h2 lone">Type one true thing about yourself<br>that most people here do not know</div>' + castHtml() + '<div class="status">' + waitHtml().replace('answered', 'sent in') + '</div>' + timerHtml(150000);
      }
      if ((ph === 'fam_q' || ph === 'fam_rv') && S.fq) {
        var fq = S.fq, frv = ph === 'fam_rv' ? S.rv : null;
        var fh = '<div class="h2">Which one is true about <span class="t' + (S.solo ? 1 : fq.t) + 'c">' + esc(fq.name) + '</span>?</div><div class="opts fam">';
        for (var fo = 0; fo < fq.o.length; fo++) { fh += '<div class="opt o' + fo + (frv ? (frv.a === fo ? ' win' : ' dim') : '') + '"><span class="l">' + 'ABCD'.charAt(fo) + '</span><span class="ft">' + esc(fq.o[fo]) + '</span>' + (frv ? '<span class="n">' + frv.counts[fo] + '</span>' : '') + '</div>'; }
        fh += '</div>';
        if (frv) { fh += '<div class="status">' + (frv.voters ? frv.nok + ' of ' + frv.voters + ' knew it' + (frv.bonus ? ' &nbsp;&middot;&nbsp; ' + esc(fq.name) + ' fooled ' + frv.fooled + ': +' + frv.bonus : '') + (S.solo ? '' : '<br>' + gainsHtml(frv)) : 'Nobody voted') + '</div>'; }
        else { fh += '<div class="status">' + esc(fq.name) + ' does not vote. ' + waitHtml() + '</div>' + timerHtml(44000); }
        return fh;
      }
      if (ph === 'num_q') { return '<div class="h2 lone">' + esc(S.nm.text) + '</div>' + castHtml() + '<div class="status">Type your best guess. ' + waitHtml() + '</div>' + timerHtml(30000); }
      if (ph === 'num_reveal') {
        var nl = ''; S.rv.list.forEach(function (x) { nl += (nl ? ', ' : '') + '<span class="t' + x.t + 'c">' + esc(x.n) + '</span> ' + esc(x.v); });
        return '<div class="h2">' + esc(S.nm.text) + '</div><div class="answer">' + esc(S.rv.a) + '</div><div class="tally">' + nl + '</div>' +
          '<div class="status">' + (S.rv.who ? (S.rv.exact ? 'Exactly right: ' : 'Closest: ') + '<span class="t' + S.rv.team + 'c">' + esc(S.rv.who) + '</span> +' + S.rv.pts : 'No guesses') + '</div>';
      }
      if (ph === 'scr_q' || ph === 'scr_reveal') {
        var letters = ph === 'scr_q' ? S.ws.mix : S.rv.text, lh = '';
        for (var li = 0; li < letters.length; li++) { lh += '<span class="lt xl' + (ph === 'scr_reveal' ? ' new' : '') + '">' + letters.charAt(li) + '</span>'; }
        var done = S.ws.done.length ? 'Solved: ' + esc(S.ws.done.join(', ')) : 'Type the word on your phone';
        return '<div class="hint">Hint: ' + esc(S.ws.hint) + '</div><div class="phrase"><span class="word">' + lh + '</span></div><div class="status">' + (ph === 'scr_reveal' && !S.ws.done.length ? 'Nobody got it' : done) + '</div>' + (ph === 'scr_q' ? timerHtml(35000) : '');
      }
      if (ph === 'board_pick') { return boardHtml(); }
      if (ph === 'board_q' || ph === 'board_reveal') { return clueHtml(); }
      if (ph === 'zoom_q' || ph === 'zoom_ans' || ph === 'zoom_reveal') { return zoomHtml(); }
      if (ph === 'phrase_turn' || ph === 'phrase_solve' || ph === 'phrase_reveal') { return phraseHtml(); }
      if (ph === 'feud_vote' || ph === 'feud_reveal') { return feudHtml(); }
      if (ph === 'cr_q') { return '<div class="h2 lone">' + esc(S.cr.text) + '</div>' + castHtml() + '<div class="status">' + 'Type the most obscure right answer you can. ' + waitHtml() + '</div>' + timerHtml(46000); }
      if (ph === 'cr_judge' || ph === 'cr_reveal') {
        var rows = S.cr.rows, two = rows.length > 6, three = rows.length > 12, ch = '<div class="h2">' + esc(S.cr.text) + '</div><div class="crl' + (three ? ' three' : (two ? ' two' : '')) + '">';
        for (var ci = 0; ci < rows.length && ci < 18; ci++) {
          var r = rows[ci], right;
          if (r.st === 'ask') { right = '<i class="ask">judge?</i>'; }
          else if (ph === 'cr_judge') { right = '<i class="ask">...</i>'; }
          else if (r.st === 'ok') { right = '<small>' + (three && r.crown ? '' : esc(r.tier)) + (r.dup > 1 ? ', split ' + r.dup + ' ways' : '') + (r.crown ? (three ? '' : ', ') + '+50 crown' : '') + '</small><i>' + r.pts + '</i>'; }
          else { right = '<small>' + esc(r.why || 'not accepted') + '</small><i class="bad">0</i>'; }
          ch += '<div class="crr' + (ph === 'cr_reveal' && r.st !== 'ok' ? ' out' : '') + '"><span class="t' + (S.solo ? 1 : r.t) + 'c">' + esc(r.n) + '</span><b>' + esc(r.text) + (ph === 'cr_reveal' && r.st === 'ok' && r.name.toLowerCase() !== String(r.text).toLowerCase().replace(/^\s+|\s+$/g, '') ? ' <em>= ' + esc(r.name) + '</em>' : '') + '</b>' + right + '</div>';
        }
        ch += '</div>';
        if (ph === 'cr_judge') { return ch + '<div class="status go">The judge is deciding</div>' + timerHtml(75000); }
        return ch + '<div class="status">' + (S.rv.allSame ? 'Everybody said the same thing. ' : (S.rv.who ? 'Most obscure: ' + esc(S.rv.who) + '. ' : '')) + (S.solo ? '' : gainsHtml(S.rv)) + '</div>';
      }
      if (ph === 'standings' || ph === 'round_end') {
        return '<div class="h2">' + (ph === 'standings' ? 'Leaderboard' : 'Scores after ' + esc(S.re.title)) + '</div>' + (S.solo ? '' : barsHtml()) + ranksHtml(S.solo ? 18 : (NT() > 3 ? 4 : 8), true) +
          (ph === 'round_end' ? '<div class="status go ask">' + esc(pname(S.boss)) + ', play ' + S.re.more + ' more rounds? Yes or no?</div>' : '');
      }
      if (ph === 'final') {
        var conf = '', cols = ['#F0643A', '#5BC0EB', '#F9D648', '#7BD389'];
        for (var i = 0; i < 28; i++) { conf += '<div class="conf" style="left:' + ((i * 37) % 100) + '%;background:' + cols[i % 4] + ';-webkit-animation-delay:' + ((i * 0.23) % 3.4) + 's;animation-delay:' + ((i * 0.23) % 3.4) + 's"></div>'; }
        var f = S.fin;
        var champ = rankList()[0];
        if (f.solo) { return conf + (champ && !f.tie ? '<div class="champ">' + face(champ.p, 'joy') + '</div>' : '') + '<div class="h1">' + (f.tie ? 'A tie at the top!' : '<span class="t0c">' + esc(f.champ) + '</span> wins!') + '</div>' + ranksHtml(15) + '<div class="status">' + (f.king ? 'Busiest at the buzzer: ' + esc(f.king) + ', ' + f.kingN + (f.kingN === 1 ? ' turn' : ' turns') : '') + '</div>'; }
        return conf + '<div class="h1">' + (f.winner < 0 ? 'It is a tie!' : '<span class="t' + f.winner + 'c">' + esc(tname(f.winner)) + '</span> win!') + '</div>' + barsHtml() + ranksHtml(NT() > 3 ? 3 : 6) +
          '<div class="status">' + (f.king ? 'Busiest at the buzzer: ' + esc(f.king) + ', ' + f.kingN + (f.kingN === 1 ? ' turn' : ' turns') : '') + '</div>';
      }
      return '';
    }
    function render() {
      S = E.state();
      put('top', topHtml());
      // zoom keeps one DOM node per picture so the image does not flicker while it zooms
      var st = stageHtml();
      if (put('stage', st)) { cache.zpic = null; cache.zsidebox = null; }
      if (S.z && (S.phase === 'zoom_q' || S.phase === 'zoom_ans' || S.phase === 'zoom_reveal')) {
        if (E._private && E._private().zs) { zoomPreload(E._private().zs); }
        put('zpic', zoomPic()); put('zsidebox', zoomSide());
      }
      var bub = document.getElementById('bubble'); if (bub) { bub.className = 'bubble' + (shown(S.say.text).length > 330 ? ' long2' : (shown(S.say.text).length > 175 ? ' long' : '')); }
      put('bubble', esc(S.phase === 'intro' ? 'Rules first, then a quick example.' + (S.boss ? ' ' + pname(S.boss) + ' can start as soon as you are ready.' : '') : S.phase === 'lobby' || !S.say.text ? (S.boss ? 'Scan the code with your phone camera to join. ' + pname(S.boss) + ' is the host.' : 'Host, scan the code with your phone camera to take control.') : (shown(S.say.text) || (S.phase === 'standings' ? 'Here is the leaderboard.' : ''))));
      var stg = document.getElementById('stage'), floorOpen = S.phase === 'zoom_ans';
      if (stg) { stg.className = 'stage' + (floorOpen ? ' green' : ''); }
      if (S.fs && S.fs.id !== lastFs) { lastFs = S.fs.id; cache.toast = null; put('toast', '<div class="toast">' + esc(S.fs.n) + ' tapped before green: minus 50 and back of the line</div>'); }
      if (S.toastN && S.toastN.id !== lastTn) { lastTn = S.toastN.id; cache.toast = null; put('toast', '<div class="toast">' + esc(S.toastN.text) + '</div>'); }
      put('joinbox', 'Join at ' + esc(SHORT) + '<br>Room <b>' + ROOM + '</b><br>Relay ' + dotsHtml() + (net.up ? '' : ' connecting...') + (soundLine() ? '<br><span class="sline' + (voiceState === 'ok' && soundOn ? '' : ' bad') + '">' + soundLine() + '</span>' : ''));
      put('pausel', S.paused ? '<div class="paused">PAUSED</div>' : '');
      put('menu', menuOpen ? '<div class="menu">' +
        '<button data-a="s_next">' + (S.phase === 'lobby' ? 'Open the game menu' : 'Next') + '</button><button data-a="s_pause">' + (S.paused ? 'Resume' : 'Pause') + '</button>' +
        '<button data-a="s_skip">Pick a different game</button><button data-a="s_end">Finish and show the winner</button><button data-a="s_sound">Sound: ' + (soundOn ? 'on' : 'off') + '</button><button data-a="s_test">Test the sound</button><button data-a="s_voice">Voice: ' + (voice ? esc(voice.name.replace(/Microsoft |Google | - English.*| Online \(Natural\)/g, '')) + ' (' + (voiceIdx + 1) + ' of ' + voiceList.length + ') - change' : 'none in this browser') + '</button><button data-a="s_full">Full screen</button>' +
        '<button data-a="s_restart">Restart this game</button><button data-a="s_again">New night, same players</button><button data-a="s_reset">Start over: everyone joins again</button>' +
        '<button data-a="s_unhost">Change the host (new host code)</button><button data-a="s_menu">Close</button></div>' : '');
      if (S.say.id !== lastSay) { lastSay = S.say.id; speak(S.say.text); }
      if (S.fx.id !== lastFx) { lastFx = S.fx.id; sfx(S.fx.name); }
      tickUI();
    }
    function act(a, v) {
      var now = Date.now();
      if (a === 's_unlock') {
        unlocked = true;
        try { var AC = window.AudioContext || window.webkitAudioContext; if (AC) { actx = new AC(); if (actx.resume) { actx.resume(); } } } catch (e) { }
        try { if (window.speechSynthesis) { window.speechSynthesis.onvoiceschanged = pickVoice; } } catch (e) { }
        pickVoice(); if (!RC.host.ready()) { RC.host.load(pickVoice); }
        var ov = document.getElementById('ov'); if (ov) { ov.className = 'overlay hide'; }
        sfx('fanfare');
        try { if (RC.avatar) { RC.avatar.start(); } } catch (e4) { }
        setTimeout(function () { speak('Sound check. I am Ace, your host. If you can hear me, we are good to go.'); }, 900);
      }
      else if (a === 's_menu') { menuOpen = !menuOpen; }
      else if (a === 's_next') { E.cmd('next', null, now); menuOpen = false; }
      else if (a === 's_pause') { E.cmd('pause', null, now); }
      else if (a === 's_skip') { E.cmd('menu', null, now); menuOpen = false; }
      else if (a === 's_end') { E.cmd('end', null, now); menuOpen = false; }
      else if (a === 's_game') { E.cmd('play', { key: v }, now); menuOpen = false; }
      else if (a === 's_again') { E.cmd('again', null, now); menuOpen = false; }
      else if (a === 's_restart') { E.cmd('restart', null, now); menuOpen = false; }
      else if (a === 's_reset') { E.cmd('reset', null, now); menuOpen = false; }
      else if (a === 's_unhost') { E.cmd('unhost', null, now); if (S.phase !== 'lobby') { E.cmd('menu', null, now); } menuOpen = false; }
      else if (a === 's_voice') {
        stepVoice(1);
      }
      else if (a === 's_test') {
        try { if (actx && actx.resume) { actx.resume(); } } catch (e3) { }
        voiceState = voiceState === 'ok' ? 'ok' : 'wait'; sfx('win');
        setTimeout(function () { speak('This is a sound test. If you can hear me, the sound works.'); }, 1400);
      }
      else if (a === 's_sound') { soundOn = !soundOn; if (!soundOn) { hush(); } }
      else if (a === 's_full') { try { var d = document.documentElement; (d.requestFullscreen || d.webkitRequestFullscreen).call(d); } catch (e) { } menuOpen = false; }
      dirty = true; render();
    }
    app.addEventListener('click', function (e) { var b = closest(e.target, 'data-a'); if (b) { act(b.getAttribute('data-a'), b.getAttribute('data-v')); } });
    document.addEventListener('keydown', function (e) {
      if (e.target && e.target.tagName === 'BUTTON') { return; }
      var k = e.keyCode;
      if (!unlocked) { if (k === 13 || k === 32) { act('s_unlock'); } return; }
      if (k === 13 || k === 32 || k === 39) { act('s_next'); if (e.preventDefault) { e.preventDefault(); } }
      else if (k === 80) { act('s_pause'); }
      else if (k === 77) { act('s_menu'); }
    });
    render();
  }

  /* ================================================================== */
  /* PHONE                                                              */
  /* ================================================================== */
  function phone() {
    var pid = lsGet('rc_pid'); if (!pid) { pid = rid(8); lsSet('rc_pid', pid); }
    if (qs.pid) { pid = qs.pid; } // for tests: several players in one browser
    var ui = { name: lsGet('rc_name') || '', team: -1, joined: false, menu: false, sent: null, failK: '', rtt: 0, lastE: 0, ep: 0, h: '', confirm: '', look: false };
    ui.av = parseInt(lsGet('gn_av'), 10); ui.col = parseInt(lsGet('gn_col'), 10);
    if (!(ui.av >= 0 && ui.av < RC.chars.length)) { ui.av = Math.floor(Math.random() * RC.chars.length); }
    if (!(ui.col >= 0 && ui.col < RC.colors.length)) { ui.col = Math.floor(Math.random() * RC.colors.length); }
    if (qs.h) { lsSet('gn_h_' + ROOM, qs.h); }
    ui.h = qs.h || lsGet('gn_h_' + ROOM) || '';   // the host key, if this phone scanned the host code
    if (lsGet('rc_room') === ROOM && ui.name && !qs.pid) { ui.joined = true; ui.team = +lsGet('rc_team') || 0; ui.ep = +lsGet('gn_ep') || 0; }
    var lastSeq = 0, lastBoot = 0, lastState = 0, pending = null, offCur = null, offPrev = null, offAt = 0, lastKick = Date.now();
    app.innerHTML = '<div class="ph"><div id="pbanner"></div><div id="ptop"></div><div id="pnote"></div><div class="pbody" id="pbody"></div><div id="psheet"></div><div id="pboss"></div></div>';

    function send(m) { m.p = pid; m.i = rid(10); netSend('in', JSON.stringify(m), false); } // a fresh id every time, so a retry is never mistaken for a duplicate
    function hello() { if (ui.joined && ui.name) { var hm = { t: 'hello', name: ui.name, team: ui.team, ep: ui.ep, ts: Date.now(), rtt: ui.rtt, av: ui.av, col: ui.col }; if (ui.h) { hm.h = ui.h; } send(hm); } }
    function doAct(m, label) { m.k = S.k; m.n = 0; pending = { k: S.k, m: m, tries: 0 }; ui.sent = { k: S.k, label: label }; ui.failK = ''; send(m); render(); }
    function retry() { // keep sending the last tap until the TV shows it arrived
      if (!pending || !S) { return; }
      if (S.k !== pending.k || (S.acted && S.acted[pid])) { pending = null; return; }
      if (pending.tries >= 25) { pending = null; ui.sent = null; ui.failK = S.k; return; }
      pending.tries++; pending.m.n = pending.tries; send(pending.m);
    }
    function wakeLock() { try { if (navigator.wakeLock && navigator.wakeLock.request) { navigator.wakeLock.request('screen').then(function () { }, function () { }); } } catch (e) { } }
    function ctl(c, a) { send({ t: 'ctl', c: c, a: a || null }); }

    netStart(ROOM, 'state', function (topic, str) {
      if (topic !== 'state') { return; }
      var st = JSON.parse(str);
      if (!st || st.room !== ROOM) { return; }
      if (st.boot === lastBoot && st.seq <= lastSeq) { return; }
      lastBoot = st.boot; lastSeq = st.seq; lastState = Date.now();
      var off = Date.now() - st.now;
      if (Date.now() - offAt > 30000) { offPrev = offCur; offCur = null; offAt = Date.now(); }
      if (offCur === null || off < offCur) { offCur = off; }
      clockOff = offPrev === null ? offCur : Math.min(offPrev, offCur);
      S = st;
      // optional: the host's phone speaks Ace's lines (for TVs whose browser has no voice, such as Samsung's)
      if (ui.pvoice && S.say && S.say.id !== ui.lastSay) { ui.lastSay = S.say.id; phoneSpeak(S.say.text); }
      var mine = S.players[pid];
      // The host started the night over: this phone has to join again and pick a team.
      if (ui.joined && !mine && ui.ep !== S.epoch && !(S.out && S.out[pid])) { ui.joined = false; ui.team = -1; ui.menu = false; lsSet('rc_room', ''); }
      if (mine && !S.solo) { ui.team = mine.t; }
      if (mine && mine.e && mine.e !== ui.lastE) { ui.lastE = mine.e; var r = Date.now() - mine.e; if (r >= 0 && r < 30000) { ui.rtt = r; } }
      render();
    });
    net.onUp = function () { hello(); retry(); render(); };
    net.onCount = function () { render(); };
    setInterval(hello, 4000);
    setInterval(function () { retry(); render(); }, 900);
    setInterval(function () { // once this phone holds a pass, a new night goes live by itself
      if (S && S.lv && S.lv.st === 'off' && S.boss === pid && ui.joined && !ui.aceBusy && ui.aceTried !== S.lv.h && lsGet('gn_aceoff') !== S.lv.h && lsGet('gn_acedev') && aceHost()) { ui.aceTried = S.lv.h; aceOpen(''); }
    }, 2000);
    // watchdog: the TV speaks every 2 seconds. If we hear nothing for 5, our connections are stale: dial again.
    var born = Date.now();
    function kick() { lastKick = Date.now(); netKick(); }
    setInterval(function () { if (ui.joined && Date.now() - (lastState || born) > 5000 && Date.now() - lastKick > 6000) { kick(); } }, 1000);
    function onWake() { if (document.hidden) { return; } if (ui.joined) { wakeLock(); if (Date.now() - (lastState || born) > 3500) { kick(); } hello(); } }
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('pageshow', onWake);
    window.addEventListener('online', function () { if (ui.joined) { kick(); } });
    setInterval(tickUI, 100);

    function me() { return S && S.players[pid]; }
    function sentHere() { return ui.sent && S && ui.sent.k === S.k ? ui.sent : null; }
    function buzzBtn() {
      var s = sentHere();
      if (s) { return '<button class="buzz sent" disabled>IN LINE</button><p class="small">Look at the TV to see who goes first.</p>'; }
      if (ui.earlyUntil && Date.now() < ui.earlyUntil) { return '<button class="buzz mash" data-a="mash">TOO EARLY</button><p>Minus 50, and you go to the back of the line.</p><p class="small">Hands off for a moment. Every extra tap keeps you locked out longer.</p>'; }
      return '<button class="buzz wait" data-a="buzz" data-open="' + (S.openAt || 0) + '" data-on="BUZZ" data-off="WAIT">WAIT</button><p class="small">Wait for green, then tap once. You do not have to be first: whoever has had the fewest turns goes first.</p>';
    }
    /* Somebody else has the floor. Everyone who has not had a go can still get in line behind them. */
    function lineHtml() {
      var at = (S.line || []).indexOf(pid), h = '<div class="pface">' + face(S.turn, 'shocked') + '</div><h2>' + esc(pname(S.turn)) + ' is voting</h2>';
      if (S.locked[pid]) { return h + '<p>You have had your go at this one.</p>' + watch(); }
      if (at >= 0) { return h + '<div class="inline">You are ' + (at ? 'number ' + (at + 1) + ' in line' : 'next in line') + '</div><p>Get your answer ready.</p>'; }
      if (sentHere()) { return h + '<div class="inline">Getting you in line...</div>'; }
      return h + '<p>Think they will get it wrong?</p><button class="pbtn go" data-a="line">Get in line</button>';
    }
    /* pick a character and a colour */
    function lookHtml() {
      var h = '<div class="looks">', i;
      for (i = 0; i < RC.chars.length; i++) { h += '<button class="look' + (i === ui.av ? ' sel' : '') + '" data-a="av" data-v="' + i + '" aria-label="' + esc(RC.chars[i].n) + '">' + RC.charSvg(i, ui.col, i === ui.av ? 'joy' : 'happy') + '</button>'; }
      h += '</div><div class="cols">';
      for (i = 0; i < RC.colors.length; i++) { h += '<button class="colr' + (i === ui.col ? ' sel' : '') + '" data-a="col" data-v="' + i + '" style="background:' + RC.colors[i] + '" aria-label="Color ' + (i + 1) + '"></button>'; }
      return h + '</div>';
    }
    function teamBtns(action, cur) {
      var h = '';
      for (var t = 0; t < NT(); t++) { h += '<button class="pbtn c tb' + t + (cur === t ? ' sel' : '') + '" data-a="' + action + '" data-v="' + t + '">' + esc(tname(t)) + '</button>'; }
      return h;
    }
    function optBtns(opts, a) { var h = ''; for (var i = 0; i < opts.length; i++) { h += '<button class="pbtn dark" data-a="' + a + '" data-v="' + opts[i].i + '">' + esc(opts[i].text) + '</button>'; } return h; }
    function watch(extra) { return '<div class="watch">Eyes on the TV</div>' + (extra ? '<p>' + extra + '</p>' : ''); }

    function joinHtml() {
      var top = '<h2>' + (ui.h ? 'You are the host' : 'Who are you?') + '</h2>' +
        '<input class="field" id="nm" maxlength="14" placeholder="Your first name" value="' + esc(ui.name) + '" autocomplete="off"><p>Pick your character</p>' + lookHtml();
      var hk = (!S.boss && !ui.h) ? '<input class="field sm" id="hk" maxlength="8" placeholder="Host code (host only)" autocomplete="off" autocapitalize="none" autocorrect="off">' : '';
      if (S.solo) { return top + hk + '<button class="pbtn go" data-a="join">Join the show</button>'; }   // no teams tonight: a name is all we need
      return top + '<p>Pick your team</p>' + teamBtns('team', ui.team) + hk + '<button class="pbtn go" data-a="join"' + (ui.team < 0 ? ' disabled' : '') + '>Join the show</button>';
    }
    function modeHtml() {
      var h = '<h3 class="big3">Teams tonight</h3><div class="half modes">';
      h += '<button class="pbtn plain c wide' + (S.solo ? ' sel' : '') + '" data-a="c_solo" data-v="1">No teams</button>';
      for (var n = 2; n <= 5; n++) { h += '<button class="pbtn plain c' + (!S.solo && NT() === n ? ' sel' : '') + '" data-a="c_nteams" data-v="' + n + '">' + n + ' teams</button>'; }
      return h + (S.solo ? '' : '<button class="pbtn plain c wide" data-a="c_shuffle">Shuffle everyone into even teams</button>') + '</div>';
    }
    function teamSetupHtml() { // the host decides: no teams, or 2 to 5 teams with names, and who goes where
      var h = modeHtml(), t;
      if (S.solo) { return h + '<p class="small">Everyone plays for themselves. Tap a number of teams to split the room up; you can do it after everybody has joined.</p>'; }
      h += '<h3>Team names</h3>';
      for (t = 0; t < NT(); t++) { h += '<div class="trow"><span class="tdot tb' + t + ' on">' + (t + 1) + '</span><input class="field sm" data-hold="1" id="ln' + t + '" maxlength="14" value="' + esc(tname(t)) + '"></div>'; }
      h += '<div class="half"><button class="pbtn plain c" data-a="c_lnames">Save team names</button>' + (NT() === 2 ? '<button class="pbtn plain c" data-a="c_preset">Kids vs Adults</button>' : '') + '</div>';
      h += '<h3>Who is on which team</h3><p class="small">Tap a team next to a name to move that person. People can also tap their own team on their phone before the first game.</p>';
      S.order.forEach(function (id) {
        var p = S.players[id]; if (!p) { return; }
        h += '<div class="prow"><div class="pn"><b>' + esc(p.n) + '</b></div><div class="pt">';
        for (t = 0; t < NT(); t++) { h += '<button class="tdot tb' + t + (p.t === t ? ' on' : '') + '" data-a="c_move" data-v="' + esc(id) + ',' + t + '">' + esc(tname(t).substring(0, 8)) + '</button>'; }
        h += '</div></div>';
      });
      return h;
    }
    /* Live Ace, from the owner's phone. The address arrives once in a private link; after the PIN this phone holds a pass, so it is one tap a night. */
    function aceHost() { var h = lsGet('gn_ace') || ''; return h && RC.sha256(h) === C.aceId ? h : ''; }
    function aceOpen(pin) {
      var h = aceHost(); if (!h || !S || !S.lv || ui.aceBusy) { return; }
      var d = { h: S.lv.h }; if (pin) { d.pin = pin; } else { d.dev = lsGet('gn_acedev') || ''; } ui.aceBusy = 1; ui.aceMsg = 'Waking Ace up. This takes about a minute the first time each night.'; render();
      try {
        var x = new XMLHttpRequest(); x.open('POST', 'https://' + h + '/open', true); x.timeout = 120000;
        x.onload = function () {
          ui.aceBusy = 0; var j = {}; try { j = JSON.parse(x.responseText); } catch (e) { }
          if (x.status === 200) { if (j.dev) { lsSet('gn_acedev', j.dev); } ui.aceMsg = ''; ctl('live', { u: h }); }
          else { if (x.status === 403 && !pin) { lsSet('gn_acedev', ''); } ui.aceMsg = x.status === 429 ? 'Too many tries. Wait 15 minutes.' : (j.e === 'digits' ? 'Use 6 to 12 numbers.' : (j.e === 'closed' ? 'The set-up time has passed. Ask Claude to reopen it.' : (x.status === 403 ? (pin ? 'That PIN is not right.' : 'Type your PIN again.') : 'Ace did not answer. Try again.'))); }
          render();
        };
        x.onerror = x.ontimeout = function () { ui.aceBusy = 0; ui.aceMsg = 'Ace did not answer. Try again.'; render(); };
        x.send(JSON.stringify(d));
      } catch (e2) { ui.aceBusy = 0; }
    }
    function aceSheet() {
      if (!aceHost() || !S.lv) { return ''; }
      var st = S.lv.st, h = '<h3>Live Ace</h3>';
      if (st === 'on') { return h + '<p class="small"><b>Live.</b> Ace sees what everyone does and makes it up as he goes.</p><button class="pbtn plain c" data-a="ace_off">Turn live Ace off</button>'; }
      if (st === 'cap') { return h + '<p class="small">Today\'s spending limit is used up. Ace is back on his recorded jokes until tomorrow.</p>'; }
      if (st === 'wake' || ui.aceBusy) { return h + '<p class="small">' + esc(ui.aceMsg || 'Ace is waking up. The recorded jokes play until he is ready.') + '</p>'; }
      h += '<p class="small">' + esc(ui.aceMsg || (st === 'err' ? 'Ace could not start tonight. The recorded jokes still work.' : 'Ace watches the game and makes jokes about what really happens.')) + '</p>';
      if (lsGet('gn_acedev')) { return h + '<button class="pbtn c" data-a="ace_on">Go live</button>'; }
      return h + '<p class="small">Type your PIN. The first time, pick one: 6 to 12 numbers. Only you need it.</p><div class="pinr"><input id="acepin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="12" autocomplete="off" placeholder="PIN"></div><button class="pbtn c" data-a="ace_on">Go live</button>';
    }
    var pctx = null;   // this phone's own speaker, opened by a tap
    function phoneSound() { try { var AC = window.AudioContext || window.webkitAudioContext; if (AC && !pctx) { pctx = new AC(); } if (pctx && pctx.resume) { pctx.resume(); } } catch (e) { } }
    function phoneVoice(d) { var L = voiceChoices(), i = savedVoice(L); if (!L.length) { return null; } if (d) { i = (i + d + L.length) % L.length; lsSet('gn_voice2', L[i].voiceURI || L[i].name); } ui.pv = voiceName(L[i]) + ' (' + (i + 1) + ' of ' + L.length + ')'; return L[i]; }
    function phoneSpeak(text) {
      try {
        var syn = window.speechSynthesis, v = phoneVoice(0);
        if ((!v || v.rec) && pctx && RC.host.speak(pctx, text, allNames())) { return; }
        text = aloud(text); if (!syn || !window.SpeechSynthesisUtterance) { return; }
        if (v && v.rec) { v = voiceChoices()[1]; }
        if (syn.speaking || syn.pending) { syn.cancel(); }
        setTimeout(function () { try { sayWith(syn, text, v); } catch (e) { } }, 80);
      } catch (e2) { }
    }
    /* Speech to text, done by the phone's own browser. It fills the box; the player checks it and taps Solve. */
    var Rec = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null, recBad = false;
    function canHear() { return !!Rec && !recBad; }
    function micStop() { if (rec) { var r0 = rec; rec = null; try { r0.abort(); } catch (e) { } } }
    function micSay(label, note) { var b = document.getElementById('micb'), n = document.getElementById('micn'); if (b) { b.innerHTML = label; b.className = 'pbtn mic' + (label === 'Listening...' ? ' on' : ''); } if (n) { n.innerHTML = esc(note); } }
    function micStart() {
      if (rec) { micStop(); micSay('Say it', 'Stopped. Tap to try again.'); return; }
      try {
        var r = rec = new Rec(), got = false, k = S.k; ui.heard = null;
        r.lang = 'en-US'; r.interimResults = true; r.maxAlternatives = 5; r.continuous = false;
        r.onresult = function (ev) {
          if (rec !== r || !S || S.k !== k) { return; }
          var res = ev.results[ev.results.length - 1], list = [], i, el = document.getElementById('solve');
          for (i = 0; i < res.length; i++) { list.push(String(res[i].transcript).replace(/^\s+|\s+$/g, '').substring(0, 80)); }
          if (!list[0] || !el) { return; }
          got = true; el.value = list[0]; ui.heard = list;
          if (res.isFinal) { micSay('Say it again', 'Is that right? Then tap Solve.'); }
        };
        r.onerror = function (ev) {
          if (rec !== r) { return; } rec = null;
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { micSay('Say it', 'The microphone is blocked for this page. Type it instead, or allow the microphone in the browser.'); }
          else { micSay('Say it', ev.error === 'no-speech' ? 'I did not hear anything. Tap and try again.' : 'That did not work. Try again, or type it.'); }
        };
        r.onend = function () { if (rec !== r) { return; } rec = null; micSay(got ? 'Say it again' : 'Say it', got ? 'Is that right? Then tap Solve.' : 'I did not hear anything. Tap and try again.'); };
        r.start(); micSay('Listening...', 'Say the whole phrase now.');
      } catch (e) { rec = null; recBad = true; micSay('Say it', 'This browser cannot listen. Type it instead.'); }
    }
    function myRank() { var rk = rankList(); for (var i = 0; i < rk.length; i++) { if (rk[i].p === pid) { return i + 1; } } return 0; }
    function standing() { // one line of score, for whichever way the show is being played
      if (S.solo) { var rk = rankList(); return '<p>' + (rk.length ? esc(rk[0].n) + ' leads with ' + rk[0].pts + '. ' : '') + 'You are number ' + myRank() + ' with ' + (me() ? me().pts : 0) + '.</p>'; }
      var h = '<p>';
      for (var t = 0; t < NT(); t++) { h += (t ? ' &middot; ' : '') + esc(tname(t)) + ' ' + S.teams[t].score; }
      return h + '</p>';
    }
    function pickerHtml() {
      var q = S.queue || [], h = '', qi;
      if (q.length) { // the running order the host lined up
        h += '<button class="pbtn go" data-a="c_play" data-v="' + q[0] + '">Start ' + esc(gameTitle(q[0])) + '</button><h3 class="big3">Tonight\'s running order</h3>';
        for (qi = 0; qi < q.length; qi++) {
          h += '<div class="qrow"><b>' + (qi + 1) + '</b><span>' + esc(gameTitle(q[qi])) + '</span><button data-a="c_q" data-v="up,' + q[qi] + '"' + (qi ? '' : ' disabled') + '>Up</button><button data-a="c_q" data-v="down,' + q[qi] + '"' + (qi < q.length - 1 ? '' : ' disabled') + '>Down</button><button data-a="c_q" data-v="del,' + q[qi] + '">Drop</button></div>';
        }
      }
      h += '<h3 class="big3">' + (q.length ? 'All games' : 'Tap a game to start it') + '</h3><p class="small">Tap a name to play it now. Tap Line up to add it to tonight\'s running order.</p><div class="glist">';
      for (var i = 0; i < C.order.length; i++) { var k = C.order[i], n = S.played[k] || 0; var inq = q.indexOf(k) >= 0; h += '<div class="grow"><button class="pbtn gbig' + (n ? ' done' : '') + '" data-a="c_play" data-v="' + k + '"><span>' + esc(gameTitle(k)) + '</span>' + (n ? '<small>played</small>' : '') + (gameNote(k) ? '<em>' + esc(gameNote(k)) + '</em>' : '') + '</button><button class="lineupb' + (inq ? ' on' : '') + '" data-a="c_q" data-v="' + (inq ? 'del,' : 'add,') + k + '">' + (inq ? 'Lined up' : 'Line up') + '</button></div>'; }
      h += '</div><button class="pbtn plain c' + (S.short ? ' sel' : '') + '" data-a="c_short">Short games: ' + (S.short ? 'on' : 'off') + '</button>';
      h = S.phase === 'lobby' ? teamSetupHtml() + h : h + teamSetupHtml();   // before the first game, teams come first
      if (S.round > 0) { h += '<button class="pbtn plain c" data-a="c_end">Finish the night and show the winner</button>'; }
      return h + '<p class="small">More controls are under the Host button at the bottom: move or remove players, team names, restart.</p>';
    }
    function locked(text) { // shared by every "everyone answers" screen
      var s = sentHere();
      if (S.acted && S.acted[pid]) { return '<h2>' + text + (s && s.label ? ': ' + esc(s.label) : '') + '</h2>' + watch('Waiting for the others.'); }
      if (s) { return '<h2>Sending...</h2><p>Hold on a second.</p>'; }
      return '';
    }
    function lobbyHtml() {
      var m = me(), lists = [], t, isBoss = S.boss === pid;
      for (t = 0; t < NT(); t++) { lists.push(''); }
      S.order.forEach(function (id) { var p = S.players[id]; if (p) { lists[S.solo ? 0 : (p.t < NT() ? p.t : 0)] += '<span class="pchip">' + face(id, 'happy') + esc(p.n) + (id === S.boss ? ' (host)' : '') + '</span>'; } });
      var h = '<div class="pface">' + face(pid, 'joy') + '</div><h2>You are in, ' + esc(m.n) + '!</h2>' + (ui.look ? lookHtml() + '<button class="pbtn plain c" data-a="look">Done</button>' : '<button class="pbtn plain c slim" data-a="look">Change my character</button>') + (isBoss ? '' : '<p>' + (S.boss ? esc(pname(S.boss)) + ' is the host and will start the first game.' : 'Waiting for the host.') + '</p>');
      if (isBoss) { return h + '<p>You run the show. ' + (S.order.length === 1 ? 'Nobody else is in yet.' : S.order.length + ' players are in.') + ' Set up teams if you want them, then start a game.</p>' + pickerHtml(); }
      if (S.solo) { h += '<div class="plist"><b class="t0c">Players</b>' + lists[0] + '</div>'; }
      else {
        h += '<div class="plist">';
        for (t = 0; t < NT(); t++) { h += '<b class="t' + t + 'c">' + esc(tname(t)) + '</b>' + (lists[t] || '<span class="small">nobody yet</span>'); }
        h += '</div><p class="small">Want a different team? Tap it.</p>' + teamBtns('switch', m.t);
      }
      return h;
    }
    function bodyHtml() {
      if (!S) { return '<h2>Looking for the TV...</h2><p>Make sure the TV shows room ' + ROOM + '.</p>'; }
      if (S.out && S.out[pid]) { return '<h2>You are out of this game</h2><p>The host took you out. Ask the host to let you back in.</p>'; }
      if (!ui.joined) { return joinHtml(); }
      var m = me();
      if (!m) { return '<h2>Joining...</h2><p>Hang on, ' + esc(ui.name) + '.</p>'; }
      var ph = S.phase, mine = S.turn === pid, s = sentHere(), h = '';
      if (ph === 'lobby') { return lobbyHtml(); }
      if (ph === 'menu') {
        var sc = standing();
        if (S.boss === pid) { return '<h2>Pick the next game</h2>' + sc + pickerHtml(); }
        return '<h2>' + (S.boss ? esc(pname(S.boss)) : 'The host') + ' is picking the next game</h2>' + sc + watch();
      }
      var lk;
      if (S.paused) { return '<h2>Paused</h2>' + watch(); }
      if (ph === 'intro') { return '<h2>' + esc(S.intro.title) + '</h2><ul class="phow">' + S.intro.how.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' + exampleHtml(S.intro.ex); }
      if (ph === 'vote_q') {
        lk = locked('Locked in'); if (lk) { return lk; }
        h = '<div class="q">' + esc(S.q.text) + '</div>';
        for (var i = 0; i < S.q.o.length; i++) { h += '<button class="pbtn o' + i + '" data-a="vote" data-v="' + i + '">' + 'ABCD'.charAt(i) + '. ' + esc(S.q.o[i]) + '</button>'; }
        return h;
      }
      if (ph === 'vote_reveal') {
        var myA = ui.myA && ui.myA.r === S.round && ui.myA.n === S.q.n ? ui.myA.a : -1, gotIt = myA === S.rv.a;
        return '<div class="pface">' + face(pid, gotIt ? 'joy' : 'sad') + '</div><h2>' + (myA < 0 ? 'No answer from you' : (gotIt ? 'You got it!' : 'Not this time')) + '</h2><p>The answer: ' + esc(S.q.o[S.rv.a]) + '</p>' + watch();
      }
      if (ph === 'ml_q') {
        lk = locked('Vote locked in'); if (lk) { return lk; }
        h = '<div class="q">' + esc(S.ml.text) + '</div><div class="half">';
        for (var w = 0; w < S.ml.who.length; w++) { h += '<button class="pbtn plain c who" data-a="mlv" data-v="' + esc(S.ml.who[w].p) + '">' + face(S.ml.who[w].p, 'happy') + '<span>' + esc(S.ml.who[w].n) + '</span></button>'; }
        return h + '</div>';
      }
      if (ph === 'ml_reveal') { return '<h2>' + (S.rv.win.length ? esc(S.rv.win.join(' and ')) : 'No votes') + '</h2>' + watch(); }
      if (ph === 'num_q') {
        lk = locked('Guess locked in'); if (lk) { return lk; }
        return '<div class="q">' + esc(S.nm.text) + '</div><input class="field" id="numin" type="number" inputmode="decimal" autocomplete="off" placeholder="Your number"><button class="pbtn go" data-a="num">Lock it in</button>';
      }
      if (ph === 'num_reveal') { return '<h2>Answer: ' + esc(S.rv.a) + '</h2>' + (S.rv.who ? '<p>Closest: ' + esc(S.rv.who) + '</p>' : '') + watch(); }
      if (ph === 'scr_q') {
        if (S.acted && S.acted[pid]) { return '<h2>You got it!</h2>' + watch('Waiting for the others.'); }
        return '<p class="small">Hint: ' + esc(S.ws.hint) + '</p><div class="pmask big2">' + esc(S.ws.mix) + '</div><input class="field" id="wordin" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="The word"><button class="pbtn go" data-a="word">Send</button><p class="small">Close spelling counts.</p>';
      }
      if (ph === 'scr_reveal') { return '<h2>' + esc(S.rv.text) + '</h2>' + watch(); }
      if (ph === 'board_pick') {
        var whyP = S.pickWhy === 'fast' ? ' got the last one right, so ' : ' ';
        if (!mine) { return '<h2>' + esc(pname(S.turn)) + ' is picking</h2><p>' + esc(pname(S.turn)) + whyP + 'picks the next question. Then everyone answers.</p>' + watch(); }
        h = '<h2 class="turn">Your turn, ' + esc(m.n) + '!</h2><p>' + (S.pickWhy === 'fast' ? 'You got the last one right. ' : '') + 'Pick a category and a point value.</p><div class="tiles">';
        for (var c = 0; c < S.board.cats.length; c++) {
          h += '<div class="tc"><div class="th">' + esc(S.board.cats[c]) + '</div>';
          for (var l = 0; l < 4; l++) { h += '<button data-a="tile" data-v="' + c + ',' + l + '"' + (S.board.used[c][l] ? ' disabled' : '') + '>' + ((l + 1) * 100) + '</button>'; }
          h += '</div>';
        }
        return h + '</div>';
      }
      if (ph === 'board_q') {
        lk = locked('Locked in'); if (lk) { return lk; }
        var bo = []; for (var bi = 0; bi < S.q.o.length; bi++) { bo.push({ i: bi, text: S.q.o[bi] }); }
        return '<p class="small">' + esc(S.q.cat) + ' for ' + S.q.val + '. Everyone answers. Take your time.</p><div class="q">' + esc(S.q.text) + '</div>' + optBtns(bo, 'ans');
      }
      if (ph === 'zoom_q') {
        if (S.locked[pid]) { return '<h2>You have had your go</h2>' + watch('The others are still looking.'); }
        return '<h2>What place is this?</h2>' + buzzBtn();
      }
      if (ph === 'zoom_ans') {
        if (!mine) { return lineHtml(); }
        if (s) { return '<h2>' + esc(s.label) + '</h2>' + watch(); }
        return '<div class="mine"><h2>' + esc(m.n) + ', vote?</h2>' + clockHtml() + '</div>' + optBtns(S.opts, 'ans') + '<p class="small">Wrong or too slow costs 100 points.</p>';
      }
      if (ph === 'board_reveal') {
        var mineB = S.rv.fast === m.n;
        return '<h2>' + esc(S.rv.text) + '</h2>' + (S.rv.nok ? '<p>' + S.rv.nok + (S.rv.nok === 1 ? ' player' : ' players') + ' got it.' + (mineB ? ' You were fastest!' : '') + '</p>' : '<p>Nobody got it.</p>') + watch();
      }
      if (ph === 'zoom_reveal') { return '<h2>' + esc(S.rv.text) + '</h2>' + watch(); }
      if (ph === 'phrase_turn') {
        var mask = '<div class="pmask">' + esc(S.ph.mask.join('')) + '</div>';
        var myGo = S.solo ? mine : m.t === S.pteam;
        if (myGo && !s) {
          h = '<h2>' + (S.solo ? 'Pick a letter' : 'Your team picks: tap a letter') + '</h2>' + mask + '<div class="keys">';
          for (var k = 0; k < 26; k++) { var L = LETTERS.charAt(k); h += '<button data-a="letter" data-v="' + L + '"' + (S.used.indexOf(L) >= 0 ? ' disabled' : '') + '>' + L + '</button>'; }
          h += '</div>';
        } else { h = '<h2>' + (myGo ? 'Sent' : (S.solo ? esc(pname(S.turn)) : esc(tname(S.pteam))) + ' picks a letter') + '</h2><p class="small">You can still solve it.</p>' + mask; }
        if (S.slock[S.solo ? pid : m.t]) { h += '<p class="small">' + (S.solo ? 'You' : 'Your team') + ' guessed wrong. Wait for the next letter to solve.</p>'; }
        else if (!s) { h += '<button class="pbtn go" data-a="buzz">I CAN SOLVE IT</button>'; }
        return h;
      }
      if (ph === 'phrase_solve') {
        if (S.solver !== pid) { return '<h2>' + esc(pname(S.solver)) + ' is solving</h2>' + watch(); }
        if (s) { return '<h2>Sent</h2>' + watch(); }
        return '<h2>' + (canHear() ? 'Say or type the whole phrase' : 'Type the whole phrase') + '</h2><div class="pmask">' + esc(S.ph.mask.join('')) + '</div>' + (canHear() ? '<button class="pbtn mic" data-a="mic" id="micb">Say it</button><p class="small" id="micn">Tap, then speak clearly, close to the phone.</p>' : '') + '<input class="field" id="solve" autocomplete="off" autocapitalize="characters" placeholder="THE PHRASE" style="font-size:20px"><button class="pbtn go" data-a="solve">Solve</button><p class="small">Close spelling counts.</p>';
      }
      if (ph === 'phrase_reveal') { return '<h2>' + esc(S.rv.text) + '</h2>' + watch(); }
      if (ph === 'feud_vote') {
        if (s) { return '<h2>Ballot locked in</h2><ol class="myb">' + (ui.fv && ui.fv.k === S.k ? ui.fv.a : []).map(function (x) { return '<li>' + esc(S.f.o[x]) + '</li>'; }).join('') + '</ol>' + watch(); }
        var fa = ui.fv && ui.fv.k === S.k ? ui.fv.a : [];
        h = '<div class="q">' + esc(S.f.q) + '</div><p class="fhelp">' + (fa.length < 5 ? 'Tap your <b>number ' + (fa.length + 1) + '</b> answer' : 'All five picked') + '</p>';
        for (var o = 0; o < S.f.o.length; o++) { var at = fa.indexOf(o); h += '<button class="pbtn plain rankb' + (at >= 0 ? ' sel' : '') + '" data-a="fpick" data-v="' + o + '"><b>' + (at >= 0 ? at + 1 : '') + '</b><span>' + esc(S.f.o[o]) + '</span></button>'; }
        return h + '<button class="pbtn go" data-a="flock"' + (fa.length < 5 ? ' disabled' : '') + '>Lock in my five</button><p class="small">Tap an answer again to take it out. If time runs out, what you have picked counts.</p>';
      }
      if (ph === 'feud_reveal') {
        var mr = null; S.f.rows.forEach(function (x) { if (x.p === pid) { mr = x; } });
        if (!mr) { return '<h2>No ballot from you</h2>' + watch(); }
        return '<div class="pface">' + face(pid, mr.crown ? 'joy' : (mr.pts ? 'happy' : 'sad')) + '</div><h2>' + (mr.crown ? 'Best ballot! ' : '') + mr.pts + ' points</h2><ol class="myb">' + mr.a.map(function (x, i) { return '<li class="m' + mr.m[i] + '">' + esc(S.f.o[x]) + '<small>' + ['not on the board', 'on the board', 'right place'][mr.m[i]] + '</small></li>'; }).join('') + '</ol>';
      }
      if (ph === 'standings' || ph === 'round_end') {
        var rkN = myRank(), all = S.order.length, sbm = S.sb && S.sb.rows[pid], lastP = rkN === all && all > 2;
        h = '<div class="pface">' + face(pid, rkN === 1 ? 'joy' : (lastP ? 'sad' : 'happy')) + '</div><h2>' + (rkN === 1 ? 'You are winning!' : (lastP ? 'You are last' : 'You are number ' + rkN + ' of ' + all)) + '</h2>' +
          '<p>' + m.pts + ' points' + (sbm && ph === 'standings' ? (sbm.g > 0 ? ', ' + sbm.g + ' of them just now.' : '. Nothing that time.') : '.') + (lastP ? ' Somebody has to be.' : '') + '</p>';
        if (ph === 'round_end' && S.boss === pid) { h += '<h3 class="big3">Play ' + S.re.more + ' more rounds of ' + esc(S.re.title) + '?</h3><button class="pbtn go" data-a="c_more">Yes, ' + S.re.more + ' more rounds</button><button class="pbtn plain c" data-a="c_next">No, pick another game</button>'; }
        return h + (S.boss === pid ? '' : watch());
      }
      if (ph === 'fam_in') {
        lk = locked('Got it. Your secret is safe'); if (lk) { return lk; }
        return '<div class="q">One true thing about you that most people here do not know</div><p class="small">One short sentence that starts with "I". Example: I once lived on a boat. The game will hide it among three made-up ones, so do not tell anyone.</p><input class="field fact" id="famin" maxlength="100" autocomplete="off" placeholder="I ..."><div class="half"><button class="pbtn go" data-a="fam" data-v="1">Send<br><small>I am a kid</small></button><button class="pbtn go" data-a="fam" data-v="0">Send<br><small>I am a grown-up</small></button></div>';
      }
      if (ph === 'fam_q' && S.fq) {
        if (S.fq.who === pid) { return '<h2>This one is about you</h2><p>Keep a straight face. You score for every person you fool.</p>' + watch(); }
        lk = locked('Vote locked in'); if (lk) { return lk; }
        h = '<div class="q">Which one is true about ' + esc(S.fq.name) + '?</div>';
        for (var fo2 = 0; fo2 < S.fq.o.length; fo2++) { h += '<button class="pbtn o' + fo2 + ' fact" data-a="famv" data-v="' + fo2 + '">' + 'ABCD'.charAt(fo2) + '. ' + esc(S.fq.o[fo2]) + '</button>'; }
        return h;
      }
      if (ph === 'fam_rv' && S.fq) {
        if (S.fq.who === pid) { return '<h2>You fooled ' + S.rv.fooled + ' of ' + S.rv.voters + '</h2><p>' + (S.rv.bonus ? 'That is worth ' + S.rv.bonus + ' points.' : 'They know you too well.') + '</p>' + watch(); }
        return '<h2>' + (S.rv.okp && S.rv.okp[pid] ? 'You knew it! +100' : 'Fooled you') + '</h2><p>True: ' + esc(S.fq.o[S.rv.a]) + '</p>' + watch();
      }
      if (ph === 'cr_q') {
        lk = locked('Answer locked in'); if (lk) { return lk; }
        return '<div class="q">' + esc(S.cr.text) + '</div>' + '<p class="small">One answer. The most obscure right answer wins. Spelling does not matter. If someone else types the same thing, you split the points.</p>' + '<input class="field" id="crin" maxlength="40" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Your answer"><button class="pbtn go" data-a="cr">Lock it in</button>';
      }
      if (ph === 'cr_judge') {
        if (S.boss !== pid) { return '<h2>The judge is deciding</h2>' + watch(); }
        h = '<h2>You are the judge</h2><p>These answers are not on the answer sheet. Is each one correct? Spelling does not matter.</p><div class="q">' + esc(S.cr.text) + '</div>';
        var askSeen = {};
        S.cr.rows.forEach(function (r) {
          var key = String(r.text).toLowerCase().replace(/[^a-z0-9]/g, '');
          if (r.st !== 'ask' || askSeen[key]) { return; }
          askSeen[key] = 1;
          var names = []; S.cr.rows.forEach(function (o) { if (o.st === 'ask' && String(o.text).toLowerCase().replace(/[^a-z0-9]/g, '') === key) { names.push(o.n); } });
          h += '<p><b>' + esc(r.text) + '</b> <span class="small">from ' + esc(names.join(', ')) + '</span></p><div class="half"><button class="pbtn dark" data-a="c_crj" data-v="' + esc(r.p) + ',1">Correct</button><button class="pbtn plain c" data-a="c_crj" data-v="' + esc(r.p) + ',0">Wrong</button></div>';
        });
        return h;
      }
      if (ph === 'cr_reveal') {
        var mineR = null; S.cr.rows.forEach(function (r) { if (r.p === pid) { mineR = r; } });
        if (!mineR) { return '<h2>No answer from you</h2>' + watch(); }
        return '<h2>' + (mineR.st === 'ok' ? mineR.pts + ' points' : '0 points') + '</h2><p>' + (mineR.st === 'ok' ? esc(mineR.name) + ': ' + esc(mineR.tier) + ', worth ' + mineR.base + '.' + (mineR.dup > 1 ? ' ' + mineR.dup + ' of you typed it, so the points are split.' : ' Nobody else in the room typed it.') + (mineR.crown ? ' Most obscure answer in the room: 50 extra!' : '') : esc(mineR.text) + ': ' + esc(mineR.why || 'not accepted.')) + '</p>' + watch();
      }
      if (ph === 'final') {
        var endBtn = S.boss === pid ? '<button class="pbtn go" data-a="c_again">New night, same players</button>' : '';
        if (S.fin.solo) { return '<div class="pface">' + face(pid, myRank() === 1 ? 'joy' : 'happy') + '</div><h2>' + (S.fin.tie ? 'A tie at the top!' : esc(S.fin.champ) + ' wins!') + '</h2><p>You finished number ' + myRank() + ' with ' + m.pts + ' points.</p>' + endBtn; }
        return '<h2>' + (S.fin.winner < 0 ? 'A tie!' : esc(tname(S.fin.winner)) + ' win!') + '</h2><p>You scored ' + m.pts + ' points. That makes you number ' + myRank() + ' of ' + S.order.length + '.</p>' + endBtn;
      }
      return watch();
    }
    function render() {
      var m = me();
      if (m) { if (ui.pts0 != null && m.pts > ui.pts0) { burst('right', '+' + (m.pts - ui.pts0)); try { if (navigator.vibrate) { navigator.vibrate([40, 40, 40]); } } catch (e9) { } } ui.pts0 = m.pts; }
      var stale = S && ui.joined && (Date.now() - lastState > 5000);
      var ban = '';
      if (S && S.v !== VERSION) { ban = '<button class="banner" data-a="reload">This phone has an old copy of the game. Tap here to refresh.</button>'; }
      else if (!net.up) { ban = '<div class="banner">Connecting to the game...</div>'; }
      else if (stale) { ban = '<div class="banner">Reconnecting to the TV...</div>'; }
      else if (ui.rtt > 2500) { ban = '<div class="banner">This phone has a slow connection. Move closer to the Wi-Fi.</div>'; }
      else if (S && S.boss === pid && S.novox && !ui.pvoice) { ban = '<button class="banner" data-a="p_voice">The TV browser has no voice. Tap here and Ace speaks from this phone.</button>'; }
      put('pbanner', ban);
      put('ptop', m ? '<div class="ptop t' + (S.solo ? 1 : m.t) + '"><span class="pill">' + face(pid, 'happy') + esc(m.n) + (S.solo ? '' : ', ' + esc(tname(m.t))) + '</span><span class="sc">' + (S.solo ? m.pts + ' pts' : (NT() === 2 ? S.teams[0].score + ' to ' + S.teams[1].score : S.teams[m.t].score + ' &middot; ' + nth(teamRank(m.t)))) + '</span></div>' : '<div class="ptop tn"><span class="sc">' + esc(C.show) + '</span><span>Room ' + ROOM + '</span></div>');
      // do not redraw a screen with a text box while someone is typing in it
      var wr = S && S.phase === 'scr_q' && S.wr ? (S.wr[pid] || 0) : 0;
      put('pnote', S && ui.failK && ui.failK === S.k ? '<div class="pnote bad">That did not reach the TV. Tap again.</div>' : (wr && !(S.acted && S.acted[pid]) ? '<div class="pnote bad">Not it. Try again. (' + wr + (wr === 1 ? ' try' : ' tries') + ')</div>' : ''));
      var ae = document.activeElement, html = bodyHtml();
      if (ae && ae.tagName === 'INPUT' && cache.pbody && (ae.getAttribute('data-hold') || cache.pbody.replace(/value="[^"]*"/g, '') === html.replace(/value="[^"]*"/g, ''))) { /* keep: someone is typing */ }
      else if (ae && ae.tagName === 'INPUT' && (ae.id === 'nm' || ae.id === 'hk') && !ui.joined && cache.pbody) { /* typing a name: wait */ }
      else if (ae && ae.tagName === 'INPUT' && (ae.id === 'wordin' || ae.id === 'numin' || ae.id === 'crin') && S && cache.pbodyK === S.k && !(S.acted && S.acted[pid]) && !sentHere()) { /* typing an answer: wait */ }
      else { var oldK = cache.pbodyK; if (put('pbody', html)) { cache.pbodyK = S ? S.k : ''; if (cache.pbodyK !== oldK) { cache.pbodyAt = Date.now(); } } }
      var isBoss = S && S.boss === pid && !!m;
      var inGame = S && S.phase !== 'lobby' && S.phase !== 'menu' && S.phase !== 'final' && S.phase !== 'round_end';
      var passive = S && /^intro$|_reveal$|^fam_rv$|^standings$/.test(S.phase);
      put('pboss', isBoss ? '<div class="bossbar">' + (inGame ? (passive ? '<button data-a="c_next">' + (S.phase === 'intro' ? 'Start now' : 'Next') + '</button>' : '<button class="alt wide" data-a="c_next">Skip this one</button>') + '<button class="alt" data-a="c_pause">' + (S.paused ? 'Go' : 'Pause') + '</button><button class="alt' + (ui.confirm === 'c_switch' ? ' sure' : '') + '" data-a="c_switch">' + (ui.confirm === 'c_switch' ? 'Sure?' : 'Switch game') + '</button>' : '') +
        '<button class="alt' + (inGame ? '' : ' wide') + '" data-a="c_menu">' + (ui.menu ? 'Close' : (inGame ? 'Host' : 'Host controls: players, teams, restart')) + '</button></div>' : '');
      var sheet = '';
      if (isBoss && ui.menu) {
        var tnow = S.now || Date.now(), between = S.phase === 'lobby' || S.phase === 'menu', t;
        var cf = function (a, label) { return '<button class="pbtn plain c' + (ui.confirm === a ? ' warn' : '') + '" data-a="' + a + '">' + (ui.confirm === a ? 'Tap again to confirm' : label) + '</button>'; };
        sheet = '<div class="sheet"><h3>The game</h3>';
        if (inGame) {
          sheet += '<div class="half"><button class="pbtn plain c" data-a="c_pause">' + (S.paused ? 'Resume the game' : 'Pause the game') + '</button><button class="pbtn plain c" data-a="c_skipq">Skip this question</button>' +
            cf('c_restart', 'Restart this game') + '<button class="pbtn plain c" data-a="c_tomenu">Pick a different game</button></div>';
        } else { sheet += '<p class="small">' + (S.phase === 'final' ? 'The night is over. Start a new one below.' : 'Tap a game on the main screen to start it. While a game runs, this is where you pause, skip, restart or switch games.') + '</p>'; }
        if (S.round > 0 && S.phase !== 'final') { sheet += '<button class="pbtn plain c" data-a="c_end">Finish the night and show the winner</button>'; }
        sheet += cf('c_again', 'New night: same players and teams, scores back to zero') + cf('c_reset', 'Start over: everyone joins and picks a team again');
        sheet += '<h3>Players (' + S.order.length + ')</h3>';
        S.order.forEach(function (id) {
          var p = S.players[id]; if (!p) { return; }
          var sig = tnow - p.seen > 10000 ? 'no signal' : (p.rtt ? (p.rtt < 700 ? 'good signal' : (p.rtt < 2000 ? 'slow' : 'very slow')) : 'checking');
          sheet += '<div class="prow"><div class="pn"><b>' + esc(p.n) + '</b>' + (id === pid ? ' (you)' : '') + ' <small>' + p.pts + ' pts &middot; ' + sig + '</small></div><div class="pt">';
          if (!S.solo) { for (t = 0; t < NT(); t++) { sheet += '<button class="tdot tb' + t + (p.t === t ? ' on' : '') + '" data-a="c_move" data-v="' + esc(id) + ',' + t + '">' + esc(tname(t).substring(0, 6)) + '</button>'; } }
          if (S.solo) { sheet += '<button class="tdot pm" data-a="c_adjp" data-v="' + esc(id) + ',-50">-50</button><button class="tdot pm" data-a="c_adjp" data-v="' + esc(id) + ',50">+50</button>'; }
          sheet += (id === pid ? '' : '<button class="tdot rm' + (ui.confirm === 'k' + id ? ' on' : '') + '" data-a="c_kick" data-v="' + esc(id) + '">' + (ui.confirm === 'k' + id ? 'Sure?' : 'Remove') + '</button>') + '</div></div>';
        });
        if (S.out) { for (var oid in S.out) { if (S.out.hasOwnProperty(oid)) { sheet += '<div class="prow"><div class="pn"><b>' + esc(S.out[oid]) + '</b> <small>removed</small></div><div class="pt"><button class="tdot" data-a="c_unkick" data-v="' + esc(oid) + '">Let back in</button></div></div>'; } } }
        sheet += between ? modeHtml() : '<h3>Teams</h3><p class="small">The number of teams can change between games. Moving a player works any time.</p>';
        if (!S.solo) {
          sheet += '<h3>Team names and scores</h3>';
          for (t = 0; t < NT(); t++) { sheet += '<div class="trow"><input class="field sm" id="tn' + t + '" maxlength="14" value="' + esc(tname(t)) + '"><button class="tdot" data-a="c_adj" data-v="' + t + ',-50">-50</button><b>' + S.teams[t].score + '</b><button class="tdot" data-a="c_adj" data-v="' + t + ',50">+50</button></div>'; }
          sheet += '<div class="half"><button class="pbtn plain c" data-a="c_names">Save team names</button>' + (NT() === 2 ? '<button class="pbtn plain c" data-a="c_preset">Kids vs Adults</button>' : '') + '</div>';
        }
        if (ui.pvoice) { phoneVoice(0); }
        var vn = ui.pvoice ? ui.pv : (S.vof ? S.vname + ' (' + S.vpos + ' of ' + S.vof + ')' : '');
        sheet += aceSheet();
        sheet += '<h3>Ace\'s voice</h3>' + (vn ? '<p class="small">Now: ' + esc(vn) + '. ' + (ui.pvoice ? 'Speaking from this phone.' : 'Speaking from the TV.') + ' The best ones come first.</p><div class="half"><button class="pbtn plain c" data-a="c_voice" data-v="-1">Previous voice</button><button class="pbtn plain c" data-a="c_voice" data-v="1">Next voice</button></div>' : '<p class="small">The TV browser has no voices. Turn on the next button and Ace speaks from here.</p>');
        sheet += '<button class="pbtn plain c' + (ui.pvoice ? ' sel' : '') + '" data-a="p_voice">Ace speaks from this phone: ' + (ui.pvoice ? 'on' : 'off') + '</button><p class="small">Turn this on if the TV has no voice (many TV browsers do not). Connect this phone to a speaker for the room.</p>';
        sheet += '<button class="pbtn plain c' + (S.short ? ' sel' : '') + '" data-a="c_short">Short games: ' + (S.short ? 'on' : 'off') + '</button>' + (between ? '' : '<p class="small">Short games take effect from the next game.</p>');
        sheet += '<button class="pbtn dark" data-a="c_menu">Close</button></div>';
      }
      var ae2 = document.activeElement;
      if (ae2 && ae2.tagName === 'INPUT' && /^(tn\d|acepin)$/.test(ae2.id) && sheet) { /* typing a team name: do not redraw */ } else {
      put('psheet', sheet); }
      var myVote = S && m && !S.paused && S.turn === pid && S.phase === 'zoom_ans' && !sentHere(), shell = document.querySelector('.ph');
      if (shell) { shell.className = 'ph' + (myVote ? ' myvote' : ''); }
      if (myVote && ui.buzzedK !== S.k) { ui.buzzedK = S.k; try { if (navigator.vibrate) { navigator.vibrate([120, 60, 120]); } } catch (e10) { } }
      tickUI();
    }
    var GUARD = { ans: 1, vote: 1, mlv: 1, tile: 1, c_next: 1, c_crj: 1, famv: 1 };
    var CONFIRM = { c_switch: 1, c_restart: 1, c_again: 1, c_reset: 1, c_kick: 1 };
    function onAct(b) {
      var a = b.getAttribute('data-a'), v = b.getAttribute('data-v'), el;
      if (CONFIRM[a]) { var ck = a === 'c_kick' ? 'k' + v : a; if (ui.confirm !== ck) { ui.confirm = ck; render(); return; } }
      ui.confirm = '';
      // A choice that shows up under a finger that was already tapping does not count: half a second of grace.
      if (GUARD[a] && Date.now() - (cache.pbodyAt || 0) < 550) { return; }
      if (a === 'team') { el = document.getElementById('nm'); if (el) { ui.name = el.value; } ui.team = +v; cache.pbody = null; put('pbody', bodyHtml()); return; }
      if (a === 'av' || a === 'col') {
        el = document.getElementById('nm'); if (el && !ui.joined) { ui.name = el.value; }
        ui[a] = +v; lsSet('gn_' + a, v); if (ui.joined) { hello(); }
        cache.pbody = null; put('pbody', bodyHtml()); return;
      }
      if (a === 'look') { ui.look = !ui.look; render(); return; }
      if (a === 'mash') { ui.earlyUntil = Date.now() + 2500; setTimeout(render, 2600); return; }   // still hammering: still locked
      if (a === 'join') {
        el = document.getElementById('nm'); var name = (el ? el.value : ui.name).replace(/[<>]/g, '').replace(/^\s+|\s+$/g, '').substring(0, 14);
        if (!name) { if (el) { el.focus(); } return; }
        if (!S) { return; }
        var hkEl = document.getElementById('hk'); if (hkEl && hkEl.value) { ui.h = hkEl.value.toLowerCase().replace(/[^a-z0-9]/g, ''); lsSet('gn_h_' + ROOM, ui.h); }
        if (ui.team < 0 || ui.team >= NT()) { if (S.solo) { ui.team = 0; } else { return; } }
        ui.name = name; ui.joined = true; ui.ep = S.epoch; lsSet('rc_name', name); lsSet('rc_room', ROOM); lsSet('rc_team', String(ui.team)); lsSet('gn_ep', String(ui.ep));
        wakeLock();
        if (el) { el.blur(); }
        hello();
      }
      else if (a === 'switch') { ui.team = +v; lsSet('rc_team', String(ui.team)); send({ t: 'team', team: ui.team }); }
      else if (a === 'reload') { try { location.reload(true); } catch (e) { location.href = location.href; } return; }
      else if (!S) { return; }
      else if (a === 'vote') { ui.myA = { r: S.round, n: S.q.n, a: +v }; doAct({ t: 'vote', a: +v }, S.q.kind === 'mix' ? 'ABCD'.charAt(+v) : S.q.o[+v]); }
      else if (a === 'mlv') { doAct({ t: 'mlv', v: v }, 'Voted'); }
      else if (a === 'num') { el = document.getElementById('numin'); if (!el || el.value === '' || isNaN(parseFloat(el.value))) { if (el) { el.focus(); } return; } var nval = parseFloat(el.value); el.blur(); doAct({ t: 'num', v: nval }, String(nval)); }
      else if (a === 'word') { el = document.getElementById('wordin'); if (!el || !el.value) { if (el) { el.focus(); } return; } send({ t: 'word', k: S.k, n: 1, text: el.value }); el.value = ''; return; }
      else if (a === 'c_play') { ctl('play', { key: v }); try { window.scrollTo(0, 0); } catch (e) { } }
      else if (a === 'c_q') { var qv = v.split(','); ctl('queue', { op: qv[0], key: qv[1] }); }
      else if (a === 'c_adjp') { var apv = v.split(','); ctl('adjp', { p: apv[0], d: +apv[1] }); }
      else if (a === 'line') { if (!sentHere()) { doAct({ t: 'buzz' }, 'In line'); } }
      else if (a === 'c_voice') { if (ui.pvoice) { phoneVoice(+v); phoneSpeak(VOICE_DEMO); render(); } else { ctl('voice', { d: +v }); } }
      else if (a === 'ace_on') { lsSet('gn_aceoff', ''); el = document.getElementById('acepin'); var apin = el ? el.value.replace(/\D/g, '') : ''; if (el && !apin) { el.focus(); return; } if (el) { el.blur(); } aceOpen(apin); }
      else if (a === 'ace_off') { lsSet('gn_aceoff', S.lv.h); ctl('live', { off: 1 }); }
      else if (a === 'c_short') { ctl('short', { on: !S.short }); }
      else if (a === 'p_voice') {
        ui.pvoice = !ui.pvoice; ui.lastSay = S.say ? S.say.id : 0;
        if (ui.pvoice) { phoneSound(); var hi = function () { if (ui.pvoice) { phoneSpeak('Hello! Ace here. I shall be speaking from this phone. Do turn me up.'); render(); } }; if (RC.host.ready()) { hi(); } else { RC.host.load(hi); } } else { RC.host.stop(); try { window.speechSynthesis.cancel(); } catch (e7) { } }
        render();
      }
      else if (a === 'c_solo') { ctl('solo', { on: v === '1' }); }
      else if (a === 'c_nteams') { ctl('nteams', { n: +v }); }
      else if (a === 'c_shuffle') { ctl('shuffle'); }
      else if (a === 'c_move') { var mv = v.split(','); ctl('move', { p: mv[0], t: +mv[1] }); }
      else if (a === 'c_kick') { ctl('kick', { p: v }); }
      else if (a === 'c_unkick') { ctl('unkick', { p: v }); }
      else if (a === 'c_restart') { ctl('restart'); ui.menu = false; }
      else if (a === 'c_reset') { ctl('reset'); ui.menu = false; }
      else if (a === 'c_skipq') { ctl('next', { k: S.k }); ui.menu = false; }
      else if (a === 'c_crj') { var cj = v.split(','); ctl('crj', { p: cj[0], ok: cj[1] === '1', said: 5, by: 'the host' }); }
      else if (a === 'fam') { el = document.getElementById('famin'); if (!el || el.value.replace(/[^A-Za-z0-9]/g, '').length < 6) { if (el) { el.focus(); } return; } var ftxt = el.value; el.blur(); doAct({ t: 'fam', text: ftxt, kid: v === '1' ? 1 : 0 }, ''); }
      else if (a === 'famv') { doAct({ t: 'famv', a: +v }, 'ABCD'.charAt(+v)); }
      else if (a === 'cr') { el = document.getElementById('crin'); if (!el || !el.value.replace(/\s/g, '')) { if (el) { el.focus(); } return; } var ctxt = el.value; el.blur(); doAct({ t: 'cr', text: ctxt }, ctxt); }
      else if (a === 'c_switch') { ui.confirm = ''; ctl('menu'); ui.menu = false; }
      else if (a === 'c_more') { ctl('more', { k: S.k }); }
      else if (a === 'c_tomenu') { ctl('menu'); ui.menu = false; }
      else if (a === 'tile') { var cl = v.split(','); doAct({ t: 'pick', c: +cl[0], l: +cl[1] }, 'Picked'); }
      else if (a === 'buzz') {
        if (sentHere()) { return; }
        try { if (navigator.vibrate) { navigator.vibrate(60); } } catch (e) { }
        if (S.phase === 'phrase_turn') { doAct({ t: 'buzz' }, 'Buzzed'); }
        else { var bdt = hnow() - (S.openAt || 0); if (bdt < 0) { if (ui.earlyUntil && Date.now() < ui.earlyUntil) { return; } ui.earlyUntil = Date.now() + 2500; send({ t: 'buzz', early: 1, k: S.k, n: 0 }); render(); setTimeout(render, 2600); } else { doAct({ t: 'buzz', dt: Math.round(bdt) }, 'Buzzed'); } }   // a tap before GO is sent too: it costs points
      }
      else if (a === 'ans') { doAct({ t: 'ans', a: +v }, S.phase === 'board_q' && S.q && S.q.o ? S.q.o[+v] : 'Answer sent'); }
      else if (a === 'letter') { doAct({ t: 'letter', l: v }, v); }
      else if (a === 'solve') { el = document.getElementById('solve'); if (!el || !el.value) { return; } var txt = el.value; el.blur(); micStop(); doAct({ t: 'solve', text: txt, alts: ui.heard && ui.heard[0] === txt ? ui.heard.slice(1) : [] }, 'Sent'); }
      else if (a === 'mic') { micStart(); }
      else if (a === 'fpick') { // build the ballot: tap to add in order, tap again to take out
        if (!ui.fv || ui.fv.k !== S.k) { ui.fv = { k: S.k, a: [], q: 0 }; }
        var fi = ui.fv.a.indexOf(+v); if (fi >= 0) { ui.fv.a.splice(fi, 1); } else if (ui.fv.a.length < 5) { ui.fv.a.push(+v); } else { return; }
        ui.fv.q++; if (ui.fv.a.length) { send({ t: 'fv', k: S.k, a: ui.fv.a.slice(), q: ui.fv.q }); } render();
      }
      else if (a === 'flock') { if (ui.fv && ui.fv.k === S.k && ui.fv.a.length === 5) { doAct({ t: 'fv', a: ui.fv.a.slice(), q: ui.fv.q + 1, l: 1 }, 'Locked in'); } }
      else if (a === 'c_next') { ctl('next', { k: S.k }); }
      else if (a === 'c_pause') { ctl('pause'); }
      else if (a === 'c_menu') { ui.menu = !ui.menu; }
      else if (a === 'c_end') { ctl('end'); ui.menu = false; }
      else if (a === 'c_again') { ctl('again'); ui.menu = false; }
      else if (a === 'c_adj') { var ad = v.split(','); ctl('adj', { team: +ad[0], d: +ad[1] }); }
      else if (a === 'c_names') { var nms = []; for (var ti = 0; ti < NT(); ti++) { var te = document.getElementById('tn' + ti); if (te) { te.blur(); nms.push(te.value); } else { nms.push(tname(ti)); } } ctl('teams', { names: nms }); }
      else if (a === 'c_lnames') { var lnm = []; for (var li2 = 0; li2 < NT(); li2++) { var le = document.getElementById('ln' + li2); if (le) { le.blur(); lnm.push(le.value); } else { lnm.push(tname(li2)); } } ctl('teams', { names: lnm }); }
      else if (a === 'c_preset') { ctl('teams', { names: ['Kids', 'Adults'] }); }
      render();
    }
    var lastTouch = 0;
    app.addEventListener('touchstart', function (e) { var b = closest(e.target, 'data-a'); if (b && /^(buzz|mash)$/.test(b.getAttribute('data-a')) && !b.disabled) { lastTouch = Date.now(); onAct(b); } });
    app.addEventListener('click', function (e) {
      var b = closest(e.target, 'data-a'); if (!b || b.disabled) { return; }
      if (/^(buzz|mash)$/.test(b.getAttribute('data-a')) && Date.now() - lastTouch < 700) { return; }
      onAct(b);
    });
    render();
  }

  /* Browsers, and TVs above all, like to keep an old copy of a page. Ask which version is the newest, and load it once if this is not it. */
  (function () {
    if (!window.GSN_BUILD || !/^http/.test(location.protocol)) { return; }
    try {
      var x = new XMLHttpRequest(); x.open('GET', 'version.txt?t=' + Date.now(), true);
      x.onload = function () {
        var v = String(x.responseText).replace(/\s/g, ''); if (x.status !== 200 || !/^[0-9a-f]{10}$/.test(v) || v === window.GSN_BUILD || qs.u === v) { return; }
        var q = location.search.replace(/([?&])u=[^&]*&?/, '$1').replace(/[?&]$/, '');
        location.replace(location.pathname + q + (q ? '&' : '?') + 'u=' + v);
      };
      x.send();
    } catch (e) { }
  })();
  if (ROLE === 'screen') { screen(); } else if (ROLE === 'play') { phone(); } else { home(); }
})();
