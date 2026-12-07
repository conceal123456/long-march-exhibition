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

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * 党史随堂测验大屏控制台（幕三）
 * - 默认呈现「🏆 实时答题排行榜（管理员端）」+ 右侧高对比度独立答题页二维码（quiz.html，~25KB）
 * - 支持一键切换「📝 本机演示随机 5 题」，并可随时打开独立管理员端 admin.html 或切换局域网扫码地址
 */
export class QuizTheater {
  constructor(rootEl, { onBackToExhibition, onLaunchCinema }) {
    this.root = rootEl;
    this.onBackToExhibition = onBackToExhibition;
    this.onLaunchCinema = onLaunchCinema;
    this.activeTab = 'leaderboard'; // 'leaderboard' | 'practice'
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
      width: 260,
      margin: 2,
      color: { dark: '#0A0C10', light: '#F6F1E7' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        this.qrDataUrl = url;
        const el = this.root.querySelector('#quiz-qr-img');
        if (el) el.src = url;
        const urlBox = this.root.querySelector('#quiz-qr-url-box');
        if (urlBox) urlBox.textContent = shareUrl;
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
    const top3 = [0, 1, 2].map((i) => b.rankings[i] || null);
    const titles = ['第 1 名 · 榜首', '第 2 名 · 榜眼', '第 3 名 · 探花'];

    const podiumHtml = top3
      .map((item, idx) => {
        if (!item) {
          return `
            <div class="qz-pod r${idx + 1}">
              <div class="qz-pod-rank">${titles[idx]}</div>
              <div class="qz-pod-name muted">虚位以待</div>
              <div class="qz-pod-meta">扫码提交后自动上榜</div>
              <div class="qz-pod-score">--<span>分</span></div>
            </div>
          `;
        }
        return `
          <div class="qz-pod r${idx + 1}">
            <div class="qz-pod-rank">${titles[idx]}</div>
            <div class="qz-pod-name">${escapeHtml(item.name)}</div>
            <div class="qz-pod-meta">${escapeHtml(item.group || '未填班级')} · 用时 ${formatDuration(item.durationSec)}</div>
            <div class="qz-pod-score">${item.score}<span>分（${item.correct}/${item.total}）</span></div>
          </div>
        `;
      })
      .join('');

    const tableHtml =
      b.rankings.length === 0
        ? `<div class="qz-lb-empty">本场尚无提交记录。邀请同学扫描右侧二维码作答，提交后 3 秒内实时刷新排名。</div>`
        : `
          <div class="qz-lb-table-wrap">
            <table class="qz-lb-table">
              <thead>
                <tr>
                  <th>名次</th>
                  <th>姓名</th>
                  <th>班级 / 小组</th>
                  <th>最高得分</th>
                  <th>答对</th>
                  <th>用时</th>
                  <th>提交时间</th>
                </tr>
              </thead>
              <tbody>
                ${b.rankings
                  .map(
                    (r) => `
                  <tr>
                    <td><span class="qz-rank-num ${r.rank <= 3 ? `r${r.rank}` : ''}">${r.rank}</span></td>
                    <td><strong>${escapeHtml(r.name)}</strong></td>
                    <td>${escapeHtml(r.group || '-')}</td>
                    <td><b class="qz-rank-score ${r.score === 100 ? 'perfect' : ''}">${r.score} 分</b></td>
                    <td>${r.correct}/${r.total}</td>
                    <td>${formatDuration(r.durationSec)}</td>
                    <td class="qz-rank-time">${formatClockTime(r.submittedAt)}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `;

    const weakHtml =
      b.questionStats && b.questionStats.length > 0
        ? `
          <div class="qz-weak-box">
            <div class="qz-weak-head">薄弱知识点实时统计（按正确率由低到高）</div>
            ${b.questionStats
              .slice(0, 4)
              .map((qs) => {
                const qObj = QUESTION_MAP.get(qs.qid);
                const label = qObj ? `【${qObj.topic}】${qObj.question}` : qs.qid;
                return `
                  <div class="qz-weak-item">
                    <div class="qz-weak-row">
                      <span>${escapeHtml(label)}</span>
                      <b>${qs.accuracy}% (${qs.correct}/${qs.total})</b>
                    </div>
                    <div class="qz-weak-bar"><i style="width:${qs.accuracy}%"></i></div>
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
              ? `${getBackendModeLabel()} · 已同步 ${formatClockTime(b.fetchedAt)}`
              : `本机缓存模式（等待联网同步）· ${formatClockTime(b.fetchedAt)}`
          }
        </span>
        <div class="qz-lb-ctrl">
          <button type="button" class="qz-mini-btn" data-qz-action="lb-refresh">↻ 刷新</button>
          <button type="button" class="qz-mini-btn" data-qz-action="lb-export">⬇ 导出 CSV</button>
          <button type="button" class="qz-mini-btn" data-qz-action="lb-demo">+ 彩排模拟</button>
          <button type="button" class="qz-mini-btn danger" data-qz-action="lb-reset">🗑 清空排名</button>
        </div>
      </div>

      <div class="qz-kpi-grid">
        <div class="qz-kpi"><span>参与人数</span><strong>${b.participantCount}</strong></div>
        <div class="qz-kpi"><span>平均得分</span><strong>${b.participantCount > 0 ? b.avgScore : '--'}</strong></div>
        <div class="qz-kpi"><span>满分人数</span><strong>${b.fullScoreCount}</strong></div>
        <div class="qz-kpi"><span>最快满分</span><strong>${b.fastestFullSec ? formatDuration(b.fastestFullSec) : '--'}</strong></div>
      </div>

      <div class="qz-podium">${podiumHtml}</div>
      <div class="qz-lb-panel">${tableHtml}</div>
      ${weakHtml}
    `;
  }

  _renderLeaderboardOnly() {
    const slot = this.root.querySelector('#qz-leaderboard-slot');
    if (slot) {
      slot.innerHTML = this._renderLeaderboardHtml();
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
          <button type="button" class="ex-btn-primary" data-qz-action="redraw">↻ 重新随机抽 5 题</button>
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
        <button type="button" class="qz-redraw-link" data-qz-action="redraw">↻ 换一组随机 5 题</button>
      </div>
      ${resultBanner}
      <div class="qz-list">${questionsHtml}</div>
      <div class="qz-footer-actions">
        ${
          this.submitted
            ? `<button type="button" class="ex-btn-primary lg" data-qz-action="redraw">↻ 再来一轮（随机抽 5 题）</button>`
            : `<button type="button" class="ex-btn-primary lg" data-qz-action="submit" ${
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
        <div class="qz-brand">
          <span class="lb-seal"></span>
          <span>铁血长征 · 随堂测验与实时排名</span>
        </div>
        <div class="qz-top-actions">
          <a class="ex-btn-ghost" href="${adminUrl}" target="_blank" rel="noopener">↗ 独立管理员页</a>
          <button type="button" class="ex-btn-ghost" data-qz-action="exhibition">← 实物展厅</button>
          <button type="button" class="ex-btn-ghost" data-qz-action="cinema">▶ 3D 纪录片</button>
        </div>
      </header>

      <div class="qz-layout">
        <section class="qz-main">
          <div class="qz-hero">
            <div class="qz-kicker">入党积极分子专题互动验收 · 题库共 ${QUIZ_BANK.length} 题 · 随机抽取 5 题</div>
            <h1>长征史实与精神随堂测验</h1>
            <div class="qz-mode-tabs" role="tablist">
              <button
                type="button"
                class="qz-mode-tab ${this.activeTab === 'leaderboard' ? 'active' : ''}"
                data-qz-tab="leaderboard"
              >🏆 实时排行榜（管理员端）</button>
              <button
                type="button"
                class="qz-mode-tab ${this.activeTab === 'practice' ? 'active' : ''}"
                data-qz-tab="practice"
              >📝 本机演示随机 5 题</button>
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
            <div class="qz-kicker">课堂大屏互动 · 独立极速扫码页</div>
            <h3>手机扫码答题（仅答题页）</h3>
            <div class="qz-qr-frame">
              <img id="quiz-qr-img" src="${this.qrDataUrl}" alt="扫码答题二维码" />
            </div>
            <p class="qz-qr-tip">扫码直达极速独立答题页（gzip 仅约 14KB，无展厅/纪录片/后台路由），填写姓名完成随机 5 题后，左侧大屏 3 秒内自动更新排名。</p>
            <div class="qz-qr-link-box" id="quiz-qr-url-box">${escapeHtml(shareUrl)}</div>
            <div class="qz-side-btns">
              <button type="button" class="ex-btn-ghost full" data-qz-action="copy">复制学生扫码链接</button>
              <button type="button" class="ex-btn-ghost full" data-qz-action="set-lan-url">⚙ 切换局域网扫码地址</button>
            </div>
          </div>
        </aside>
      </div>

      <!-- 内置清空排行榜确认弹窗（替代浏览器原生 prompt，防止被拦截） -->
      <div class="qz-modal" id="qz-reset-modal" aria-hidden="true">
        <div class="qz-modal-backdrop" data-qz-action="close-modal"></div>
        <div class="qz-modal-box" role="dialog" aria-modal="true">
          <div class="qz-kicker">管理员操作确认</div>
          <h3>确认清空本场全部排行榜？</h3>
          <p>请输入管理员口令（默认 1934）并确认。清空后所有大屏与手机端实时排名将在 3 秒内归零。</p>
          <input id="qz-reset-pass" class="qz-modal-input" type="password" value="1934" placeholder="管理员口令（默认 1934）" />
          <div class="qz-modal-err" id="qz-reset-err"></div>
          <div class="qz-modal-btns">
            <button type="button" class="qz-mini-btn" data-qz-action="close-modal">取消</button>
            <button type="button" class="qz-mini-btn danger" id="qz-confirm-reset-btn" data-qz-action="confirm-reset">确认立即清空</button>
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

    this.root.addEventListener('click', async (e) => {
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
          actBtn.textContent = '✓ 已复制学生扫码链接';
          setTimeout(() => {
            actBtn.textContent = '复制学生扫码链接';
          }, 1800);
        });
      } else if (act === 'set-lan-url') {
        const cur = getQuizShareUrl();
        const val = window.prompt(
          '若教室手机访问 GitHub 较慢，可双击「启动课堂极速扫码服务.bat」，将终端显示的局域网地址（如 http://192.168.1.8:8088/quiz.html）粘贴到此处；留空则恢复默认线上地址：',
          cur
        );
        if (val === null) return;
        const trimmed = val.trim();
        if (!trimmed) {
          localStorage.removeItem(CUSTOM_QR_STORAGE_KEY);
        } else if (/^https?:\/\//i.test(trimmed)) {
          localStorage.setItem(CUSTOM_QR_STORAGE_KEY, trimmed);
        } else {
          alert('地址必须以 http:// 或 https:// 开头');
          return;
        }
        this._initQr();
      } else if (act === 'lb-refresh') {
        await this._refreshBoard();
        this._toast('已刷新最新实时排行榜');
      } else if (act === 'lb-export') {
        if (this.board.rankings.length === 0) {
          this._toast('当前排行榜尚无记录可导出', true);
          return;
        }
        exportRankingsToCsv(this.board.rankings);
        this._toast('已导出 CSV 成绩单');
      } else if (act === 'lb-demo') {
        const samples = [
          { name: '林晨', group: '第一党小组', score: 100, correct: 5, durationSec: 25 },
          { name: '周明远', group: '计科2301', score: 80, correct: 4, durationSec: 34 },
          { name: '陈思琪', group: '第二党小组', score: 100, correct: 5, durationSec: 38 },
        ];
        const pick = samples[Math.floor(Math.random() * samples.length)];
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
        this._toast('已添加 1 条彩排模拟记录');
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
          confirmBtn.textContent = '确认立即清空';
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
        this._toast('✓ 本场排行榜已清空，可开启新一轮测验');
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
