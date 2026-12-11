/**
 * 全 6 章 + 结语统一「军史档案鎏金玻璃」态势考据卡控制器
 * 严格位于 L3 安全区 (top >= 84px, bottom >= 152px)，绝不遮挡字幕与底栏导航：
 * 1. 第 1 章 · 于都夜渡：86,000 vs 500,000+ 同轴比例压迫带 + 2×2 史实铭牌 + 浮桥手记
 * 2. 第 2 章 · 血战湘江：同轴 30 万三路围堵标尺 vs 8.6 万折损动态条 + 86 枚千人星火灯阵 + 敌我双栏战力卡
 * 3. 第 3 章 · 四渡赤水：3 万 vs 40 万 (1:13.3) 比例带 + 暗金微雕四渡态势图 + 纵轴四步推演
 * 4. 第 4 章 · 飞夺泸定桥：博物馆建筑工程级大渡河 V 谷/桥亭/13 根铁索 SVG 剖面 + 22 勇士突击轨迹
 * 5. 第 5 章 · 雪山草地：4,114m 海拔垂直剖面 + 生理极限 2×2 铭牌
 * 6. 第 6 章 · 会宁会师与结语：前半段三大主力三路会师态势卡 -> 后半段庄重结语收官卡
 */
export class VisualTheaters {
  constructor(rootEl, { onOpenQuiz } = {}) {
    this.root = rootEl;
    this.onOpenQuiz = onOpenQuiz || null;
    this.activeType = null;
    this.xjCells = [];
    this.xjNumberEl = null;
    this.xjRedLabelEl = null;
    this.xjBeaconStatusEl = null;
    this.xjBarAliveEl = null;
    this.xjScaleHintEl = null;
    this.xjLossCount = -1;
    this.csStepEls = [];
    this.csPaths = [];
    this.ldAssaultPath = null;
    this.ldAssaultDot = null;
    this.ldAssaultLen = 252;
    this.jjCursor = null;
  }

  hide() {
    if (!this.activeType) return;
    this.activeType = null;
    this.root.className = 'visual-theater-root';
    this.root.innerHTML = '';
    this.xjCells = [];
    this.xjNumberEl = null;
    this.xjRedLabelEl = null;
    this.xjBeaconStatusEl = null;
    this.xjBarAliveEl = null;
    this.xjScaleHintEl = null;
    this.xjLossCount = -1;
  }

  /** 第 1 章 · 于都夜渡 (1934.10) */
  showYuduDeparture() {
    if (this.activeType === 'yudu') return;
    this.activeType = 'yudu';

    this.root.className = 'visual-theater-root visible';
    this.root.innerHTML = `
      <div class="theater-panel tp-enter">
        <span class="tp-corners" aria-hidden="true"></span>
        <div class="tp-header">
          <div class="tp-eyebrow">
            <span class="tp-code"><i class="tp-seal-dot"></i>档案 · 壹</span>
            <span class="tp-loc">江西瑞金 / 于都河 · 1934.10</span>
          </div>
          <div class="tp-headline-row">
            <strong class="tp-big-num"><span class="tp-num-mono">86,000</span> <span class="vs-soft">对阵</span> <span class="tp-num-mono">500,000+</span></strong>
            <span class="tp-ratio-badge crimson">围剿 1 : 5.8</span>
          </div>
        </div>

        <div class="ratio-bar-block">
          <div class="rb-track">
            <div class="rb-red" style="width:14.7%"></div>
            <div class="rb-gap"></div>
            <div class="rb-blue" style="width:85.3%"></div>
          </div>
          <div class="rb-labels">
            <span class="c-red">中央红军主力 · 约 8.6 万人</span>
            <span class="c-blue">国民党围剿重兵 · 50 万+</span>
          </div>
        </div>

        <div class="metric-grid-2x2">
          <div class="metric-cell accent-gold">
            <span class="mc-label">出发时间与地点</span>
            <strong class="mc-val gold"><span class="mc-num">1934.10</span> · 瑞金</strong>
          </div>
          <div class="metric-cell">
            <span class="mc-label">于都河夜间架桥</span>
            <strong class="mc-val"><span class="mc-num">8</span> 座浮桥</strong>
          </div>
          <div class="metric-cell">
            <span class="mc-label">全军武器装备</span>
            <strong class="mc-val"><span class="mc-num">3.3</span> 万支步枪</strong>
          </div>
          <div class="metric-cell accent-red">
            <span class="mc-label">单兵行军装具</span>
            <strong class="mc-val red">单衣草鞋</strong>
          </div>
        </div>

        <div class="tp-note-box">
          夜色掩护下，苏区百姓拆下自家门板与木床架起八座浮桥。八万六千名身着单衣的将士悄然挥别赣南红都，连克第一道碉堡封锁线。
        </div>
      </div>
    `;
  }

