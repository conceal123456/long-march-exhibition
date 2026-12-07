/**
 * 「铁血长征 · 随堂测验」实时排行榜同步客户端
 * 支持双模式自动切换：
 * 1) 局域网课堂极速服务模式（自动检测 /api/leaderboard 本地 SQLite 后端）
 * 2) 云端免部署模式（基于 ntfy.sh 原子追加事件流 + CORS *，支持 GitHub Pages 与离线单文件 HTML 实时同步）
 */

export const DEFAULT_CLOUD_TOPIC = 'lm1934_quiz_v3_conceal123456';
export const ADMIN_PASSCODE = '1934';
const LOCAL_CACHE_KEY = 'lm1934_quiz_local_events_v3';

function getRoomSuffix() {
  if (typeof window === 'undefined') return '';
  const p = new URLSearchParams(window.location.search);
  const raw = (p.get('room') || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  return raw;
}

export function getCloudTopic() {
  const room = getRoomSuffix();
  return room ? `${DEFAULT_CLOUD_TOPIC}_${room}` : DEFAULT_CLOUD_TOPIC;
}

/** 自动判断是否运行在本地 Python 课堂服务器上（支持 /api/* 后端） */
export function isLocalServerMode() {
  if (typeof window === 'undefined') return false;
  if (window.__LM_LOCAL_API__ === true) return true;
  const p = new URLSearchParams(window.location.search);
  if (p.get('api') === 'local') return true;
  if (p.get('api') === 'cloud') return false;
  const host = window.location.hostname;
  const port = window.location.port;
  // 本地 classroom_quiz_server.py 默认运行在 8088 端口（或 8080/8090 局域网端口）
  const isPrivateHost =
    host === '127.0.0.1' ||
    host === 'localhost' ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host);
  return isPrivateHost && (port === '8088' || port === '8080' || port === '8090');
}

export function getBackendModeLabel() {
  return isLocalServerMode() ? '局域网本地实时服务' : '云端实时同步通道';
}

function readLocalCache() {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalCache(events) {
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(events.slice(-300)));
  } catch {
    // ignore quota errors
  }
}

function appendLocalCache(ev) {
  const arr = readLocalCache();
  arr.push(ev);
  writeLocalCache(arr);
}

/**
 * 提交一条学生答卷成绩
 * @returns {Promise<{ ok: boolean, mode: string, record: object, error?: string }>}
 */
export async function submitQuizResult({ name, group = '', score, correct, total = 5, durationSec, details = [] }) {
  const record = {
    type: 'submit',
    id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: String(name || '').trim().slice(0, 20),
    group: String(group || '').trim().slice(0, 24),
    score: Number(score) || 0,
    correct: Number(correct) || 0,
    total: Number(total) || 5,
    durationSec: Math.max(1, Math.round(Number(durationSec) || 1)),
    submittedAt: Date.now(),
    details: Array.isArray(details)
      ? details.map((d) => ({ qid: String(d.qid || ''), ok: Boolean(d.ok) }))
      : [],
  };

  appendLocalCache(record);

  if (isLocalServerMode()) {
    try {
      const res = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { ok: true, mode: 'local', record };
    } catch (err) {
      return { ok: false, mode: 'local', record, error: String(err?.message || err) };
    }
  }

  // 云端 ntfy.sh 原子追加（使用 text/plain 避免触发 CORS 预检，兼容所有手机浏览器与 file://）
  try {
    const topic = getCloudTopic();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    const res = await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      body: JSON.stringify(record),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { ok: true, mode: 'cloud', record };
  } catch (err) {
    return { ok: false, mode: 'cloud', record, error: String(err?.message || err) };
  }
}

/**
 * 管理员清空本场排行榜（发布带时间戳的 reset 标记事件）
 */
