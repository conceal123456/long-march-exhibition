import QRCode from 'qrcode';
import { EXHIBITION_SECTIONS } from '../data/exhibitionData.js';
import { PANORAMA_SCENES } from '../data/panoramaData.js';
import heroNightCrossing from '../assets/01_ruijin.jpg';
import bgSongpan from '../assets/08_songpan.jpg';
import bgJiajin from '../assets/07_jiajin.jpg';
import bgLuding from '../assets/06_luding.jpg';
import bgHuining from '../assets/09_huining.jpg';
import historicalJiajin from '../assets/longmarch/historical_jiajin_1935.jpg';
import lithographLongMarch from '../assets/longmarch/lithograph_long_march_opt.jpg';
import panoJiajin from '../assets/panoramas/pano_jiajin.jpg';

export const PUBLIC_HOST_BASE = 'https://conceal123456.github.io/long-march-exhibition/';
export const CUSTOM_QR_STORAGE_KEY = 'lm1934_custom_quiz_url_v3';

const SECTION_BACKGROUNDS = [bgSongpan, bgJiajin, bgLuding];
const SECTION_MARKS = ['04', '05', '06'];

const PAGE_META = [
  { id: 'ex-poem', label: '诗引', title: '七律 · 长征' },
  { id: 'ex-hero', label: '序厅', title: '序厅' },
  { id: 'ex-vr-strip', label: '实景', title: '四境实景' },
  { id: 'sec-food', label: '食', title: '食 · 给养' },
  { id: 'sec-cloth', label: '衣', title: '衣 · 草鞋' },
  { id: 'sec-weapon', label: '械', title: '械 · 武装' },
  { id: 'ex-hub', label: '影像·测验', title: '影像与验收' },
];

const POEM_LINES = [
  '红军不怕远征难',
  '万水千山只等闲',
  '五岭逶迤腾细浪',
  '乌蒙磅礴走泥丸',
  '金沙水拍云崖暖',
  '大渡桥横铁索寒',
  '更喜岷山千里雪',
  '三军过后尽开颜',
];

/** 计算独立轻量学生扫码答题页 URL（仅 ~25KB，无其它路由；支持自定义局域网覆盖） */
export function getQuizShareUrl() {
  if (typeof window !== 'undefined') {
    try {
      const custom = (localStorage.getItem(CUSTOM_QR_STORAGE_KEY) || '').trim();
      if (/^https?:\/\//i.test(custom)) return custom;
    } catch {
      // ignore
    }
    if (
      /^https?:/i.test(window.location.protocol) &&
      !/^(127\.0\.0\.1|localhost)$/i.test(window.location.hostname)
    ) {
      return new URL('./quiz.html', window.location.href).href;
    }
  }
  return `${PUBLIC_HOST_BASE}quiz.html`;
}

/** 计算独立管理员端排名后台 URL */
export function getAdminShareUrl() {
  if (typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.protocol)) {
    return new URL('./admin.html?key=1934', window.location.href).href;
  }
  return `${PUBLIC_HOST_BASE}admin.html?key=1934`;
}

/**
 * 横向动态长卷数字展馆。
 * 不使用整页翻转：一条可连续滚动的长卷，页面内容随滚动产生视差、淡入与墨色推移。
 */
export class ExhibitionHall {
  constructor(rootEl, { onLaunchCinema, onOpenQuiz, onOpenVr, onOpenSandbox }) {
    this.root = rootEl;
    this.onLaunchCinema = onLaunchCinema;
    this.onOpenQuiz = onOpenQuiz;
    this.onOpenVr = onOpenVr;
    this.onOpenSandbox = onOpenSandbox;
    this.itemMap = new Map();
    EXHIBITION_SECTIONS.forEach((sec) => sec.items.forEach((it) => this.itemMap.set(it.id, { sec, it })));

    this.panels = [];
    this.navLinks = [];
    this.pageDots = [];
    this.currentPanel = 0;
    this.targetScroll = 0;
    this._scrollRaf = 0;
    this._uiRaf = 0;
    this._drag = null;
    this._poemTimers = [];
    this._poemPlayed = false;
    this._openingReady = false;
    this._loader = null;

    this._render();
    this._renderQr();
    this._initRibbon();
    this._startOpeningSequence();
  }