  /** 第 2 章 · 血战湘江：同轴 30 万三路围堵标尺 + 86 枚千人星火灯阵（56 枚逐排熄灭）+ 双栏战力卡 */
  showXiangjiangIsotype() {
    if (this.activeType === 'xiangjiang') return;
    this.activeType = 'xiangjiang';
    this.xjLossCount = -1;

    const redBeacons = Array.from(
      { length: 86 },
      (_, i) => `<i class="xj-beacon" data-i="${i}"></i>`
    ).join('');

    this.root.className = 'visual-theater-root visible';
    this.root.innerHTML = `
      <div class="theater-panel tp-enter tp-xiangjiang">
        <span class="tp-corners" aria-hidden="true"></span>
        <div class="tp-header">
          <div class="tp-eyebrow">
            <span class="tp-code"><i class="tp-seal-dot"></i>档案 · 贰</span>
            <span class="tp-loc">湘江第四道封锁线 · 1934.11</span>
          </div>
          <div class="tp-headline-row">
            <strong id="xj-live-headline" class="tp-big-num">出发 <span class="tp-num-mono">86,000</span> 人</strong>
            <span class="tp-ratio-badge crimson">敌我 3.5 : 1</span>
          </div>
        </div>

        <!-- 同轴兵力压迫标尺（0 — 300,000 人等比） -->
        <div class="xj-scale-section">
          <div class="xj-ruler" aria-hidden="true">
            <span>0</span><span>10万</span><span>20万</span><span>30万</span>
          </div>

          <div class="xj-force-row">
            <div class="xj-force-head">
              <span class="xj-force-title c-blue"><i class="xj-dot blue"></i>国民党围堵重兵</span>
              <span class="xj-force-num c-blue tp-num-mono">300,000 人</span>
            </div>
            <div class="xj-enemy-track" title="国民党围堵兵力约 30 万人（湘军、桂军、中央军三面合围）">
              <span class="xj-seg seg-xiang" style="width:31%"><em>湘军</em></span>
              <span class="xj-seg seg-gui" style="width:29%"><em>桂军</em></span>
              <span class="xj-seg seg-central" style="width:40%"><em>中央军主力</em></span>
            </div>
          </div>

          <div class="xj-force-row">
            <div class="xj-force-head">
              <span class="xj-force-title c-red"><i class="xj-dot red"></i>中央红军主力</span>
              <span id="xj-red-count-label" class="xj-force-num c-red tp-num-mono">86,000 人</span>
            </div>
            <div class="xj-red-track-wrap">
              <div class="xj-red-origin-span" style="width:28.67%">
                <div id="xj-bar-alive" class="xj-red-alive" style="width:100%"></div>
              </div>
              <span id="xj-scale-hint" class="xj-scale-hint">占敌军兵力 28.7%</span>
            </div>
          </div>
        </div>

        <!-- 八十六枚千人星火灯阵（每枚 = 1,000 名红军将士，随旁白熄灭 56 枚） -->
        <div class="xj-beacon-panel">
          <div class="xj-beacon-head">
            <span class="xj-beacon-title">红军千人星火阵 <small>每枚 = 1,000 人</small></span>
            <span id="xj-beacon-status" class="xj-beacon-status tp-num-mono">86 / 86 在列</span>
          </div>
          <div class="xj-beacon-grid">${redBeacons}</div>
        </div>

        <!-- 敌我装备双栏对比卡 -->
        <div class="xj-duel-grid">
          <div class="xj-duel-card blue">
            <div class="xj-duel-tag">敌军配置 · 30万</div>
            <p class="xj-duel-copy">德械师与中央军主力，重炮压制、战机低空轰炸浮桥。</p>
          </div>
          <div class="xj-duel-card red">
            <div class="xj-duel-tag">红军条件 · 8.6万</div>
            <p class="xj-duel-copy">步枪土枪为主，人均弹药不足百发，无防空且携重辎。</p>
          </div>
        </div>
      </div>
    `;

    this.xjCells = Array.from(this.root.querySelectorAll('.xj-beacon'));
    this.xjNumberEl = document.getElementById('xj-live-headline');
    this.xjRedLabelEl = document.getElementById('xj-red-count-label');
    this.xjBeaconStatusEl = document.getElementById('xj-beacon-status');
    this.xjBarAliveEl = document.getElementById('xj-bar-alive');
    this.xjScaleHintEl = document.getElementById('xj-scale-hint');
  }