export async function resetLeaderboard(passcode) {
  if (String(passcode || '').trim() !== ADMIN_PASSCODE) {
    return { ok: false, error: '管理员口令不正确' };
  }

  const resetEv = {
    type: 'reset',
    id: `rst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ts: Date.now(),
  };

  // 清空本机缓存并记录本次 reset 标记，保证当前屏幕毫秒级归零
  writeLocalCache([resetEv]);

  if (isLocalServerMode()) {
    try {
      const res = await fetch('/api/admin/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: ADMIN_PASSCODE, ts: resetEv.ts }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { ok: true, mode: 'local' };
    } catch (err) {
      return { ok: false, error: String(err?.message || err) };
    }
  }

  try {
    const topic = getCloudTopic();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    const res = await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      body: JSON.stringify(resetEv),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { ok: true, mode: 'cloud' };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}

/**
 * 拉取全部有效事件并计算实时排行榜与统计指标
 */
export async function fetchLeaderboard() {
  let remoteEvents = [];
  let source = 'local-cache';
  let online = false;
  let error = '';

  if (isLocalServerMode()) {
    try {
      const res = await fetch(`/api/leaderboard?_=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      remoteEvents = Array.isArray(data?.events) ? data.events : [];
      source = 'local-server';
      online = true;
    } catch (err) {
      error = String(err?.message || err);
    }
  } else {
    try {
      const topic = getCloudTopic();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9000);
      const res = await fetch(
        `https://ntfy.sh/${encodeURIComponent(topic)}/json?poll=1&since=all&_=${Date.now()}`,
        { cache: 'no-store', signal: ctrl.signal }
      );
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const lines = text.split('\n').filter((l) => l.trim().length > 0);
      lines.forEach((line) => {
        try {
          const envelope = JSON.parse(line);
          if (envelope?.event !== 'message' || typeof envelope?.message !== 'string') return;
          const payload = JSON.parse(envelope.message);
          if (payload && (payload.type === 'submit' || payload.type === 'reset')) {
            if (envelope.time) {
              payload._serverTs = envelope.time * 1000;
            }
            if (!payload.submittedAt && envelope.time) {
              payload.submittedAt = envelope.time * 1000;
            }
            remoteEvents.push(payload);
          }
        } catch {
          // skip malformed lines
        }
      });
      source = 'cloud';
      online = true;
    } catch (err) {
      error = String(err?.message || err);
    }
  }

  // 在线时以远端事件顺序为准，同时合并最近 30 秒内尚未被远端索引的本机新事件（包括刚点击的 reset）
  const cached = readLocalCache();
  const merged = online ? [...remoteEvents] : [...cached];
  if (online) {
    const seen = new Set(remoteEvents.map((e) => e.id).filter(Boolean));
    cached.forEach((e) => {
      if (e?.id && !seen.has(e.id)) {
        const ts = e.submittedAt || e.ts || 0;
        if (Date.now() - ts < 30000) merged.push(e);
      }
    });
  }

  const summary = computeLeaderboard(merged);
  return {
    ...summary,
    online,
    source,
    error,
    fetchedAt: Date.now(),
  };
}

/**
 * 依据事件列表聚合排序：
 * - 严格按服务端到达顺序忽略最新一次 reset 之前的全部历史提交（彻底免疫手机与电脑本地时钟偏差）
 * - 同姓名+同分组多次作答时保留最佳成绩（同时记录作答次数 attempts）
 * - 排序规则：得分降序 → 用时升序 → 提交时间升序
 */
