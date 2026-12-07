import './styles/standalone-quiz.css';
import { drawRandomQuestions, QUIZ_BANK } from './data/quizBank.js';
import { submitQuizResult, fetchLeaderboard, formatDuration } from './data/leaderboardClient.js';

const LETTERS = ['A', 'B', 'C', 'D'];
const PROFILE_KEY = 'lm1934_student_profile_v3';

function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    return raw ? JSON.parse(raw) : { name: '', group: '' };
  } catch {
    return { name: '', group: '' };
  }
}

function saveProfile(name, group) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ name, group }));
  } catch {
    // ignore
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * 独立扫码答题端（严格单路由：仅包含身份登记 -> 随机 5 题作答 -> 提交成绩与史料解析）
 * 严禁包含跳转展厅、3D 纪录片或管理员后台的任何链接或路由。
 */
class StandaloneQuizApp {
  constructor(rootEl) {
    this.root = rootEl;
    const saved = loadProfile();
    this.studentName = saved.name || '';
    this.studentGroup = saved.group || '';
    this.phase = 'welcome'; // 'welcome' | 'quiz' | 'result'
    this.questions = [];
    this.answers = new Map();
    this.startedAt = 0;
    this.durationSec = 0;
    this.timerHandle = null;
    this.submitting = false;
    this.syncStatus = 'idle'; // 'idle' | 'syncing' | 'ok' | 'failed'
    this.syncError = '';
    this.lastPayload = null;
    this.liveRankText = '';
    this.formError = '';

    this._render();
    this._bindEvents();
  }

  _startTimer() {
    this._stopTimer();
    this.startedAt = Date.now();
    this.durationSec = 0;
    this.timerHandle = window.setInterval(() => {
      if (this.phase !== 'quiz') return;
      this.durationSec = Math.max(1, Math.floor((Date.now() - this.startedAt) / 1000));
      const el = this.root.querySelector('#sq-timer-badge');
      if (el) el.textContent = `用时 ${formatDuration(this.durationSec)}`;
    }, 500);
  }

  _stopTimer() {
    if (this.timerHandle) {
      clearInterval(this.timerHandle);
      this.timerHandle = null;
    }
  }

  _beginRound() {
    this.questions = drawRandomQuestions(5);
    this.answers.clear();
    this.phase = 'quiz';
    this.syncStatus = 'idle';
    this.syncError = '';
    this.liveRankText = '';
    this.lastPayload = null;
    this._startTimer();
    this._render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async _submitRound() {
    if (this.submitting) return;
    if (this.answers.size < 5) {
      const firstMiss = this.questions.findIndex((q) => !this.answers.has(q.id));
      const card = this.root.querySelectorAll('.sq-card')[firstMiss];
      card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card?.classList.add('shake');
      setTimeout(() => card?.classList.remove('shake'), 550);
      return;
    }

    this._stopTimer();
    this.durationSec = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));

    let correctCount = 0;
    const details = this.questions.map((q) => {
      const ok = this.answers.get(q.id) === q.answer;
      if (ok) correctCount += 1;
      return { qid: q.id, ok };
    });
    const score = correctCount * 20;

    this.lastPayload = {
      name: this.studentName,
      group: this.studentGroup,
      score,
      correct: correctCount,
      total: 5,
      durationSec: this.durationSec,
      details,
    };

    this.phase = 'result';
    this.submitting = true;
    this.syncStatus = 'syncing';
    this.syncError = '';
    this.liveRankText = '正在计算实时排名…';
    this._render();
    window.scrollTo({ top: 0, behavior: 'smooth' });

    await this._uploadResult();
  }

  async _uploadResult() {
    if (!this.lastPayload) return;
    this.submitting = true;
    this.syncStatus = 'syncing';
    this._updateSyncDom();

    const res = await submitQuizResult(this.lastPayload);
    this.submitting = false;

    if (res.ok) {
      this.syncStatus = 'ok';
      this.syncError = '';
      // 拉取最新榜单计算个人当前名次
      try {
        const board = await fetchLeaderboard();
        const key = `${this.studentName.trim().toLowerCase()}__${this.studentGroup.trim().toLowerCase()}`;
        const mine = board.rankings.find(
          (r) => `${r.name.trim().toLowerCase()}__${(r.group || '').trim().toLowerCase()}` === key
        );
        if (mine) {
          this.liveRankText = `当前实时排名：第 ${mine.rank} 名 / 共 ${board.participantCount} 人`;
        } else {
          this.liveRankText = `已计入本场实时榜（共 ${board.participantCount} 人参与）`;
        }
      } catch {
        this.liveRankText = '成绩已同步至大屏实时排行榜';
      }
    } else {
      this.syncStatus = 'failed';
      this.syncError = res.error || '网络连接超时';
      this.liveRankText = '暂未连通排名服务（本机已显示得分与解析）';
    }
    this._updateSyncDom();
  }

  _updateSyncDom() {
    const rankEl = this.root.querySelector('#sq-live-rank');
    if (rankEl) rankEl.textContent = this.liveRankText;
    const syncEl = this.root.querySelector('#sq-sync-row');
    if (!syncEl) return;
    if (this.syncStatus === 'syncing') {
      syncEl.className = 'sq-sync-row';
      syncEl.innerHTML = '<span>正在同步成绩至课堂大屏实时榜…</span>';
    } else if (this.syncStatus === 'ok') {
      syncEl.className = 'sq-sync-row ok';
      syncEl.innerHTML = '<span>✓ 成绩已实时上传至管理员大屏排行榜</span>';
    } else if (this.syncStatus === 'failed') {
      syncEl.className = 'sq-sync-row warn';
      syncEl.innerHTML = `
        <span>⚠ 实时榜同步失败，可点击重试</span>
        <button type="button" class="sq-retry-btn" data-sq-action="retry-sync">重试上传</button>
      `;
    }
  }

  _renderWelcome() {
    return `
      <section class="sq-welcome">
        <div class="sq-kicker">入党积极分子专题互动 · 随堂验收</div>
        <h1 class="sq-title">铁血长征 · 党史知识测验</h1>
        <p class="sq-desc">系统将从 ${QUIZ_BANK.length} 道核准长征党史题库中为你独立随机抽取 5 道选择题。提交后自动评分、即时显示详尽史料解析，并同步计入课堂实时排行榜。</p>

        <div class="sq-meta-strip">
          <div class="sq-meta-cell"><strong>${QUIZ_BANK.length} 题</strong><span>核准题库</span></div>
          <div class="sq-meta-cell"><strong>5 题</strong><span>随机抽取</span></div>
          <div class="sq-meta-cell"><strong>100 分</strong><span>按分+用时排名</span></div>
        </div>

        <form id="sq-entry-form" class="sq-form" novalidate>
          <div class="sq-field">
            <label for="sq-name">姓名 <em>必填 · 用于实时排名展示</em></label>
            <input
              id="sq-name"
              class="sq-input"
              type="text"
              maxlength="20"
              placeholder="请输入你的真实姓名或昵称"
              value="${escapeHtml(this.studentName)}"
              autocomplete="name"
              required
            />
          </div>
          <div class="sq-field">
            <label for="sq-group">班级 / 小组 <em>选填</em></label>
            <input
              id="sq-group"
              class="sq-input"
              type="text"
              maxlength="24"
              placeholder="例如：第一党小组 / 计科2301"
              value="${escapeHtml(this.studentGroup)}"
            />
          </div>
          <div class="sq-err-tip" id="sq-form-err">${escapeHtml(this.formError)}</div>
          <button type="submit" class="sq-btn-primary">开始随机抽取 5 题</button>
        </form>
      </section>
    `;
  }

  _renderQuestionsHtml(isResult) {
    return this.questions
      .map((q, idx) => {
        const chosen = this.answers.get(q.id);
        const opts = q.options
          .map((opt, optIdx) => {
            let cls = '';
            if (isResult) {
              if (optIdx === q.answer) cls = 'correct';
              else if (chosen === optIdx && chosen !== q.answer) cls = 'wrong';
            } else if (chosen === optIdx) {
              cls = 'selected';
            }
            return `
              <button
                type="button"
                class="sq-opt ${cls}"
                data-qid="${q.id}"
                data-opt="${optIdx}"
                ${isResult ? 'disabled' : ''}
              >
                <span class="sq-opt-letter">${LETTERS[optIdx]}</span>
                <span>${escapeHtml(opt)}</span>
              </button>
            `;
          })
          .join('');

        const explain = isResult
          ? `
            <div class="sq-explain ${chosen === q.answer ? 'ok' : 'miss'}">
              <b>${chosen === q.answer ? '✓ 回答正确' : `✕ 正确答案：${LETTERS[q.answer]}`}</b>
              <span>${escapeHtml(q.explain)}</span>
            </div>
          `
          : '';

        return `
          <article class="sq-card">
            <div class="sq-card-head">
              <span class="sq-idx">第 ${idx + 1} / 5 题</span>
              <span class="sq-topic">${escapeHtml(q.topic)}</span>
            </div>
            <h2 class="sq-question">${escapeHtml(q.question)}</h2>
            <div class="sq-options">${opts}</div>
            ${explain}
          </article>
        `;
      })
      .join('');
  }

  _renderQuizOrResult() {
    const isResult = this.phase === 'result';
    const answered = this.answers.size;
    const pct = Math.round((answered / 5) * 100);

    let resultHtml = '';
    if (isResult && this.lastPayload) {
      const { score, correct, durationSec } = this.lastPayload;
      const verdict =
        score === 100
          ? '全对满分 · 史实功底扎实'
          : score >= 80
          ? '成绩优异 · 铭记长征历史'
          : score >= 60
          ? '顺利通过 · 可重温细节'
          : '继续加油 · 再测一次提升';

      const syncCls = this.syncStatus === 'ok' ? 'ok' : this.syncStatus === 'failed' ? 'warn' : '';
      const syncText =
        this.syncStatus === 'ok'
          ? '✓ 成绩已实时上传至管理员大屏排行榜'
          : this.syncStatus === 'failed'
          ? '⚠ 实时榜同步失败，可点击重试'
          : '正在同步成绩至课堂大屏实时榜…';

      resultHtml = `
        <section class="sq-result">
          <div class="sq-result-head">
            <div class="sq-score-circle">
              <strong>${score}</strong>
              <span>分（${correct}/5）</span>
            </div>
            <div class="sq-result-info">
              <div class="sq-result-title">${verdict}</div>
              <div class="sq-result-sub">${escapeHtml(this.studentName)}${
                this.studentGroup ? ` · ${escapeHtml(this.studentGroup)}` : ''
              } ｜ 用时 ${formatDuration(durationSec)}</div>
              <div class="sq-rank-pill" id="sq-live-rank">${escapeHtml(this.liveRankText)}</div>
            </div>
          </div>
          <div class="sq-sync-row ${syncCls}" id="sq-sync-row">
            <span>${syncText}</span>
            ${
              this.syncStatus === 'failed'
                ? '<button type="button" class="sq-retry-btn" data-sq-action="retry-sync">重试上传</button>'
                : ''
            }
          </div>
        </section>
      `;
    }

    const progressHtml = !isResult
      ? `
        <div class="sq-progress-bar-wrap">
          <div class="sq-progress-top">
            <span>答题人：<b>${escapeHtml(this.studentName)}</b>${
              this.studentGroup ? `（${escapeHtml(this.studentGroup)}）` : ''
            }</span>
            <span>进度 <b>${answered} / 5</b></span>
          </div>
          <div class="sq-bar-track"><div class="sq-bar-fill" style="width:${pct}%"></div></div>
        </div>
      `
      : '';

    const footerHtml = isResult
      ? `
        <div class="sq-footer-actions">
          <button type="button" class="sq-btn-primary" data-sq-action="redraw">↻ 再来一轮（随机抽 5 题）</button>
          <button type="button" class="sq-btn-ghost" data-sq-action="change-user">修改姓名 / 班级信息</button>
        </div>
      `
      : `
        <div class="sq-footer-actions">
          <button type="button" class="sq-btn-primary" data-sq-action="submit">提交答卷并计入排名（已答 ${answered}/5）</button>
        </div>
      `;

    return `
      ${resultHtml}
      ${progressHtml}
      <div class="sq-list">${this._renderQuestionsHtml(isResult)}</div>
      ${footerHtml}
    `;
  }

  _render() {
    const rightBadge =
      this.phase === 'quiz'
        ? `<div class="sq-timer" id="sq-timer-badge">用时 ${formatDuration(this.durationSec)}</div>`
        : this.phase === 'result'
        ? `<div class="sq-timer">已完成 · ${formatDuration(this.durationSec)}</div>`
        : `<div class="sq-timer">随机 5 题</div>`;

    this.root.innerHTML = `
      <header class="sq-header">
        <div class="sq-brand">
          <span class="sq-seal"></span>
          <span>铁血长征 · 随堂测验</span>
        </div>
        ${rightBadge}
      </header>
      <main class="sq-container">
        ${this.phase === 'welcome' ? this._renderWelcome() : this._renderQuizOrResult()}
        <footer class="sq-footnote">长征党史随堂答题专用端 · 仅作答题与成绩提交使用</footer>
      </main>
    `;
  }

  _bindEvents() {
    this.root.addEventListener('submit', (e) => {
      if (e.target.id !== 'sq-entry-form') return;
      e.preventDefault();
      const nameInput = this.root.querySelector('#sq-name');
      const groupInput = this.root.querySelector('#sq-group');
      const name = (nameInput?.value || '').trim();
      const group = (groupInput?.value || '').trim();
      if (!name) {
        this.formError = '请先填写你的姓名，便于实时排行榜统计展示';
        const errEl = this.root.querySelector('#sq-form-err');
        if (errEl) errEl.textContent = this.formError;
        nameInput?.focus();
        return;
      }
      this.formError = '';
      this.studentName = name;
      this.studentGroup = group;
      saveProfile(name, group);
      this._beginRound();
    });

    this.root.addEventListener('click', (e) => {
      const optBtn = e.target.closest('.sq-opt[data-qid]');
      if (optBtn && this.phase === 'quiz') {
        const qid = optBtn.dataset.qid;
        const optIdx = Number(optBtn.dataset.opt);
        this.answers.set(qid, optIdx);
        this._render();
        return;
      }

      const actBtn = e.target.closest('[data-sq-action]');
      if (!actBtn) return;
      const act = actBtn.dataset.sqAction;
      if (act === 'submit') {
        this._submitRound();
      } else if (act === 'redraw') {
        this._beginRound();
      } else if (act === 'change-user') {
        this._stopTimer();
        this.phase = 'welcome';
        this._render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (act === 'retry-sync') {
        this._uploadResult();
      }
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new StandaloneQuizApp(document.getElementById('standalone-quiz-app'));
});
