#!/usr/bin/env node
// Снимок дневной статистики героев для тренда винрейта на сайте.
// Запускается раз в сутки из .github/workflows/hero-trend.yml (и вручную для бэкфилла):
//   node scripts/snapshot-trend.js                # последние 35 дней (по умолчанию)
//   node scripts/snapshot-trend.js --days=60      # бэкфилл на 60 дней
// Пишет data/hero-trend.json: { v, updated, days: ["YYYY-MM-DD", ...], heroes: { "<id>": [wins, matches, ...] } }
// Старые дни из файла сохраняются, свежие — перезаписываются; храним последние KEEP_DAYS дней.
'use strict';
const fs = require('fs');
const path = require('path');

const API = process.env.TREND_API || 'https://api.deadlock-api.com';
const OUT = path.join(__dirname, '..', 'data', 'hero-trend.json');
const DAY = 86400;
const KEEP_DAYS = 120;
const argDays = process.argv.slice(2).find(a => /^--days=\d+$/.test(a));
const FETCH_DAYS = Math.max(7, Math.min(KEEP_DAYS, +(argDays ? argDays.slice(7) : process.env.TREND_DAYS) || 35));

const log = (...a) => console.log('[trend]', ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function fetchStats(days) {
  const now = Math.floor(Date.now() / 1000);
  const url = `${API}/v1/analytics/hero-stats?bucket=start_time_day&min_unix_timestamp=${now - days * DAY}&max_unix_timestamp=${now}`;
  let lastErr;
  for (let attempt = 1; attempt <= 5; attempt++) {
    const t = Date.now();
    try {
      const r = await fetch(url, {
        headers: { accept: 'application/json', 'user-agent': 'hz1337-trend-snapshot/1.0' },
        signal: AbortSignal.timeout(90000)
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (!Array.isArray(j) || !j.length) throw new Error('пустой ответ API');
      const mb = (+(r.headers.get('x-ch-read-compressed-bytes') || 0) / 1e6).toFixed(0);
      log(`API ${r.status}: ${j.length} строк за ${((Date.now() - t) / 1000).toFixed(1)} c (~${mb} МБ чтения)`);
      return j;
    } catch (e) {
      lastErr = e;
      log(`попытка ${attempt}/5 не удалась: ${(e && e.message) || e}`);
      if (attempt < 5) await sleep(attempt * 5000);
    }
  }
  throw lastErr || new Error('не удалось получить статистику');
}

function readExisting() {
  try {
    const j = JSON.parse(fs.readFileSync(OUT, 'utf8'));
    if (j && j.v === 1 && Array.isArray(j.days) && j.heroes && typeof j.heroes === 'object') return j;
  } catch (e) {}
  return null;
}

const dayOf = bucket => new Date(bucket * 1000).toISOString().slice(0, 10);

function merge(existing, rows) {
  // свежие данные: день -> hero_id -> [wins, matches]
  const fresh = new Map();
  for (const r of rows) {
    if (!r || typeof r.bucket !== 'number' || typeof r.hero_id !== 'number') continue;
    const matches = +r.matches || 0, wins = +r.wins || 0;
    if (matches <= 0 || wins < 0 || wins > matches) continue;
    const d = dayOf(r.bucket);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    let hm = fresh.get(d);
    if (!hm) { hm = new Map(); fresh.set(d, hm); }
    const cur = hm.get(r.hero_id) || [0, 0];
    cur[0] += wins; cur[1] += matches;
    hm.set(r.hero_id, cur);
  }
  if (fresh.size < 3) throw new Error('в ответе API слишком мало дневных бакетов (' + fresh.size + ')');

  const daySet = new Set(fresh.keys());
  const oldDays = (existing && existing.days) || [];
  for (const d of oldDays) daySet.add(d);
  const days = [...daySet].sort().slice(-KEEP_DAYS);

  const heroSet = new Set();
  for (const hm of fresh.values()) for (const id of hm.keys()) heroSet.add(String(id));
  const oldHeroes = (existing && existing.heroes) || {};
  for (const id of Object.keys(oldHeroes)) heroSet.add(String(id));
  const heroIds = [...heroSet].sort((a, b) => (+a) - (+b));

  const oldIdx = new Map(oldDays.map((d, i) => [d, i]));
  const heroes = {};
  for (const id of heroIds) {
    const arr = new Array(days.length * 2).fill(0);
    const old = oldHeroes[id];
    for (let i = 0; i < days.length; i++) {
      const d = days[i], hi = i * 2;
      const f = fresh.get(d);
      if (f && f.has(+id)) {
        const v = f.get(+id); arr[hi] = v[0]; arr[hi + 1] = v[1];
      } else if (old && oldIdx.has(d)) {
        const oi = oldIdx.get(d) * 2;
        arr[hi] = +old[oi] || 0; arr[hi + 1] = +old[oi + 1] || 0;
      }
    }
    heroes[id] = arr;
  }
  return { v: 1, days, heroes };
}

function serialize(data, updatedIso) {
  const ids = Object.keys(data.heroes);
  const lines = [
    '{"v":1,"updated":' + JSON.stringify(updatedIso) + ',"days":' + JSON.stringify(data.days) + ',',
    '"heroes":{'
  ];
  ids.forEach((id, i) => {
    lines.push(JSON.stringify(id) + ':' + JSON.stringify(data.heroes[id]) + (i < ids.length - 1 ? ',' : ''));
  });
  lines.push('}}');
  return lines.join('\n') + '\n';
}

(async () => {
  log(`запрос статистики за ${FETCH_DAYS} дн. → ${path.relative(path.join(__dirname, '..'), OUT)}`);
  const rows = await fetchStats(FETCH_DAYS);
  const existing = readExisting();
  const data = merge(existing, rows);

  const heroIds = Object.keys(data.heroes);
  if (data.days.length < 7 || heroIds.length < 30) throw new Error(`подозрительно мало данных: дней ${data.days.length}, героев ${heroIds.length}`);
  for (const id of heroIds) {
    if (!Array.isArray(data.heroes[id]) || data.heroes[id].length !== data.days.length * 2) throw new Error('битая длина ряда у героя ' + id);
  }

  const prevSig = existing ? JSON.stringify({ days: existing.days, heroes: existing.heroes }) : '';
  const nextSig = JSON.stringify({ days: data.days, heroes: data.heroes });
  const range = `${data.days[0]} … ${data.days[data.days.length - 1]}`;
  if (prevSig === nextSig) {
    log(`без изменений: ${data.days.length} дн. (${range}), ${heroIds.length} героев`);
    return;
  }

  const out = serialize(data, new Date().toISOString());
  JSON.parse(out); // проверка, что файл валидный JSON
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, out);
  log(`записано: ${data.days.length} дн. (${range}), ${heroIds.length} героев, ${(Buffer.byteLength(out) / 1024).toFixed(0)} КБ`);
})().catch(e => {
  console.error('[trend] ОШИБКА:', (e && e.message) || e);
  process.exit(1);
});
