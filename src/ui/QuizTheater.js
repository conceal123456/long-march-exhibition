import QRCode from 'qrcode';
import { drawRandomQuestions, QUIZ_BANK } from '../data/quizBank.js';
import {
  getQuizShareUrl,
  getAdminShareUrl,
  CUSTOM_QR_STORAGE_KEY,
} from './ExhibitionHall.js';
import {
  fetchLeaderboard,
  resetLeaderboard,
  submitQuizResult,
  exportRankingsToCsv,
  formatDuration,
  formatClockTime,
  getBackendModeLabel,
} from '../data/leaderboardClient.js';

const LETTERS = ['A', 'B', 'C', 'D'];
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

/**
 * 党史随堂测验大屏控制台（幕三 · 淡雅宣纸瓷白荣誉榜）
 * - 与独立 admin.html 保持完全一致的宣纸浅白视觉体系与「默认仅展示满分荣誉榜」体验
 * - 支持一键切换「全部答卷（内部复核）」与「本机演示随机 5 题」
 */
export class QuizTheater {
  constructor(rootEl, { onBackToExhibition, onLaunchCinema }) {
    this.root = rootEl;
    this.onBackToExhibition = onBackToExhibition;
    this.onLaunchCinema = onLaunchCinema;
    this.activeTab = 'leaderboard'; // 'leaderboard' | 'practice'
    this.viewMode = 'perfect'; // 'perfect' | 'all'
    this.searchKeyword = '';
    this.demoCursor = 0;
    this.questions = [];
    this.answers = new Map();
    this.submitted = false;
    this.qrDataUrl = '';
    this.board = {
      rankings: [],
      participantCount: 0,
      totalSubmissions: 0,
      avgScore: 0,
      fullScoreCount: 0,
      fastestFullSec: null,
      questionStats: [],
      online: false,
      fetchedAt: 0,
    };
    this.pollTimer = null;
    this.isVisible = false;
    this.busyFetch = false;

    this._initQr();
  }

