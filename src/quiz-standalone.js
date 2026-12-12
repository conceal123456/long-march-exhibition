import './styles/standalone-quiz.css';
import { drawRandomQuestions, QUIZ_BANK } from './data/quizBank.js';
import { submitQuizResult, fetchLeaderboard, formatDuration } from './data/leaderboardClient.js';

import { questionSheet, bindSheet, escapeHtml } from './ui/QuestionSheet.js';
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
    bindSheet(this, {submit:()=>this._submitRound(),redraw:()=>this._beginRound()});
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
    this.submitting=false;
    this.current=0;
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
    if (this.answers.size < 5) return;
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

    this.current=0;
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

    const result=this.lastPayload;
    const res = await submitQuizResult(result);
    if(result!==this.lastPayload)return;
    this.submitting = false;

    if (res.ok) {
      this.syncStatus = 'ok';
      this.syncError = '';
      // 拉取最新榜单计算个人当前名次
      try {
        const board = await fetchLeaderboard();
        if(result!==this.lastPayload)return;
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
      this.liveRankText = '成绩仅在本机显示';
    }
    this._updateSyncDom();
  }

  _updateSyncDom() {
    const redraw=this.root.querySelector('[data-sq-action=redraw]');
    if(redraw) redraw.disabled=this.submitting;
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
        <div class="sq-intro"><div class="sq-kicker">红军长征数字展馆　 /　 随堂测验</div>
        <h1>长征知多少</h1>
        <p>从 ${QUIZ_BANK.length} 道题中随机抽出 5 道，每题 20 分。<br>交卷后查看解析，按成绩和用时排名。</p></div>
        <form id="sq-entry-form" class="sq-form" novalidate>
          <div class="sq-field">
            <label for="sq-name">姓名或昵称 <em>将显示在课堂榜单</em></label>
            <input
              id="sq-name"
              class="sq-input"
              type="text"
              maxlength="20"
              placeholder="填写你的名字"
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
              placeholder="填写班级或小组名称"
              value="${escapeHtml(this.studentGroup)}"
            />
          </div>
          <div class="sq-err-tip" id="sq-form-err">${escapeHtml(this.formError)}</div>
          <button type="submit" class="sq-btn-primary">开始答题　　→</button>
        </form>
      </section>
    `;
  }

  _renderQuizOrResult() {
    const isResult = this.phase === 'result';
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

    return `${resultHtml}
      ${questionSheet(this,isResult)}
      ${isResult?`<div class="sq-footer-actions"><button data-sq-action="change-user">更换答题人</button>
        <button data-sq-action="redraw" ${this.submitting?'disabled':''}>再答一组　↻</button></div>`:''}`;
  }

  _render() {
    this.root.dataset.phase=this.phase;
    const rightBadge =
      this.phase === 'quiz'
        ? `<div class="sq-timer" id="sq-timer-badge">用时 ${formatDuration(this.durationSec)}</div>`
        : this.phase === 'result'
        ? `<div class="sq-timer">已完成 · ${formatDuration(this.durationSec)}</div>`
        : `<div class="sq-timer">随机 5 题</div>`;

    this.root.innerHTML = `
      <header class="sq-header">
        <div class="sq-brand">
          <i></i>
          <span>${this.phase==="quiz"?escapeHtml(this.studentName):"铁血长征"}　/　${this.phase==="quiz"?"随堂测验":"答题回顾"}</span>
        </div>
        ${rightBadge}
      </header>
      <main class="sq-container">
        ${this.phase === 'welcome' ? this._renderWelcome() : this._renderQuizOrResult()}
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
      const actBtn = e.target.closest('[data-sq-action]');
      if (!actBtn) return;
      const act = actBtn.dataset.sqAction;
      if (act === 'submit') {
        this._submitRound();
      } else if (act === 'redraw') {
        this._beginRound();
      } else if (act === 'change-user') {
        this._stopTimer();
        this.lastPayload=null;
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
