// ★表示と、重専用のローマ数字ランクを区別する。
import { publishedLevels } from './kasane-levels.js';

const starCourses = new Set(['easy','normal','hard','oni','ura','sealed']);
const validLevel = v => typeof v === 'number' && Number.isFinite(v) && v > 0;
const known = new Map(publishedLevels);
let levels = known;
let running, checkedAt = -Infinity;

// 再スキャンでは最新の公開譜面を優先。成績やUIDは外部へ送信しない。
export async function refreshLevels(force = false) {
  if (running) return running;
  if (!force && Date.now() - checkedAt < 300000) return;
  checkedAt = Date.now();
  running = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch('https://lencie040.github.io/kasane_taiko/db/api/v1/songs.json', {
        credentials:'omit', referrerPolicy:'no-referrer', signal:controller.signal,
        cache:force ? 'no-cache' : 'default'
      });
      if (!response.ok) return false;
      const {songs} = await response.json();
      const fresh = new Map();
      for (const song of songs) for (const chart of song.charts || []) {
        if (chart.uid && starCourses.has(chart.course) && validLevel(chart.level)) fresh.set(chart.uid,chart.level);
      }
      if (!fresh.size) return false;
      levels = fresh;
      return true;
    } catch { return false; }
    finally { clearTimeout(timeout); }
  })();
  try { return await running; } finally { running = null; }
}

export function fullMarks(best, catalog = levels) {
  let highest = 0, perfect = 0, unknown = 0;
  for (const [uid, record] of Object.entries(best)) {
    if (!['zenryo','zentoku'].includes(record?.crown)) continue;
    perfect++;
    if (record.course === 'kasane') continue;
    const level = catalog.get(uid) ?? record.level;
    if (validLevel(level)) highest = Math.max(highest, level);
    else unknown++;
  }
  return { highest, perfect, unknown };
}
