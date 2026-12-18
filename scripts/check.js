// Проверки целостности сайта (запускается в CI и локально: node scripts/check.js)
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let failed = false;

function fail(msg) { console.error('✗ ' + msg); failed = true; }
function ok(msg) { console.log('✓ ' + msg); }

// 1. файлы на месте
for (const f of ['index.html', 'styles.css', 'app.js', 'README.md']) {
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

// 6. тренд героев: снимок data/hero-trend.json (если есть) — структура и целостность
const trendPath = path.join(root, 'data', 'hero-trend.json');
if (fs.existsSync(trendPath)) {
  try {
    const t = JSON.parse(fs.readFileSync(trendPath, 'utf8'));
    const isDay = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
    const daysOk = t && t.v === 1 && Array.isArray(t.days) && t.days.length >= 7 && t.days.every(isDay) && t.days.every((d, i) => i === 0 || d > t.days[i - 1]);
    const ids = t && t.heroes && typeof t.heroes === 'object' ? Object.keys(t.heroes) : [];
    const heroesOk = ids.length >= 30 && ids.every(id => Array.isArray(t.heroes[id]) && t.heroes[id].length === t.days.length * 2 && t.heroes[id].every(n => typeof n === 'number' && isFinite(n) && n >= 0));
    // в каждом ряду хотя бы где-то должны быть матчи
    const filledOk = heroesOk && ids.every(id => t.heroes[id].some((n, i) => i % 2 === 1 && n > 0));
    if (daysOk && heroesOk && filledOk) ok('data/hero-trend.json — ' + t.days.length + ' дн. (' + t.days[0] + '…' + t.days[t.days.length - 1] + '), ' + ids.length + ' героев');
    else fail('data/hero-trend.json — битая структура снимка тренда');
  } catch (e) { fail('data/hero-trend.json — невалидный JSON: ' + e.message); }
} else {
  ok('data/hero-trend.json отсутствует (плашка тренда скрыта)');
}
// воркфлоу ежедневного снимка на месте
if (fs.existsSync(path.join(root, '.github', 'workflows', 'hero-trend.yml'))) ok('workflow hero-trend.yml на месте');
else fail('нет .github/workflows/hero-trend.yml');

if (failed) { console.error('CI: ЕСТЬ ПРОБЛЕМЫ'); process.exit(1); }
console.log('CI: всё чисто');
