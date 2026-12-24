/* Plays many simulated nights and checks that Ace has a recording for what he says. Lists what he would have to skip. */
var fs = require('fs'), path = require('path'), H = require('../src/host.js').host;
var NAMES = ['James', 'Michelle', 'Uncle Bob', 'Luca', 'Grandma', 'Xyzzo', 'Leo', 'Dani T', 'Carmen', 'John', 'Mia', 'Aunt Sue'], TEAMS = ['Family Casey', 'Kids', 'Adults', 'Jokers', 'Team Bruno'];
global.NAMES = NAMES; var got = {}, last = -1;
global.HEAR = function (S) { if (S.say.id === last) { return; } last = S.say.id; got[S.say.text] = (got[S.say.text] || 0) + 1; };
var t = fs.readFileSync(path.join(__dirname, 'engine.test.js'), 'utf8').split('var phases = {};')[0]
  .replace("name: 'Bot<' + i + '>'", 'name: NAMES[i]').replace("RC.content.hostJudges = true;", '').replace("if (steps % 97 === 0)", 'HEAR(E.state()); if (steps % 97 === 0)').replace(/__dirname/g, JSON.stringify(__dirname))
  .replace("E.handle({ p: 'p0', t: 'ctl', c: 'nteams', a: { n: nT } }, now);", "E.handle({ p: 'p0', t: 'ctl', c: 'nteams', a: { n: nT } }, now); " + JSON.stringify(TEAMS) + ".forEach(function (x, i) { if (E.state().teams[i]) { E.state().teams[i].name = x; } });");
var play = new Function('require', t + '\nreturn play;')(require);
for (var s = 1; s <= +(process.argv[2] || 120); s++) { play(s, 2 + s % 11, function (i) { return i; }, 0.2 + (s % 7) / 10); }
var all = process.argv[3] ? JSON.parse(fs.readFileSync(process.argv[3], 'utf8')) : null, idx = {};
if (all) { all.forEach(function (x) { idx[x.id] = 1; }); } else { var m = fs.readFileSync(path.join(__dirname, '../voice/index.txt'), 'utf8').split('\n')[1]; for (var i = 0; i < m.length; i += 8) { idx[m.substr(i, 8)] = 1; } }
H._index(idx);
var n = 0, bad = {}, nb = 0, cl = 0;
Object.keys(got).forEach(function (x) { var p = H.plan(x, NAMES.concat(TEAMS)); n += p.total * got[x]; cl += p.clips.length * got[x]; p.miss.forEach(function (m) { var k = m.replace(/^ | $/g, ''); bad[k] = (bad[k] || 0) + got[x]; nb += got[x]; }); });
console.log(Object.keys(got).length + ' different lines, ' + n + ' sentences, ' + nb + ' skipped (' + (100 * nb / n).toFixed(2) + '%), ' + (cl / n).toFixed(2) + ' clips a sentence');
Object.keys(bad).sort(function (a, b) { return bad[b] - bad[a]; }).slice(0, 60).forEach(function (k) { console.log(bad[k], k); });
if (!all && nb / n > 0.05) { process.exit(1); }