export function computeLeaderboard(events = []) {
  let latestResetIdx = -1;
  let latestResetTs = 0;
  events.forEach((ev, idx) => {
    if (ev && ev.type === 'reset') {
      latestResetIdx = idx;
      const t = Number(ev._serverTs || ev.ts || ev.submittedAt || 0);
      if (t > latestResetTs) latestResetTs = t;
    }
  });

  const validSubmits = [];
  const seenIds = new Set();

  events.forEach((ev, idx) => {
    if (!ev || ev.type !== 'submit') return;
    if (!ev.name) return;
    // 在最新 reset 之前到达的事件一律清空
    if (latestResetIdx >= 0 && idx < latestResetIdx) return;
    // 若仅有时间戳可比（例如离线缓存），也过滤掉早于 reset 的旧记录
    const effTs = Number(ev._serverTs || ev.submittedAt || 0);
    if (latestResetIdx < 0 && latestResetTs > 0 && effTs <= latestResetTs) return;
    if (ev.id && seenIds.has(ev.id)) return;
    if (ev.id) seenIds.add(ev.id);
    validSubmits.push(ev);
  });

  // 按人聚合并保留最高分（分数相同保留用时更短者）
  const bestByPerson = new Map();
  validSubmits.forEach((ev) => {
    const personKey = `${ev.name.trim().toLowerCase()}__${(ev.group || '').trim().toLowerCase()}`;
    const existing = bestByPerson.get(personKey);
    if (!existing) {
      bestByPerson.set(personKey, { ...ev, attempts: 1 });
    } else {
      const better =
        ev.score > existing.score ||
        (ev.score === existing.score && ev.durationSec < existing.durationSec);
      const next = better ? { ...ev, attempts: existing.attempts + 1 } : { ...existing, attempts: existing.attempts + 1 };
      bestByPerson.set(personKey, next);
    }
  });

  const rankings = Array.from(bestByPerson.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.durationSec !== b.durationSec) return a.durationSec - b.durationSec;
    return (a.submittedAt || 0) - (b.submittedAt || 0);
  });

  rankings.forEach((item, idx) => {
    item.rank = idx + 1;
  });

  const participantCount = rankings.length;
  const totalSubmissions = validSubmits.length;
  const avgScore =
    participantCount > 0
      ? Math.round((rankings.reduce((acc, r) => acc + r.score, 0) / participantCount) * 10) / 10
      : 0;
  const fullScoreList = rankings.filter((r) => r.score === 100);
  const fullScoreCount = fullScoreList.length;
  const fastestFullSec = fullScoreCount > 0 ? Math.min(...fullScoreList.map((r) => r.durationSec)) : null;

  // 各题正确率统计（基于全部有效提交）
  const qStatsMap = new Map();
  validSubmits.forEach((ev) => {
    if (!Array.isArray(ev.details)) return;
    ev.details.forEach((d) => {
      if (!d || !d.qid) return;
      const cur = qStatsMap.get(d.qid) || { qid: d.qid, total: 0, correct: 0 };
      cur.total += 1;
      if (d.ok) cur.correct += 1;
      qStatsMap.set(d.qid, cur);
    });
  });

  const questionStats = Array.from(qStatsMap.values())
    .map((q) => ({
      ...q,
      accuracy: q.total > 0 ? Math.round((q.correct / q.total) * 100) : 0,
    }))
    .sort((a, b) => a.accuracy - b.accuracy || b.total - a.total);

  return {
    rankings,
    rawSubmissions: validSubmits.sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0)),
    participantCount,
    totalSubmissions,
    avgScore,
    fullScoreCount,
    fastestFullSec,
    questionStats,
    latestResetTs,
  };
}

/** 格式化用时与时间戳 */
export function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s < 60) return `${s}秒`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}分${String(r).padStart(2, '0')}秒`;
}

export function formatClockTime(ts) {
  if (!ts) return '--:--:--';
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/** 导出 UTF-8 BOM CSV（Excel 打开中文零乱码） */
export function exportRankingsToCsv(rankings, filename = '铁血长征_随堂测验实时排名.csv') {
  const header = ['名次', '姓名', '班级/分组', '最高得分', '答对题数', '用时(秒)', '作答次数', '提交时间'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = rankings.map((r) => [
    r.rank,
    r.name,
    r.group || '-',
    r.score,
    `${r.correct}/${r.total}`,
    r.durationSec,
    r.attempts || 1,
    new Date(r.submittedAt || Date.now()).toLocaleString('zh-CN'),
  ]);
  const csv = '\uFEFF' + [header, ...rows].map((row) => row.map(esc).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