  /** 精准踩点推进湘江红军星火熄灭：progress in [0, 1] 对应 0 -> 56 枚逐排化为冷灰蚀刻轮廓 */
  updateXiangjiangAttrition(attritionProgress) {
    if (this.activeType !== 'xiangjiang') return;
    const p = Math.max(0, Math.min(1, attritionProgress));
    const lost = Math.round(p * 56);

    if (lost !== this.xjLossCount) {
      this.xjLossCount = lost;
      const alive = 86 - lost;

      for (let i = 0; i < this.xjCells.length; i++) {
        this.xjCells[i].classList.toggle('lost', i >= alive);
      }

      if (this.xjBarAliveEl) {
        const alivePct = Math.max(34.88, (alive / 86) * 100);
        this.xjBarAliveEl.style.width = `${alivePct.toFixed(2)}%`;
      }

      if (lost === 0) {
        this.xjNumberEl.innerHTML = '出发 <span class="tp-num-mono">86,000</span> 人';
        this.xjRedLabelEl.textContent = '86,000 人';
        if (this.xjScaleHintEl) {
          this.xjScaleHintEl.textContent = '占敌军兵力 28.7%';
          this.xjScaleHintEl.classList.remove('critical');
        }
        if (this.xjBeaconStatusEl) {
          this.xjBeaconStatusEl.textContent = '86 / 86 在列';
          this.xjBeaconStatusEl.classList.remove('critical');
        }
      } else {
        const rem = 86000 - lost * 1000;
        const remText = lost >= 56 ? '30,000+' : rem.toLocaleString();
        const vsEnemyPct = ((rem / 300000) * 100).toFixed(1);
        this.xjNumberEl.innerHTML = `<span class="dim-origin tp-num-mono">86,000</span> <span class="arrow-sep">→</span> <span class="accent-drop tp-num-mono">${remText}</span>`;
        this.xjRedLabelEl.textContent =
          lost >= 56 ? '锐减至 30,000+ 人' : `存留约 ${rem.toLocaleString()} 人`;
        if (this.xjScaleHintEl) {
          this.xjScaleHintEl.textContent =
            lost >= 56 ? '仅余敌军 10.0% · 折损超半数' : `仅余敌军 ${vsEnemyPct}%`;
          this.xjScaleHintEl.classList.add('critical');
        }
        if (this.xjBeaconStatusEl) {
          this.xjBeaconStatusEl.textContent =
            lost >= 56 ? '30 / 86 存留 · 折损 65%' : `${alive} / 86 存留 · 折损 ${lost} 枚`;
          this.xjBeaconStatusEl.classList.add('critical');
        }
      }
    }
  }

  /** 第 3 章 · 遵义转折与四渡赤水：13.3:1 比例条 + 精炼 SVG 四渡态势小图 */
  showChishuiSchematic() {
    if (this.activeType === 'chishui') return;
    this.activeType = 'chishui';

    this.root.className = 'visual-theater-root visible';
    this.root.innerHTML = `
      <div class="theater-panel tp-enter">
        <span class="tp-corners" aria-hidden="true"></span>
        <div class="tp-header">
          <div class="tp-eyebrow">
            <span class="tp-code"><i class="tp-seal-dot"></i>档案 · 叁</span>
            <span class="tp-loc">赤水河谷运动战 · 1935.01—03</span>
          </div>
          <div class="tp-headline-row">
            <strong class="tp-big-num"><span class="tp-num-mono">3</span> 万 <span class="vs-soft">对阵</span> <span class="tp-num-mono">40</span> 万</strong>
            <span class="tp-ratio-badge crimson">悬殊 1 : 13.3</span>
          </div>
        </div>

        <div class="ratio-bar-block">
          <div class="rb-track">
            <div class="rb-red" style="width:7.5%"></div>
            <div class="rb-gap"></div>
            <div class="rb-blue" style="width:92.5%"></div>
          </div>
          <div class="rb-labels">
            <span class="c-red">中央红军 · 约 3 万人</span>
            <span class="c-blue">国民党围堵重兵 · 约 40 万人</span>
          </div>
        </div>

        <div class="tp-svg-wrap">
          <svg viewBox="0 0 420 216" xmlns="http://www.w3.org/2000/svg">
            <path d="M 192 14 C 175 58, 224 92, 198 138 C 180 168, 152 190, 126 208"
              fill="none" stroke="#3B799E" stroke-width="5.5" stroke-linecap="round" opacity="0.62"/>
            <text x="144" y="30" fill="#7DBAE0" font-size="11" font-family="Songti SC, serif">赤水河</text>

            <g stroke="#4E94C4" stroke-width="1.35" stroke-dasharray="4 3" opacity="0.76" fill="none">
              <path d="M 96 22 L 136 52"/>
              <path d="M 358 60 L 304 78"/>
              <path d="M 62 122 L 116 118"/>
              <path d="M 342 148 L 274 142"/>
            </g>
            <g fill="#7BC0EB" font-size="9.5" font-family="Songti SC, serif" opacity="0.92">
              <text x="42" y="20">川军南堵（扑空）</text>
              <text x="312" y="50">薛岳重兵（遭歼）</text>
              <text x="16" y="138">滇川西岸合围（扑空）</text>
              <text x="282" y="164">40 万追兵被甩北岸</text>
            </g>

            <path id="cs-p1" class="cs-step-path" d="M 308 72 Q 232 32 114 64" />
            <path id="cs-p2" class="cs-step-path" d="M 114 64 Q 204 84 308 94" />
            <path id="cs-p3" class="cs-step-path" d="M 308 94 Q 218 128 118 122" />
            <path id="cs-p4" class="cs-step-path" d="M 118 122 Q 214 130 254 168 L 268 204" />

            <g fill="#F5F0E6" font-size="10.5" font-family="Songti SC, serif">
              <circle cx="308" cy="82" r="3.5" fill="#D8BA80"/><text x="318" y="86">遵义</text>
              <circle cx="114" cy="64" r="3.2" fill="#D8BA80"/><text x="74" y="68">扎西</text>
              <circle cx="192" cy="48" r="3.2" fill="#E3544B"/><text x="202" y="42" fill="#EBD7AE">一渡 · 土城</text>
              <circle cx="204" cy="84" r="3.2" fill="#E3544B"/><text x="214" y="75" fill="#EBD7AE">二渡 · 太平渡</text>
              <circle cx="198" cy="120" r="3.2" fill="#E3544B"/><text x="120" y="140" fill="#EBD7AE">三渡 · 茅台</text>
              <circle cx="222" cy="144" r="3.2" fill="#E3544B"/><text x="234" y="150" fill="#EBD7AE">四渡 · 二郎滩</text>
            </g>
          </svg>
        </div>

        <div class="cs-timeline" aria-label="四渡赤水四步推演">
          <div class="cs-item" data-s="1"><span class="cs-step-no">01</span><span class="cs-step-copy"><b>一渡 · 土城</b><em>01.29 西进扎西</em></span></div>
          <div class="cs-item" data-s="2"><span class="cs-step-no">02</span><span class="cs-step-copy"><b>二渡 · 太平渡</b><em>02.18 回师遵义</em></span></div>
          <div class="cs-item" data-s="3"><span class="cs-step-no">03</span><span class="cs-step-copy"><b>三渡 · 茅台</b><em>03.16 佯动川南</em></span></div>
          <div class="cs-item" data-s="4"><span class="cs-step-no">04</span><span class="cs-step-copy"><b>四渡 · 二郎滩</b><em>03.21 回师 · 03.31 南渡乌江</em></span></div>
        </div>
      </div>
    `;

    this.csPaths = [1, 2, 3, 4].map((n) => this.root.querySelector(`#cs-p${n}`));
    this.csStepEls = Array.from(this.root.querySelectorAll('.cs-item'));
  }

