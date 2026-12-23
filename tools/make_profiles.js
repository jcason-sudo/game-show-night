/* Builds src/profiles.js: the player characters, from react-kawaii by Elizabet "Miuki Miu" (MIT licence,
   github.com/elizabetdev/react-kawaii). Usage: node tools/make_profiles.js /path/to/react-kawaii/packages/react-kawaii/src/ */
var fs = require('fs'), path = require('path');
var SRC = process.argv[2], P = {};
fs.readFileSync(SRC + 'components/common/paths.ts', 'utf8').replace(/(\w+):\s*\n?\s*'([^']+)'/g, function (m, k, v) { P[k] = v; });
function body(name) {
  var s = fs.readFileSync(SRC + 'components/' + name + '.tsx', 'utf8');
  var scale = /getFaceScale\(([\d.]+)\)/.exec(s), pos = /figmaFaceXYPosition = '([^']+)'/.exec(s);
  var b = s.slice(s.indexOf('<svg'), s.lastIndexOf('</svg>')).replace(/<svg[^>]*>/, '');
  b = b.replace(/<Face[\s\S]*?\/>/, '{FACE}');
  b = b.replace(/\{color\}/g, '"{C}"').replace(/=\{([\d.]+)\}/g, '="$1"');
  b = b.replace(/fillRule/g, 'fill-rule').replace(/clipRule/g, 'clip-rule').replace(/strokeWidth/g, 'stroke-width').replace(/strokeLinecap/g, 'stroke-linecap').replace(/strokeLinejoin/g, 'stroke-linejoin').replace(/fillOpacity/g, 'fill-opacity').replace(/className/g, 'class');
  b = b.replace(/\{(?!FACE\}|C\})[^}]*\}/g, '').replace(/\s*\n\s*/g, ' ').replace(/>\s+</g, '><').replace(/\s*\{FACE\}\s*/, '{FACE}').trim();
  return { b: b, f: 'translate(' + (pos ? pos[1] : '87 100') + ') scale(' + (scale ? (parseFloat(scale[1]) / 66).toFixed(4) : '1') + ')' };
}
var LIST = [['cat', 'Cat', 'Cat'], ['dino', 'Dino', 'HumanDinosaur'], ['ghost', 'Ghost', 'Ghost'], ['robot', 'Robot', 'Cyborg'], ['planet', 'Planet', 'Planet'], ['pop', 'Ice pop', 'IceCream'], ['mug', 'Mug', 'Mug'], ['bubble', 'Chatterbox', 'SpeechBubble'], ['pack', 'Backpack', 'Backpack'], ['kitty', 'Kitty suit', 'HumanCat']];
var out = LIST.map(function (l) { var x = body(l[2]); return { k: l[0], n: l[1], f: x.f, b: x.b }; });
fs.writeFileSync(path.join(__dirname, '../src/profiles.js'),
  '/* Player characters. Made by tools/make_profiles.js from react-kawaii by Elizabet "Miuki Miu" (MIT licence,\n   github.com/elizabetdev/react-kawaii). Do not edit by hand. */\nvar RC = (typeof RC !== \'undefined\') ? RC : {};\n' +
  'RC.faces = ' + JSON.stringify({ joy: P.defs, happy: P.happy, sad: P.sad, b1: P.bliss1, b2: P.bliss2, ko1: P.ko1, ko2: P.ko2 }) + ';\nRC.chars = ' + JSON.stringify(out) + ';\n' +
  `RC.colors = ['#F9D648', '#F0643A', '#5BC0EB', '#7BD389', '#B79CED', '#FF9EBB', '#E8C39E', '#EEF3F1'];
/* One player character as an SVG string. mood: happy, joy, shocked, sad or ko */
RC.charSvg = function (av, col, mood) {
  var c = RC.chars[(av || 0) % RC.chars.length], f = RC.faces, m = mood || 'happy', mouth, eyes = '<circle cx="5.5" cy="6.5" r="4.5"/><circle cx="57.5" cy="6.5" r="4.5"/>';
  if (m === 'joy') { mouth = '<path d="' + f.joy + '" transform="translate(0,1)"/><ellipse cx="15" cy="15.6" rx="6.4" ry="3.6" fill="#E74144"/>'; eyes = '<g transform="translate(1,0)"><path d="' + f.b1 + '"/><path d="' + f.b2 + '"/></g>'; }
  else if (m === 'shocked') { mouth = '<ellipse cx="15" cy="14" rx="9" ry="10"/>'; }
  else if (m === 'sad' || m === 'ko') { mouth = '<path d="' + f.sad + '" transform="translate(14.999999,5.5) scale(1,-1) translate(-14.999999,-5.5)"/>'; if (m === 'ko') { eyes = '<g transform="translate(1.5,1)"><path d="' + f.ko1 + '"/><path d="' + f.ko2 + '"/></g>'; } }
  else { mouth = '<path d="' + f.happy + '"/>'; }
  var face = '<g transform="' + c.f + '" fill="#000"><g transform="translate(18,16)">' + mouth + '</g><g transform="translate(0,15)" opacity="0.2"><circle cx="3" cy="3" r="3"/><circle cx="63" cy="3" r="3"/></g><g transform="translate(2,0)">' + eyes + '</g></g>';
  return '<svg class="chr" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none" aria-hidden="true">' + c.b.split('{C}').join(RC.colors[(col || 0) % RC.colors.length]).replace('{FACE}', face) + '</svg>';
};
if (typeof module !== 'undefined') { module.exports = RC; }
`);
console.log(out.map(function (o) { return o.k + ' ' + o.b.length + (o.b.indexOf('{FACE}') < 0 ? ' NOFACE' : ''); }).join(', '));
