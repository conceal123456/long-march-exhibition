import QRCode from 'qrcode';
import demBackdrop from '../assets/dem_albedo_hillshade.jpg';
import { EXHIBITION_SECTIONS } from '../data/exhibitionData.js';

export const PUBLIC_HOST_BASE = 'https://conceal123456.github.io/long-march-exhibition/';
export const CUSTOM_QR_STORAGE_KEY = 'lm1934_custom_quiz_url_v3';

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
  if (typeof window !== 'undefined' && /^https?:/i.test(window.location.protocol)) {
    return new URL('./admin.html?key=1934', window.location.href).href;
  }
  return `${PUBLIC_HOST_BASE}admin.html?key=1934`;
}

/**
 * 静态数字实物展厅（片前序厅 + 食/衣/械真实博物馆文物展柜 + 文物放大灯箱 + 纪录片/扫码答题双入口）
 */
export class ExhibitionHall {
  constructor(rootEl, { onLaunchCinema, onOpenQuiz }) {
    this.root = rootEl;
    this.onLaunchCinema = onLaunchCinema;
    this.onOpenQuiz = onOpenQuiz;
    this.itemMap = new Map();
    EXHIBITION_SECTIONS.forEach((sec) => sec.items.forEach((it) => this.itemMap.set(it.id, { sec, it })));

    this._render();
    this._bindEvents();
    this._renderQr();
  }