  updateChishuiProgress(p) {
    if (this.activeType !== 'chishui') return;
    const activeStep = Math.min(4, Math.max(1, Math.ceil(p * 4)));
    this.csPaths.forEach((el, idx) => {
      if (!el) return;
      el.classList.toggle('drawn', idx < activeStep);
      el.classList.toggle('current', idx === activeStep - 1);
    });
    this.csStepEls.forEach((el, idx) => {
      el.classList.toggle('active', idx === activeStep - 1);
      el.classList.toggle('done', idx < activeStep - 1);
    });
  }

  /**
   * 第 4 章 · 飞夺泸定桥（博物馆建筑工程级 SVG 剖面 + 22 勇士突击轨迹）
   */
  showLudingBlueprint() {
    if (this.activeType === 'luding') return;
    this.activeType = 'luding';

    const railChains = [];
    for (let i = 0; i < 4; i++) {
      const y0 = 76 + i * 2.8;
      railChains.push(
        `<path class="ld-chain rail" d="M 64 ${y0} Q 190 ${(y0 + 18).toFixed(1)} 316 ${y0}" style="animation-delay:${(i * 0.08).toFixed(2)}s"/>`
      );
    }
    const deckChains = [];
    for (let i = 0; i < 9; i++) {
      const y0 = 96 + i * 1.65;
      deckChains.push(
        `<path class="ld-chain deck" d="M 64 ${y0} Q 190 ${(y0 + 21).toFixed(1)} 316 ${y0}" style="animation-delay:${(0.30 + i * 0.05).toFixed(2)}s"/>`
      );
    }
    const tieLinks = [];
    for (let k = 1; k <= 11; k++) {
      const t = k / 12;
      const x = 64 + t * 252;
      const sag = 4 * t * (1 - t);
      const yTop = 78 + sag * 9;
      const yBot = 98 + sag * 10.5;
      tieLinks.push(`<line x1="${x.toFixed(1)}" y1="${yTop.toFixed(1)}" x2="${x.toFixed(1)}" y2="${yBot.toFixed(1)}" stroke="rgba(198,169,114,0.34)" stroke-width="0.7"/>`);
    }
    const westPlanks = [];
    for (let px = 68; px <= 106; px += 6) {
      const t = (px - 64) / 252;
      const sag = 4 * t * (1 - t) * 10.5;
      const py = 96 + sag;
      westPlanks.push(`<rect x="${px}" y="${py.toFixed(1)}" width="3.5" height="12.5" fill="#A8895B" opacity="0.86"/>`);
    }

    this.root.className = 'visual-theater-root visible';
    this.root.innerHTML = `
      <div class="theater-panel tp-enter">
        <span class="tp-corners" aria-hidden="true"></span>
        <div class="tp-header">
          <div class="tp-eyebrow">
            <span class="tp-code"><i class="tp-seal-dot"></i>档案 · 肆</span>
            <span class="tp-loc">大渡河泸定桥工程剖面 · 1935.05</span>
          </div>
          <div class="tp-headline-row">
            <strong class="tp-big-num"><span class="tp-num-mono">103.67</span><span class="unit-sm">米</span></strong>
            <span class="tp-ratio-badge crimson">13 根悬空裸索</span>
          </div>
        </div>

        <div class="tp-svg-wrap">
          <svg viewBox="0 0 380 218" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="ldCliffL" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#2E2924"/>
                <stop offset="100%" stop-color="#0D0F14"/>
              </linearGradient>
              <linearGradient id="ldCliffR" x1="1" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#312724"/>
                <stop offset="100%" stop-color="#0D0F14"/>
              </linearGradient>
              <linearGradient id="ldFireGlow" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stop-color="#DF4234" stop-opacity="0.72"/>
                <stop offset="55%" stop-color="#E88D38" stop-opacity="0.34"/>
                <stop offset="100%" stop-color="#E88D38" stop-opacity="0"/>
              </linearGradient>
              <linearGradient id="ldRiverGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#285878" stop-opacity="0.7"/>
                <stop offset="100%" stop-color="#0A1824" stop-opacity="0.94"/>
              </linearGradient>
            </defs>

            <line x1="64" y1="18" x2="316" y2="18" stroke="#D4B77E" stroke-width="0.75" opacity="0.8"/>
            <line x1="64" y1="13" x2="64" y2="23" stroke="#D4B77E" stroke-width="0.9"/>
            <line x1="316" y1="13" x2="316" y2="23" stroke="#D4B77E" stroke-width="0.9"/>
            <text x="190" y="13" fill="#EBD7AE" font-size="9.5" text-anchor="middle" font-family="Songti SC, serif">净跨 103.67 米 · 净宽 3.0 米</text>

            <path d="M 0 112 L 64 112 L 72 138 L 94 176 L 118 200 L 0 200 Z" fill="url(#ldCliffL)" stroke="rgba(212,183,126,0.38)" stroke-width="0.8"/>
            <path d="M 380 112 L 316 112 L 308 138 L 286 176 L 262 200 L 380 200 Z" fill="url(#ldCliffR)" stroke="rgba(220,76,76,0.42)" stroke-width="0.8"/>
            <g stroke="rgba(198,169,114,0.16)" stroke-width="0.65">
              <line x1="8" y1="128" x2="34" y2="112"/><line x1="8" y1="148" x2="58" y2="114"/>
              <line x1="12" y1="170" x2="68" y2="132"/><line x1="22" y1="190" x2="82" y2="154"/>
              <line x1="372" y1="128" x2="346" y2="112"/><line x1="372" y1="148" x2="322" y2="114"/>
              <line x1="368" y1="170" x2="312" y2="132"/><line x1="358" y1="190" x2="298" y2="154"/>
            </g>

            <g>
              <rect x="20" y="72" width="44" height="40" fill="#171A21" stroke="#D4B77E" stroke-width="0.85"/>
              <path d="M 12 72 Q 22 66 28 56 L 56 56 Q 62 66 70 72 Z" fill="#23201C" stroke="#D4B77E" stroke-width="0.85"/>
              <path d="M 22 56 Q 42 46 62 56 Z" fill="#1C1A18" stroke="#D4B77E" stroke-width="0.7"/>
              <path d="M 35 112 L 35 92 A 7 7 0 0 1 49 92 L 49 112 Z" fill="#090B0F" stroke="rgba(212,183,126,0.45)" stroke-width="0.6"/>
              <text x="42" y="42" fill="#EBD7AE" font-size="9" text-anchor="middle" font-family="Songti SC, serif">西桥头</text>
            </g>

            <g>
              <ellipse cx="308" cy="86" rx="28" ry="26" fill="url(#ldFireGlow)"/>
              <rect x="316" y="72" width="44" height="40" fill="#241517" stroke="#E3544B" stroke-width="0.9"/>
              <path d="M 310 72 Q 318 66 324 56 L 352 56 Q 358 66 368 72 Z" fill="#2B181A" stroke="#E3544B" stroke-width="0.85"/>
              <path d="M 320 56 Q 340 46 360 56 Z" fill="#221315" stroke="#E3544B" stroke-width="0.7"/>
              <path d="M 331 112 L 331 92 A 7 7 0 0 1 345 92 L 345 112 Z" fill="#461414" stroke="rgba(239,92,82,0.75)" stroke-width="0.7"/>
              <path d="M 284 106 Q 290 88 296 98 Q 302 82 308 94 Q 312 86 315 104 Z" fill="#E86238" opacity="0.82"/>
              <text x="338" y="42" fill="#F4A0A0" font-size="9" text-anchor="middle" font-family="Songti SC, serif">东桥堡·火墙</text>
            </g>

            ${tieLinks.join('')}
            ${railChains.join('')}
            ${deckChains.join('')}
            ${westPlanks.join('')}

            <path id="ld-assault-path" class="ld-assault-trace" d="M 66 96 Q 190 117 314 96" stroke-dasharray="254" stroke-dashoffset="254"/>
            <circle id="ld-assault-dot" cx="66" cy="96" r="3.4" fill="#FFF3E0" stroke="#EF5248" stroke-width="1.8" opacity="0"/>

            <g font-family="Songti SC, serif" font-size="8.5">
              <text x="86" y="136" fill="#D4B77E" text-anchor="middle">残存木板</text>
              <line x1="112" y1="126" x2="270" y2="126" stroke="rgba(228,207,163,0.45)" stroke-width="0.7" stroke-dasharray="3 2"/>
              <text x="191" y="139" fill="#FAF6EE" text-anchor="middle">中段木板抽空 · 仅余十三根光秃铁索</text>
              <text x="294" y="136" fill="#F29898" text-anchor="middle">烈火封锁</text>
            </g>

            <g>
              <line x1="116" y1="118" x2="116" y2="186" stroke="#D4B77E" stroke-width="0.75" stroke-dasharray="2 2"/>
              <line x1="112" y1="118" x2="120" y2="118" stroke="#D4B77E" stroke-width="0.8"/>
              <line x1="112" y1="186" x2="120" y2="186" stroke="#D4B77E" stroke-width="0.8"/>
              <text x="124" y="169" fill="#E2C58E" font-size="8.5" font-family="Songti SC, serif">距急流十余丈</text>
            </g>

            <path d="M 96 188 L 284 188 L 306 218 L 74 218 Z" fill="url(#ldRiverGrad)"/>
            <g fill="none" stroke="#85C4EA" stroke-linecap="round" opacity="0.65">
              <path d="M 114 195 Q 134 191 154 195 T 194 195 T 234 195 T 268 195" stroke-width="1.1"/>
              <path d="M 104 203 Q 128 199 152 203 T 200 203 T 248 203 T 276 203" stroke-width="0.9" opacity="0.75"/>
              <path d="M 122 211 Q 150 208 178 211 T 234 211 T 264 211" stroke-width="0.75" opacity="0.5"/>
            </g>
            <text x="190" y="213" fill="#A4D5F3" font-size="8.5" text-anchor="middle" font-family="Songti SC, serif">大渡河峡谷急流</text>
          </svg>
        </div>

        <div class="metric-grid-2x2">
          <div class="metric-cell">
            <span class="mc-label">铁索净跨度</span>
            <strong class="mc-val"><span class="mc-num">103.67</span> 米</strong>
          </div>
          <div class="metric-cell accent-gold">
            <span class="mc-label">悬空裸露铁索</span>
            <strong class="mc-val gold"><span class="mc-num">13</span> 根</strong>
          </div>
          <div class="metric-cell">
            <span class="mc-label">一昼夜急行军</span>
            <strong class="mc-val"><span class="mc-num">240</span> 里</strong>
          </div>
          <div class="metric-cell accent-red">
            <span class="mc-label">铁索突击勇士</span>
            <strong class="mc-val red"><span class="mc-num">22</span> 名</strong>
          </div>
        </div>
      </div>
    `;

    this.ldAssaultPath = this.root.querySelector('#ld-assault-path');
    this.ldAssaultDot = this.root.querySelector('#ld-assault-dot');
    this.ldAssaultLen = this.ldAssaultPath?.getTotalLength?.() || 254;
    if (this.ldAssaultPath) {
      this.ldAssaultPath.setAttribute('stroke-dasharray', String(this.ldAssaultLen));
      this.ldAssaultPath.setAttribute('stroke-dashoffset', String(this.ldAssaultLen));
    }
  }

