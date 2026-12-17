// Проверки целостности сайта (запускается в CI и локально: node scripts/check.js)
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let failed = false;

function fail(msg) { console.error('✗ ' + msg); failed = true; }
function ok(msg) { console.log('✓ ' + msg); }

// 1. файлы на месте
for (const f of ['index.html', 'styles.css', 'app.js', 'README.md', 'dagger.png']) {
  if (fs.existsSync(path.join(root, f))) ok('файл ' + f);
  else fail('нет файла ' + f);
}

// 2. синтаксис JS
try {
  const { execSync } = require('child_process');
  execSync('node --check app.js', { cwd: root });
  ok('app.js — синтаксис валиден');
} catch (e) { fail('app.js — синтаксическая ошибка'); }

// 3. все getElementById из app.js существуют в index.html
const js = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const ids = [...new Set([...js.matchAll(/getElementById\('([^']+)'\)/g)].map(m => m[1]))];
// ID должен быть в разметке ИЛИ создаваться динамически в app.js (id="..." в строках)
const missing = ids.filter(id => !html.includes('id="' + id + '"') && !js.includes('id="' + id + '"'));
if (missing.length) fail('ID из app.js отсутствуют в index.html: ' + missing.join(', '));
else ok('все ' + ids.length + ' ID из app.js есть в разметке');

// 4. подключены стили и скрипт (допускается ?v=… для сброса кеша)
if (/href="styles\.css(\?[^"]*)?"/.test(html)) ok('styles.css подключён');
else fail('styles.css не подключён');
if (/src="app\.js(\?[^"]*)?"/.test(html)) ok('app.js подключён');
else fail('app.js не подключён');

// 5. нет утечек токенов
for (const f of ['index.html', 'styles.css', 'app.js', 'README.md']) {
  const t = fs.readFileSync(path.join(root, f), 'utf8');
  if (/gh[pousr]_[A-Za-z0-9]{20,}/.test(t)) fail('возможный токен в ' + f);
}
ok('токенов нет');

if (failed) { console.error('CI: ЕСТЬ ПРОБЛЕМЫ'); process.exit(1); }
console.log('CI: всё чисто');
