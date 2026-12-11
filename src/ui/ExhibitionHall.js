import QRCode from 'qrcode';
import panoJiajin from '../assets/panoramas/pano_jiajin.jpg';
import { EXHIBITION_SECTIONS } from '../data/exhibitionData.js';
import { PANORAMA_SCENES } from '../data/panoramaData.js';
import heroNightCrossing from '../assets/01_ruijin.jpg';
import bgSongpan from '../assets/08_songpan.jpg';
import bgJiajin from '../assets/07_jiajin.jpg';
import bgLuding from '../assets/06_luding.jpg';
import bgHuining from '../assets/09_huining.jpg';
import historicalJiajin from '../assets/longmarch/historical_jiajin_1935.jpg';
import lithographLongMarch from '../assets/longmarch/lithograph_long_march_opt.jpg';

export const PUBLIC_HOST_BASE = 'https://conceal123456.github.io/long-march-exhibition/';
export const CUSTOM_QR_STORAGE_KEY = 'lm1934_custom_quiz_url_v3';

const PAGE_META = [
  { id: 'ex-hero', label: '序厅', volume: '卷一', title: '序厅' },
  { id: 'ex-vr-strip', label: '实景', volume: '卷二', title: '四境实景' },
  { id: 'sec-food', label: '食', volume: '卷三', title: '食 · 给养' },
  { id: 'sec-cloth', label: '衣', volume: '卷四', title: '衣 · 草鞋' },
  { id: 'sec-weapon', label: '械', volume: '卷五', title: '械 · 武装' },
  { id: 'ex-hub', label: '影像·测验', volume: '卷六', title: '影像与验收' },
];

