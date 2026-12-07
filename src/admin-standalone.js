import './styles/standalone-admin.css';
import QRCode from 'qrcode';
import { QUIZ_BANK } from './data/quizBank.js';
import {
  ADMIN_PASSCODE,
  fetchLeaderboard,
  resetLeaderboard,
  submitQuizResult,
  exportRankingsToCsv,
  formatDuration,
  formatClockTime,
  getBackendModeLabel,
  getCloudTopic,
} from './data/leaderboardClient.js';

const PUBLIC_QUIZ_URL = 'https://conceal123456.github.io/long-march-exhibition/quiz.html';
const AUTH_SESSION_KEY = 'lm1934_admin_auth_ok_v3';
const CUSTOM_QR_KEY = 'lm1934_custom_quiz_url_v3';
const QUESTION_MAP = new Map(QUIZ_BANK.map((q) => [q.id, q]));

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getDefaultQuizUrl() {
  const custom = localStorage.getItem(CUSTOM_QR_KEY) || '';
  if (custom.trim()) return custom.trim();
  if (/^https?:/i.test(window.location.protocol)) {
    const base = new URL('./quiz.html', window.location.href).href;
    const room = new URLSearchParams(window.location.search).get('room');
    return room ? `${base}?room=${encodeURIComponent(room)}` : base;
  }
  return PUBLIC_QUIZ_URL;
}

class AdminLeaderboardApp {
  constructor(rootEl) {
    this.root = rootEl;
    const params = new URLSearchParams(window.location.search);
    const keyFromUrl = params.get('key') || '';
    this.authed =
      keyFromUrl === ADMIN_PASSCODE || sessionStorage.getItem(AUTH_SESSION_KEY) === '1';
    if (this.authed) sessionStorage.setItem(AUTH_SESSION_KEY, '1');

    this.board = {
      rankings: [],
      participantCount: 0,
      totalSubmissions: 0,
      avgScore: 0,
      fullScoreCount: 0,
      fastestFullSec: null,
      questionStats: [],
      online: false,
      source: 'init',
      error: '',
      fetchedAt: 0,
    };
    this.searchKeyword = '';
    this.qrUrl = getDefaultQuizUrl();
    this.qrDataUrl = '';
    this.gateError = '';
    this.pollHandle = null;
    this.busyRefresh = false;

    this._render();
    this._bindEvents();
    if (this.authed) {
      this._bootDashboard();
    }
  }

  _bootDashboard() {
    this._generateQr(this.qrUrl);
    this._refresh();
    if (this.pollHandle) clearInterval(this.pollHandle);
    this.pollHandle = window.setInterval(() => this._refresh(), 3000);
  }

  _generateQr(targetUrl) {
    this.qrUrl = targetUrl;
    QRCode.toDataURL(targetUrl, {
      width: 260,
      margin: 2,
      color: { dark: '#080A0F', light: '#F6F1E7' },
      errorCorrectionLevel: 'M',
    })
      .then((dataUrl) => {
        this.qrDataUrl = dataUrl;
        const img = this.root.querySelector('#adm-qr-img');
        if (img) img.src = dataUrl;
        const box = this.root.querySelector('#adm-qr-url-box');
        if (box) box.textContent = targetUrl;
      })
      .catch(() => {});
  }

  async _refresh() {
    if (this.busyRefresh) return;
    this.busyRefresh = true;
    try {
      this.board = await fetchLeaderboard();
      this._renderDashboardBody();
    } finally {
      this.busyRefresh = false;
    }
  }

  _renderGate() {
    return `
      <div class="adm-gate-wrap">
        <form id="adm-gate-form" class="adm-gate">
          <div class="adm-kicker">铁血长征 · 随堂测验管理员控制台</div>
          <h1>实时答题排名后台</h1>
          <p>请输入管理员口令进入实时排名大屏。本页面仅面向汇报人与老师，扫码学生端无法访问。</p>
          <input
            id="adm-pass-input"
            class="adm-input"
            type="password"
            placeholder="请输入管理员口令（默认 1934）"
            autocomplete="off"
          />
          <div class="adm-err" id="adm-gate-err">${escapeHtml(this.gateError)}</div>
          <button type="submit" class="adm-btn primary full">进入实时排名控制台</button>
        </form>
      </div>
    `;
  }

