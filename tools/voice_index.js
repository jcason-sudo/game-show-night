/* Writes voice/index.txt: a version, then the 8-character id of every recording. */
var fs = require('fs'), path = require('path'), d = path.join(__dirname, '../voice'), ids = [];
fs.readdirSync(d).forEach(function (x) { if (/^\w\w$/.test(x)) { fs.readdirSync(path.join(d, x)).forEach(function (f) { if (/^[0-9a-v]{8}\.mp3$/.test(f)) { ids.push(f.substr(0, 8)); } }); } });
ids.sort(); var h = require('crypto').createHash('sha1'); ids.forEach(function (i) { h.update(i).update(fs.readFileSync(path.join(d, i.substr(0, 2), i + '.mp3'))); });
fs.writeFileSync(path.join(d, 'index.txt'), h.digest('hex').substr(0, 8) + '\n' + ids.join('') + '\n'); console.log(ids.length + ' recordings');
