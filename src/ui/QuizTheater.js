import QRCode from 'qrcode';
import { drawRandomQuestions, QUIZ_BANK } from '../data/quizBank.js';
import { getQuizShareUrl } from './ExhibitionHall.js';

const LETTERS = ['A', 'B', 'C', 'D'];

/**
 * 党史与长征精神随机 5 题随堂测验 + 教室大屏扫码互动页
 * - 电脑端：左侧交互答题 + 右侧高对比度扫码答题二维码，便于课堂现场邀请老师同学扫码同步作答
 * - 手机端 (?mode=quiz)：单栏轻量极速加载（不初始化 Three.js 3D 场景），拇指友好、提交即看详细史料解析
 */
export class QuizTheater {
  constructor(rootEl, { onBackToExhibition, onLaunchCinema }) {
    this.root = rootEl;
    this.onBackToExhibition = onBackToExhibition;
    this.onLaunchCinema = onLaunchCinema;
    this.questions = [];
    this.answers = new Map();
    this.submitted = false;
    this.qrDataUrl = '';

    this._initQr();
  }

  _initQr() {
    QRCode.toDataURL(getQuizShareUrl(), {
      width: 260,
      margin: 2,
      color: { dark: '#0A0C10', light: '#F6F1E7' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        this.qrDataUrl = url;
        const el = this.root.querySelector('#quiz-qr-img');
        if (el) el.src = url;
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
    if (this.questions.length === 0) this.startNewRound();
    this.root.classList.add('active');
    this.root.setAttribute('aria-hidden', 'false');
    window.scrollTo(0, 0);
  }

  hide() {
    this.root.classList.remove('active');
    this.root.setAttribute('aria-hidden', 'true');
  }

  _render() {
    const shareUrl = getQuizShareUrl();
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
            <p>每一道史实背后，都是平均年龄不到二十岁的红军战士用生命走出的道路。点击下方按钮可再随机抽取 5 道新题。</p>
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
                <span class="qz-opt-text">${opt}</span>
              </button>
            `;
          })
          .join('');

        const explainHtml = this.submitted
          ? `
            <div class="qz-explain ${chosen === q.answer ? 'ok' : 'miss'}">
              <b>${chosen === q.answer ? '✓ 回答正确' : `✕ 正确答案：${LETTERS[q.answer]}`}</b>
              <span>${q.explain}</span>
            </div>
          `
          : '';

        return `
          <article class="qz-card">
            <div class="qz-card-head">
              <span class="qz-idx">第 ${qIdx + 1} / 5 题</span>
              <span class="qz-topic">${q.topic}</span>
            </div>
            <h3 class="qz-question">${q.question}</h3>
            <div class="qz-options">${optionsHtml}</div>
            ${explainHtml}
          </article>
        `;
      })
      .join('');

    this.root.innerHTML = `
      <header class="qz-topbar">
        <div class="qz-brand">
          <span class="lb-seal"></span>
          <span>铁血长征 · 党史知识随堂测验</span>
        </div>
        <div class="qz-top-actions">
          <button type="button" class="ex-btn-ghost" data-qz-action="exhibition">← 实物展厅</button>
          <button type="button" class="ex-btn-ghost" data-qz-action="cinema">▶ 3D 纪录片</button>
        </div>
      </header>

      <div class="qz-layout">
        <section class="qz-main">
          <div class="qz-hero">
            <div class="qz-kicker">入党积极分子专题互动验收 · 题库共 ${QUIZ_BANK.length} 题 · 随机抽取 5 题</div>
            <h1>长征史实与精神随堂测验</h1>
            <div class="qz-progress-row">
              <span>当前作答进度：<b>${answeredCount} / 5</b></span>
              <button type="button" class="qz-redraw-link" data-qz-action="redraw">↻ 换一组随机 5 题</button>
            </div>
          </div>

          ${resultBanner}

          <div class="qz-list">${questionsHtml}</div>

          <div class="qz-footer-actions">
            ${
              this.submitted
                ? `<button type="button" class="ex-btn-primary lg" data-qz-action="redraw">↻ 再来一轮（随机抽 5 题）</button>`
                : `<button type="button" class="ex-btn-primary lg" data-qz-action="submit" ${
                    answeredCount < 5 ? 'data-incomplete="1"' : ''
                  }>提交答卷并查看解析（已答 ${answeredCount}/5）</button>`
            }
          </div>
        </section>

        <aside class="qz-side">
          <div class="qz-qr-panel">
            <div class="qz-kicker">课堂大屏互动 · 手机扫码答题</div>
            <h3>微信 / 浏览器扫码同步测验</h3>
            <div class="qz-qr-frame">
              <img id="quiz-qr-img" src="${this.qrDataUrl}" alt="扫码答题二维码" />
            </div>
            <p class="qz-qr-tip">每位同学扫码后都将从 20 道核准题库中独立随机抽取 5 题，手机端自动启用轻量极速模式，无需等待 3D 加载。</p>
            <div class="qz-qr-link-box">${shareUrl}</div>
            <button type="button" class="ex-btn-ghost full" data-qz-action="copy">复制答题链接</button>
          </div>
        </aside>
      </div>
    `;

    this._bindEvents();
  }

  _bindEvents() {
    if (this._bound) return;
    this._bound = true;

    this.root.addEventListener('click', (e) => {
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
          // 自动滚至第一道未答题并轻提示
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
      }
    });
  }
}