  _render() {
    const quizUrl = getQuizShareUrl();

    const poemChars = POEM_LINES.map(
      (line) =>
        `<div class="ink-poem-column" aria-hidden="true">${[...line]
          .map((char) => `<span class="ink-poem-char">${char}</span>`)
          .join('')}</div>`
    ).join('');

    const vrCards = PANORAMA_SCENES.map(
      (sc, idx) => `
        <article class="ink-vr-card" data-vr-jump="${idx}" tabindex="0" role="button" aria-label="进入 360 度实景：${sc.name}">
          <div class="ink-vr-image" style="background-image:url('${sc.texture}')"></div>
          <div class="ink-vr-veil"></div>
          <div class="ink-vr-number"><span>0${idx + 1}</span><b>${sc.altitude}</b></div>
          <div class="ink-vr-copy">
            <span>${sc.num} · ${sc.date}</span>
            <h3>${sc.name}</h3>
            <p>${sc.poemTitle}</p>
            <i>进入实景 →</i>
          </div>
        </article>
      `
    ).join('');

    const sectionsHtml = EXHIBITION_SECTIONS.map((sec, sectionIdx) => {
      const pageIndex = sectionIdx + 3;
      const bg = SECTION_BACKGROUNDS[sectionIdx];
      const mark = SECTION_MARKS[sectionIdx];
      const [titleMain, titleRest] = sec.title.split(' · ');
      const cardsHtml = sec.items
        .map(
          (item) => `
          <article class="ink-artifact" data-item-id="${item.id}" tabindex="0" role="button" aria-label="查看文物考据：${item.name}">
            <div class="ink-artifact-media">
              <img src="${item.image}" alt="${item.name}" decoding="async" />
              <span class="ink-artifact-tag">${item.tag}</span>
            </div>
            <div class="ink-artifact-copy">
              <div class="ink-artifact-meta">${item.meta}</div>
              <h3>${item.name}</h3>
              <div class="ink-artifact-stat">${item.stat}</div>
              <p>${item.brief}</p>
              <div class="ink-artifact-foot">
                <span>${item.source}</span>
                <b>查看考据 ↗</b>
              </div>
            </div>
          </article>
        `
        )
        .join('');

      return `
        <section id="${sec.id}" class="ink-panel ink-panel--collection" data-panel="${pageIndex}" aria-label="${sec.title}">
          <div class="ink-panel-wash" style="background-image:url('${bg}')"></div>
          <div class="ink-panel-inner">
            <div class="ink-collection-layout">
              <header class="ink-collection-head">
                <div class="ink-collection-heading">
                  <div class="ink-kicker"><span>卷${['三', '四', '五'][sectionIdx]}</span><i></i><b>${mark} / 07</b></div>
                  <h2>${titleMain}</h2>
                  <p class="ink-collection-subtitle">${titleRest || ''}</p>
                </div>
                <p class="ink-collection-lead">${sec.lead}</p>
                <div class="ink-contrast-list">
                  <div class="ink-contrast-row red"><span>红军实况</span><p>${sec.contrastRed}</p></div>
                  <div class="ink-contrast-row ink"><span>敌我 / 环境</span><p>${sec.contrastBlue}</p></div>
                </div>
              </header>
              <div class="ink-artifact-row">${cardsHtml}</div>
            </div>
          </div>
        </section>
      `;
    }).join('');

    const navHtml = PAGE_META.map(
      (page, idx) =>
        `<button type="button" class="ink-nav-link${idx === 0 ? ' active' : ''}" data-panel-to="${idx}"${idx === 0 ? ' aria-current="page"' : ''}>${page.label}</button>`
    ).join('');

    const dotsHtml = PAGE_META.map(
      (page, idx) =>
        `<button type="button" class="ink-dot${idx === 0 ? ' active' : ''}" data-panel-to="${idx}" aria-label="前往${page.title}"${idx === 0 ? ' aria-current="page"' : ''}>${String(idx + 1).padStart(2, '0')}</button>`
    ).join('');

    this.root.innerHTML = `
      <div class="ink-atmosphere" aria-hidden="true">
        <div class="ink-atmosphere-painting"></div>
        <div class="ink-atmosphere-haze"></div>
        <div class="ink-atmosphere-grain"></div>
      </div>

      <header class="ink-nav">
        <button type="button" class="ink-brand" data-panel-to="0" aria-label="回到诗引">
          <span class="ink-star">★</span>
          <span>铁血长征 · 数字长卷</span>
        </button>
        <nav class="ink-nav-links" aria-label="长卷章节">${navHtml}</nav>
        <div class="ink-nav-actions">
          <button type="button" class="ink-btn-ghost" data-action="vr">360° 实景</button>
          <button type="button" class="ink-btn-ghost" data-action="sandbox">3D 沙盘</button>
          <button type="button" class="ink-btn-ghost" data-action="quiz">随堂测验</button>
          <button type="button" class="ink-btn-main" data-action="cinema">放映纪录片</button>
        </div>
      </header>

      <aside class="ink-side-caption" aria-hidden="true"><span>一九三四</span><i></i><span>一九三六</span></aside>

      <main id="ink-ribbon" class="ink-ribbon" aria-label="铁血长征动态水墨长卷">
        <div id="ink-track" class="ink-track">
          <section id="ex-poem" class="ink-panel ink-panel--poem is-current" data-panel="0" aria-label="七律长征诗引">
            <div class="ink-panel-wash poem-wash"></div>
            <div class="ink-panel-inner">
              <header class="ink-poem-head">
                <div class="ink-kicker"><span>诗引</span><i></i><b>01 / 07</b></div>
                <h1>七律 · 长征</h1>
                <p>毛泽东 · 一九三五年十月</p>
              </header>

              <div class="ink-poem-stage">
                <div class="ink-poem-columns">${poemChars}</div>
                <span class="ink-poem-seal">长征</span>
                <p class="sr-only">${POEM_LINES.join('，')}。</p>
              </div>

              <footer class="ink-poem-foot">
                <span class="ink-poem-hint">笔落山河 · 字字皆信念</span>
                <div class="ink-poem-actions">
                  <button type="button" class="ink-btn-text" data-replay-poem="1">重新展卷</button>
                  <button type="button" class="ink-poem-next" data-panel-to="1">向右展卷 <b>→</b></button>
                </div>
              </footer>
            </div>
          </section>

          <section id="ex-hero" class="ink-panel ink-panel--hero" data-panel="1" aria-label="序厅">
            <div class="ink-panel-wash hero-wash" style="background-image:url('${heroNightCrossing}')"></div>
            <div class="ink-panel-inner">
              <div class="ink-hero-layout">
                <div class="ink-hero-copy">
                  <div class="ink-kicker"><span>入党积极分子专题数字展馆</span><i></i><b>1934 — 1936</b></div>
                  <h2 class="ink-hero-title">铁血长征</h2>
                  <p class="ink-hero-lead">从于都河畔的一盏马灯出发，走过湘江、赤水、雪山与草地。<br>山河为卷，以物证史。</p>
                  <div class="ink-metrics">
                    <div><strong>744</strong><span>昼夜转战</span></div>
                    <div><strong>25,000</strong><span>里远征</span></div>
                    <div><strong>11</strong><span>纵横省区</span></div>
                    <div><strong>&lt; 20 岁</strong><span>战士平均年龄</span></div>
                  </div>
                  <div class="ink-entry-row">
                    <button type="button" class="ink-entry ink-entry--primary" data-action="cinema">
                      <span class="ink-entry-index">壹</span>
                      <strong>放映 3D 战史纪录片</strong>
                      <small>六幕战史 · 真实高程沙盘 · 逐句字幕</small>
                      <i>进入影像 →</i>
                    </button>
                    <button type="button" class="ink-entry" data-action="vr">
                      <span class="ink-entry-index">贰</span>
                      <strong>进入 360° 实景</strong>
                      <small>四境山河 · 拖拽环视 · 史料热点</small>
                      <i>步入现场 →</i>
                    </button>
                    <button type="button" class="ink-entry" data-action="sandbox">
                      <span class="ink-entry-index">叁</span>
                      <strong>打开 3D 沙盘</strong>
                      <small>七百四十四昼夜 · 九大战役节点</small>
                      <i>推演战局 →</i>
                    </button>
                  </div>
                </div>

                <div class="ink-hero-visual">
                  <figure class="ink-hero-painting">
                    <div class="ink-hero-painting-img" style="background-image:url('${heroNightCrossing}')"></div>
                    <figcaption><span>夜渡于都河</span><em>1934 · 10</em></figcaption>
                  </figure>
                  <figure class="ink-archive-photo">
                    <img src="${historicalJiajin}" alt="红军长征时期翻越夹金山历史影像" />
                    <figcaption><b>1935 · 夹金山</b><span>长征历史影像 · 公有领域</span></figcaption>
                  </figure>
                </div>
              </div>
            </div>
          </section>

          <section id="ex-vr-strip" class="ink-panel ink-panel--vr" data-panel="2" aria-label="四境 360 度实景">
            <div class="ink-panel-wash vr-wash" style="background-image:url('${panoJiajin}')"></div>
            <div class="ink-panel-inner">
              <header class="ink-section-head">
                <div class="ink-kicker"><span>卷二</span><i></i><b>03 / 07</b></div>
                <div class="ink-section-head-row">
                  <div>
                    <h2>山河为证</h2>
                    <p>四境 360° 实景，把历史现场还给眼睛。</p>
                  </div>
                  <p class="ink-section-note">拖拽转身环视 · 滚轮拉近 · 点击空间热点</p>
                </div>
              </header>
              <div class="ink-vr-row">${vrCards}</div>
            </div>
          </section>

          ${sectionsHtml}

          <section id="ex-hub" class="ink-panel ink-panel--finale" data-panel="6" aria-label="纪录片与随堂测验">
            <div class="ink-panel-wash finale-wash" style="background-image:url('${bgHuining}')"></div>
            <div class="ink-panel-inner">
              <header class="ink-section-head ink-finale-head">
                <div class="ink-kicker"><span>卷六</span><i></i><b>07 / 07</b></div>
                <div class="ink-section-head-row">
                  <div>
                    <h2>让历史，被看见</h2>
                    <p>六幕战史影像与一次现场验收，作为这场展陈的收束。</p>
                  </div>
                </div>
              </header>
              <div class="ink-finale-grid">
                <article class="ink-film-panel">
                  <div class="ink-film-art" role="img" aria-label="《红军不怕远征难》木刻版画" style="background-image:url('${lithographLongMarch}')"></div>
                  <div class="ink-film-copy">
                    <span class="ink-panel-kicker">光影 · 六幕</span>
                    <h3>以影像<br>重走长征</h3>
                    <p>从于都夜渡到会宁会师，历史画幅与真实高程沙盘交替推进。全片约两分三十秒，含完整旁白与字级校准字幕。</p>
                    <div class="ink-film-meta"><span>六幕</span><i></i><span>约 2′30″</span><i></i><span>4K 修复画幅</span></div>
                    <button type="button" class="ink-btn-film" data-action="cinema">进入 3D 纪录片 <span>→</span></button>
                  </div>
                </article>
                <article class="ink-quiz-panel">
                  <div class="ink-panel-kicker dark">现场验收 · 扫码参与</div>
                  <h3>长征党史<br>随堂测验</h3>
                  <p>从二十道核准题库随机抽取五题。提交后即时生成个人成绩，并同步进入课堂实时排行榜。</p>
                  <div class="ink-qr-row">
                    <div class="ink-qr-frame"><img id="ex-hub-qr" alt="扫码参与长征党史随堂测验二维码" /></div>
                    <div class="ink-qr-copy"><span>微信 / 浏览器扫码</span><b>随机 5 题 · 约 2 分钟</b><em>${quizUrl}</em></div>
                  </div>
                  <button type="button" class="ink-btn-quiz" data-action="quiz">打开随堂测验与实时排名 <span>↗</span></button>
                </article>
              </div>
              <div class="ink-legal">
                <span>历史影像：人民画报《红军时期夹金山》（1967 年第 10 期，公有领域）</span>
                <span>木刻版画：《红军不怕远征难》（公有领域，Jordan Schnitzer Museum of Art）</span>
                <span>山水长卷：黄公望《富春山居图》局部（公有领域，台北故宫博物院）</span>
                <span>文物摄影：中国共产党历史展览馆 / 军事博物馆 / 四川博物院等公开馆藏</span>
              </div>
            </div>
          </section>
        </div>
      </main>

      <footer class="ink-bar">
        <div class="ink-bar-meta"><span>铁血长征 · 数字长卷</span><i></i><b id="ink-section-name">七律 · 长征</b></div>
        <nav class="ink-dots" aria-label="长卷进度">${dotsHtml}</nav>
        <div class="ink-controls">
          <button type="button" class="ink-arrow" data-panel-dir="-1" aria-label="向左展卷">←</button>
          <span id="ink-count">01 / 07</span>
          <button type="button" class="ink-arrow" data-panel-dir="1" aria-label="向右展卷">→</button>
          <small>滚轮 / ← → 展卷</small>
        </div>
      </footer>

      <div id="ex-modal" class="ink-modal" aria-hidden="true">
        <div class="ink-modal-backdrop" data-close-modal="1"></div>
        <div class="ink-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="ex-modal-title">
          <button type="button" class="ink-modal-close" data-close-modal="1">关闭 ✕</button>
          <div class="ink-modal-img-wrap"><img id="ex-modal-img" alt="" /></div>
          <div class="ink-modal-info">
            <div id="ex-modal-tag" class="ink-modal-tag"></div>
            <h3 id="ex-modal-title"></h3>
            <div id="ex-modal-meta" class="ink-modal-meta"></div>
            <div id="ex-modal-stat" class="ink-modal-stat"></div>
            <p id="ex-modal-detail"></p>
            <div id="ex-modal-src" class="ink-modal-src"></div>
          </div>
        </div>
      </div>
    `;
  }