  _renderDashboardShell() {
    const modeLabel = getBackendModeLabel();
    const roomTopic = getCloudTopic();
    return `
      <header class="adm-topbar">
        <div class="adm-brand">
          <span class="adm-seal"></span>
          <span>铁血长征 · 随堂测验实时排名（管理员端）</span>
        </div>
        <div class="adm-actions">
          <span class="adm-status-pill" id="adm-status-pill">
            <span class="adm-dot"></span>
            <span id="adm-status-text">${escapeHtml(modeLabel)} · 正在同步…</span>
          </span>
          <button type="button" class="adm-btn" data-adm-action="refresh">↻ 立即刷新</button>
          <button type="button" class="adm-btn" data-adm-action="export">⬇ 导出 CSV</button>
          <button type="button" class="adm-btn" data-adm-action="demo">+ 彩排模拟数据</button>
          <button type="button" class="adm-btn danger" data-adm-action="reset">🗑 清空本场排名</button>
        </div>
      </header>

      <main class="adm-main">
        <section class="adm-left">
          <div class="adm-kpis" id="adm-kpis"></div>
          <div class="adm-podium" id="adm-podium"></div>

          <section class="adm-panel">
            <div class="adm-panel-head">
              <h2>实时成绩排行榜（按得分降序 · 同分用时短优先）</h2>
              <input
                id="adm-search-input"
                class="adm-search"
                type="search"
                placeholder="搜索姓名或班级…"
                value="${escapeHtml(this.searchKeyword)}"
              />
            </div>
            <div class="adm-table-wrap" id="adm-table-wrap"></div>
          </section>

          <section class="adm-panel">
            <div class="adm-panel-head">
              <h2>薄弱题目正确率诊断（便于现场点评）</h2>
              <span style="font-size:12px;color:var(--dim);">数据频道：${escapeHtml(roomTopic)}</span>
            </div>
            <div class="adm-qstat-list" id="adm-qstats"></div>
          </section>
        </section>

        <aside class="adm-side">
          <div class="adm-qr-card">
            <div class="adm-kicker">学生扫码专用入口 · 严格单页无其它路由</div>
            <h3>手机扫码参与随机 5 题</h3>
            <div class="adm-qr-frame">
              <img id="adm-qr-img" src="${this.qrDataUrl}" alt="学生扫码答题二维码" />
            </div>
            <div class="adm-url-box" id="adm-qr-url-box">${escapeHtml(this.qrUrl)}</div>
            <button type="button" class="adm-btn primary full" data-adm-action="copy-url">复制学生扫码链接</button>
            <p class="adm-tip">学生端已剥离全部 3D 模型与音视频，gzip 体积仅约 14KB，扫码即开且仅显示答题页，提交后 3 秒内自动上榜。</p>

            <div class="adm-custom-row">
              <label for="adm-custom-url">切换扫码链接（如使用局域网极速服务可填 http://本机IP:8088/quiz.html）</label>
              <input
                id="adm-custom-url"
                class="adm-input"
                style="height:36px;font-size:12.5px;"
                type="url"
                value="${escapeHtml(this.qrUrl)}"
                placeholder="${PUBLIC_QUIZ_URL}"
              />
              <div style="display:flex;gap:8px;">
                <button type="button" class="adm-btn" style="flex:1;" data-adm-action="apply-url">更新二维码</button>
                <button type="button" class="adm-btn" data-adm-action="reset-url">恢复默认</button>
              </div>
            </div>
          </div>
        </aside>
      </main>

      <!-- 内置二次确认弹窗（替代浏览器原生 prompt，杜绝被拦截导致无法清空） -->
      <div class="adm-modal" id="adm-reset-modal" aria-hidden="true">
        <div class="adm-modal-backdrop" data-adm-action="close-modal"></div>
        <div class="adm-modal-box" role="dialog" aria-modal="true">
          <div class="adm-kicker">高风险操作确认</div>
          <h3>确认清空本场全部排行榜？</h3>
          <p>清空后，当前榜单中的全部测试/彩排记录将立即归零，所有终端与大屏将在 3 秒内同步清空并开启新一轮计分。</p>
          <div class="adm-modal-btns">
            <button type="button" class="adm-btn" data-adm-action="close-modal">取消</button>
            <button type="button" class="adm-btn danger" id="adm-confirm-reset-btn" data-adm-action="confirm-reset">确认立即清空</button>
          </div>
        </div>
      </div>

      <div class="adm-toast" id="adm-toast" aria-live="polite"></div>
    `;
  }

