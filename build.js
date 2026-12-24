/* Builds dist/index.html: one self-contained file (styles, libraries, game) */
var fs = require('fs'), path = require('path');
function r(f) { return fs.readFileSync(path.join(__dirname, f), 'utf8'); }
var libs = r('node_modules/paho-mqtt/paho-mqtt-min.js') + '\n' + r('node_modules/qrcode-generator/qrcode.js');
var game = ['src/content.js', 'src/profiles.js', 'src/spell.js', 'src/art.js', 'src/avatar.js', 'src/host.js', 'src/live.js', 'src/engine.js', 'src/app.js'].map(r).join('\n');
function safe(js) { return js.replace(/<\/script/gi, '<\\/script'); }
var html = '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">\n' +
  '<meta name="robots" content="noindex">\n<title>James\'s Game Show</title>\n' +
  '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Barlow:wght@500;600;700&display=swap" rel="stylesheet">\n' +
  '<style>\n' + r('src/style.css') + '</style>\n</head>\n<body>\n<div id="app"></div>\n' +
  '<script>\n' + safe(libs) + '\n</script>\n<script>\n' + safe(game) + '\n</script>\n</body>\n</html>\n';

// a short id for this exact build: the page compares it with version.txt when it opens and reloads itself if it is an old saved copy
var id = require('crypto').createHash('sha1').update(html).digest('hex').substring(0, 10);
html = html.replace('<div id="app"></div>\n', '<div id="app"></div>\n<script>window.GSN_BUILD = "' + id + '";</script>\n');
fs.writeFileSync(path.join(__dirname, 'version.txt'), id + '\n');
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('index.html', Math.round(html.length / 1024) + ' KB');