  _initRibbon() {
    this.ribbon = this.root.querySelector('#ink-ribbon');
    this.track = this.root.querySelector('#ink-track');
    this.panels = Array.from(this.root.querySelectorAll('.ink-panel'));
    this.navLinks = Array.from(this.root.querySelectorAll('.ink-nav-link'));
    this.pageDots = Array.from(this.root.querySelectorAll('.ink-dot'));
    this.counter = this.root.querySelector('#ink-count');
    this.sectionName = this.root.querySelector('#ink-section-name');
    this.inkLayer = this.root.querySelector('.ink-atmosphere-painting');
    this.poemChars = Array.from(this.root.querySelectorAll('.ink-poem-char'));
    this.poemSeal = this.root.querySelector('.ink-poem-seal');

    this._bindRibbonEvents();
    this._syncScrollUI(true);
    requestAnimationFrame(() => this._syncScrollUI(true));
  }

  _bindRibbonEvents() {
    this.ribbon.addEventListener(
      'scroll',
      () => {
        if (!this._scrollRaf) this.targetScroll = this.ribbon.scrollLeft;
        if (this._uiRaf) return;
        this._uiRaf = requestAnimationFrame(() => {
          this._uiRaf = 0;
          this._syncScrollUI();
        });
      },
      { passive: true }
    );

    this.ribbon.addEventListener(
      'wheel',
      (e) => {
        if (this.modalOpen) return;
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (!delta) return;
        e.preventDefault();
        const step = e.deltaMode === 1 ? delta * 32 : delta;
        this._animateScroll(this.targetScroll + step * 1.15);
      },
      { passive: false }
    );

    this.root.addEventListener('click', (e) => {
      const pageBtn = e.target.closest('[data-panel-to]');
      if (pageBtn) {
        e.preventDefault();
        this._scrollToPanel(Number(pageBtn.dataset.panelTo));
        return;
      }

      const dirBtn = e.target.closest('[data-panel-dir]');
      if (dirBtn) {
        e.preventDefault();
        this._scrollToPanel(this.currentPanel + Number(dirBtn.dataset.panelDir));
        return;
      }

      if (e.target.closest('[data-replay-poem]')) {
        this._playPoem(true);
        return;
      }

      const vrCard = e.target.closest('[data-vr-jump]');
      if (vrCard) {
        this.onOpenVr?.(Number(vrCard.dataset.vrJump) || 0);
        return;
      }

      const actionBtn = e.target.closest('[data-action]');
      if (actionBtn) {
        const act = actionBtn.dataset.action;
        if (act === 'cinema') this.onLaunchCinema?.();
        else if (act === 'quiz') this.onOpenQuiz?.();
        else if (act === 'vr') this.onOpenVr?.(0);
        else if (act === 'sandbox') this.onOpenSandbox?.();
        return;
      }

      if (e.target.closest('[data-close-modal]')) {
        this._closeModal();
        return;
      }

      const card = e.target.closest('.ink-artifact[data-item-id]');
      if (card) this._openModal(card.dataset.itemId);
    });

    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this._closeModal();
        return;
      }
      const card = e.target.closest('.ink-artifact[data-item-id]');
      if (card && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        this._openModal(card.dataset.itemId);
      }
    });

    this._onKeyDown = (e) => {
      if (!this.root.classList.contains('active') || this.modalOpen) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest('input, textarea, select')) return;
      if (e.code === 'Space' && target?.closest('button, a')) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.code === 'Space') {
        e.preventDefault();
        this._scrollToPanel(this.currentPanel + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        this._scrollToPanel(this.currentPanel - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        this._scrollToPanel(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        this._scrollToPanel(this.panels.length - 1);
      }
    };
    window.addEventListener('keydown', this._onKeyDown);

    // 鼠标按住空白处可以像拖动长卷一样拖动画面
    this.ribbon.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      if (e.target.closest('button, a, [role="button"], input, textarea')) return;
      this._drag = { startX: e.clientX, startScroll: this.ribbon.scrollLeft };
      this.ribbon.classList.add('is-dragging');
    });
    window.addEventListener('pointermove', (e) => {
      if (!this._drag) return;
      const dx = e.clientX - this._drag.startX;
      if (Math.abs(dx) > 3) {
        this.ribbon.scrollLeft = this._drag.startScroll - dx;
        this.targetScroll = this.ribbon.scrollLeft;
      }
    });
    window.addEventListener('pointerup', () => {
      if (!this._drag) return;
      this._drag = null;
      this.ribbon.classList.remove('is-dragging');
    });

    window.addEventListener('resize', () => {
      this._clampScroll();
      this._syncScrollUI(true);
    });
  }

  _clampScroll() {
    const max = Math.max(0, this.ribbon.scrollWidth - this.ribbon.clientWidth);
    this.targetScroll = Math.max(0, Math.min(max, this.targetScroll));
    return max;
  }

  _animateScroll(target) {
    const max = Math.max(0, this.ribbon.scrollWidth - this.ribbon.clientWidth);
    this.targetScroll = Math.max(0, Math.min(max, target));
    if (!this._scrollRaf) {
      this._scrollStart = this.ribbon.scrollLeft;
      this._scrollStartedAt = performance.now();
      this._scrollRaf = requestAnimationFrame((now) => this._stepScroll(now));
    }
  }

  _stepScroll(now = performance.now()) {
    const elapsed = now - this._scrollStartedAt;
    const duration = 760;
    const t = Math.min(1, elapsed / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    this.ribbon.scrollLeft = this._scrollStart + (this.targetScroll - this._scrollStart) * eased;
    if (t < 1) {
      this._scrollRaf = requestAnimationFrame((next) => this._stepScroll(next));
      return;
    }
    this.ribbon.scrollLeft = this.targetScroll;
    this._scrollRaf = 0;
    this._syncScrollUI();
  }

  _scrollToPanel(index, immediate = false) {
    const safeIndex = Math.max(0, Math.min(this.panels.length - 1, index));
    const panel = this.panels[safeIndex];
    if (!panel) return;
    if (immediate) {
      const max = Math.max(0, this.ribbon.scrollWidth - this.ribbon.clientWidth);
      this.targetScroll = Math.max(0, Math.min(max, panel.offsetLeft));
      this.ribbon.scrollLeft = this.targetScroll;
      this._syncScrollUI(true);
      return;
    }
    this._animateScroll(panel.offsetLeft);
  }

  _syncScrollUI(force = false) {
    if (!this.ribbon || !this.panels.length) return;
    const x = this.ribbon.scrollLeft;
    const max = Math.max(1, this.ribbon.scrollWidth - this.ribbon.clientWidth);
    const center = x + this.ribbon.clientWidth / 2;

    let nearest = 0;
    let minDistance = Infinity;
    this.panels.forEach((panel, idx) => {
      const panelCenter = panel.offsetLeft + panel.offsetWidth / 2;
      const distance = Math.abs(panelCenter - center);
      if (distance < minDistance) {
        minDistance = distance;
        nearest = idx;
      }
      const shift = (panelCenter - center) / this.ribbon.clientWidth;
      panel.style.setProperty('--shift', shift.toFixed(4));
      panel.style.setProperty('--wash-x', `${(shift * -22).toFixed(2)}px`);
      panel.style.setProperty('--vr-y', `${(shift * 9).toFixed(2)}px`);
    });

    this.root.style.setProperty('--book-progress', `${Math.min(100, (x / max) * 100).toFixed(2)}%`);
    if (this.inkLayer) {
      this.inkLayer.style.transform = `translate3d(${(-x * 0.045).toFixed(2)}px, 0, 0) scale(1.035)`;
    }

    if (nearest !== this.currentPanel || force) {
      this.currentPanel = nearest;
      this._setActivePanel(nearest);
    }
  }

  _setActivePanel(index) {
    this.panels.forEach((panel, idx) => {
      const active = idx === index;
      panel.classList.toggle('is-current', active);
      panel.setAttribute('aria-hidden', active ? 'false' : 'true');
      panel.inert = !active;
    });
    this.navLinks.forEach((link, idx) => {
      const active = idx === index;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    this.pageDots.forEach((dot, idx) => {
      const active = idx === index;
      dot.classList.toggle('active', active);
      if (active) dot.setAttribute('aria-current', 'page');
      else dot.removeAttribute('aria-current');
    });
    if (this.counter) this.counter.textContent = `${String(index + 1).padStart(2, '0')} / ${String(this.panels.length).padStart(2, '0')}`;
    if (this.sectionName) this.sectionName.textContent = PAGE_META[index]?.title || '';
    if (index === 0 && this._openingReady) this._playPoem();
  }

  _playPoem(force = false) {
    if (!this._openingReady && !force) return;
    if (this._poemPlayed && !force) return;
    this._poemPlayed = true;
    this._poemTimers.forEach((id) => window.clearTimeout(id));
    this._poemTimers = [];
    this.poemChars.forEach((char) => char.classList.remove('is-written'));
    if (this.poemSeal) this.poemSeal.classList.remove('visible');
    this.poemChars.forEach((char, idx) => {
      this._poemTimers.push(
        window.setTimeout(() => char.classList.add('is-written'), 80 + idx * 68)
      );
    });
    this._poemTimers.push(
      window.setTimeout(() => this.poemSeal?.classList.add('visible'), 120 + this.poemChars.length * 68)
    );
  }

  _startOpeningSequence() {
    this._loader = document.getElementById('ink-preloader');
    if (!this._loader) {
      this._openingReady = true;
      this._playPoem();
      return;
    }

    const minimum = new Promise((resolve) => window.setTimeout(resolve, 1550));
    const fonts = document.fonts?.ready || Promise.resolve();
    Promise.all([minimum, fonts]).then(() => {
      document.body.classList.remove('ink-loading');
      this._loader.classList.add('is-done');
      window.setTimeout(() => this._loader?.remove(), 950);
      this._openingReady = true;
      if (this.currentPanel === 0) this._playPoem();
    });
  }

  _renderQr() {
    const imgEl = this.root.querySelector('#ex-hub-qr');
    if (!imgEl) return;
    QRCode.toDataURL(getQuizShareUrl(), {
      width: 280,
      margin: 1,
      color: { dark: '#1b1713', light: '#f7f0e2' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        imgEl.src = url;
      })
      .catch(() => {});
  }

  _openModal(itemId) {
    const found = this.itemMap.get(itemId);
    if (!found) return;
    const { it } = found;
    const modal = this.root.querySelector('#ex-modal');
    this.root.querySelector('#ex-modal-img').src = it.image;
    this.root.querySelector('#ex-modal-img').alt = it.name;
    this.root.querySelector('#ex-modal-tag').textContent = it.tag;
    this.root.querySelector('#ex-modal-title').textContent = it.name;
    this.root.querySelector('#ex-modal-meta').textContent = it.meta;
    this.root.querySelector('#ex-modal-stat').textContent = it.stat;
    this.root.querySelector('#ex-modal-detail').textContent = it.detail;
    this.root.querySelector('#ex-modal-src').textContent = it.source;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    this.modalOpen = true;
    document.body.classList.add('ink-modal-open');
  }

  _closeModal() {
    const modal = this.root.querySelector('#ex-modal');
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    this.modalOpen = false;
    document.body.classList.remove('ink-modal-open');
  }

  show() {
    this.root.classList.add('active');
    this.root.setAttribute('aria-hidden', 'false');
    const restorePanel = Number.isInteger(this._lastActivePanel)
      ? this._lastActivePanel
      : this.currentPanel;
    this.currentPanel = restorePanel;
    this._setActivePanel(restorePanel);
    requestAnimationFrame(() => {
      this._scrollToPanel(restorePanel, true);
      this._setActivePanel(restorePanel);
      window.setTimeout(() => {
        this._scrollToPanel(restorePanel, true);
        this._setActivePanel(restorePanel);
      }, 90);
    });
  }

  hide() {
    this._lastActivePanel = this.currentPanel;
    this._closeModal();
    this.root.classList.remove('active');
    this.root.setAttribute('aria-hidden', 'true');
  }
}