const SECTION_BACKGROUNDS = [bgSongpan, bgJiajin, bgLuding];
const SECTION_VOLUMES = ['卷三', '卷四', '卷五'];
const SECTION_MARKS = ['03', '04', '05'];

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
 * 横向册页式数字展馆。
 * 每一页是一个 100dvh 的展陈画面，使用 CSS 3D + Web Animations API 完成纸页翻转。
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

    this.pages = [];
    this.navLinks = [];
    this.pageDots = [];
    this.currentPage = 0;
    this.isTurning = false;
    this.modalOpen = false;
    this._wheelAccum = 0;
    this._wheelResetTimer = 0;
    this._wheelLockUntil = 0;
    this._touchStart = null;

    this._render();
    this._bindEvents();
    this._renderQr();
    this._initDeck();
  }

  _render() {
    const quizUrl = getQuizShareUrl();

    const sectionsHtml = EXHIBITION_SECTIONS.map((sec, sectionIdx) => {
      const pageIndex = sectionIdx + 2;
      const bg = SECTION_BACKGROUNDS[sectionIdx];
      const volume = SECTION_VOLUMES[sectionIdx];
      const mark = SECTION_MARKS[sectionIdx];
      const [titleMain, titleRest] = sec.title.split(' · ');
      const cardsHtml = sec.items
        .map(
          (item) => `
          <article class="ex-artifact" data-item-id="${item.id}" tabindex="0" role="button" aria-label="查看文物考据：${item.name}">
            <div class="ex-artifact-media">
              <img src="${item.image}" alt="${item.name}" decoding="async" />
              <span class="ex-artifact-tag">${item.tag}</span>
            </div>
            <div class="ex-artifact-copy">
              <div class="ex-artifact-meta">${item.meta}</div>
              <h3>${item.name}</h3>
              <div class="ex-artifact-stat">${item.stat}</div>
              <p>${item.brief}</p>
              <div class="ex-artifact-foot">
                <span>${item.source}</span>
                <b>查看考据 ↗</b>
              </div>
            </div>
          </article>
        `
        )
        .join('');

      return `
        <section id="${sec.id}" class="ex-page ex-page--collection" data-page="${pageIndex}" aria-label="${sec.title}">
          <div class="ex-page-media" style="background-image:url('${bg}')"></div>
          <div class="ex-page-tone"></div>
          <div class="ex-page-content">
            <div class="ex-collection-layout">
              <aside class="ex-collection-intro">
                <div class="ex-page-kicker"><span>${volume}</span><i></i><b>${mark} / 06</b></div>
                <h2>${titleMain}</h2>
                <p class="ex-collection-subtitle">${titleRest || ''}</p>
                <p class="ex-collection-lead">${sec.lead}</p>
                <div class="ex-contrast-list">
                  <div class="ex-contrast-row red"><span>红军实况</span><p>${sec.contrastRed}</p></div>
                  <div class="ex-contrast-row blue"><span>敌我 / 环境</span><p>${sec.contrastBlue}</p></div>
                </div>
              </aside>
              <div class="ex-artifact-row">${cardsHtml}</div>
            </div>
          </div>
          <span class="ex-page-folio"><b>${String(pageIndex + 1).padStart(2, '0')}</b><i></i>${PAGE_META[pageIndex].title}</span>
        </section>
      `;
    }).join('');

    const vrCards = PANORAMA_SCENES.map(
      (sc, idx) => `
        <article class="ex-vr-tile" data-vr-jump="${idx}" tabindex="0" role="button" aria-label="进入 360 度实景：${sc.name}">
          <div class="ex-vr-tile-media" style="background-image:url('${sc.texture}')"></div>
          <div class="ex-vr-tile-shade"></div>
          <div class="ex-vr-tile-top"><span>0${idx + 1}</span><b>${sc.altitude}</b></div>
          <div class="ex-vr-tile-copy">
            <span>${sc.num} · ${sc.date}</span>
            <h3>${sc.name}</h3>
            <p>${sc.poemTitle}</p>
            <i>进入全景 →</i>
          </div>
        </article>
      `
    ).join('');

    const navHtml = PAGE_META.map(
      (page, idx) =>
        `<button type="button" class="ex-nav-link${idx === 0 ? ' active' : ''}" data-page-to="${idx}"${idx === 0 ? ' aria-current="page"' : ''}>${page.label}</button>`
    ).join('');

    const dotsHtml = PAGE_META.map(
      (page, idx) =>
        `<button type="button" class="ex-deck-dot${idx === 0 ? ' active' : ''}" data-page-to="${idx}" aria-label="翻到${page.title}"${idx === 0 ? ' aria-current="page"' : ''}><span>${String(idx + 1).padStart(2, '0')}</span><i></i></button>`
    ).join('');

    this.root.innerHTML = `
      <header class="ex-nav">
        <button type="button" class="ex-nav-brand" data-page-to="0" aria-label="返回序厅">
          <span class="ex-star">★</span>
          <span>铁血长征 · 数字展馆</span>
        </button>
        <nav class="ex-nav-links" aria-label="册页导航">${navHtml}</nav>
        <div class="ex-nav-actions">
          <button type="button" class="ex-btn-ghost" data-action="vr">360° 实景</button>
          <button type="button" class="ex-btn-ghost" data-action="sandbox">3D 沙盘</button>
          <button type="button" class="ex-btn-ghost" data-action="quiz">随堂测验</button>
          <button type="button" class="ex-btn-primary" data-action="cinema">放映纪录片</button>
        </div>
      </header>

      <main id="ex-deck" class="ex-deck" aria-label="铁血长征横向册页数字展馆">
        <section id="ex-hero" class="ex-page ex-page--hero" data-page="0" aria-label="序厅">
          <div class="ex-page-media" style="background-image:url('${heroNightCrossing}')"></div>
          <div class="ex-page-tone"></div>
          <div class="ex-page-content">
            <div class="ex-hero-layout">
              <div class="ex-hero-copy">
                <div class="ex-page-kicker"><span>入党积极分子专题数字展馆</span><i></i><b>1934 — 1936</b></div>
                <div class="ex-hero-heading">
                  <span class="ex-hero-seal">长征</span>
                  <h1>铁血长征</h1>
                </div>
                <p class="ex-hero-lead">从于都河畔的一盏马灯出发，走过湘江、赤水、雪山与草地。<br>山河为卷，以物证史。</p>
                <div class="ex-metrics">
                  <div><strong>744</strong><span>昼夜转战</span></div>
                  <div><strong>25,000</strong><span>里远征</span></div>
                  <div><strong>11</strong><span>纵横省区</span></div>
                  <div><strong>&lt; 20 岁</strong><span>战士平均年龄</span></div>
                </div>
                <div class="ex-entry-row">
                  <button type="button" class="ex-entry ex-entry--primary" data-action="cinema">
                    <span class="ex-entry-index">01</span>
                    <strong>放映 3D 战史纪录片</strong>
                    <small>六幕战史 · 真实高程沙盘 · 逐句字幕</small>
                    <i>进入影像 →</i>
                  </button>
                  <button type="button" class="ex-entry" data-action="vr">
                    <span class="ex-entry-index">02</span>
                    <strong>进入 360° 实景</strong>
                    <small>四境山河 · 拖拽环视 · 史料热点</small>
                    <i>步入现场 →</i>
                  </button>
                  <button type="button" class="ex-entry" data-action="sandbox">
                    <span class="ex-entry-index">03</span>
                    <strong>打开 3D 沙盘</strong>
                    <small>七百四十四昼夜 · 九大战役节点</small>
                    <i>推演战局 →</i>
                  </button>
                </div>
              </div>
              <aside class="ex-hero-aside" aria-label="历史影像">
                <figure class="ex-archive-photo">
                  <span class="ex-archive-corner"></span>
                  <img src="${historicalJiajin}" alt="红军长征时期翻越夹金山的历史影像" />
                  <figcaption><b>1935 · 夹金山</b><span>红军长征历史影像</span><em>公有领域 · Wikimedia Commons</em></figcaption>
                </figure>
                <p class="ex-hero-vertical">二万五千里 · 一九三四 — 一九三六</p>
              </aside>
            </div>
          </div>
          <span class="ex-page-folio"><b>01</b><i></i>序厅</span>
        </section>

        <section id="ex-vr-strip" class="ex-page ex-page--vr" data-page="1" aria-label="四境 360 度实景">
          <div class="ex-page-media" style="background-image:url('${panoJiajin}')"></div>
          <div class="ex-page-tone"></div>
          <div class="ex-page-content">
            <header class="ex-page-head">
              <div class="ex-page-kicker"><span>卷二</span><i></i><b>02 / 06</b></div>
              <div class="ex-page-head-row">
                <div>
                  <h2>山河为证</h2>
                  <p>四境 360° 实景，把历史现场还给眼睛。</p>
                </div>
                <p class="ex-page-note">拖拽转身环视 · 滚轮拉近 · 点击空间热点</p>
              </div>
            </header>
            <div class="ex-vr-row">${vrCards}</div>
          </div>
          <span class="ex-page-folio"><b>02</b><i></i>四境实景</span>
        </section>

        ${sectionsHtml}

        <section id="ex-hub" class="ex-page ex-page--finale" data-page="5" aria-label="纪录片与随堂测验">
          <div class="ex-page-media" style="background-image:url('${bgHuining}')"></div>
          <div class="ex-page-tone"></div>
          <div class="ex-page-content">
            <header class="ex-page-head ex-finale-head">
              <div class="ex-page-kicker"><span>卷六</span><i></i><b>06 / 06</b></div>
              <div class="ex-page-head-row">
                <div>
                  <h2>让历史，被看见</h2>
                  <p>六幕战史影像与一次现场验收，作为这场展陈的收束。</p>
                </div>
              </div>
            </header>
            <div class="ex-finale-grid">
              <article class="ex-film-panel">
                <div class="ex-film-art" style="background-image:url('${lithographLongMarch}')"></div>
                <div class="ex-film-copy">
                  <span class="ex-panel-kicker">光影 · 六幕</span>
                  <h3>把长征<br>走给你看</h3>
                  <p>从于都夜渡到会宁会师，历史画幅与真实高程沙盘交替推进。全片约两分三十秒，含完整旁白与字级校准字幕。</p>
                  <button type="button" class="ex-btn-film" data-action="cinema">进入 3D 纪录片 <span>→</span></button>
                </div>
              </article>
              <article class="ex-quiz-panel">
                <div class="ex-quiz-copy">
                  <span class="ex-panel-kicker dark">现场验收 · 扫码参与</span>
                  <h3>长征党史<br>随堂测验</h3>
                  <p>从二十道核准题库随机抽取五题。提交后即时生成个人成绩，并同步进入课堂实时排行榜。</p>
                </div>
                <div class="ex-quiz-qr-row">
                  <div class="ex-qr-frame"><img id="ex-hub-qr" alt="扫码参与长征党史随堂测验二维码" /></div>
                  <div class="ex-qr-meta"><span>微信 / 浏览器扫码</span><b>随机 5 题 · 约 2 分钟</b><em>${quizUrl}</em></div>
                </div>
                <button type="button" class="ex-btn-quiz" data-action="quiz">打开随堂测验与实时排名 <span>↗</span></button>
              </article>
            </div>
            <div class="ex-legal">
              <span>历史影像：人民画报《红军时期夹金山》（1967 年第 10 期，公有领域）</span>
              <span>木刻版画：《红军不怕远征难》（公有领域，Jordan Schnitzer Museum of Art）</span>
              <span>文物摄影：中国共产党历史展览馆 / 军事博物馆 / 四川博物院等公开馆藏（Wikimedia Commons）</span>
            </div>
          </div>
          <span class="ex-page-folio"><b>06</b><i></i>影像与验收</span>
        </section>
      </main>

      <footer class="ex-deck-bar">
        <div class="ex-deck-caption"><span>铁血长征</span><i></i><b>山河为卷 · 以物证史</b></div>
        <nav class="ex-deck-dots" aria-label="册页进度">${dotsHtml}</nav>
        <div class="ex-deck-controls">
          <button type="button" class="ex-deck-arrow" data-page-dir="-1" aria-label="上一页">←</button>
          <span id="ex-deck-count">01 / 06</span>
          <button type="button" class="ex-deck-arrow" data-page-dir="1" aria-label="下一页">→</button>
          <small>滚轮 / ← → 翻页</small>
        </div>
      </footer>

      <div class="ex-deck-shade" aria-hidden="true"></div>

      <!-- 文物放大检视灯箱 -->
      <div id="ex-modal" class="ex-modal" aria-hidden="true">
        <div class="ex-modal-backdrop" data-close-modal="1"></div>
        <div class="ex-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="ex-modal-title">
          <button type="button" class="ex-modal-close" data-close-modal="1">关闭 ✕</button>
          <div class="ex-modal-img-wrap">
            <img id="ex-modal-img" alt="" />
          </div>
          <div class="ex-modal-info">
            <div id="ex-modal-tag" class="ex-modal-tag"></div>
            <h3 id="ex-modal-title"></h3>
            <div id="ex-modal-meta" class="ex-modal-meta"></div>
            <div id="ex-modal-stat" class="ex-modal-stat"></div>
            <p id="ex-modal-detail"></p>
            <div id="ex-modal-src" class="ex-modal-src"></div>
          </div>
        </div>
      </div>
    `;
  }

  _initDeck() {
    this.pages = Array.from(this.root.querySelectorAll('.ex-page'));
    this.navLinks = Array.from(this.root.querySelectorAll('.ex-nav-link'));
    this.pageDots = Array.from(this.root.querySelectorAll('.ex-deck-dot'));
    this.counter = this.root.querySelector('#ex-deck-count');
    this.deck = this.root.querySelector('#ex-deck');

    this._applyPageState(0);
  }

  _resetPageTurnState() {
    this._turnToken = (this._turnToken || 0) + 1;
    this.pages.forEach((page) => {
      page.getAnimations().forEach((animation) => animation.cancel());
      page.classList.remove('is-entering', 'is-leaving');
      page.style.transformOrigin = '';
    });
    this.root.classList.remove('is-turning');
    delete this.root.dataset.turn;
    this.isTurning = false;
  }

  _applyPageState(index, { pending = false } = {}) {
    this._resetPageTurnState();
    this.pages.forEach((page, idx) => {
      page.classList.toggle('is-active', idx === index);
      page.setAttribute('aria-hidden', idx === index ? 'false' : 'true');
      page.inert = idx !== index;
    });
    this.currentPage = index;
    this._syncChrome(index, pending);
  }

  _syncChrome(index, pending = false) {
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
    if (this.counter) {
      this.counter.textContent = `${String(index + 1).padStart(2, '0')} / ${String(this.pages.length).padStart(2, '0')}`;
    }
    this.root.style.setProperty('--deck-progress', `${(index / Math.max(1, this.pages.length - 1)) * 100}%`);
    if (!pending) this.root.dataset.page = String(index);
  }

  _goToPage(target, { instant = false } = {}) {
    const index = Math.max(0, Math.min(this.pages.length - 1, Number(target)));
    if (!Number.isFinite(index) || index === this.currentPage || this.isTurning) return;

    const from = this.currentPage;
    const outgoing = this.pages[from];
    const incoming = this.pages[index];
    if (!outgoing || !incoming) return;

    const forward = index > from;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const canAnimate = !instant && !reduceMotion && typeof incoming.animate === 'function';

    if (!canAnimate) {
      this._applyPageState(index);
      return;
    }

    this.isTurning = true;
    const turnToken = (this._turnToken || 0) + 1;
    this._turnToken = turnToken;
    this.root.classList.add('is-turning');
    this.root.dataset.turn = forward ? 'next' : 'prev';
    outgoing.classList.add('is-leaving');
    outgoing.style.transformOrigin = forward ? 'left center' : 'right center';
    incoming.classList.add('is-active', 'is-entering');
    incoming.removeAttribute('inert');
    incoming.setAttribute('aria-hidden', 'false');
    this._syncChrome(index, true);

    const timing = { duration: 1000, easing: 'cubic-bezier(.32, .04, .24, 1)', fill: 'both' };
    const outFrames = forward
      ? [
          { transform: 'translate3d(0,0,0) rotateY(0deg)', opacity: 1, filter: 'brightness(1)' },
          { transform: 'translate3d(-2%,0,42px) rotateY(-86deg)', opacity: 1, filter: 'brightness(0.46)' },
        ]
      : [
          { transform: 'translate3d(0,0,0) rotateY(0deg)', opacity: 1, filter: 'brightness(1)' },
          { transform: 'translate3d(2%,0,42px) rotateY(86deg)', opacity: 1, filter: 'brightness(0.46)' },
        ];
    const inFrames = forward
      ? [
          { transform: 'translate3d(3%,0,0) rotateY(4deg) scale(0.996)', opacity: 1, filter: 'brightness(0.78)' },
          { transform: 'translate3d(0,0,0) rotateY(0deg) scale(1)', opacity: 1, filter: 'brightness(1)' },
        ]
      : [
          { transform: 'translate3d(-3%,0,0) rotateY(-4deg) scale(0.996)', opacity: 1, filter: 'brightness(0.78)' },
          { transform: 'translate3d(0,0,0) rotateY(0deg) scale(1)', opacity: 1, filter: 'brightness(1)' },
        ];

    const outAnim = outgoing.animate(outFrames, timing);
    const inAnim = incoming.animate(inFrames, { ...timing, easing: 'cubic-bezier(.16, 1, .3, 1)' });

    let settled = false;
    const finishTurn = () => {
      if (settled || turnToken !== this._turnToken) return;
      settled = true;
      window.clearTimeout(fallbackTimer);
      outAnim.cancel();
      inAnim.cancel();
      outgoing.classList.remove('is-active', 'is-leaving');
      outgoing.setAttribute('aria-hidden', 'true');
      outgoing.inert = true;
      outgoing.style.transformOrigin = '';
      incoming.classList.remove('is-entering');
      incoming.classList.add('is-active');
      this.currentPage = index;
      this._syncChrome(index);
      this.root.classList.remove('is-turning');
      delete this.root.dataset.turn;
      this.isTurning = false;
    };

    // 某些浏览器/投屏环境在页面切回前台时会暂停 document timeline；
    // 用定时器兜底，保证翻页状态永远不会卡在半途。
    const fallbackTimer = window.setTimeout(finishTurn, timing.duration + 180);
    Promise.allSettled([outAnim.finished, inAnim.finished]).then(finishTurn);
  }

  _renderQr() {
    const imgEl = this.root.querySelector('#ex-hub-qr');
    if (!imgEl) return;
    QRCode.toDataURL(getQuizShareUrl(), {
      width: 280,
      margin: 1,
      color: { dark: '#171411', light: '#EFE8DA' },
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
    document.body.classList.add('ex-modal-open');
  }

  _closeModal() {
    const modal = this.root.querySelector('#ex-modal');
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    this.modalOpen = false;
    document.body.classList.remove('ex-modal-open');
  }

  _bindEvents() {
    this.root.addEventListener('click', (e) => {
      const pageBtn = e.target.closest('[data-page-to]');
      if (pageBtn) {
        e.preventDefault();
        this._goToPage(Number(pageBtn.dataset.pageTo));
        return;
      }

      const pageDir = e.target.closest('[data-page-dir]');
      if (pageDir) {
        e.preventDefault();
        this._goToPage(this.currentPage + Number(pageDir.dataset.pageDir));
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

      const card = e.target.closest('.ex-artifact[data-item-id]');
      if (card) this._openModal(card.dataset.itemId);
    });

    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this._closeModal();
        return;
      }
      const card = e.target.closest('.ex-artifact[data-item-id]');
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
        this._goToPage(this.currentPage + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        this._goToPage(this.currentPage - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        this._goToPage(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        this._goToPage(this.pages.length - 1);
      }
    };
    window.addEventListener('keydown', this._onKeyDown);

    this.root.addEventListener(
      'wheel',
      (e) => {
        if (!this.root.classList.contains('active') || this.modalOpen) return;
        e.preventDefault();
        if (this.isTurning || performance.now() < this._wheelLockUntil) return;
        this._wheelAccum += Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        window.clearTimeout(this._wheelResetTimer);
        this._wheelResetTimer = window.setTimeout(() => {
          this._wheelAccum = 0;
        }, 240);
        if (Math.abs(this._wheelAccum) > 52) {
          const dir = this._wheelAccum > 0 ? 1 : -1;
          this._wheelAccum = 0;
          this._wheelLockUntil = performance.now() + 1050;
          this._goToPage(this.currentPage + dir);
        }
      },
      { passive: false }
    );

    this.root.addEventListener(
      'touchstart',
      (e) => {
        if (this.modalOpen || e.touches.length !== 1) return;
        const t = e.touches[0];
        this._touchStart = { x: t.clientX, y: t.clientY, time: performance.now() };
      },
      { passive: true }
    );

    this.root.addEventListener(
      'touchend',
      (e) => {
        if (!this._touchStart || this.modalOpen) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - this._touchStart.x;
        const dy = t.clientY - this._touchStart.y;
        const elapsed = performance.now() - this._touchStart.time;
        this._touchStart = null;
        if (elapsed < 700 && Math.abs(dx) > 58 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          this._goToPage(this.currentPage + (dx < 0 ? 1 : -1));
        }
      },
      { passive: true }
    );

    this.root.addEventListener('pointermove', (e) => {
      if (!this.root.classList.contains('active') || this.isTurning) return;
      const nx = (e.clientX / window.innerWidth - 0.5) * 10;
      const ny = (e.clientY / window.innerHeight - 0.5) * 8;
      this.root.style.setProperty('--deck-px', `${nx.toFixed(2)}px`);
      this.root.style.setProperty('--deck-py', `${ny.toFixed(2)}px`);
    });
  }

  show() {
    this.root.classList.add('active');
    this.root.setAttribute('aria-hidden', 'false');
    if (!this.pages.length) this._initDeck();
    this._applyPageState(this.currentPage);
  }

  hide() {
    this._closeModal();
    if (this.pages.length) this._resetPageTurnState();
    this.root.classList.remove('active');
    this.root.setAttribute('aria-hidden', 'true');
  }
}