  /** 随旁白推进铁索炽热突击轨迹 */
  updateLudingAssault(progress) {
    if (this.activeType !== 'luding' || !this.ldAssaultPath || !this.ldAssaultDot) return;
    const p = Math.max(0, Math.min(1, progress));
    this.ldAssaultPath.setAttribute('stroke-dashoffset', (this.ldAssaultLen * (1 - p)).toFixed(1));
    if (p > 0.02) {
      const pt = this.ldAssaultPath.getPointAtLength(this.ldAssaultLen * p);
      this.ldAssaultDot.setAttribute('cx', pt.x.toFixed(1));
      this.ldAssaultDot.setAttribute('cy', pt.y.toFixed(1));
      this.ldAssaultDot.setAttribute('opacity', '1');
    } else {
      this.ldAssaultDot.setAttribute('opacity', '0');
    }
  }

  /** 第 5 章 · 雪山草地：真实海拔垂直剖面 × 生理极限 2×2 */
  showJiajinPhysiology() {
    if (this.activeType === 'jiajin') return;
    this.activeType = 'jiajin';

    this.root.className = 'visual-theater-root visible';
    this.root.innerHTML = `
      <div class="theater-panel tp-enter">
        <span class="tp-corners" aria-hidden="true"></span>
        <div class="tp-header">
          <div class="tp-eyebrow">
            <span class="tp-code"><i class="tp-seal-dot"></i>档案 · 伍</span>
            <span class="tp-loc">横断山脉雪线剖面 · 1935.06—08</span>
          </div>
          <div class="tp-headline-row">
            <strong class="tp-big-num"><span class="tp-num-mono">4,114</span><span class="unit-sm">米</span></strong>
            <span class="tp-ratio-badge gold">单衣草鞋 · 徒步翻越</span>
          </div>
        </div>

        <div class="tp-svg-wrap">
          <svg viewBox="0 0 400 182" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="jjArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#A8B5C2" stop-opacity="0.36"/>
                <stop offset="55%" stop-color="#C93A3A" stop-opacity="0.16"/>
                <stop offset="100%" stop-color="#0B0D11" stop-opacity="0"/>
              </linearGradient>
            </defs>

            <g stroke="rgba(198,169,114,0.18)" stroke-width="0.7" stroke-dasharray="3 3">
              <line x1="42" y1="22" x2="386" y2="22"/>
              <line x1="42" y1="62" x2="386" y2="62"/>
              <line x1="42" y1="108" x2="386" y2="108"/>
              <line x1="42" y1="152" x2="386" y2="152"/>
            </g>
            <g fill="#ADA598" font-size="9" text-anchor="end" font-family="Georgia, serif">
              <text x="37" y="25">4500m</text>
              <text x="37" y="65">3000m</text>
              <text x="37" y="111">1500m</text>
              <text x="37" y="155">0m</text>
            </g>

            <rect x="42" y="22" width="344" height="32" fill="rgba(168,181,194,0.09)"/>
            <text x="50" y="37" fill="#B5C2CE" font-size="9" text-anchor="start" font-family="Songti SC, serif">高寒缺氧警戒线（3,500m 以上）</text>

            <path d="M 52 146 L 122 126 L 190 112 L 266 32 L 352 50 L 352 152 L 52 152 Z" fill="url(#jjArea)"/>
            <path d="M 52 146 L 122 126 L 190 112 L 266 32 L 352 50" fill="none" stroke="#EBD7AE" stroke-width="1.8"/>
            <path d="M 190 112 L 266 32 L 352 50" fill="none" stroke="#E5534B" stroke-width="2.4"/>

            <circle cx="52" cy="146" r="2.8" fill="#D4B77E"/>
            <text x="52" y="168" fill="#B2A99C" font-size="9.5" text-anchor="middle" font-family="Songti SC, serif">瑞金 210m</text>

            <circle cx="190" cy="112" r="2.8" fill="#D4B77E"/>
            <text x="190" y="168" fill="#B2A99C" font-size="9.5" text-anchor="middle" font-family="Songti SC, serif">泸定 1,330m</text>

            <circle cx="266" cy="32" r="4.2" fill="#F8F3E8" stroke="#D94545" stroke-width="2"/>
            <text x="266" y="19" fill="#FAF6EE" font-size="10.5" text-anchor="middle" font-family="Songti SC, serif">夹金山 4,114m</text>

            <circle cx="352" cy="50" r="3.6" fill="#D4B77E" stroke="#0B0D11" stroke-width="1"/>
            <text x="352" y="168" fill="#EBD7AE" font-size="9.5" text-anchor="middle" font-family="Songti SC, serif">松潘草地 3,550m</text>

            <line id="jj-cursor-line" x1="266" y1="22" x2="266" y2="152" stroke="#EBD7AE" stroke-width="1" stroke-dasharray="2 2"/>
          </svg>
        </div>

        <div class="metric-grid-2x2">
          <div class="metric-cell">
            <span class="mc-label">垭口极端低温</span>
            <strong class="mc-val"><span class="mc-num">-20</span> ℃</strong>
          </div>
          <div class="metric-cell">
            <span class="mc-label">空气含氧量</span>
            <strong class="mc-val"><span class="mc-num">&lt; 60%</span></strong>
          </div>
          <div class="metric-cell accent-gold">
            <span class="mc-label">行军御寒装备</span>
            <strong class="mc-val gold">单衣草鞋</strong>
          </div>
          <div class="metric-cell accent-red">
            <span class="mc-label">红军战士平均年龄</span>
            <strong class="mc-val red"><span class="mc-num">&lt; 20</span> 岁</strong>
          </div>
        </div>
      </div>
    `;

    this.jjCursor = this.root.querySelector('#jj-cursor-line');
  }