  _renderDashboardBody() {
    const b = this.board;
    const pill = this.root.querySelector('#adm-status-pill');
    const stText = this.root.querySelector('#adm-status-text');
    if (pill && stText) {
      pill.classList.toggle('offline', !b.online);
      stText.textContent = b.online
        ? `${getBackendModeLabel()} · 已更新 ${formatClockTime(b.fetchedAt)}`
        : `离线回退模式（本机缓存）· ${formatClockTime(b.fetchedAt)}`;
    }

    const kpisEl = this.root.querySelector('#adm-kpis');
    if (kpisEl) {
      kpisEl.innerHTML = `
        <div class="adm-kpi">
          <span>参与人数</span>
          <strong>${b.participantCount}</strong>
          <small>累计提交 ${b.totalSubmissions} 份答卷</small>
        </div>
        <div class="adm-kpi">
          <span>平均得分</span>
          <strong>${b.participantCount > 0 ? b.avgScore : '--'}</strong>
          <small>满分 100 分（每题 20 分）</small>
        </div>
        <div class="adm-kpi">
          <span>满分人数</span>
          <strong>${b.fullScoreCount}</strong>
          <small>${
            b.participantCount > 0
              ? `满分率 ${Math.round((b.fullScoreCount / b.participantCount) * 100)}%`
              : '等待第一位满分同学'
          }</small>
        </div>
        <div class="adm-kpi">
          <span>最快满分用时</span>
          <strong>${b.fastestFullSec ? formatDuration(b.fastestFullSec) : '--'}</strong>
          <small>同分按用时由短到长排位</small>
        </div>
      `;
    }

    const podiumEl = this.root.querySelector('#adm-podium');
    if (podiumEl) {
      const top3 = [0, 1, 2].map((idx) => b.rankings[idx] || null);
      const titles = ['第 1 名 · 榜首', '第 2 名 · 榜眼', '第 3 名 · 探花'];
      podiumEl.innerHTML = top3
        .map((item, idx) => {
          if (!item) {
            return `
              <div class="adm-pod-card r${idx + 1}">
                <div class="adm-pod-rank">${titles[idx]}</div>
                <div class="adm-pod-name" style="color:var(--dim);">虚位以待</div>
                <div class="adm-pod-meta">等待同学扫码提交答卷</div>
                <div class="adm-pod-score">--<span>分</span></div>
              </div>
            `;
          }
          return `
            <div class="adm-pod-card r${idx + 1}">
              <div class="adm-pod-rank">${titles[idx]}</div>
              <div class="adm-pod-name">${escapeHtml(item.name)}</div>
              <div class="adm-pod-meta">${escapeHtml(item.group || '未填班级')} · 用时 ${formatDuration(item.durationSec)}</div>
              <div class="adm-pod-score">${item.score}<span>分（${item.correct}/${item.total}）</span></div>
            </div>
          `;
        })
        .join('');
    }

    const tableWrap = this.root.querySelector('#adm-table-wrap');
    if (tableWrap) {
      const kw = this.searchKeyword.trim().toLowerCase();
      const filtered = kw
        ? b.rankings.filter(
            (r) =>
              r.name.toLowerCase().includes(kw) ||
              (r.group || '').toLowerCase().includes(kw)
          )
        : b.rankings;

      if (filtered.length === 0) {
        tableWrap.innerHTML = `
          <div class="adm-empty">
            ${
              b.participantCount === 0
                ? '本场尚无提交记录。请邀请老师和同学扫描右侧二维码答题，提交后将每 3 秒自动刷新上榜。'
                : '没有匹配当前搜索词的记录。'
            }
          </div>
        `;
      } else {
        const rows = filtered
          .map(
            (r) => `
            <tr>
              <td><span class="adm-rank-badge ${r.rank <= 3 ? `r${r.rank}` : ''}">${r.rank}</span></td>
              <td><strong>${escapeHtml(r.name)}</strong></td>
              <td>${escapeHtml(r.group || '-')}</td>
              <td><span class="adm-score-val ${r.score === 100 ? 'perfect' : ''}">${r.score} 分</span></td>
              <td>${r.correct} / ${r.total}</td>
              <td>${formatDuration(r.durationSec)}</td>
              <td>${r.attempts || 1} 次</td>
              <td style="color:var(--muted);">${formatClockTime(r.submittedAt)}</td>
            </tr>
          `
          )
          .join('');
        tableWrap.innerHTML = `
          <table class="adm-table">
            <thead>
              <tr>
                <th>名次</th>
                <th>姓名</th>
                <th>班级 / 小组</th>
                <th>最高分</th>
                <th>答对</th>
                <th>用时</th>
                <th>作答次数</th>
                <th>提交时间</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        `;
      }
    }

    const qstatsEl = this.root.querySelector('#adm-qstats');
    if (qstatsEl) {
      if (!b.questionStats || b.questionStats.length === 0) {
        qstatsEl.innerHTML = `<div class="adm-empty" style="padding:18px;">尚无题目作答明细，提交答卷后自动统计各题正确率。</div>`;
      } else {
        qstatsEl.innerHTML = b.questionStats
          .slice(0, 6)
          .map((qs) => {
            const qObj = QUESTION_MAP.get(qs.qid);
            const title = qObj ? `【${qObj.topic}】${qObj.question}` : qs.qid;
            return `
              <div class="adm-qstat-item">
                <div class="adm-qstat-top">
                  <span class="adm-qstat-q">${escapeHtml(title)}</span>
                  <span class="adm-qstat-pct">${qs.accuracy}%（${qs.correct}/${qs.total}）</span>
                </div>
                <div class="adm-qstat-bar"><div class="adm-qstat-fill" style="width:${qs.accuracy}%"></div></div>
              </div>
            `;
          })
          .join('');
      }
    }
  }