  _initQr() {
    const shareUrl = getQuizShareUrl();
    QRCode.toDataURL(shareUrl, {
      width: 280,
      margin: 2,
      color: { dark: '#1C1917', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        this.qrDataUrl = url;
        const el = this.root.querySelector('#quiz-qr-img');
        if (el) el.src = url;
        const urlBox = this.root.querySelector('#quiz-qr-url-box');
        if (urlBox) urlBox.textContent = shareUrl;
        const inp = this.root.querySelector('#qz-custom-url');
        if (inp) inp.value = shareUrl;
      })
      .catch(() => {});
  }

  startNewRound() {
    this.questions = drawRandomQuestions(5);
    this.answers.clear();
    this.submitted = false;
    this._render();
  }

  show() {
    this.isVisible = true;
    if (this.questions.length === 0) {
      this.questions = drawRandomQuestions(5);
    }
    this._render();
    this._initQr();
    this.root.classList.add('active');
    this.root.setAttribute('aria-hidden', 'false');
    window.scrollTo(0, 0);
    this._refreshBoard();
    this._startPolling();
  }

  hide() {
    this.isVisible = false;
    this._stopPolling();
    this.root.classList.remove('active');
    this.root.setAttribute('aria-hidden', 'true');
  }

  _startPolling() {
    this._stopPolling();
    this.pollTimer = window.setInterval(() => {
      if (this.isVisible && this.activeTab === 'leaderboard') {
        this._refreshBoard();
      }
    }, 3000);
  }

  _stopPolling() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  async _refreshBoard() {
    if (this.busyFetch) return;
    this.busyFetch = true;
    try {
      this.board = await fetchLeaderboard();
      if (this.isVisible && this.activeTab === 'leaderboard') {
        this._renderLeaderboardOnly();
      }
    } finally {
      this.busyFetch = false;
    }
  }

  _renderLeaderboardHtml() {
    const b = this.board;
    const perfectList = b.rankings
      .filter((r) => r.score === 100)
      .map((r, idx) => ({ ...r, perfectRank: idx + 1 }));

    const perfectRate =
      b.participantCount > 0 ? Math.round((b.fullScoreCount / b.participantCount) * 100) : 0;

    const top3 = [0, 1, 2].map((i) => perfectList[i] || null);
    const badges = ['榜首 · 第 1 名', '榜眼 · 第 2 名', '探花 · 第 3 名'];
    const nums = ['01', '02', '03'];

    const podiumHtml = top3
      .map((item, idx) => {
        if (!item) {
          return `
            <div class="qz-pod is-empty r${idx + 1}">
              <span class="qz-pod-watermark" aria-hidden="true">${nums[idx]}</span>
              <span class="qz-pod-badge">${badges[idx]}</span>
              <div class="qz-pod-name muted">虚席以待</div>
              <div class="qz-pod-meta">答对全部 5 题即可荣登席位</div>
              <div class="qz-pod-foot">
                <span class="qz-pod-score muted">--</span>
              </div>
            </div>
          `;
        }
        return `
          <div class="qz-pod r${idx + 1}">
            <span class="qz-pod-watermark" aria-hidden="true">${nums[idx]}</span>
            <span class="qz-pod-badge">${badges[idx]}</span>
            <div class="qz-pod-name">${escapeHtml(item.name)}</div>
            <div class="qz-pod-meta">${escapeHtml(item.group || '入党积极分子')}</div>
            <div class="qz-pod-foot">
              <span class="qz-pod-score">100<small>分</small></span>
              <span class="qz-pod-time">用时 ${formatDuration(item.durationSec)}</span>
            </div>
          </div>
        `;
      })
      .join('');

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

    let tableHtml = '';
    if (filtered.length === 0) {
      let emptyTitle = '等待首位满分同学登榜';
      let emptySub = '请邀请与会同学扫描右侧二维码作答，提交满分后 3 秒内自动上榜。';
      if (kw) {
        emptyTitle = '未找到匹配的记录';
        emptySub = '请检查输入的姓名或党小组关键字。';
      } else if (isPerf && b.participantCount > 0) {
        emptyTitle = `已有 ${b.participantCount} 位同学交卷，首位满分即将诞生`;
        emptySub = '当前默认仅展示满分荣誉名单；如需内部核对，可点上方「全部答卷」。';
      } else if (!isPerf) {
        emptyTitle = '本场尚无提交记录';
        emptySub = '扫描右侧二维码参与测验后，数据将每 3 秒自动同步。';
      }
      tableHtml = `
        <div class="qz-lb-empty">
          <div class="qz-empty-title">${emptyTitle}</div>
          <div class="qz-empty-sub">${emptySub}</div>
        </div>
      `;
    } else {
      tableHtml = `
        <div class="qz-lb-table-wrap">
          <table class="qz-lb-table">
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
            <tbody>
              ${filtered
                .map((r) => {
                  const displayRank = isPerf ? r.perfectRank : r.rank;
                  const rankCls = displayRank <= 3 ? `r${displayRank}` : '';
                  const scorePill =
                    r.score === 100
                      ? `<span class="qz-score-pill perfect">100 分 · 全对</span>`
                      : `<span class="qz-score-pill">${r.score} 分（${r.correct}/${r.total}）</span>`;
                  return `
                    <tr>
                      <td><span class="qz-rank-num ${rankCls}">${String(displayRank).padStart(2, '0')}</span></td>
                      <td><strong class="qz-person-name">${escapeHtml(r.name)}</strong></td>
                      <td><span class="qz-group-pill">${escapeHtml(r.group || '未填小组')}</span></td>
                      <td>${scorePill}</td>
                      <td class="qz-mono">${formatDuration(r.durationSec)}</td>
                      <td class="qz-rank-time">${formatClockTime(r.submittedAt)}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    const weakHtml =
      b.questionStats && b.questionStats.length > 0
        ? `
          <div class="qz-weak-box">
            <div class="qz-weak-head">
              <h3>党史知识掌握诊断</h3>
              <span>匿名汇总正确率 · 便于主持人现场点评</span>
            </div>
            ${b.questionStats
              .slice(0, 5)
              .map((qs) => {
                const qObj = QUESTION_MAP.get(qs.qid);
                const topic = qObj ? qObj.topic : '党史要点';
                const text = qObj ? qObj.question : qs.qid;
                const tone = qs.accuracy >= 85 ? 'high' : qs.accuracy >= 60 ? 'mid' : 'low';
                return `
                  <div class="qz-weak-item">
                    <div class="qz-weak-row">
                      <div class="qz-weak-q">
                        <span class="qz-topic-chip">${escapeHtml(topic)}</span>
                        <span>${escapeHtml(text)}</span>
                      </div>
                      <b class="${tone}">${qs.accuracy}%<small>（${qs.correct}/${qs.total}）</small></b>
                    </div>
                    <div class="qz-weak-bar"><i class="${tone}" style="width:${qs.accuracy}%"></i></div>
                  </div>
                `;
              })
              .join('')}
          </div>
        `
        : '';

    return `
      <div class="qz-lb-status-bar">
        <span class="qz-live-pill ${b.online ? '' : 'offline'}">
          <i></i>
          ${
            b.online
              ? `${getBackendModeLabel()} · ${formatClockTime(b.fetchedAt)}`
              : `本机缓存模式 · ${formatClockTime(b.fetchedAt)}`
          }
        </span>
        <div class="qz-lb-ctrl">
          <button type="button" class="qz-mini-btn" data-qz-action="lb-refresh">刷新</button>
          <button type="button" class="qz-mini-btn" data-qz-action="lb-export">导出 CSV</button>
          <button type="button" class="qz-mini-btn" data-qz-action="lb-demo">模拟演练</button>
          <button type="button" class="qz-mini-btn danger" data-qz-action="lb-reset">清空本场</button>
        </div>
      </div>

      <div class="qz-kpi-grid">
        <div class="qz-kpi is-featured">
          <span class="qz-kpi-label">满分登榜人数</span>
          <strong class="qz-kpi-val accent">${b.fullScoreCount}<small>人</small></strong>
          <span class="qz-kpi-sub">${b.participantCount > 0 ? `满分率 ${perfectRate}%` : '满分 100 分即上榜'}</span>
        </div>
        <div class="qz-kpi">
          <span class="qz-kpi-label">最快满分用时</span>
          <strong class="qz-kpi-val">${b.fastestFullSec ? formatDuration(b.fastestFullSec) : '--'}</strong>
          <span class="qz-kpi-sub">满分按用时由短到长排位</span>
        </div>
        <div class="qz-kpi">
          <span class="qz-kpi-label">累计参与人数</span>
          <strong class="qz-kpi-val">${b.participantCount}<small>人</small></strong>
          <span class="qz-kpi-sub">累计提交 ${b.totalSubmissions} 份答卷</span>
        </div>
        <div class="qz-kpi">
          <span class="qz-kpi-label">全场平均得分</span>
          <strong class="qz-kpi-val">${b.participantCount > 0 ? b.avgScore : '--'}</strong>
          <span class="qz-kpi-sub">满分 100 分 · 每题 20 分</span>
        </div>
      </div>

      <div class="qz-section-eyebrow">
        <span>满分极速前三甲</span>
        <small>仅展示 100 分全对同学 · 按完成用时由短到长排位</small>
      </div>
      <div class="qz-podium">${podiumHtml}</div>

      <div class="qz-lb-panel">
        <div class="qz-lb-head">
          <div class="qz-lb-title-group">
            <h3>${isPerf ? '满分荣誉名录' : '全部答卷记录（内部复核）'}</h3>
            <div class="qz-segmented" role="tablist" aria-label="榜单筛选">
              <button type="button" class="qz-seg-btn ${isPerf ? 'active' : ''}" data-qz-filter="perfect">仅看满分 <em>${perfectList.length}</em></button>
              <button type="button" class="qz-seg-btn ${!isPerf ? 'active' : ''}" data-qz-filter="all">全部答卷 <em>${b.rankings.length}</em></button>
            </div>
          </div>
          <input
            id="qz-search-input"
            class="qz-search"
            type="search"
            placeholder="搜索姓名或党小组…"
            value="${escapeHtml(this.searchKeyword)}"
          />
        </div>
        ${tableHtml}
      </div>

      ${weakHtml}
    `;
  }

  _renderLeaderboardOnly() {
    const slot = this.root.querySelector('#qz-leaderboard-slot');
    if (!slot) return;
    const activeEl = document.activeElement;
    const keepFocus = activeEl && activeEl.id === 'qz-search-input';
    const selPos = keepFocus ? activeEl.selectionStart : null;
    slot.innerHTML = this._renderLeaderboardHtml();
    if (keepFocus) {
      const inp = slot.querySelector('#qz-search-input');
      if (inp) {
        inp.focus();
        if (selPos != null) inp.setSelectionRange(selPos, selPos);
      }
    }
  }

  _renderPracticeHtml() {
    const answeredCount = this.answers.size;
    let correctCount = 0;
    if (this.submitted) {
      this.questions.forEach((q) => {
        if (this.answers.get(q.id) === q.answer) correctCount += 1;
      });
    }
    const score = correctCount * 20;
    const verdict =
      score === 100
        ? '全对满分 · 长征史实功底扎实'
        : score >= 80
        ? '成绩优异 · 深刻铭记长征历史'
        : score >= 60
        ? '顺利通过 · 可结合展厅重温细节'
        : '继续加油 · 建议重温实物展厅与纪录片';

    const resultBanner = this.submitted
      ? `
        <div class="qz-result-banner">
          <div class="qz-score-ring">
            <strong>${score}</strong>
            <span>分（${correctCount} / 5）</span>
          </div>
          <div class="qz-result-copy">
            <div class="qz-result-title">${verdict}</div>
            <p>每一道史实背后，都是平均年龄不到二十岁的红军战士用生命走出的道路。点击右侧按钮可再随机抽取 5 道新题。</p>
          </div>
          <button type="button" class="qz-primary-btn" data-qz-action="redraw">重新随机抽 5 题</button>
        </div>
      `
      : '';

    const questionsHtml = this.questions
      .map((q, qIdx) => {
        const chosen = this.answers.get(q.id);
        const optionsHtml = q.options
          .map((opt, optIdx) => {
            let stateCls = '';
            if (this.submitted) {
              if (optIdx === q.answer) stateCls = 'correct';
              else if (chosen === optIdx && chosen !== q.answer) stateCls = 'wrong';
            } else if (chosen === optIdx) {
              stateCls = 'selected';
            }
            return `
              <button
                type="button"
                class="qz-opt ${stateCls}"
                data-qid="${q.id}"
                data-opt="${optIdx}"
                ${this.submitted ? 'disabled' : ''}
              >
                <span class="qz-opt-letter">${LETTERS[optIdx]}</span>
                <span class="qz-opt-text">${escapeHtml(opt)}</span>
              </button>
            `;
          })
          .join('');

        const explainHtml = this.submitted
          ? `
            <div class="qz-explain ${chosen === q.answer ? 'ok' : 'miss'}">
              <b>${chosen === q.answer ? '✓ 回答正确' : `✕ 正确答案：${LETTERS[q.answer]}`}</b>
              <span>${escapeHtml(q.explain)}</span>
            </div>
          `
          : '';

        return `
          <article class="qz-card">
            <div class="qz-card-head">
              <span class="qz-idx">第 ${qIdx + 1} / 5 题</span>
              <span class="qz-topic">${escapeHtml(q.topic)}</span>
            </div>
            <h3 class="qz-question">${escapeHtml(q.question)}</h3>
            <div class="qz-options">${optionsHtml}</div>
            ${explainHtml}
          </article>
        `;
      })
      .join('');

    return `
      <div class="qz-progress-row">
        <span>当前演示作答进度：<b>${answeredCount} / 5</b></span>
        <button type="button" class="qz-redraw-link" data-qz-action="redraw">换一组随机 5 题</button>
      </div>
      ${resultBanner}
      <div class="qz-list">${questionsHtml}</div>
      <div class="qz-footer-actions">
        ${
          this.submitted
            ? `<button type="button" class="qz-primary-btn lg" data-qz-action="redraw">再来一轮（随机抽 5 题）</button>`
            : `<button type="button" class="qz-primary-btn lg" data-qz-action="submit" ${
                answeredCount < 5 ? 'data-incomplete="1"' : ''
              }>提交演示答卷并查看解析（已答 ${answeredCount}/5）</button>`
        }
      </div>
    `;
  }

  _render() {
    const shareUrl = getQuizShareUrl();
    const adminUrl = getAdminShareUrl();

    this.root.innerHTML = `
      <header class="qz-topbar">
        <div class="qz-topbar-inner">
          <div class="qz-brand">
            <span class="qz-seal" aria-hidden="true"></span>
            <div class="qz-brand-text">
              <span class="qz-brand-title">铁血长征 · 随堂测验荣誉榜</span>
              <span class="qz-brand-sub">题库共 ${QUIZ_BANK.length} 题 · 随机抽取 5 题</span>
            </div>
          </div>
          <div class="qz-top-actions">
            <a class="qz-nav-btn" href="${adminUrl}" target="_blank" rel="noopener">独立管理员页</a>
            <button type="button" class="qz-nav-btn" data-qz-action="exhibition">← 实物展厅</button>
            <button type="button" class="qz-nav-btn accent" data-qz-action="cinema">▶ 3D 纪录片</button>
          </div>
        </div>
      </header>

      <div class="qz-layout">
        <section class="qz-main">
          <div class="qz-hero">
            <div class="qz-hero-copy">
              <h1>长征史实与精神随堂测验</h1>
            </div>
            <div class="qz-mode-tabs" role="tablist">
              <button
                type="button"
                class="qz-mode-tab ${this.activeTab === 'leaderboard' ? 'active' : ''}"
                data-qz-tab="leaderboard"
              >满分荣誉榜</button>
              <button
                type="button"
                class="qz-mode-tab ${this.activeTab === 'practice' ? 'active' : ''}"
                data-qz-tab="practice"
              >本机演示随机 5 题</button>
            </div>
          </div>

          ${
            this.activeTab === 'leaderboard'
              ? `<div id="qz-leaderboard-slot">${this._renderLeaderboardHtml()}</div>`
              : this._renderPracticeHtml()
          }
        </section>

        <aside class="qz-side">
          <div class="qz-qr-panel">
            <span class="qz-qr-eyebrow">手机扫码 · 随堂答题</span>
            <h3>参与长征党史测验</h3>
            <p class="qz-qr-tip">随机抽取 5 题 · 满分 100 分自动荣登荣誉榜</p>
            <div class="qz-qr-frame">
              <img id="quiz-qr-img" src="${this.qrDataUrl}" alt="扫码答题二维码" />
            </div>
            <div class="qz-qr-link-box" id="quiz-qr-url-box">${escapeHtml(shareUrl)}</div>
            <button type="button" class="qz-primary-btn full" data-qz-action="copy">复制答题链接</button>

            <details class="qz-adv-drawer">
              <summary>切换局域网 / 自定义扫码地址</summary>
              <div class="qz-custom-row">
                <label for="qz-custom-url">如使用教室局域网服务，可填 http://本机IP:8088/quiz.html</label>
                <input
                  id="qz-custom-url"
                  class="qz-custom-input"
                  type="url"
                  value="${escapeHtml(shareUrl)}"
                  placeholder="https://conceal123456.github.io/long-march-exhibition/quiz.html"
                />
                <div class="qz-custom-btns">
                  <button type="button" class="qz-mini-btn" style="flex:1;" data-qz-action="apply-lan-url">更新二维码</button>
                  <button type="button" class="qz-mini-btn" data-qz-action="reset-lan-url">恢复默认</button>
                </div>
              </div>
            </details>
          </div>
        </aside>
      </div>

      <!-- 内置清空确认弹窗 -->
      <div class="qz-modal" id="qz-reset-modal" aria-hidden="true">
        <div class="qz-modal-backdrop" data-qz-action="close-modal"></div>
        <div class="qz-modal-box" role="dialog" aria-modal="true">
          <div class="qz-modal-kicker">操作确认</div>
          <h3>清空本场全部测验记录？</h3>
          <p>请输入管理员口令（默认 1934）并确认。清空后所有终端将在 3 秒内同步归零。</p>
          <input id="qz-reset-pass" class="qz-modal-input" type="password" value="1934" placeholder="管理员口令（默认 1934）" />
          <div class="qz-modal-err" id="qz-reset-err"></div>
          <div class="qz-modal-btns">
            <button type="button" class="qz-mini-btn" data-qz-action="close-modal">取消</button>
            <button type="button" class="qz-mini-btn danger solid" id="qz-confirm-reset-btn" data-qz-action="confirm-reset">确认清空</button>
          </div>
        </div>
      </div>

      <div class="qz-toast" id="qz-toast" aria-live="polite"></div>
    `;

    this._bindEvents();
  }

  _bindEvents() {
    if (this._bound) return;
    this._bound = true;

    this.root.addEventListener('input', (e) => {
      if (e.target.id === 'qz-search-input') {
        this.searchKeyword = e.target.value || '';
        this._renderLeaderboardOnly();
      }
    });

    this.root.addEventListener('click', async (e) => {
      const filterBtn = e.target.closest('[data-qz-filter]');
      if (filterBtn) {
        const nextMode = filterBtn.dataset.qzFilter;
        if (nextMode === 'perfect' || nextMode === 'all') {
          this.viewMode = nextMode;
          this._renderLeaderboardOnly();
        }
        return;
      }

      const tabBtn = e.target.closest('[data-qz-tab]');
      if (tabBtn) {
        const next = tabBtn.dataset.qzTab;
        if (next && next !== this.activeTab) {
          this.activeTab = next;
          this._render();
          if (this.activeTab === 'leaderboard') this._refreshBoard();
        }
        return;
      }

      const optBtn = e.target.closest('.qz-opt[data-qid]');
      if (optBtn && !this.submitted) {
        const qid = optBtn.dataset.qid;
        const optIdx = Number(optBtn.dataset.opt);
        this.answers.set(qid, optIdx);
        this._render();
        return;
      }

      const actBtn = e.target.closest('[data-qz-action]');
      if (!actBtn) return;
      const act = actBtn.dataset.qzAction;

      if (act === 'submit') {
        if (this.answers.size < 5) {
          const firstUnanswered = this.questions.findIndex((q) => !this.answers.has(q.id));
          const card = this.root.querySelectorAll('.qz-card')[firstUnanswered];
          card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          card?.classList.add('shake');
          setTimeout(() => card?.classList.remove('shake'), 500);
          return;
        }
        this.submitted = true;
        this._render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (act === 'redraw') {
        this.startNewRound();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (act === 'exhibition') {
        this.onBackToExhibition?.();
      } else if (act === 'cinema') {
        this.onLaunchCinema?.();
      } else if (act === 'copy') {
        navigator.clipboard?.writeText(getQuizShareUrl()).then(() => {
          actBtn.textContent = '✓ 已复制答题链接';
          setTimeout(() => {
            actBtn.textContent = '复制答题链接';
          }, 1800);
        });
      } else if (act === 'apply-lan-url') {
        const inp = this.root.querySelector('#qz-custom-url');
        const nextUrl = (inp?.value || '').trim();
        if (!/^https?:\/\//i.test(nextUrl)) {
          this._toast('地址必须以 http:// 或 https:// 开头', true);
          return;
        }
        localStorage.setItem(CUSTOM_QR_STORAGE_KEY, nextUrl);
        this._initQr();
        this._toast('已更新扫码二维码');
      } else if (act === 'reset-lan-url') {
        localStorage.removeItem(CUSTOM_QR_STORAGE_KEY);
        this._initQr();
        this._toast('已恢复默认扫码地址');
      } else if (act === 'lb-refresh') {
        await this._refreshBoard();
        this._toast('已刷新最新荣誉榜');
      } else if (act === 'lb-export') {
        if (this.board.rankings.length === 0) {
          this._toast('当前尚无记录可导出', true);
          return;
        }
        exportRankingsToCsv(this.board.rankings);
        this._toast('已导出全部成绩 CSV');
      } else if (act === 'lb-demo') {
        const pick = DEMO_SAMPLES[this.demoCursor % DEMO_SAMPLES.length];
        this.demoCursor += 1;
        const suffix = Math.floor(Math.random() * 90 + 10);
        actBtn.disabled = true;
        await submitQuizResult({
          name: `${pick.name}${suffix}`,
          group: pick.group,
          score: pick.score,
          correct: pick.correct,
          total: 5,
          durationSec: pick.durationSec,
          details: QUIZ_BANK.slice(0, 5).map((q, idx) => ({ qid: q.id, ok: idx < pick.correct })),
        });
        actBtn.disabled = false;
        await this._refreshBoard();
        this._toast(
          pick.score === 100
            ? `已模拟 1 条满分记录（${pick.durationSec}秒），已登荣誉榜`
            : '已模拟 1 条 80 分记录（已计入统计，未展示在满分榜）'
        );
      } else if (act === 'lb-reset') {
        this._setResetModal(true);
      } else if (act === 'close-modal') {
        this._setResetModal(false);
      } else if (act === 'confirm-reset') {
        const passInp = this.root.querySelector('#qz-reset-pass');
        const errEl = this.root.querySelector('#qz-reset-err');
        const confirmBtn = this.root.querySelector('#qz-confirm-reset-btn');
        const code = (passInp?.value || '').trim();
        if (confirmBtn) {
          confirmBtn.disabled = true;
          confirmBtn.textContent = '正在清空…';
        }
        const res = await resetLeaderboard(code);
        if (confirmBtn) {
          confirmBtn.disabled = false;
          confirmBtn.textContent = '确认清空';
        }
        if (!res.ok) {
          if (errEl) errEl.textContent = res.error || '清空失败，请检查口令或网络';
          return;
        }
        if (errEl) errEl.textContent = '';
        this._setResetModal(false);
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
        this._renderLeaderboardOnly();
        await this._refreshBoard();
        this._toast('✓ 本场测验记录已清空');
      }
    });
  }

  _setResetModal(open) {
    const m = this.root.querySelector('#qz-reset-modal');
    if (!m) return;
    m.classList.toggle('open', open);
    m.setAttribute('aria-hidden', open ? 'false' : 'true');
  }

  _toast(msg, isWarn = false) {
    const el = this.root.querySelector('#qz-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = `qz-toast show${isWarn ? ' warn' : ''}`;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }
}