  updateJiajinProgress(p) {
    if (this.activeType !== 'jiajin' || !this.jjCursor) return;
    const t = Math.max(0, Math.min(1, (p - 0.38) / 0.24));
    const x = 266 + t * (352 - 266);
    this.jjCursor.setAttribute('x1', x.toFixed(1));
    this.jjCursor.setAttribute('x2', x.toFixed(1));
  }

  /** 第 6 章前半段 · 3D 三军会师沙盘态势卡 */
  showHuiningConvergence() {
    if (this.activeType === 'huining') return;
    this.activeType = 'huining';

    this.root.className = 'visual-theater-root visible';
    this.root.innerHTML = `
      <div class="theater-panel tp-enter">
        <span class="tp-corners" aria-hidden="true"></span>
        <div class="tp-header">
          <div class="tp-eyebrow">
            <span class="tp-code"><i class="tp-seal-dot"></i>档案 · 陆</span>
            <span class="tp-loc">甘肃会宁 / 将台堡 · 1936.10</span>
          </div>
          <div class="tp-headline-row">
            <strong class="tp-big-num">三军会师 · <span class="tp-num-mono">70,000</span><span class="unit-sm">余人</span></strong>
            <span class="tp-ratio-badge gold">伟大胜利</span>
          </div>
        </div>

        <div class="army-legend-list">
          <div class="army-row">
            <span class="army-name"><i class="army-dot" style="background:#DF4646"></i>红一方面军</span>
            <span class="army-route">瑞金 → 陕北吴起 → 西进会宁</span>
          </div>
          <div class="army-row">
            <span class="army-name"><i class="army-dot" style="background:#DF8642"></i>红二方面军</span>
            <span class="army-route">湘鄂川黔 → 甘孜 → 将台堡会师</span>
          </div>
          <div class="army-row">
            <span class="army-name"><i class="army-dot" style="background:#D4B066"></i>红四方面军</span>
            <span class="army-route">川陕 → 过雪山草地 → 会宁会师</span>
          </div>
        </div>

        <div class="metric-grid-2x2">
          <div class="metric-cell accent-gold">
            <span class="mc-label">会宁城会师</span>
            <strong class="mc-val gold"><span class="mc-num">1936.10.09</span></strong>
          </div>
          <div class="metric-cell accent-gold">
            <span class="mc-label">将台堡大会师</span>
            <strong class="mc-val gold"><span class="mc-num">1936.10.22</span></strong>
          </div>
          <div class="metric-cell">
            <span class="mc-label">历时转战</span>
            <strong class="mc-val"><span class="mc-num">744</span> 昼夜</strong>
          </div>
          <div class="metric-cell accent-red">
            <span class="mc-label">总行军里程</span>
            <strong class="mc-val red"><span class="mc-num">25,000</span> 里</strong>
          </div>
        </div>
      </div>
    `;
  }