  _render() {
    const quizUrl = getQuizShareUrl();

    const sectionsHtml = EXHIBITION_SECTIONS.map((sec) => {
      const cardsHtml = sec.items
        .map(
          (item) => `
          <article class="ex-card" data-item-id="${item.id}" tabindex="0" role="button" aria-label="查看文物详情：${item.name}">
            <div class="ex-card-media">
              <img src="${item.image}" alt="${item.name}" decoding="async" />
              <span class="ex-card-tag">${item.tag}</span>
              <span class="ex-card-zoom">点击放大检视</span>
            </div>
            <div class="ex-card-body">
              <div class="ex-card-meta">${item.meta}</div>
              <h3 class="ex-card-title">${item.name}</h3>
              <div class="ex-card-stat">${item.stat}</div>
              <p class="ex-card-brief">${item.brief}</p>
              <div class="ex-card-src">${item.source}</div>
            </div>
          </article>
        `
        )
        .join('');

      return `
        <section id="${sec.id}" class="ex-section">
          <div class="ex-sec-head">
            <div class="ex-sec-code">${sec.code}</div>
            <h2 class="ex-sec-title">${sec.title}</h2>
            <p class="ex-sec-lead">${sec.lead}</p>
            <div class="ex-contrast-strip">
              <div class="ex-cs-item red"><span>红军实况</span>${sec.contrastRed}</div>
              <div class="ex-cs-item blue"><span>敌我 / 环境落差</span>${sec.contrastBlue}</div>
            </div>
          </div>
          <div class="ex-grid">${cardsHtml}</div>
        </section>
      `;
    }).join('');

    this.root.innerHTML = `
      <header class="ex-nav">
        <div class="ex-nav-brand">
          <span class="lb-seal"></span>
          <span>铁血长征 · 实物与战史数字展馆</span>
        </div>
        <nav class="ex-nav-links" aria-label="展厅分区导航">
          <a href="#ex-hero">序厅</a>
          <a href="#sec-food">食 · 给养</a>
          <a href="#sec-cloth">衣 · 草鞋</a>
          <a href="#sec-weapon">械 · 武装</a>
          <a href="#ex-hub">纪录片与测验</a>
        </nav>
        <div class="ex-nav-actions">
          <button type="button" class="ex-btn-ghost" data-action="quiz">📝 随堂测验</button>
          <button type="button" class="ex-btn-primary" data-action="cinema">▶ 放映 3D 纪录片</button>
        </div>
      </header>

      <main class="ex-main">
        <!-- 序厅 Hero -->
        <section id="ex-hero" class="ex-hero">
          <div class="ex-hero-bg" style="background-image:url('${demBackdrop}')"></div>
          <div class="ex-hero-overlay"></div>
          <div class="ex-hero-inner">
            <div class="ex-hero-kicker">入党积极分子专题数字展馆 · 一九三四 — 一九三六</div>
            <div class="ex-hero-rule"></div>
            <h1 class="ex-hero-title">铁血长征</h1>
            <p class="ex-hero-sub">从一截吃剩的牛皮带、一双磨穿的草鞋、一支老旧步枪出发，走进二万五千里的真实温度与生死抉择</p>

            <div class="ex-hero-metrics">
              <div><strong>744</strong><span>昼夜转战</span></div>
              <i></i>
              <div><strong>25,000</strong><span>里远征里程</span></div>
              <i></i>
              <div><strong>11</strong><span>纵横省区</span></div>
              <i></i>
              <div><strong>&lt; 20 岁</strong><span>战士平均年龄</span></div>
            </div>

            <div class="ex-hero-cta">
              <button type="button" class="ex-cta-film" data-action="cinema">
                <span>▶ 开启 3D 战史交互纪录片放映</span>
                <small>6 幕真实 DEM 沙盘与历史画幅轮换 · 含配音字幕</small>
              </button>
              <button type="button" class="ex-cta-quiz" data-action="quiz">
                <span>📝 党史随堂测验（随机 5 题）</span>
                <small>支持大屏作答与手机扫码参与</small>
              </button>
            </div>

            <a href="#sec-food" class="ex-scroll-hint">向下先参观「食 · 衣 · 械」真实馆藏文物展厅 ↓</a>
          </div>
        </section>

        <!-- 三大真实文物展陈区：食 · 衣 · 械 -->
        <div class="ex-container">
          ${sectionsHtml}

          <!-- 展厅收束中枢：进入纪录片放映 + 扫码答题二维码 -->
          <section id="ex-hub" class="ex-hub">
            <div class="ex-hub-card film-hub">
              <div class="ex-hub-kicker">交互影像剧场 · 2.39:1 宽银幕</div>
              <h3>开启 3D 战史交互纪录片</h3>
              <p>串联赣南夜渡、血战湘江、遵义转折、四渡赤水、飞夺泸定桥、雪山草地与会宁会师六大篇章——真实中国高程沙盘与历史画幅交替推进，全程配音与精准字幕同步。</p>
              <button type="button" class="ex-btn-primary lg" data-action="cinema">▶ 立即全屏放映纪录片</button>
            </div>

            <div class="ex-hub-card quiz-hub">
              <div class="ex-qr-box">
                <img id="ex-hub-qr" alt="扫码参与长征党史随堂测验二维码" />
              </div>
              <div class="ex-hub-quiz-info">
                <div class="ex-hub-kicker">互动验收 · 极速独立扫码页 + 实时排行</div>
                <h3>长征党史随堂测验与实时排名</h3>
                <p>手机扫码直达极速独立答题页（gzip 仅约 14KB，仅显示答题界面，无其它路由），随机抽 5 题提交后自动计入课堂大屏实时排行榜。</p>
                <div class="ex-qr-url" title="${quizUrl}">${quizUrl}</div>
                <button type="button" class="ex-btn-ghost lg" data-action="quiz">🏆 打开随堂测验与管理员实时排名</button>
              </div>
            </div>
          </section>
        </div>

        <footer class="ex-footer">
          <span>铁血长征 · 入党积极分子专题数字展馆</span>
          <span>文物图片源自中国共产党历史展览馆、军事博物馆、四川博物院等公开馆藏实拍（Wikimedia Commons）</span>
        </footer>
      </main>

      <!-- 文物放大检视灯箱 -->
      <div id="ex-modal" class="ex-modal" aria-hidden="true">
        <div class="ex-modal-backdrop" data-close-modal="1"></div>
        <div class="ex-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="ex-modal-title">
          <button type="button" class="ex-modal-close" data-close-modal="1">关闭 ✕</button>
          <div class="ex-modal-img-wrap">
            <img id="ex-modal-img" alt="" />
          </div>
          <div class="ex-modal-info">
            <div id="ex-modal-tag" class="ex-card-tag static"></div>
            <h3 id="ex-modal-title"></h3>
            <div id="ex-modal-meta" class="ex-card-meta"></div>
            <div id="ex-modal-stat" class="ex-card-stat"></div>
            <p id="ex-modal-detail"></p>
            <div id="ex-modal-src" class="ex-card-src"></div>
          </div>
        </div>
      </div>
    `;
  }

  _renderQr() {
    const imgEl = this.root.querySelector('#ex-hub-qr');
    if (!imgEl) return;
    QRCode.toDataURL(getQuizShareUrl(), {
      width: 240,
      margin: 2,
      color: { dark: '#0B0D12', light: '#F5F0E6' },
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
  }

  _closeModal() {
    const modal = this.root.querySelector('#ex-modal');
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }

  _bindEvents() {
    this.root.addEventListener('click', (e) => {
      const actionBtn = e.target.closest('[data-action]');
      if (actionBtn) {
        const act = actionBtn.dataset.action;
        if (act === 'cinema') this.onLaunchCinema?.();
        else if (act === 'quiz') this.onOpenQuiz?.();
        return;
      }

      if (e.target.closest('[data-close-modal]')) {
        this._closeModal();
        return;
      }

      const card = e.target.closest('.ex-card[data-item-id]');
      if (card) {
        this._openModal(card.dataset.itemId);
      }
    });

    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this._closeModal();
    });
  }

  show() {
    this.root.classList.add('active');
    this.root.setAttribute('aria-hidden', 'false');
    window.scrollTo(0, 0);
  }

  hide() {
    this._closeModal();
    this.root.classList.remove('active');
    this.root.setAttribute('aria-hidden', 'true');
  }
}
