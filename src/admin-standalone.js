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

const DEMO_SAMPLES = [
  { name: '林晨', group: '第一党小组', score: 100, correct: 5, durationSec: 23 },
  { name: '陈思琪', group: '第二党小组', score: 100, correct: 5, durationSec: 29 },
  { name: '沈怀瑾', group: '第三党小组', score: 100, correct: 5, durationSec: 36 },
  { name: '周明远', group: '计科2301', score: 80, correct: 4, durationSec: 32 },
  { name: '陆知行', group: '第一党小组', score: 100, correct: 5, durationSec: 41 },
];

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
    this.viewMode = 'perfect'; // 默认仅展示满分荣誉榜，可一键切换查看全部答卷
    this.searchKeyword = '';
    this.demoCursor = 0;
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
      width: 280,
      margin: 2,
      color: { dark: '#1C1917', light: '#FFFFFF' },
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
          <div class="adm-gate-brand">
            <span class="adm-seal" aria-hidden="true"></span>
            <span class="adm-kicker">铁血长征 · 随堂测验荣誉榜</span>
          </div>
          <h1>管理员控制台</h1>
          <p>请输入管理员口令进入现场大屏。默认仅展示满分荣誉榜，扫码学生端无法访问本页。</p>
          <input
            id="adm-pass-input"
            class="adm-input"
            type="password"
            placeholder="请输入管理员口令（默认 1934）"
            autocomplete="off"
          />
          <div class="adm-err" id="adm-gate-err">${escapeHtml(this.gateError)}</div>
          <button type="submit" class="adm-btn primary full lg">进入大屏控制台</button>
        </form>
      </div>
    `;
  }

  _renderDashboardShell() {
    const modeLabel = getBackendModeLabel();
    const roomTopic = getCloudTopic();
    return `
      <header class="adm-topbar">
        <div class="adm-topbar-inner">
          <div class="adm-brand">
            <span class="adm-seal" aria-hidden="true"></span>
            <div class="adm-brand-text">
              <span class="adm-brand-title">铁血长征 · 随堂测验荣誉榜</span>
              <span class="adm-brand-sub">入党积极分子专题研讨现场大屏</span>
            </div>
          </div>

          <div class="adm-actions">
            <span class="adm-status-pill" id="adm-status-pill">
              <span class="adm-dot"></span>
              <span id="adm-status-text">${escapeHtml(modeLabel)} · 同步中</span>
            </span>
            <button type="button" class="adm-btn" data-adm-action="refresh">刷新</button>
            <button type="button" class="adm-btn" data-adm-action="export">导出 CSV</button>
            <button type="button" class="adm-btn" data-adm-action="demo">模拟演练</button>
            <button type="button" class="adm-btn danger" data-adm-action="reset">清空本场</button>
          </div>
        </div>
      </header>

      <main class="adm-main">
        <section class="adm-left">
          <div class="adm-kpis" id="adm-kpis"></div>

          <section class="adm-podium-section">
            <div class="adm-section-eyebrow">
              <span>满分极速前三甲</span>
              <small>仅展示 100 分全对同学 · 按完成用时由短到长排位</small>
            </div>
            <div class="adm-podium" id="adm-podium"></div>
          </section>

          <section class="adm-panel">
            <div class="adm-panel-head">
              <div class="adm-panel-title-group">
                <h2 id="adm-board-heading">满分荣誉名录</h2>
                <div class="adm-segmented" role="tablist" aria-label="榜单显示范围">
                  <button
                    type="button"
                    role="tab"
                    class="adm-seg-btn active"
                    id="adm-tab-perfect"
                    data-adm-filter="perfect"
                    aria-selected="true"
                  >仅看满分 <em id="adm-cnt-perfect">0</em></button>
                  <button
                    type="button"
                    role="tab"
                    class="adm-seg-btn"
                    id="adm-tab-all"
                    data-adm-filter="all"
                    aria-selected="false"
                  >全部答卷 <em id="adm-cnt-all">0</em></button>
                </div>
              </div>
              <input
                id="adm-search-input"
                class="adm-search"
                type="search"
                placeholder="搜索姓名或党小组…"
                value="${escapeHtml(this.searchKeyword)}"
              />
            </div>
            <div class="adm-table-wrap" id="adm-table-wrap"></div>
          </section>

          <section class="adm-panel adm-panel-diag">
            <div class="adm-panel-head">
              <div class="adm-panel-title-group">
                <h2>党史知识掌握诊断</h2>
                <span class="adm-panel-sub">匿名汇总正确率 · 便于主持人现场点评薄弱史实</span>
              </div>
              <span class="adm-channel-tag">频道 · ${escapeHtml(roomTopic)}</span>
            </div>
            <div class="adm-qstat-list" id="adm-qstats"></div>
          </section>
        </section>

        <aside class="adm-side">
          <div class="adm-qr-card">
            <span class="adm-qr-eyebrow">手机扫码 · 随堂答题</span>
            <h3>参与长征党史测验</h3>
            <p class="adm-qr-sub">随机抽取 5 题 · 满分 100 分自动荣登荣誉榜</p>

            <div class="adm-qr-frame">
              <img id="adm-qr-img" src="${this.qrDataUrl}" alt="学生扫码答题二维码" />
            </div>

            <div class="adm-url-box" id="adm-qr-url-box">${escapeHtml(this.qrUrl)}</div>

            <button type="button" class="adm-btn primary full" data-adm-action="copy-url">复制答题链接</button>

            <details class="adm-adv-drawer">
              <summary>切换局域网 / 自定义扫码地址</summary>
              <div class="adm-custom-row">
                <label for="adm-custom-url">如使用教室局域网服务，可填写 http://本机IP:8088/quiz.html</label>
                <input
                  id="adm-custom-url"
                  class="adm-input sm"
                  type="url"
                  value="${escapeHtml(this.qrUrl)}"
                  placeholder="${PUBLIC_QUIZ_URL}"
                />
                <div class="adm-custom-btns">
                  <button type="button" class="adm-btn" style="flex:1;" data-adm-action="apply-url">更新二维码</button>
                  <button type="button" class="adm-btn" data-adm-action="reset-url">恢复默认</button>
                </div>
              </div>
            </details>
          </div>
        </aside>
      </main>

      <!-- 内置二次确认弹窗 -->
      <div class="adm-modal" id="adm-reset-modal" aria-hidden="true">
        <div class="adm-modal-backdrop" data-adm-action="close-modal"></div>
        <div class="adm-modal-box" role="dialog" aria-modal="true">
          <div class="adm-kicker">操作确认</div>
          <h3>清空本场全部测验记录？</h3>
          <p>清空后，当前荣誉榜与统计数据将立即归零，所有终端将在 3 秒内同步开启新一轮计分。</p>
          <div class="adm-modal-btns">
            <button type="button" class="adm-btn" data-adm-action="close-modal">取消</button>
            <button type="button" class="adm-btn danger solid" id="adm-confirm-reset-btn" data-adm-action="confirm-reset">确认清空</button>
          </div>
        </div>
      </div>

      <div class="adm-toast" id="adm-toast" aria-live="polite"></div>
    `;
  }

  _renderDashboardBody() {
    const b = this.board;
    const perfectList = b.rankings
      .filter((r) => r.score === 100)
      .map((r, idx) => ({ ...r, perfectRank: idx + 1 }));

    const pill = this.root.querySelector('#adm-status-pill');
    const stText = this.root.querySelector('#adm-status-text');
    if (pill && stText) {
      pill.classList.toggle('offline', !b.online);
      stText.textContent = b.online
        ? `${getBackendModeLabel()} · ${formatClockTime(b.fetchedAt)}`
        : `本机缓存模式 · ${formatClockTime(b.fetchedAt)}`;
    }

    const perfectRate =
      b.participantCount > 0 ? Math.round((b.fullScoreCount / b.participantCount) * 100) : 0;

    const kpisEl = this.root.querySelector('#adm-kpis');
    if (kpisEl) {
      kpisEl.innerHTML = `
        <div class="adm-kpi is-featured">
          <span class="adm-kpi-label">满分登榜人数</span>
          <strong class="adm-kpi-val accent">${b.fullScoreCount}<small>人</small></strong>
          <span class="adm-kpi-sub">${
            b.participantCount > 0 ? `满分率 ${perfectRate}%` : '满分 100 分即上榜'
          }</span>
        </div>
        <div class="adm-kpi">
          <span class="adm-kpi-label">最快满分用时</span>
          <strong class="adm-kpi-val">${b.fastestFullSec ? formatDuration(b.fastestFullSec) : '--'}</strong>
          <span class="adm-kpi-sub">满分按用时由短到长排位</span>
        </div>
        <div class="adm-kpi">
          <span class="adm-kpi-label">累计参与人数</span>
          <strong class="adm-kpi-val">${b.participantCount}<small>人</small></strong>
          <span class="adm-kpi-sub">累计提交 ${b.totalSubmissions} 份答卷</span>
        </div>
        <div class="adm-kpi">
          <span class="adm-kpi-label">全场平均得分</span>
          <strong class="adm-kpi-val">${b.participantCount > 0 ? b.avgScore : '--'}</strong>
          <span class="adm-kpi-sub">满分 100 分 · 每题 20 分</span>
        </div>
      `;
    }

    // 满分极速前三甲（只展示 100 分同学）
    const podiumEl = this.root.querySelector('#adm-podium');
    if (podiumEl) {
      const top3 = [0, 1, 2].map((idx) => perfectList[idx] || null);
      const badges = ['榜首 · 第 1 名', '榜眼 · 第 2 名', '探花 · 第 3 名'];
      const nums = ['01', '02', '03'];

      podiumEl.innerHTML = top3
        .map((item, idx) => {
          if (!item) {
            return `
              <div class="adm-pod-card is-empty r${idx + 1}">
                <span class="adm-pod-watermark" aria-hidden="true">${nums[idx]}</span>
                <span class="adm-pod-badge">${badges[idx]}</span>
                <div class="adm-pod-name muted">虚席以待</div>
                <div class="adm-pod-meta">答对全部 5 题即可荣登席位</div>
                <div class="adm-pod-foot">
                  <span class="adm-pod-score muted">--</span>
                </div>
              </div>
            `;
          }
          return `
            <div class="adm-pod-card r${idx + 1}">
              <span class="adm-pod-watermark" aria-hidden="true">${nums[idx]}</span>
              <span class="adm-pod-badge">${badges[idx]}</span>
              <div class="adm-pod-name">${escapeHtml(item.name)}</div>
              <div class="adm-pod-meta">${escapeHtml(item.group || '入党积极分子')}</div>
              <div class="adm-pod-foot">
                <span class="adm-pod-score">100<small>分</small></span>
                <span class="adm-pod-time">用时 ${formatDuration(item.durationSec)}</span>
              </div>
            </div>
          `;
        })
        .join('');
    }

    // 更新分段切换标签状态与计数
    const tabPerfect = this.root.querySelector('#adm-tab-perfect');
    const tabAll = this.root.querySelector('#adm-tab-all');
    const cntPerfect = this.root.querySelector('#adm-cnt-perfect');
    const cntAll = this.root.querySelector('#adm-cnt-all');
    const headingEl = this.root.querySelector('#adm-board-heading');

    if (cntPerfect) cntPerfect.textContent = String(perfectList.length);
    if (cntAll) cntAll.textContent = String(b.rankings.length);
    if (tabPerfect && tabAll) {
      const isPerf = this.viewMode === 'perfect';
      tabPerfect.classList.toggle('active', isPerf);
      tabPerfect.setAttribute('aria-selected', isPerf ? 'true' : 'false');
      tabAll.classList.toggle('active', !isPerf);
      tabAll.setAttribute('aria-selected', !isPerf ? 'true' : 'false');
    }
    if (headingEl) {
      headingEl.textContent =
        this.viewMode === 'perfect' ? '满分荣誉名录' : '全部答卷记录（内部复核）';
    }

    // 渲染主表格
    const tableWrap = this.root.querySelector('#adm-table-wrap');
    if (tableWrap) {
      const isPerf = this.viewMode === 'perfect';
      const sourceList = isPerf ? perfectList : b.rankings;
      const kw = this.searchKeyword.trim().toLowerCase();
      const filtered = kw
        ? sourceList.filter(
            (r) =>
              r.name.toLowerCase().includes(kw) ||
              (r.group || '').toLowerCase().includes(kw)
          )
        : sourceList;

      if (filtered.length === 0) {
        let emptyTitle = '等待首位满分同学登榜';
        let emptySub = '请邀请与会同学扫描右侧二维码作答，提交满分后 3 秒内自动上榜。';
        if (kw) {
          emptyTitle = '未找到匹配的记录';
          emptySub = '请检查输入的姓名或党小组关键字。';
        } else if (isPerf && b.participantCount > 0) {
          emptyTitle = `已有 ${b.participantCount} 位同学交卷，首位满分即将诞生`;
          emptySub = '当前大屏仅展示满分荣誉名单；如需查看全部交卷记录，可点击上方「全部答卷」。';
        } else if (!isPerf) {
          emptyTitle = '本场尚无提交记录';
          emptySub = '扫描右侧二维码参与测验后，数据将每 3 秒自动同步。';
        }
        tableWrap.innerHTML = `
          <div class="adm-empty">
            <div class="adm-empty-title">${emptyTitle}</div>
            <div class="adm-empty-sub">${emptySub}</div>
          </div>
        `;
      } else {
        const rows = filtered
          .map((r) => {
            const displayRank = isPerf ? r.perfectRank : r.rank;
            const rankClass = displayRank <= 3 ? `r${displayRank}` : '';
            const scoreBadge =
              r.score === 100
                ? `<span class="adm-score-pill perfect">100 分 · 全对</span>`
                : `<span class="adm-score-pill">${r.score} 分（${r.correct}/${r.total}）</span>`;
            return `
              <tr>
                <td><span class="adm-rank-badge ${rankClass}">${String(displayRank).padStart(2, '0')}</span></td>
                <td><strong class="adm-person-name">${escapeHtml(r.name)}</strong></td>
                <td><span class="adm-group-pill">${escapeHtml(r.group || '未填小组')}</span></td>
                <td>${scoreBadge}</td>
                <td class="adm-mono">${formatDuration(r.durationSec)}</td>
                <td class="adm-mono adm-muted">${formatClockTime(r.submittedAt)}</td>
              </tr>
            `;
          })
          .join('');

        tableWrap.innerHTML = `
          <table class="adm-table">
            <thead>
              <tr>
                <th>席位</th>
                <th>姓名</th>
                <th>班级 / 党小组</th>
                <th>成绩</th>
                <th>完成用时</th>
                <th>交卷时间</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        `;
      }
    }

    // 匿名易错题诊断
    const qstatsEl = this.root.querySelector('#adm-qstats');
    if (qstatsEl) {
      if (!b.questionStats || b.questionStats.length === 0) {
        qstatsEl.innerHTML = `<div class="adm-empty compact">尚无作答明细，同学提交答卷后自动统计各题正确率。</div>`;
      } else {
        qstatsEl.innerHTML = b.questionStats
          .slice(0, 6)
          .map((qs) => {
            const qObj = QUESTION_MAP.get(qs.qid);
            const topic = qObj ? qObj.topic : '党史要点';
            const text = qObj ? qObj.question : qs.qid;
            const tone = qs.accuracy >= 85 ? 'high' : qs.accuracy >= 60 ? 'mid' : 'low';
            return `
              <div class="adm-qstat-item">
                <div class="adm-qstat-top">
                  <div class="adm-qstat-q">
                    <span class="adm-topic-tag">${escapeHtml(topic)}</span>
                    <span>${escapeHtml(text)}</span>
                  </div>
                  <span class="adm-qstat-pct ${tone}">${qs.accuracy}%<small>（${qs.correct}/${qs.total}）</small></span>
                </div>
                <div class="adm-qstat-bar"><div class="adm-qstat-fill ${tone}" style="width:${qs.accuracy}%"></div></div>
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
      const filterBtn = e.target.closest('[data-adm-filter]');
      if (filterBtn) {
        const nextMode = filterBtn.dataset.admFilter;
        if (nextMode === 'perfect' || nextMode === 'all') {
          this.viewMode = nextMode;
          this._renderDashboardBody();
        }
        return;
      }

      const btn = e.target.closest('[data-adm-action]');
      if (!btn) return;
      const act = btn.dataset.admAction;

      if (act === 'refresh') {
        await this._refresh();
        this._toast('已刷新最新荣誉榜');
      } else if (act === 'export') {
        if (this.board.rankings.length === 0) {
          this._toast('当前尚无记录可导出', true);
          return;
        }
        exportRankingsToCsv(this.board.rankings);
        this._toast('已导出全部成绩 CSV');
      } else if (act === 'copy-url') {
        navigator.clipboard?.writeText(this.qrUrl).then(() => {
          btn.textContent = '✓ 已复制答题链接';
          setTimeout(() => {
            btn.textContent = '复制答题链接';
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
        this._toast('已更新扫码二维码');
      } else if (act === 'reset-url') {
        localStorage.removeItem(CUSTOM_QR_KEY);
        const def = getDefaultQuizUrl();
        const inp = this.root.querySelector('#adm-custom-url');
        if (inp) inp.value = def;
        this._generateQr(def);
        this._toast('已恢复默认扫码地址');
      } else if (act === 'demo') {
        const pick = DEMO_SAMPLES[this.demoCursor % DEMO_SAMPLES.length];
        this.demoCursor += 1;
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
        this._toast(
          pick.score === 100
            ? `已模拟 1 条满分记录（${pick.durationSec}秒），已登荣誉榜`
            : '已模拟 1 条 80 分记录（已计入统计，未展示在满分榜）'
        );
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
          confirmBtn.textContent = '确认清空';
        }
        this._setModalOpen(false);
        if (!res.ok) {
          this._toast(`清空失败：${res.error || '网络异常，请重试'}`, true);
          return;
        }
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
        this._toast('✓ 本场测验记录已清空');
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
