import * as THREE from 'three';

/**
 * 纯净电影宽银幕播放舞台（零粒子、零过曝泛光）
 * - 支持两种高画质输入：
 *   1. H.264 2.39:1 深度视差运动视频 (THREE.VideoTexture)
 *   2. 高清历史油画静帧 + 极缓慢电影焦段推镜 (Ken Burns Dolly，适合泸定桥/夹金山/会宁等高清油画剧场)
 */
export class VideoCinemaScreen {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'VideoCinemaScreenGroup';
    this.group.visible = false;

    this.videoEl = document.createElement('video');
    this.videoEl.crossOrigin = 'anonymous';
    this.videoEl.loop = true;
    this.videoEl.muted = true;
    this.videoEl.playsInline = true;
    this.videoEl.preload = 'auto';

    this.videoTex = new THREE.VideoTexture(this.videoEl);
    this.videoTex.minFilter = THREE.LinearFilter;
    this.videoTex.magFilter = THREE.LinearFilter;
    this.videoTex.colorSpace = THREE.SRGBColorSpace;

    this.texLoader = new THREE.TextureLoader();
    this.imgCache = new Map();

    this.uniforms = {
      uMapA: { value: this.videoTex },
      uMapB: { value: this.videoTex },
      uMix: { value: 0.0 },
      uOpacity: { value: 0.0 },
      uZoom: { value: 1.03 },
      uPan: { value: new THREE.Vector2(0, 0) },
    };

    this.sourceMode = 'video'; // 'video' | 'image'
    this.dollyProgress = 0;

    this._buildScreen();
  }

  _loadImageTex(url) {
    if (this.imgCache.has(url)) return this.imgCache.get(url);
    const t = this.texLoader.load(url);
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    this.imgCache.set(url, t);
    return t;
  }

  _buildScreen() {
    // 2.39:1 纯平微宽银幕，完全充满视口、画面绝对锐利
    const geo = new THREE.PlaneGeometry(26.6, 11.12, 1, 1);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMapA;
        uniform sampler2D uMapB;
        uniform float uMix;
        uniform float uOpacity;
        uniform float uZoom;
        uniform vec2 uPan;
        varying vec2 vUv;

        void main() {
          vec2 uv = (vUv - 0.5) / uZoom + 0.5 + uPan;
          uv = clamp(uv, 0.001, 0.999);
          vec3 col = texture2D(uMapA, uv).rgb;
          if (uMix > 0.001) {
            vec3 colB = texture2D(uMapB, uv).rgb;
            col = mix(col, colB, uMix);
          }

          // 克制纪录片胶片暗角（保证四周文字与 SVG 蓝图高对比度）
          vec2 d = (vUv - 0.5) * vec2(1.08, 1.0);
          float vig = smoothstep(0.95, 0.34, length(d));
          col *= (0.64 + 0.38 * vig);

          gl_FragColor = vec4(col, uOpacity);
        }
      `,
    });

    this.screenMesh = new THREE.Mesh(geo, mat);
    this.group.add(this.screenMesh);
  }

  loadVideo(videoUrl) {
    this.sourceMode = 'video';
    this.group.visible = true;
    this.uniforms.uMapA.value = this.videoTex;
    this.uniforms.uMapB.value = this.videoTex;
    this.uniforms.uMix.value = 0;
    this.uniforms.uZoom.value = 1.02;
    this.uniforms.uPan.value.set(0, 0);

    if (this.videoEl.src !== videoUrl) {
      this.videoEl.src = videoUrl;
      this.videoEl.currentTime = 0;
    }
    this.videoEl.play().catch(() => {});
  }

  /** 高清历史油画静帧电影焦段推镜模式（可选第二幅画作叠化，如夹金山 -> 松潘草地） */
  loadPainting(imgUrlA, imgUrlB = null) {
    this.sourceMode = 'image';
    this.group.visible = true;
    this.videoEl.pause();

    const tA = this._loadImageTex(imgUrlA);
    this.uniforms.uMapA.value = tA;
    this.uniforms.uMapB.value = imgUrlB ? this._loadImageTex(imgUrlB) : tA;
    this.uniforms.uMix.value = 0;
    this.dollyProgress = 0;
  }

  setCrossfade(mixVal) {
    this.uniforms.uMix.value = Math.max(0, Math.min(1, mixVal));
  }

  setPaused(paused) {
    if (!this.group.visible || this.sourceMode !== 'video') return;
    if (paused) this.videoEl.pause();
    else this.videoEl.play().catch(() => {});
  }

  hide() {
    this.group.visible = false;
    this.uniforms.uOpacity.value = 0;
    this.videoEl.pause();
  }

  update(dt, progress = 0) {
    if (!this.group.visible) return;
    if (this.sourceMode === 'image') {
      // 极缓慢电影长焦推镜（优雅沉稳，无眩晕感）
      this.uniforms.uZoom.value = 1.04 + progress * 0.09;
      this.uniforms.uPan.value.set(0, -0.02 + progress * 0.02);
    }
  }
}