  /** 第 6 章后半段 · 庄重收官入党积极分子结语卡 */
  showEpilogueSummary() {
    if (this.activeType === 'epilogue') return;
    this.activeType = 'epilogue';

    this.root.className = 'visual-theater-root visible';
    this.root.innerHTML = `
      <div class="theater-panel tp-enter">
        <span class="tp-corners" aria-hidden="true"></span>
        <div class="tp-header">
          <div class="tp-eyebrow">
            <span class="tp-code"><i class="tp-seal-dot"></i>专题结语</span>
            <span class="tp-loc">铁血长征 · 1934 — 1936</span>
          </div>
          <div class="tp-headline-row">
            <strong class="tp-big-num">二万五千里 · 精神永存</strong>
            <span class="tp-ratio-badge gold">历史坐标</span>
          </div>
        </div>

        <div class="metric-grid-2x2">
          <div class="metric-cell">
            <span class="mc-label">全程历时</span>
            <strong class="mc-val"><span class="mc-num">744</span> 昼夜</strong>
          </div>
          <div class="metric-cell accent-red">
            <span class="mc-label">远征总里程</span>
            <strong class="mc-val red"><span class="mc-num">25,000</span> 里</strong>
          </div>
          <div class="metric-cell accent-gold">
            <span class="mc-label">纵横疆域</span>
            <strong class="mc-val gold"><span class="mc-num">11</span> 个省区</strong>
          </div>
          <div class="metric-cell">
            <span class="mc-label">胜利会师</span>
            <strong class="mc-val">三大主力</strong>
          </div>
        </div>

        <div class="epilogue-motto">
          <div class="epilogue-motto-main">每一代人有每一代人的长征路</div>
          <div class="epilogue-motto-sub">接过历史火炬 · 走好属于新时代青年的长征</div>
        </div>

        <div class="tp-note-box">
          三军大会师将革命火种牢牢扎根西北高原。看完六幕战史纪实，欢迎点击下方或扫描大屏二维码参与随机 5 题随堂测验。
        </div>

        <button type="button" id="epilogue-quiz-btn" class="epilogue-quiz-btn">
          进入随堂测验（随机抽 5 题）
        </button>
      </div>
    `;

    const qBtn = this.root.querySelector('#epilogue-quiz-btn');
    if (qBtn) {
      qBtn.addEventListener('click', () => this.onOpenQuiz?.());
    }
  }
}