  _render() {
    this.root.innerHTML = this.authed ? this._renderDashboardShell() : this._renderGate();
    if (this.authed) {
      this._renderDashboardBody();
    }
  }

  _bindEvents() {
    this.root.addEventListener('submit', (e) => {
      if (e.target.id !== 'adm-gate-form') return;
      e.preventDefault();
      const val = (this.root.querySelector('#adm-pass-input')?.value || '').trim();
      if (val !== ADMIN_PASSCODE) {
        this.gateError = '口令错误，默认管理员口令为 1934';
        const err = this.root.querySelector('#adm-gate-err');
        if (err) err.textContent = this.gateError;
        return;
      }
      this.gateError = '';
      this.authed = true;
      sessionStorage.setItem(AUTH_SESSION_KEY, '1');
      this._render();
      this._bootDashboard();
    });

    this.root.addEventListener('input', (e) => {
      if (e.target.id === 'adm-search-input') {
        this.searchKeyword = e.target.value || '';
        this._renderDashboardBody();
      }
    });

    this.root.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-adm-action]');
      if (!btn) return;
      const act = btn.dataset.admAction;

      if (act === 'refresh') {
        await this._refresh();
        this._toast('已刷新最新实时排行榜');
      } else if (act === 'export') {
        if (this.board.rankings.length === 0) {
          this._toast('当前排行榜尚无记录可导出', true);
          return;
        }
        exportRankingsToCsv(this.board.rankings);
        this._toast('已导出 CSV 成绩单');
      } else if (act === 'copy-url') {
        navigator.clipboard?.writeText(this.qrUrl).then(() => {
          btn.textContent = '✓ 已复制学生扫码链接';
          setTimeout(() => {
            btn.textContent = '复制学生扫码链接';
          }, 1800);
        });
      } else if (act === 'apply-url') {
        const inp = this.root.querySelector('#adm-custom-url');
        const nextUrl = (inp?.value || '').trim();
        if (!/^https?:\/\//i.test(nextUrl)) {
          this._toast('地址必须以 http:// 或 https:// 开头', true);
          return;
        }
        localStorage.setItem(CUSTOM_QR_KEY, nextUrl);
        this._generateQr(nextUrl);
        this._toast('已更新扫码二维码地址');
      } else if (act === 'reset-url') {
        localStorage.removeItem(CUSTOM_QR_KEY);
        const def = getDefaultQuizUrl();
        const inp = this.root.querySelector('#adm-custom-url');
        if (inp) inp.value = def;
        this._generateQr(def);
        this._toast('已恢复默认扫码地址');
      } else if (act === 'demo') {
        const samples = [
          { name: '林晨', group: '第一党小组', score: 100, correct: 5, durationSec: 26 },
          { name: '周明远', group: '计科2301', score: 80, correct: 4, durationSec: 33 },
          { name: '陈思琪', group: '第二党小组', score: 100, correct: 5, durationSec: 39 },
        ];
        const pick = samples[Math.floor(Math.random() * samples.length)];
        const suffix = Math.floor(Math.random() * 90 + 10);
        btn.disabled = true;
        await submitQuizResult({
          name: `${pick.name}${suffix}`,
          group: pick.group,
          score: pick.score,
          correct: pick.correct,
          total: 5,
          durationSec: pick.durationSec,
          details: QUIZ_BANK.slice(0, 5).map((q, idx) => ({ qid: q.id, ok: idx < pick.correct })),
        });
        btn.disabled = false;
        await this._refresh();
        this._toast('已添加 1 条彩排测试成绩');
      } else if (act === 'reset') {
        this._setModalOpen(true);
      } else if (act === 'close-modal') {
        this._setModalOpen(false);
      } else if (act === 'confirm-reset') {
        const confirmBtn = this.root.querySelector('#adm-confirm-reset-btn');
        if (confirmBtn) {
          confirmBtn.disabled = true;
          confirmBtn.textContent = '正在清空…';
        }
        const res = await resetLeaderboard(ADMIN_PASSCODE);
        if (confirmBtn) {
          confirmBtn.disabled = false;
          confirmBtn.textContent = '确认立即清空';
        }
        this._setModalOpen(false);
        if (!res.ok) {
          this._toast(`清空失败：${res.error || '网络异常，请重试'}`, true);
          return;
        }
        // 先立即本地归零再拉取远端校验
        this.board = {
          ...this.board,
          rankings: [],
          participantCount: 0,
          totalSubmissions: 0,
          avgScore: 0,
          fullScoreCount: 0,
          fastestFullSec: null,
          questionStats: [],
          fetchedAt: Date.now(),
        };
        this._renderDashboardBody();
        await this._refresh();
        this._toast('✓ 本场排行榜已全部清空，可开启新一轮测验');
      }
    });
  }

  _setModalOpen(open) {
    const m = this.root.querySelector('#adm-reset-modal');
    if (!m) return;
    m.classList.toggle('open', open);
    m.setAttribute('aria-hidden', open ? 'false' : 'true');
  }

  _toast(msg, isWarn = false) {
    const el = this.root.querySelector('#adm-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = `adm-toast show${isWarn ? ' warn' : ''}`;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new AdminLeaderboardApp(document.getElementById('standalone-admin-app'));
});
