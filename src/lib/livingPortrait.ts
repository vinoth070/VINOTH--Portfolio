import vinothClosedUrl from '../assets/images/vinoth_closed_1795969640493.jpg';
import vinothGrinUrl from '../assets/images/vinoth_grin_1795969640687.jpg';
import vinothShockUrl from '../assets/images/vinoth_shock_1795969641578.jpg';
import vinothAngryUrl from '../assets/images/vinoth_angry_1795969642446.jpg';
import vinothTongueUrl from '../assets/images/vinoth_tongue_1795969642244.jpg';
import vinothKissUrl from '../assets/images/vinoth_kiss_1795969643774.jpg';
import vinothSmileUrl from '../assets/images/vinoth_smile_1795971564676.jpg';
import { VINOTH_REFERENCE_PHOTO_URL } from '../data/defaultPortfolio';

export const VINOTH_FALLBACK_URL = VINOTH_REFERENCE_PHOTO_URL;

declare global {
  interface Window {
    __faceEngine?: boolean;
  }
}

export function initLivingPortrait(
  customAssets?: Record<string, string> | null,
  customRestUrl?: string | null
): () => void {
  // ===== LIVING PORTRAIT =====
  // A photo-like head on a soft sheet. Every expression, gaze and blink is a separately generated
  // picture of the same face; the code only decides which one to show and makes the skin move.
  const SHEETW = window.innerWidth < 760 ? 640 : 1024;
  const hasCustomSinglePhoto = Boolean(
    customRestUrl &&
      customRestUrl.trim().length > 0 &&
      customRestUrl !== VINOTH_REFERENCE_PHOTO_URL
  );

  const BASE_ASSETS = {
    rest: hasCustomSinglePhoto ? customRestUrl! : VINOTH_REFERENCE_PHOTO_URL,
    closed: vinothClosedUrl,
    grin: vinothGrinUrl,
    shock: vinothShockUrl,
    angry: vinothAngryUrl,
    tongue: vinothTongueUrl,
    kiss: vinothKissUrl,
    smile: vinothSmileUrl,
  } as const;

  type BaseKey = keyof typeof BASE_ASSETS;

  const IDS: Record<string, string> = {
    left: 'vinoth_left',
    closed: 'vinoth_closed',
    shock: 'vinoth_shock',
    tongue: 'vinoth_tongue',
    right: 'vinoth_right',
    downleft: 'vinoth_downleft',
    upright: 'vinoth_upright',
    up: 'vinoth_up',
    downright: 'vinoth_downright',
    down: 'vinoth_down',
    half: 'vinoth_half',
    cross: 'vinoth_cross',
    angry: 'vinoth_angry',
    scrunch: 'vinoth_scrunch',
    winkr: 'vinoth_winkr',
    winkl: 'vinoth_winkl',
    raised: 'vinoth_raised',
    puff: 'vinoth_puff',
    laugh: 'vinoth_laugh',
    yawn: 'vinoth_yawn',
    grin: 'vinoth_grin',
    kiss: 'vinoth_kiss',
    cry: 'vinoth_cry',
    smug: 'vinoth_smug',
    scared: 'vinoth_scared',
    fish: 'vinoth_fish',
    blue: 'vinoth_blue',
    dizzy: 'vinoth_dizzy',
    blonde: 'vinoth_blonde',
    pink: 'vinoth_pink',
    wind: 'vinoth_wind',
    sse: 'vinoth_sse',
    nnw: 'vinoth_nnw',
    ese: 'vinoth_ese',
    ene: 'vinoth_ene',
    wnw: 'vinoth_wnw',
    ssw: 'vinoth_ssw',
    wsw: 'vinoth_wsw',
    ouch: 'vinoth_ouch',
    deadpan: 'vinoth_deadpan',
    yawn1: 'vinoth_yawn1',
    yawn2: 'vinoth_yawn2',
    whistle1: 'vinoth_whistle1',
    nne: 'vinoth_nne',
    yawn4: 'vinoth_yawn4',
    sneeze1: 'vinoth_sneeze1',
    gum1: 'vinoth_gum1',
    gum2: 'vinoth_gum2',
    whistle2: 'vinoth_whistle2',
    sneeze2: 'vinoth_sneeze2',
    gum3: 'vinoth_gum3',
    gumpop: 'vinoth_gumpop',
    hearts: 'vinoth_hearts',
    stars: 'vinoth_stars',
    snore: 'vinoth_snore',
    shy: 'vinoth_shy',
    sick: 'vinoth_sick',
    rest: 'vinoth_rest',
  };

  // sixteen gaze directions plus half and closed lids: each is a whole picture of him, swapped like any other face
  const RING = [
    'e',
    'ene',
    'ne',
    'nne',
    'n',
    'nnw',
    'nw',
    'wnw',
    'w',
    'wsw',
    'sw',
    'ssw',
    's',
    'sse',
    'se',
    'ese',
  ];
  const EYEFILE: Record<string, string> = {
    e: 'right',
    ene: 'ene',
    ne: 'upright',
    nne: 'nne',
    n: 'up',
    nnw: 'nnw',
    nw: 'wnw',
    wnw: 'wnw',
    w: 'left',
    wsw: 'wsw',
    sw: 'downleft',
    ssw: 'ssw',
    s: 'down',
    sse: 'sse',
    se: 'downright',
    ese: 'ese',
    half: 'half',
    closed: 'closed',
  };
  const HAIRS = ['pink', 'blue', 'blonde'];

  const OVER = 1.7,
    N = 72,
    M = N + 1,
    SPAN = OVER / N,
    ORIGIN = 0.5 - OVER / 2;
  const WOBBLE = 2.3 * 2 * Math.PI,
    REACH = 0.085 / SPAN,
    C = REACH * WOBBLE,
    GAMMA = 2 * 0.14 * WOBBLE,
    NU = 0.2 * C;

  const wrap = document.getElementById('magnetWrap') as HTMLElement | null;
  const canvas = document.getElementById('faceGl') as HTMLCanvasElement | null;
  const fly = document.getElementById('faceFly') as HTMLElement | null;
  const hand = document.getElementById('faceHand') as HTMLElement | null;
  const fallbackImg = document.getElementById('faceFallback') as HTMLImageElement | null;

  if (!wrap || !canvas || !fly || !hand) return () => {};
  const maybeGl = canvas.getContext('webgl', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: true,
  });
  if (!maybeGl) {
    if (fallbackImg) fallbackImg.style.visibility = 'visible';
    return () => {};
  }
  const gl: WebGLRenderingContext = maybeGl;

  window.__faceEngine = true;
  let destroyed = false;
  let rafId = 0;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const VS = `attribute vec2 a, d; attribute float s; varying vec2 vUv; varying float vS;
      uniform vec2 lean; uniform float overS;
      void main(){ vUv = a; vS = s; vec2 p = a + d + lean; gl_Position = vec4(vec2(p.x-.5, .5-p.y)*2./overS, 0., 1.); }`;
  const FS = `precision highp float; varying vec2 vUv; varying float vS;
      uniform sampler2D faceA, faceB;
      uniform float fade;
      void main(){
        if(vUv.x<0.||vUv.y<0.||vUv.x>1.||vUv.y>1.){ gl_FragColor = vec4(0.); return; }
        vec4 c = mix(texture2D(faceA,vUv), texture2D(faceB,vUv), fade);
        if(c.a<.004){ gl_FragColor = vec4(0.); return; }
        gl_FragColor = vec4(c.rgb*vS, c.a);
      }`;
  const sh = (t: number, s: string) => {
    const o = gl.createShader(t)!;
    gl.shaderSource(o, s);
    gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(o));
    }
    return o;
  };
  const pr = gl.createProgram()!;
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(pr);
  gl.useProgram(pr);

  const U: Record<string, WebGLUniformLocation | null> = {
    over_: gl.getUniformLocation(pr, 'overS'),
  };
  for (const n of ['lean', 'faceA', 'faceB', 'fade']) {
    U[n] = gl.getUniformLocation(pr, n);
  }
  gl.uniform1f(U.over_, OVER);
  gl.uniform1i(U.faceA, 0);
  gl.uniform1i(U.faceB, 1);

  // ---- the sheet: a damped wave equation on the displacement of each node ----
  const count = M * M,
    ux = new Float32Array(count),
    uy = new Float32Array(count),
    vx = new Float32Array(count),
    vy = new Float32Array(count);
  const rest = new Float32Array(count * 2),
    dyn = new Float32Array(count * 3);
  const sx = new Float32Array(count),
    sy = new Float32Array(count);
  for (let j = 0, k = 0; j < M; j++) {
    for (let i = 0; i < M; i++) {
      rest[k++] = ORIGIN + i * SPAN;
      rest[k++] = ORIGIN + j * SPAN;
    }
  }
  const idx = new Uint16Array(N * N * 6);
  for (let j = 0, k = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * M + i,
        b = a + 1,
        c = a + M,
        d = c + 1;
      idx[k++] = a;
      idx[k++] = c;
      idx[k++] = b;
      idx[k++] = b;
      idx[k++] = c;
      idx[k++] = d;
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, rest, gl.STATIC_DRAW);
  const aa = gl.getAttribLocation(pr, 'a');
  gl.enableVertexAttribArray(aa);
  gl.vertexAttribPointer(aa, 2, gl.FLOAT, false, 0, 0);
  const dynBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf);
  gl.bufferData(gl.ARRAY_BUFFER, dyn, gl.DYNAMIC_DRAW);
  const ad = gl.getAttribLocation(pr, 'd'),
    as = gl.getAttribLocation(pr, 's');
  gl.enableVertexAttribArray(ad);
  gl.vertexAttribPointer(ad, 2, gl.FLOAT, false, 12, 0);
  gl.enableVertexAttribArray(as);
  gl.vertexAttribPointer(as, 1, gl.FLOAT, false, 12, 8);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  let brush: {
    u: number;
    v: number;
    list: [number, number, number, number][];
    px: number;
    py: number;
  } | null = null;

  function takeHold(u: number, v: number, radius = 0.22) {
    const list: [number, number, number, number][] = [];
    for (let k = 0; k < count; k++) {
      const dx = rest[k * 2] + ux[k] - u,
        dy = rest[k * 2 + 1] + uy[k] - v,
        w = Math.exp(-(dx * dx + dy * dy) / (radius * radius));
      if (w > 0.02) list.push([k, w, ux[k], uy[k]]);
    }
    brush = { u, v, list, px: 0, py: 0 };
  }

  const GAP = SPAN * 0.34,
    lineA = new Float32Array(M),
    lineB = new Float32Array(M),
    lineP = new Float32Array(M);
  function order(start: number, stride: number, field: Float32Array, base: Float32Array) {
    for (let i = 0; i < M; i++) {
      const k = start + i * stride;
      lineP[i] = base[k] + field[k];
    }
    lineA[0] = lineP[0];
    for (let i = 1; i < M; i++) lineA[i] = Math.max(lineP[i], lineA[i - 1] + GAP);
    lineB[N] = lineP[N];
    for (let i = N - 1; i >= 0; i--) lineB[i] = Math.min(lineP[i], lineB[i + 1] - GAP);
    for (let i = 0; i < M; i++) {
      const k = start + i * stride;
      field[k] = (lineA[i] + lineB[i]) / 2 - base[k];
    }
  }
  const restX = new Float32Array(count),
    restY = new Float32Array(count);
  for (let k = 0; k < count; k++) {
    restX[k] = rest[k * 2];
    restY[k] = rest[k * 2 + 1];
  }
  function untangle() {
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 0; j < M; j++) order(j * M, 1, sx, restX);
      for (let i = 0; i < M; i++) order(i, M, sy, restY);
    }
  }

  const H = 1 / 240;
  let simLeft = 0;
  function step(dt: number) {
    const c2 = C * C,
      wo2 = WOBBLE * WOBBLE;
    for (let j = 1; j < N; j++) {
      for (let i = 1; i < N; i++) {
        const k = j * M + i,
          l = k - 1,
          r = k + 1,
          t = k - M,
          b = k + M;
        const lx = ux[l] + ux[r] + ux[t] + ux[b] - 4 * ux[k],
          ly = uy[l] + uy[r] + uy[t] + uy[b] - 4 * uy[k];
        const lvx = vx[l] + vx[r] + vx[t] + vx[b] - 4 * vx[k],
          lvy = vy[l] + vy[r] + vy[t] + vy[b] - 4 * vy[k];
        vx[k] += (c2 * lx - wo2 * ux[k] - GAMMA * vx[k] + NU * lvx) * dt;
        vy[k] += (c2 * ly - wo2 * uy[k] - GAMMA * vy[k] + NU * lvy) * dt;
      }
    }
    if (brush) {
      for (const [k, w, u0, v0] of brush.list) {
        const K = 3000 * w,
          D = 90 * w;
        vx[k] += ((u0 + brush.px * w - ux[k]) * K - vx[k] * D) * dt;
        vy[k] += ((v0 + brush.py * w - uy[k]) * K - vy[k] * D) * dt;
      }
    }
    for (let k = 0; k < count; k++) {
      ux[k] += vx[k] * dt;
      uy[k] += vy[k] * dt;
    }
  }

  function poke(u: number, v: number, dx: number, dy: number, radius = 0.09) {
    for (let k = 0; k < count; k++) {
      const ax = rest[k * 2] - u,
        ay = rest[k * 2 + 1] - v,
        w = Math.exp(-(ax * ax + ay * ay) / (radius * radius));
      vx[k] += dx * w;
      vy[k] += dy * w;
    }
  }

  // ---- studio cutout & whole-picture Vinoth state generator ----
  const baseCache: Partial<Record<BaseKey, Promise<HTMLCanvasElement | null>>> = {};

  function removeWhiteStudioBackground(srcImg: HTMLImageElement): HTMLCanvasElement {
    const W = SHEETW;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = W;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;

    // Map full source portrait height (0..100%) into square SHEETW UV space so shoulders are never cropped
    const imgAspect = srcImg.naturalWidth / Math.max(1, srcImg.naturalHeight);
    const dh = W;
    const dw = dh * imgAspect;
    const dx = (W - dw) / 2;
    const dy = 0;

    ctx.clearRect(0, 0, W, W);
    ctx.drawImage(srcImg, dx, dy, dw, dh);

    const imgData = ctx.getImageData(0, 0, W, W);
    const d = imgData.data;

    // Check interior corners of the drawn portrait rectangle (NOT outer square padding!)
    // so 3:4 opaque white-studio portraits always run flood-fill cutout.
    const inLeft = Math.max(0, Math.min(W - 1, Math.round(dx) + 6));
    const inRight = Math.max(0, Math.min(W - 1, Math.round(dx + dw) - 7));
    const inTop = Math.max(0, Math.min(W - 1, Math.round(dy) + 6));
    const interiorAlreadyTransparent =
      d[(inTop * W + inLeft) * 4 + 3] < 235 &&
      d[(inTop * W + inRight) * 4 + 3] < 235;

    const total = W * W;
    const bg = new Uint8Array(total);
    if (!interiorAlreadyTransparent) {
      const queue = new Int32Array(total);
      let head = 0,
        tail = 0;

      const isBackdrop = (p: number) => {
        const o = p * 4;
        if (d[o + 3] < 20) return true;
        const r = d[o],
          g = d[o + 1],
          b = d[o + 2];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const lum = (r + g + b) / 3;
        return min > 204 && lum > 212 && max - min < 26;
      };

      const enqueue = (x: number, y: number) => {
        if (x < 0 || y < 0 || x >= W || y >= W) return;
        const p = y * W + x;
        if (bg[p]) return;
        if (isBackdrop(p)) {
          bg[p] = 1;
          queue[tail++] = p;
        }
      };

      // Seed from outer canvas borders AND drawn image border so transparent margins connect cleanly
      for (let x = 0; x < W; x++) {
        enqueue(x, 0);
        enqueue(x, W - 1);
        enqueue(x, inTop);
      }
      for (let y = 0; y < W; y++) {
        enqueue(0, y);
        enqueue(W - 1, y);
        enqueue(inLeft, y);
        enqueue(inRight, y);
      }

      while (head < tail) {
        const p = queue[head++];
        const x = p % W;
        const y = (p / W) | 0;
        if (x > 0) enqueue(x - 1, y);
        if (x + 1 < W) enqueue(x + 1, y);
        if (y > 0) enqueue(x, y - 1);
        if (y + 1 < W) enqueue(x, y + 1);
      }
    }

    // Build 2-ring foreground boundary map for clean edge matting & white spill removal
    const bgDist = new Uint8Array(total);
    bgDist.fill(255);
    if (!interiorAlreadyTransparent) {
      for (let p = 0; p < total; p++) {
        if (bg[p]) bgDist[p] = 0;
      }
      for (let ring = 1; ring <= 2; ring++) {
        for (let y = 0; y < W; y++) {
          const row = y * W;
          for (let x = 0; x < W; x++) {
            const p = row + x;
            if (bgDist[p] !== 255) continue;
            if (
              (x > 0 && bgDist[p - 1] === ring - 1) ||
              (x + 1 < W && bgDist[p + 1] === ring - 1) ||
              (y > 0 && bgDist[p - W] === ring - 1) ||
              (y + 1 < W && bgDist[p + W] === ring - 1)
            ) {
              bgDist[p] = ring;
            }
          }
        }
      }
    }

    const edgeFeatherPx = Math.max(3, W * 0.005);
    for (let y = 0; y < W; y++) {
      const ny = y / W;
      // Keep full shoulders solid; soften only the very bottom 7% hem for a clean edge over #FFFFFF
      let bustAlpha = 1;
      if (ny > 0.93) {
        const t = Math.min(1, (ny - 0.93) / 0.07);
        bustAlpha = 1 - t * t * (3 - 2 * t);
      }
      for (let x = 0; x < W; x++) {
        const p = y * W + x;
        const o = p * 4;
        if (d[o + 3] === 0 || bg[p]) {
          d[o] = 0;
          d[o + 1] = 0;
          d[o + 2] = 0;
          d[o + 3] = 0;
          continue;
        }
        let frameEdgeAlpha = 1;
        if (ny > 0.72) {
          const distFromEdge = Math.min(x - dx, dx + dw - 1 - x);
          if (distFromEdge >= 0 && distFromEdge < edgeFeatherPx) {
            const t = distFromEdge / edgeFeatherPx;
            frameEdgeAlpha = t * t * (3 - 2 * t);
          }
        }

        let edgeAlpha = d[o + 3] / 255;
        const dist = bgDist[p];
        if (!interiorAlreadyTransparent && (dist === 1 || dist === 2)) {
          const r = d[o],
            g = d[o + 1],
            b = d[o + 2];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const lum = (r + g + b) / 3;
          const sat = max - min;
          if (lum > 140 && sat < 42) {
            const rawFrac = Math.max(0, Math.min(0.92, (min - 135) / 88));
            const bgFrac = dist === 1 ? rawFrac : rawFrac * 0.52;
            edgeAlpha = Math.max(0.06, 1 - bgFrac);
            const inv = 1 / Math.max(0.18, 1 - bgFrac);
            d[o] = Math.max(0, Math.min(255, Math.round((r - 246 * bgFrac) * inv)));
            d[o + 1] = Math.max(0, Math.min(255, Math.round((g - 246 * bgFrac) * inv)));
            d[o + 2] = Math.max(0, Math.min(255, Math.round((b - 246 * bgFrac) * inv)));
          } else if (dist === 1) {
            edgeAlpha = 0.86;
          }
        }
        d[o + 3] = Math.round(255 * bustAlpha * frameEdgeAlpha * edgeAlpha);
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return c;
  }

  function loadImageUrl(src: string): Promise<HTMLCanvasElement | null> {
    return new Promise(resolve => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(removeWhiteStudioBackground(img));
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function loadBase(key: BaseKey): Promise<HTMLCanvasElement | null> {
    if (!baseCache[key]) {
      baseCache[key] = loadImageUrl(BASE_ASSETS[key]);
    }
    return baseCache[key]!;
  }

  function cloneCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    out.getContext('2d')!.drawImage(src, 0, 0);
    return out;
  }

  const GAZE_OFFSET: Record<string, [number, number]> = {
    left: [-1, 0],
    right: [1, 0],
    up: [0, -1],
    down: [0, 1],
    upright: [0.7, -0.7],
    downleft: [-0.7, 0.7],
    downright: [0.7, 0.7],
    ene: [0.92, -0.38],
    nne: [0.38, -0.92],
    nnw: [-0.38, -0.92],
    wnw: [-0.92, -0.38],
    wsw: [-0.92, 0.38],
    ssw: [-0.38, 0.92],
    sse: [0.38, 0.92],
    ese: [0.92, 0.38],
  };

  // Exact measured palpebral aperture corners, apices, Bezier shoulders, and real photographic iris centers on full 1.0-scale 3:4 Vinoth photo in SHEETW UV space
  const EYE_SPECS = [
    {
      cx: 0.4287,
      cy: 0.4033,
      x0: 0.4022,
      y0: 0.4015,
      x1: 0.4502,
      y1: 0.4043,
      topY: 0.3945,
      botY: 0.4118,
      topL: 0.14,
      topR: 0.22,
      botL: 0.13,
      botR: 0.18,
      irisCx: 0.4282,
      irisCy: 0.4033,
      irisWidthRatio: 0.272,
      scleraLeftRatio: 0.15,
      scleraRightRatio: 0.85,
      innerSide: 'right' as const,
    },
    {
      cx: 0.5815,
      cy: 0.4043,
      x0: 0.5568,
      y0: 0.4055,
      x1: 0.6025,
      y1: 0.4033,
      topY: 0.3965,
      botY: 0.4156,
      topL: 0.14,
      topR: 0.22,
      botL: 0.12,
      botR: 0.18,
      irisCx: 0.5762,
      irisCy: 0.4048,
      irisWidthRatio: 0.272,
      scleraLeftRatio: 0.08,
      scleraRightRatio: 0.82,
      innerSide: 'left' as const,
    },
  ] as const;

  const restPixelCache = new WeakMap<HTMLCanvasElement, Uint8ClampedArray>();
  const irisPatchCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement[]>();

  function getRestPixels(src: HTMLCanvasElement): Uint8ClampedArray {
    let data = restPixelCache.get(src);
    if (!data) {
      data = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, src.width, src.height).data;
      restPixelCache.set(src, data);
    }
    return data;
  }

  function sampleScleraRgb(
    data: Uint8ClampedArray,
    W: number,
    sx: number,
    sy: number,
    fallback: [number, number, number]
  ): [number, number, number] {
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let count = 0;
    const cx = Math.round(sx);
    const cy = Math.round(sy);
    for (let dy = -1; dy <= 1; dy++) {
      const y = cy + dy;
      if (y < 0 || y >= W) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx;
        if (x < 0 || x >= W) continue;
        const o = (y * W + x) * 4;
        if (data[o + 3] < 200) continue;
        const r = data[o];
        const g = data[o + 1];
        const b = data[o + 2];
        const lum = r * 0.299 + g * 0.587 + b * 0.114;
        if (lum >= 150) {
          rSum += r;
          gSum += g;
          bSum += b;
          count++;
        }
      }
    }
    if (count === 0) return fallback;
    return [
      Math.round(rSum / count),
      Math.round(gSum / count),
      Math.round(bSum / count),
    ];
  }

  function extractRealIrisPatches(
    restSrc: HTMLCanvasElement,
    data: Uint8ClampedArray
  ): HTMLCanvasElement[] {
    const cached = irisPatchCache.get(restSrc);
    if (cached) return cached;

    const W = restSrc.width;
    const patches = EYE_SPECS.map(spec => {
      const x0 = spec.x0 * W;
      const x1 = spec.x1 * W;
      const eyeW = x1 - x0;
      const topY = spec.topY * W;
      const botY = spec.botY * W;
      const eyeH = botY - topY;
      const irisR = eyeW * spec.irisWidthRatio;
      const patchSize = Math.ceil(irisR * 2 + 4);
      const half = patchSize / 2;

      const patch = document.createElement('canvas');
      patch.width = patchSize;
      patch.height = patchSize;
      const pCtx = patch.getContext('2d')!;
      const pImg = pCtx.createImageData(patchSize, patchSize);
      const out = pImg.data;

      const srcCx = spec.irisCx * W;
      const srcCy = spec.irisCy * W;
      // Keep sampling inside pure visible iris/pupil/catchlight band so eyelid skin/lashes never enter the moving iris disc
      const safeTopY = topY + Math.max(2.0, eyeH * 0.12);
      const safeBotY = botY - Math.max(1.5, eyeH * 0.08);
      const featherStart = irisR * 0.76;

      for (let py = 0; py < patchSize; py++) {
        for (let px = 0; px < patchSize; px++) {
          const dx = px + 0.5 - half;
          const dy = py + 0.5 - half;
          const dist = Math.hypot(dx, dy);
          if (dist >= irisR) continue;

          const sx = Math.max(0, Math.min(W - 1, Math.round(srcCx + dx)));
          const syRaw = srcCy + dy;
          let sy = syRaw;
          let shade = 1;
          if (syRaw < safeTopY) {
            sy = Math.min(safeBotY, safeTopY + (safeTopY - syRaw) * 0.35);
            shade = 0.85;
          } else if (syRaw > safeBotY) {
            sy = Math.max(safeTopY, safeBotY - (syRaw - safeBotY) * 0.35);
            shade = 0.92;
          }
          const syClamped = Math.max(0, Math.min(W - 1, Math.round(sy)));
          const so = (syClamped * W + sx) * 4;

          let alpha = data[so + 3] / 255;
          if (dist > featherStart) {
            const t = (dist - featherStart) / (irisR - featherStart);
            alpha *= 1 - t * t * (3 - 2 * t);
          }

          const doIdx = (py * patchSize + px) * 4;
          out[doIdx] = Math.round(data[so] * shade);
          out[doIdx + 1] = Math.round(data[so + 1] * shade);
          out[doIdx + 2] = Math.round(data[so + 2] * shade);
          out[doIdx + 3] = Math.max(0, Math.min(255, Math.round(alpha * 255)));
        }
      }

      pCtx.putImageData(pImg, 0, 0);
      return patch;
    });

    irisPatchCache.set(restSrc, patches);
    return patches;
  }

  function applyGazeShift(
    canvasOut: HTMLCanvasElement,
    restSrc: HTMLCanvasElement,
    lx: number,
    ly: number,
    rx: number,
    ry: number
  ) {
    const W = canvasOut.width;
    const ctx = canvasOut.getContext('2d')!;
    const restData = getRestPixels(restSrc);
    const irisPatches = extractRealIrisPatches(restSrc, restData);
    const shifts: [number, number][] = [
      [Math.max(-1, Math.min(1, lx)), Math.max(-1, Math.min(1, ly))],
      [Math.max(-1, Math.min(1, rx)), Math.max(-1, Math.min(1, ry))],
    ];

    EYE_SPECS.forEach((spec, idx) => {
      const [gx, gy] = shifts[idx];
      const x0 = spec.x0 * W;
      const y0 = spec.y0 * W;
      const x1 = spec.x1 * W;
      const y1 = spec.y1 * W;
      const eyeW = x1 - x0;
      const midY = (y0 + y1) / 2;
      const topY = spec.topY * W;
      const botY = spec.botY * W;
      const eyeH = botY - topY;
      // Cubic Bezier at t=0.5 reaches 0.75 * ctrlOffset; 1.3334x hits exact measured top & bottom lid apices
      const topCtrlY = midY + (topY - midY) * 1.3334;
      const botCtrlY = midY + (botY - midY) * 1.3334;

      const irisR = eyeW * spec.irisWidthRatio;
      const maxShiftX = Math.max(0, eyeW * 0.5 - irisR * 0.68) * 0.58;
      const maxShiftY = eyeH * 0.21;
      const ox = gx * maxShiftX;
      const oy = gy * maxShiftY;
      const ix = spec.irisCx * W + ox;
      const iy = spec.irisCy * W + oy;

      const pad = 8;
      const boxX = Math.floor(x0 - pad);
      const boxY = Math.floor(topY - pad);
      const boxW = Math.ceil(eyeW + pad * 2);
      const boxH = Math.ceil(eyeH + pad * 2);

      const eyeCanvas = document.createElement('canvas');
      eyeCanvas.width = boxW;
      eyeCanvas.height = boxH;
      const eCtx = eyeCanvas.getContext('2d')!;
      eCtx.translate(-boxX, -boxY);

      // Sample real outer & inner sclera pixels directly from Vinoth's rest portrait
      const leftSclera = sampleScleraRgb(
        restData,
        W,
        x0 + eyeW * spec.scleraLeftRatio,
        midY,
        spec.innerSide === 'left' ? [220, 189, 183] : [230, 201, 198]
      );
      const rightSclera = sampleScleraRgb(
        restData,
        W,
        x0 + eyeW * spec.scleraRightRatio,
        midY,
        spec.innerSide === 'right' ? [221, 194, 189] : [227, 200, 193]
      );

      // Real sclera base across full aperture (eliminates original centered iris & unmasked left sclera cleanly)
      const scleraGrad = eCtx.createLinearGradient(x0, midY, x1, midY);
      scleraGrad.addColorStop(0, `rgb(${leftSclera[0]}, ${leftSclera[1]}, ${leftSclera[2]})`);
      scleraGrad.addColorStop(
        0.5,
        `rgb(${Math.round((leftSclera[0] + rightSclera[0]) * 0.52)}, ${Math.round((leftSclera[1] + rightSclera[1]) * 0.52)}, ${Math.round((leftSclera[2] + rightSclera[2]) * 0.52)})`
      );
      scleraGrad.addColorStop(1, `rgb(${rightSclera[0]}, ${rightSclera[1]}, ${rightSclera[2]})`);
      eCtx.fillStyle = scleraGrad;
      eCtx.fillRect(boxX, boxY, boxW, boxH);

      // Subtle corneal curvature highlight tracking gaze synchronously
      const highlightGrad = eCtx.createRadialGradient(
        spec.cx * W + ox * 0.35,
        spec.cy * W + oy * 0.35,
        irisR * 0.5,
        spec.cx * W + ox * 0.2,
        spec.cy * W + oy * 0.2,
        eyeW * 0.52
      );
      highlightGrad.addColorStop(0, 'rgba(255, 250, 248, 0.14)');
      highlightGrad.addColorStop(1, 'rgba(130, 102, 96, 0.16)');
      eCtx.fillStyle = highlightGrad;
      eCtx.fillRect(boxX, boxY, boxW, boxH);

      // Composite Vinoth's real photographic iris, pupil, corneal reflection & studio catchlight
      const patch = irisPatches[idx];
      eCtx.drawImage(patch, ix - patch.width / 2, iy - patch.height / 2);

      // Subtle upper/lower lid ambient shadow so eyeball sits naturally inside lids
      const upperLidShadow = eCtx.createLinearGradient(spec.cx * W, topY, spec.cx * W, topY + eyeH * 0.42);
      upperLidShadow.addColorStop(0, 'rgba(24, 14, 12, 0.42)');
      upperLidShadow.addColorStop(1, 'rgba(24, 14, 12, 0)');
      eCtx.fillStyle = upperLidShadow;
      eCtx.fillRect(boxX, topY - 2, boxW, eyeH * 0.45 + 2);

      const lowerLidShadow = eCtx.createLinearGradient(spec.cx * W, botY, spec.cx * W, botY - eyeH * 0.24);
      lowerLidShadow.addColorStop(0, 'rgba(36, 20, 18, 0.2)');
      lowerLidShadow.addColorStop(1, 'rgba(36, 20, 18, 0)');
      eCtx.fillStyle = lowerLidShadow;
      eCtx.fillRect(boxX, botY - eyeH * 0.26, boxW, eyeH * 0.28 + 2);

      // Full-coverage palpebral aperture alpha mask with outward 0.55px anti-aliased edge
      // (fills 100% of measured sclera boundary so no unmasked white sclera remains in front of leftward gaze)
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = boxW;
      maskCanvas.height = boxH;
      const mCtx = maskCanvas.getContext('2d')!;
      mCtx.translate(-boxX, -boxY);
      mCtx.beginPath();
      mCtx.moveTo(x0, y0);
      mCtx.bezierCurveTo(x0 + eyeW * spec.topL, topCtrlY, x1 - eyeW * spec.topR, topCtrlY, x1, y1);
      mCtx.bezierCurveTo(x1 - eyeW * spec.botR, botCtrlY, x0 + eyeW * spec.botL, botCtrlY, x0, y0);
      mCtx.closePath();
      mCtx.fillStyle = '#ffffff';
      mCtx.fill();
      mCtx.lineWidth = 1.1;
      mCtx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      mCtx.stroke();

      eCtx.setTransform(1, 0, 0, 1, 0, 0);
      eCtx.globalCompositeOperation = 'destination-in';
      eCtx.drawImage(maskCanvas, 0, 0);

      ctx.drawImage(eyeCanvas, boxX, boxY);
    });
  }

  function applyEyelids(
    canvasOut: HTMLCanvasElement,
    closedSrc: HTMLCanvasElement,
    leftAmount: number,
    rightAmount: number
  ) {
    const W = canvasOut.width;
    const ctx = canvasOut.getContext('2d')!;
    const regions = [
      { cx: EYE_SPECS[0].cx * W, cy: EYE_SPECS[0].cy * W, amt: leftAmount },
      { cx: EYE_SPECS[1].cx * W, cy: EYE_SPECS[1].cy * W, amt: rightAmount },
    ];
    for (const reg of regions) {
      if (reg.amt <= 0) continue;
      ctx.save();
      ctx.globalAlpha = reg.amt;
      ctx.beginPath();
      ctx.ellipse(reg.cx, reg.cy, 0.048 * W, 0.027 * W, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(closedSrc, 0, 0);
      ctx.restore();
    }
  }

  function applyHairTint(canvasOut: HTMLCanvasElement, tint: [number, number, number]) {
    const W = canvasOut.width;
    const ctx = canvasOut.getContext('2d', { willReadFrequently: true })!;
    const imgData = ctx.getImageData(0, 0, W, W);
    const d = imgData.data;

    for (let y = 0; y < W * 0.45; y++) {
      const ny = y / W;
      for (let x = 0; x < W; x++) {
        const nx = x / W;
        const o = (y * W + x) * 4;
        if (d[o + 3] < 20) continue;
        // Curly top volume + side temples while keeping eyebrows untouched
        const inCrown = ny < 0.284 && nx > 0.21 && nx < 0.79;
        const inTemple = ny >= 0.284 && ny < 0.404 && (nx < 0.35 && nx > 0.21 || nx > 0.65 && nx < 0.79);
        if (!inCrown && !inTemple) continue;

        const lum = (d[o] * 0.299 + d[o + 1] * 0.587 + d[o + 2] * 0.114) / 255;
        if (lum < 0.38) {
          const boost = 0.3 + lum * 1.9;
          d[o] = Math.min(255, Math.round(tint[0] * boost));
          d[o + 1] = Math.min(255, Math.round(tint[1] * boost));
          d[o + 2] = Math.min(255, Math.round(tint[2] * boost));
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  function drawGumBubble(canvasOut: HTMLCanvasElement, radiusRatio: number) {
    const W = canvasOut.width;
    const ctx = canvasOut.getContext('2d')!;
    const cx = 0.5 * W;
    const cy = 0.575 * W;
    const r = radiusRatio * W;
    ctx.save();
    const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    grad.addColorStop(0, 'rgba(255, 220, 238, 0.95)');
    grad.addColorStop(0.65, 'rgba(255, 118, 178, 0.88)');
    grad.addColorStop(1, 'rgba(214, 52, 128, 0.92)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const STATE_TO_BASE: Record<string, BaseKey> = {
    rest: 'rest',
    closed: 'closed',
    grin: 'grin',
    laugh: 'grin',
    hearts: 'grin',
    stars: 'grin',
    smug: 'grin',
    shy: 'smile',
    smile: 'smile',
    shock: 'shock',
    scared: 'shock',
    yawn: 'shock',
    yawn1: 'shock',
    yawn2: 'shock',
    yawn4: 'shock',
    sneeze2: 'shock',
    gumpop: 'shock',
    angry: 'angry',
    ouch: 'angry',
    cry: 'angry',
    sick: 'angry',
    sneeze1: 'closed',
    snore: 'closed',
    scrunch: 'closed',
    tongue: 'tongue',
    kiss: 'kiss',
    whistle1: 'kiss',
    whistle2: 'kiss',
    fish: 'kiss',
    puff: 'kiss',
  };

  const hasCompleteCustomSet = Boolean(
    customAssets &&
      Object.keys(IDS).every(k => typeof customAssets[k] === 'string' && customAssets[k].trim().length > 0)
  );

  async function load(name: string): Promise<HTMLCanvasElement | null> {
    if (!IDS[name] && name !== 'smile') return null;

    if (hasCompleteCustomSet) {
      const customUrl =
        customAssets?.[name] ||
        (name === 'smile'
          ? customAssets?.shy || customAssets?.grin || customAssets?.rest
          : undefined);
      if (customUrl) {
        const customCanvas = await loadImageUrl(customUrl);
        if (customCanvas) return customCanvas;
      }
    }

    if (!hasCompleteCustomSet && hasCustomSinglePhoto) {
      return loadBase('rest');
    }

    const baseKey: BaseKey = STATE_TO_BASE[name] || 'rest';
    const base = await loadBase(baseKey);
    if (!base) return null;

    if (
      name === 'rest' ||
      name === 'closed' ||
      name === 'grin' ||
      name === 'shock' ||
      name === 'angry' ||
      name === 'tongue' ||
      name === 'kiss' ||
      name === 'smile'
    ) {
      return base;
    }

    const out = cloneCanvas(base);
    const W = out.width;
    const ctx = out.getContext('2d')!;

    if (GAZE_OFFSET[name]) {
      const [gx, gy] = GAZE_OFFSET[name];
      applyGazeShift(out, base, gx, gy, gx, gy);
    } else if (name === 'cross') {
      applyGazeShift(out, base, 0.85, 0.05, -0.85, 0.05);
    } else if (name === 'half') {
      const closed = await loadBase('closed');
      if (closed) applyEyelids(out, closed, 0.62, 0.62);
    } else if (name === 'winkl') {
      const closed = await loadBase('closed');
      if (closed) applyEyelids(out, closed, 1, 0);
    } else if (name === 'winkr') {
      const closed = await loadBase('closed');
      if (closed) applyEyelids(out, closed, 0, 1);
    } else if (name === 'pink') {
      applyHairTint(out, [242, 92, 168]);
    } else if (name === 'blue') {
      applyHairTint(out, [66, 165, 255]);
    } else if (name === 'blonde') {
      applyHairTint(out, [242, 206, 112]);
    } else if (name === 'hearts') {
      ctx.save();
      ctx.fillStyle = '#ff4d94';
      ctx.font = `900 ${Math.round(W * 0.038)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('♥', EYE_SPECS[0].cx * W, EYE_SPECS[0].cy * W);
      ctx.fillText('♥', EYE_SPECS[1].cx * W, EYE_SPECS[1].cy * W);
      ctx.restore();
    } else if (name === 'stars') {
      ctx.save();
      ctx.fillStyle = '#ffd84d';
      ctx.font = `900 ${Math.round(W * 0.04)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', EYE_SPECS[0].cx * W, EYE_SPECS[0].cy * W);
      ctx.fillText('★', EYE_SPECS[1].cx * W, EYE_SPECS[1].cy * W);
      ctx.restore();
    } else if (name === 'gum1') {
      drawGumBubble(out, 0.029);
    } else if (name === 'gum2') {
      drawGumBubble(out, 0.054);
    } else if (name === 'gum3') {
      drawGumBubble(out, 0.082);
    } else if (name === 'gumpop') {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 130, 185, 0.72)';
      const dots = [
        [0.44, 0.54, 0.015],
        [0.56, 0.55, 0.018],
        [0.47, 0.625, 0.014],
        [0.55, 0.615, 0.012],
      ];
      for (const [dx, dy, dr] of dots) {
        ctx.beginPath();
        ctx.arc(dx * W, dy * W, dr * W, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (name === 'cry') {
      ctx.save();
      ctx.fillStyle = 'rgba(135, 206, 250, 0.78)';
      for (const ex of [EYE_SPECS[0].cx * W, EYE_SPECS[1].cx * W]) {
        ctx.beginPath();
        ctx.ellipse(ex, 0.452 * W, 0.008 * W, 0.024 * W, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (name === 'sick') {
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(110, 195, 120, 0.22)';
      ctx.fillRect(0, 0, W, W);
      ctx.restore();
    } else if (name === 'wind') {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.drawImage(base, 0, 0, W, W * 0.35, W * 0.03, 0, W, W * 0.35);
      ctx.restore();
    }

    return out;
  }

  // ---- pictures ----
  const tex: Record<string, WebGLTexture> = {};
  const param = () => {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  };
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  function upload(name: string, img: HTMLCanvasElement) {
    if (destroyed) return;
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    param();
    tex[name] = t;
  }

  function hitMap(img: HTMLCanvasElement) {
    const a = document.createElement('canvas');
    a.width = a.height = 128;
    const ac = a.getContext('2d', { willReadFrequently: true })!;
    ac.drawImage(img, 0, 0, 128, 128);
    alphaMap = ac.getImageData(0, 0, 128, 128).data;
  }

  // ---- what he does ----
  const SPOT = {
    nose: [0.5, 0.5],
    brow: [0.5, 0.308],
    cheekR: [0.654, 0.529],
    cheekL: [0.346, 0.529],
    mouth: [0.505, 0.601],
  } as const;

  type ActStep = [
    string,
    number,
    number,
    {
      jolt?: [number, number, number, number, number?];
      lean?: [number, number];
      wake?: number;
      call?: (now: number) => void;
    }?
  ];

  const ACTS: Record<string, ActStep[] | string> = {
    yawn: [
      ['yawn1', 140, 240],
      ['yawn2', 140, 200],
      ['yawn', 170, 900],
      ['yawn2', 150, 130],
      ['yawn4', 180, 700],
    ],
    whistle: [
      ['whistle1', 150, 700],
      ['whistle2', 100, 700],
      ['whistle1', 100, 620],
      ['whistle2', 100, 620],
    ],
    shifty: [
      ['eye:w', 60, 520],
      ['eye:e', 60, 600],
      ['eye:w', 60, 400],
      ['eye:rest', 60, 260],
    ],
    roll: [
      ['eye:w', 70, 200],
      ['eye:wnw', 50, 55],
      ['eye:nw', 50, 55],
      ['eye:nnw', 50, 60],
      ['eye:n', 50, 140],
      ['eye:nne', 50, 60],
      ['eye:ne', 50, 55],
      ['eye:ene', 50, 55],
      ['eye:e', 50, 240],
      ['eye:rest', 90, 200],
      ['deadpan', 120, 700],
    ],
    sneeze: [
      ['sneeze1', 130, 380],
      ['half', 90, 120],
      ['sneeze1', 90, 560],
      ['sneeze2', 50, 300, { jolt: [0.5, 0.6, 0, 1.5, 0.34], lean: [0, 0.03] }],
      ['dizzy', 110, 620],
      ['shy', 140, 650],
    ],
    gum: [
      ['gum1', 130, 800],
      ['gum2', 180, 460],
      ['gum3', 200, 760],
      ['gumpop', 40, 1300, { jolt: [0.5, 0.63, 0, -1.1, 0.3] }],
      ['deadpan', 200, 700],
      ['laugh', 130, 700],
    ],
    doze: [
      ['half', 450, 700, { lean: [0.006, 0.006] }],
      ['closed', 320, 500, { lean: [0.012, 0.012] }],
      ['half', 200, 340],
      ['closed', 400, 1100, { lean: [0.02, 0.02] }],
      ['snore', 260, 3400, { lean: [0.03, 0.03], wake: 1 }],
      ['shock', 50, 650, { jolt: [0.5, 0.5, 0, -0.9, 0.3] }],
    ],
    flirt: [
      ['smug', 130, 520],
      ['winkr', 80, 420],
      ['kiss', 120, 560],
      ['hearts', 120, 900],
      ['shy', 160, 620],
    ],
    cheeky: [
      ['winkl', 90, 340],
      ['tongue', 110, 900],
      ['grin', 120, 620],
    ],
    cross: [
      ['cross', 140, 800],
      ['fish', 130, 800],
      ['puff', 120, 700, { jolt: [0.5, 0.6, 0, -0.25, 0.3] }],
      ['laugh', 90, 800],
    ],
    sad: [
      ['raised', 140, 500],
      ['cry', 240, 1500],
      ['shy', 200, 520],
    ],
    wow: [
      ['stars', 130, 1000],
      ['grin', 140, 640],
    ],
    fly: 'fly',
    tug: 'tug',
    hair: 'hair',
  };

  const ROTATION = [
    'yawn',
    'shifty',
    'gum',
    'fly',
    'flirt',
    'roll',
    'sneeze',
    'hair',
    'tug',
    'cross',
    'whistle',
    'doze',
    'cheeky',
    'wow',
    'sad',
  ];

  const ZONES = {
    hover: { eyeL: 'winkl', eyeR: 'winkr', nose: 'cross', mouth: 'kiss' } as Record<string, string>,
    tap: {
      brow: 'angry',
      eyeL: 'ouch',
      eyeR: 'ouch',
      nose: 'act:sneeze',
      mouth: 'tongue',
      cheek: 'puff',
      chin: 'laugh',
    } as Record<string, string>,
  };

  const zoneAt = (u: number, v: number) => {
    const a = (u - 0.505) / 0.216,
      b = (v - 0.447) / 0.317;
    if (a * a + b * b > 1 || v < 0.2) return 'hair';
    if (v < 0.351) return 'brow';
    if (Math.abs(v - 0.404) < 0.05 && u > 0.34 && u < 0.46) return 'eyeL';
    if (Math.abs(v - 0.404) < 0.05 && u > 0.54 && u < 0.66) return 'eyeR';
    if (Math.abs(u - 0.5) < 0.055 && v < 0.558) return 'nose';
    if (v > 0.558 && v < 0.663 && Math.abs(u - 0.5) < 0.1) return 'mouth';
    return v > 0.663 ? 'chin' : 'cheek';
  };

  // state
  let ready = false,
    alphaMap: Uint8ClampedArray | null = null,
    tStart = 0,
    last = performance.now();
  let mx = 0,
    my = 0,
    pu = 0.5,
    pv = 0.4038,
    pointerOnPage = false,
    smoothGazeX = 0,
    smoothGazeY = 0,
    lastGazeCell = 'rest',
    onHead = false,
    zone: string | null = null,
    zoneSince = 0;
  let lastInput = -1e9,
    awake = false,
    wakingUntil = 0,
    pressed = false,
    downAt = 0,
    downU = 0,
    downV = 0,
    lastX = 0,
    lastY = 0,
    speed = 0,
    shake = 0;
  let moodFace: string | null = null,
    moodUntil = 0,
    pulls: number[] = [],
    lookAt: (() => [number, number]) | null = null;
  let act: ActStep[] | null = null,
    actI = 0,
    actT = 0,
    rotation: string[] = [],
    nextIdle = 30000;
  let faceA = 'closed',
    faceB = 'closed',
    fadeT = 0,
    fadeMs = 1;
  let logical = 'rest',
    logicalMs = 70,
    eyeNow = 'closed',
    eyeNowMs = 40;
  let nextBlink = 0,
    blinkPhase: 'idle' | 'closing' | 'closed' | 'opening' = 'idle',
    blinkPhaseStart = 0;
  let leanX = 0,
    leanY = 0,
    lvX = 0,
    lvY = 0,
    wantLean: [number, number] = [0, 0];
  let hairI = -1;
  const pullNow = [0, 0];

  const fileOf = (cell: string) => (cell === 'rest' ? 'rest' : EYEFILE[cell]);
  const setFace = (n: string, ms: number) => {
    logical = n;
    logicalMs = ms;
  };
  const setEye = (cell: string, ms: number) => {
    if (tex[fileOf(cell)]) {
      eyeNow = cell;
      eyeNowMs = ms;
    }
  };

  function show(n: string, ms: number, now: number) {
    if (!tex[n] || n === faceB) return;
    faceA = (now - fadeT) / fadeMs > 0.5 ? faceB : faceA;
    faceB = n;
    fadeT = now;
    fadeMs = Math.min(70, Math.max(1, ms));
  }

  function compose(now: number) {
    if (logical !== 'rest') show(logical, logicalMs, now);
    else if (hairI >= 0) show(HAIRS[hairI], 70, now);
    else show(fileOf(eyeNow), eyeNowMs, now);
  }

  const ringFor = (dx: number, dy: number) =>
    RING[Math.round(((Math.atan2(-dy, dx) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 8)) % 16];

  let wantEyes: string | null = null,
    handHeld = false,
    handFrom: [number, number] = [1.4, 0.9],
    handTo: [number, number] = [1.4, 0.9],
    flyFrom: [number, number] = [1.4, 0],
    flyTo: [number, number] = [1.4, 0],
    moveT = 0,
    moveMs = 1;
  let handGrip: string | boolean = false;
  let flyPos: [number, number] = [1.4, 0];

  const place = (el: HTMLElement, u: number, v: number) => {
    el.style.left = (u - 0.5) * 100 + 50 + '%';
    el.style.top = (v - 0.5) * 100 + 50 + '%';
  };
  const moveHand = (u: number, v: number, ms: number) => (now: number) => {
    handFrom = handTo;
    handTo = [u, v];
    moveT = now;
    moveMs = ms;
  };
  const moveFly = (u: number, v: number, ms: number) => (now: number) => {
    flyFrom = flyTo;
    flyTo = [u, v];
    moveT = now;
    moveMs = ms;
  };

  function flyAct(): ActStep[] {
    flyTo = [1.35, 0.02];
    fly!.style.opacity = '1';
    lookAt = () => flyPos;
    const hop = (u: number, v: number, ms: number): ActStep => [
      'rest',
      40,
      ms,
      { call: moveFly(u, v, ms * 0.9) },
    ];
    return [
      hop(0.92, 0.2, 620),
      hop(0.1, 0.32, 680),
      hop(0.9, 0.66, 640),
      hop(0.16, 0.62, 600),
      hop(SPOT.nose[0], SPOT.nose[1], 520),
      ['cross', 110, 950, { jolt: [0.5, 0.54, 0, 0.28, 0.05] }],
      ['whistle1', 90, 340, { call: moveFly(0.5, 0.3, 280) }],
      ['deadpan', 110, 480, { call: moveFly(SPOT.nose[0], SPOT.nose[1], 320) }],
      ['cross', 90, 560, { jolt: [0.5, 0.54, 0, 0.28, 0.05] }],
      ['whistle2', 90, 620, { call: moveFly(1.5, -0.35, 600) }],
      ['smug', 120, 600],
    ];
  }

  function tugAct(): ActStep[] {
    handTo = [1.3, 0.86];
    hand!.style.opacity = '1';
    hand!.classList.remove('shut');
    const g = (
      u: number,
      v: number,
      ms: number,
      face: string,
      grip: string | boolean
    ): ActStep => [
      face,
      90,
      ms,
      {
        call: now => {
          moveHand(u, v, ms * 0.8)(now);
          handGrip = grip;
        },
      },
    ];
    return [
      g(SPOT.cheekR[0], SPOT.cheekR[1], 760, 'eye:se', false),
      g(SPOT.cheekR[0], SPOT.cheekR[1], 240, 'shock', 'on'),
      g(0.95, 0.5, 620, 'ouch', 'pull'),
      g(0.86, 0.56, 240, 'ouch', 'pull'),
      g(0.98, 0.48, 240, 'ouch', 'pull'),
      g(0.9, 0.52, 260, 'ouch', 'pull'),
      g(1.4, 0.22, 1000, 'dizzy', 'off'),
      ['angry', 120, 620],
    ];
  }

  function hairAct(): ActStep[] {
    return [
      ['pink', 70, 950],
      ['blue', 70, 850],
      ['blonde', 70, 950],
      ['rest', 70, 200],
    ];
  }

  function startAct(name: string, now: number) {
    endAct();
    const a = ACTS[name];
    if (a === 'fly') act = flyAct();
    else if (a === 'tug') act = tugAct();
    else if (a === 'hair') act = hairAct();
    else if (Array.isArray(a)) act = a;
    else act = null;
    actI = -1;
    actT = now;
    advance(now);
  }

  function endAct() {
    act = null;
    fly!.style.opacity = '0';
    hand!.style.opacity = '0';
    lookAt = null;
    if (handHeld) {
      handHeld = false;
      brush = null;
      pullNow[0] = pullNow[1] = 0;
    }
  }

  function advance(now: number) {
    actI++;
    if (!act || actI >= act.length) {
      endAct();
      return;
    }
    const [showPic, fade, , x] = act[actI];
    actT = now;
    if (showPic.startsWith('eye:')) {
      setFace('rest', fade);
      setEye(showPic.slice(4), fade);
      wantEyes = showPic.slice(4);
    } else if (showPic === 'half' || showPic === 'closed') {
      setFace('rest', fade);
      setEye(showPic, fade);
      wantEyes = showPic;
    } else {
      wantEyes = null;
      setFace(showPic, fade);
    }
    if (x) {
      if (x.jolt) poke(...x.jolt);
      wantLean = x.lean || [0, 0];
      if (x.call) x.call(now);
    } else {
      wantLean = [0, 0];
    }
  }

  // ---- input ----
  const toUv = (x: number, y: number): [number, number] => {
    const r = canvas.getBoundingClientRect();
    return [((x - r.left) / r.width - 0.5) * OVER + 0.5, ((y - r.top) / r.height - 0.5) * OVER + 0.5];
  };
  const solid = (u: number, v: number) =>
    Boolean(
      alphaMap &&
        u >= 0 &&
        v >= 0 &&
        u < 1 &&
        v < 1 &&
        alphaMap[(((v * 128) | 0) * 128 + ((u * 128) | 0)) * 4 + 3] > 40
    );

  function wake(now: number) {
    lastInput = now;
    if (!awake) {
      awake = true;
      wakingUntil = now + 180;
      nextBlink = now + 2800 + Math.random() * 1800;
      setEye('half', 80);
    }
    nextIdle = 30000 + Math.random() * 15000;
  }

  const onPointerMove = (e: PointerEvent) => {
    const now = performance.now();
    const dx = e.clientX - lastX,
      dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    mx = e.clientX;
    my = e.clientY;
    pointerOnPage = true;
    [pu, pv] = toUv(mx, my);
    speed += Math.hypot(dx, dy) * 0.004;
    wake(now);
    if (act && !pressed && act !== ACTS.doze) endAct();
    else if (act === ACTS.doze && Array.isArray(act)) {
      actI = act.length - 2;
      advance(now);
    }
    onHead = solid(pu, pv);
    const z = onHead ? zoneAt(pu, pv) : null;
    if (z !== zone) {
      zone = z;
      zoneSince = now;
    }
    wrap.style.cursor = pressed ? 'grabbing' : onHead ? 'grab' : '';
    if (onHead && !pressed) poke(pu, pv, dx * 0.00035, dy * 0.00035, 0.07);
    if (pressed && brush) {
      let px = pu - brush.u,
        py = pv - brush.v;
      const L = Math.hypot(px, py),
        lim = 0.24;
      if (L > 0) {
        const k = (lim * (1 - Math.exp(-L / lim))) / L;
        px *= k;
        py *= k;
      }
      brush.px = px;
      brush.py = py;
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    if (wrap.closest('[data-edit-active="true"]')) return;
    const now = performance.now(),
      [u, v] = toUv(e.clientX, e.clientY);
    if (!solid(u, v)) return;
    wake(now);
    endAct();
    pressed = true;
    downAt = now;
    downU = u;
    downV = v;
    takeHold(u, v);
    moodFace = null;
    wrap.setPointerCapture(e.pointerId);
    e.preventDefault();
  };

  function release() {
    if (!pressed || !brush) return;
    const now = performance.now(),
      L = Math.hypot(brush.px, brush.py),
      z = zoneAt(downU, downV),
      held = now - downAt;
    pressed = false;
    brush = null;
    wrap!.style.cursor = onHead ? 'grab' : '';
    pulls = pulls.filter(t => now - t < 14000);
    if (L < 0.03 && held < 380) {
      if (z === 'hair') hairI = hairI + 1 >= HAIRS.length ? -1 : hairI + 1;
      else {
        const r = ZONES.tap[z];
        if (r) {
          if (r.startsWith('act:')) startAct(r.slice(4), now);
          else {
            moodFace = r;
            moodUntil = now + 1100;
          }
        }
        poke(downU, downV, 0, 0.5, 0.06);
      }
      return;
    }
    pulls.push(now);
    const n = pulls.length;
    moodFace = n >= 8 ? 'cry' : n >= 5 ? 'angry' : L > 0.22 ? 'dizzy' : L > 0.1 ? 'scrunch' : 'deadpan';
    moodUntil = now + (n >= 5 ? 2600 : 700 + L * 2800);
  }

  const onPointerLeave = () => {
    zone = null;
    pointerOnPage = false;
  };

  let lastScroll = window.scrollY,
    scrollUntil = 0;
  const onScroll = () => {
    const n = performance.now();
    if (Math.abs(window.scrollY - lastScroll) > 2) {
      scrollUntil = n + 500;
      lastScroll = window.scrollY;
    }
    wake(n);
  };

  window.addEventListener('pointermove', onPointerMove);
  wrap.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  window.addEventListener('pointerleave', onPointerLeave);
  document.addEventListener('mouseleave', onPointerLeave);
  window.addEventListener('blur', onPointerLeave);
  window.addEventListener('scroll', onScroll, { passive: true });

  const contactBtns = Array.from(document.querySelectorAll('.contact-btn'));
  const onContactEnter = () => {
    const now = performance.now();
    wake(now);
    moodFace = 'smile';
    moodUntil = now + 1e7;
  };
  const onContactLeave = () => {
    if (moodFace === 'smile') {
      moodFace = null;
      moodUntil = 0;
    }
  };
  contactBtns.forEach(b => {
    b.addEventListener('pointerenter', onContactEnter);
    b.addEventListener('pointerleave', onContactLeave);
  });

  let visible = true;
  const io = new IntersectionObserver(
    es => {
      visible = es[0].isIntersecting;
    },
    { threshold: 0 }
  );
  io.observe(canvas);

  const ro = new ResizeObserver(() => {
    const r = Math.min(window.devicePixelRatio || 1, 2),
      b = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, b.width * r);
    canvas.height = Math.max(1, b.height * r);
    gl.viewport(0, 0, canvas.width, canvas.height);
  });
  ro.observe(canvas);

  // ---- frame ----
  function frame(now: number) {
    if (destroyed) return;
    rafId = requestAnimationFrame(frame);
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    if (!ready || !visible) return;
    const f = (r: number) => 1 - Math.exp(-dt * r);

    speed *= Math.exp(-dt * 6);
    shake += ((speed > 1.5 ? 1 : 0) - shake) * f(speed > 1.5 ? 1.2 : 0.9);

    if (act) {
      if (now - actT > act[actI][2]) advance(now);
    } else if (!reduced && !pressed && tStart && now - Math.max(lastInput, tStart) > nextIdle) {
      if (!rotation.length) rotation = [...ROTATION];
      const nextActName = rotation.shift();
      if (nextActName) startAct(nextActName, now);
      lastInput = now;
      nextIdle = 30000 + Math.random() * 15000;
      if (!awake) wake(now);
    }

    const mk = Math.min(1, (now - moveT) / moveMs),
      me = mk * mk * (3 - 2 * mk);
    flyPos = [
      flyFrom[0] +
        (flyTo[0] - flyFrom[0]) * me +
        Math.sin(now * 0.02) * 0.012 * (1 - (mk >= 1 ? 0.85 : 0)),
      flyFrom[1] +
        (flyTo[1] - flyFrom[1]) * me +
        Math.cos(now * 0.027) * 0.012 * (1 - (mk >= 1 ? 0.85 : 0)),
    ];
    place(fly!, flyPos[0], flyPos[1]);
    const hp: [number, number] = [
      handFrom[0] + (handTo[0] - handFrom[0]) * me,
      handFrom[1] + (handTo[1] - handFrom[1]) * me,
    ];
    place(hand!, hp[0], hp[1]);
    if (handGrip === 'on' && !handHeld) {
      takeHold(hp[0], hp[1], 0.22);
      handHeld = true;
      hand!.classList.add('shut');
      handGrip = 'pull';
    }
    if (handHeld && brush) {
      brush.px = hp[0] - brush.u;
      brush.py = hp[1] - brush.v;
    }
    if (handGrip === 'off' && handHeld) {
      handHeld = false;
      brush = null;
      hand!.classList.remove('shut');
      handGrip = false;
    }

    let want: string | null = 'rest';
    const pull = brush ? Math.hypot(brush.px, brush.py) : 0;
    if (act) want = null;
    else if (pressed)
      want =
        pull > 0.24
          ? 'scared'
          : pull > 0.1
            ? 'ouch'
            : pull > 0.02 || zoneAt(downU, downV) !== 'hair'
              ? 'shock'
              : 'rest';
    else if (moodFace && now < moodUntil) want = moodFace;
    else if (shake > 0.55) want = shake > 0.92 ? 'sick' : 'wind';
    else if (zone && now - zoneSince > 80 && ZONES.hover[zone]) want = ZONES.hover[zone];
    if (want) setFace(want, want === 'rest' ? 110 : 90);

    const neutral = logical === 'rest';
    if (neutral) {
      if (wantEyes) {
        setEye(wantEyes, 60);
        if (nextBlink < now + 1800) nextBlink = now + 2200 + Math.random() * 2000;
      } else if (!awake) {
        setEye('closed', 140);
      } else if (now < wakingUntil) {
        setEye(wakingUntil - now > 90 ? 'half' : 'rest', 80);
      } else if (blinkPhase !== 'idle') {
        const elapsed = now - blinkPhaseStart;
        if (blinkPhase === 'closing' && elapsed >= 55) {
          blinkPhase = 'closed';
          blinkPhaseStart = now;
          setEye('closed', 24);
        } else if (blinkPhase === 'closed' && elapsed >= 75) {
          blinkPhase = 'opening';
          blinkPhaseStart = now;
          setEye('half', 26);
        } else if (blinkPhase === 'opening' && elapsed >= 65) {
          blinkPhase = 'idle';
          nextBlink = now + 3200 + Math.random() * 3200;
          setEye(lastGazeCell, 45);
        }
      } else {
        let rawTx = 0;
        let rawTy = 0;
        if (lookAt) {
          const p = lookAt();
          rawTx = p[0] - 0.5;
          rawTy = p[1] - 0.4038;
        } else if (now < scrollUntil) {
          rawTx = 0;
          rawTy = 1;
        } else if (!reduced && pointerOnPage) {
          rawTx = pu - 0.5;
          rawTy = pv - 0.4038;
        }

        const easeRate = f(pointerOnPage || lookAt || now < scrollUntil ? 12 : 4.5);
        smoothGazeX += (rawTx - smoothGazeX) * easeRate;
        smoothGazeY += (rawTy - smoothGazeY) * easeRate;

        const mag = Math.hypot(smoothGazeX, smoothGazeY);
        if (reduced && !lookAt) {
          lastGazeCell = 'rest';
        } else if (lastGazeCell === 'rest') {
          if (mag > 0.135) lastGazeCell = ringFor(smoothGazeX, smoothGazeY);
        } else {
          if (mag < 0.105) {
            lastGazeCell = 'rest';
          } else {
            const candidate = ringFor(smoothGazeX, smoothGazeY);
            if (candidate !== lastGazeCell) {
              const candIdx = RING.indexOf(candidate);
              const curIdx = RING.indexOf(lastGazeCell);
              if (candIdx >= 0 && curIdx >= 0) {
                const rawAngle = (Math.atan2(-smoothGazeY, smoothGazeX) + Math.PI * 2) % (Math.PI * 2);
                const curCenter = curIdx * (Math.PI / 8);
                let diff = Math.abs(rawAngle - curCenter);
                if (diff > Math.PI) diff = Math.PI * 2 - diff;
                if (diff > Math.PI / 16 + 0.035) {
                  lastGazeCell = candidate;
                }
              } else {
                lastGazeCell = candidate;
              }
            }
          }
        }

        setEye(lastGazeCell, 45);
        if (!reduced && now >= nextBlink) {
          blinkPhase = 'closing';
          blinkPhaseStart = now;
          setEye('half', 24);
        }
      }
    } else if (blinkPhase === 'idle' && nextBlink < now + 1800) {
      nextBlink = now + 2200 + Math.random() * 2000;
    }

    compose(now);

    const idleSwayX = reduced ? 0 : Math.sin(now * 0.0009) * 0.0015;
    const idleSwayY = reduced ? 0 : Math.sin(now * 0.0013) * 0.0022;
    const tx =
      (pressed || handHeld
        ? brush
          ? brush.px * 0.16
          : 0
        : awake && pointerOnPage && !reduced
          ? (pu - 0.5) * 0.012
          : 0) +
      wantLean[0] +
      idleSwayX;
    const ty =
      (pressed || handHeld
        ? brush
          ? brush.py * 0.16
          : 0
        : awake && pointerOnPage && !reduced
          ? (pv - 0.4038) * 0.008
          : 0) +
      wantLean[1] +
      idleSwayY;
    lvX += ((tx - leanX) * 70 - lvX * 8) * dt;
    lvY += ((ty - leanY) * 70 - lvY * 8) * dt;
    leanX += lvX * dt;
    leanY += lvY * dt;

    simLeft += dt;
    let steps = 0;
    while (simLeft >= H && steps < 9) {
      step(H);
      simLeft -= H;
      steps++;
    }
    if (steps === 9) simLeft = 0;
    for (let j = 0; j < M; j++) {
      for (let i = 0; i < M; i++) {
        const k = j * M + i,
          edge = i === 0 || j === 0 || i === N || j === N;
        sx[k] = edge ? ux[k] : (ux[k] * 4 + ux[k - 1] + ux[k + 1] + ux[k - M] + ux[k + M]) / 8;
        sy[k] = edge ? uy[k] : (uy[k] * 4 + uy[k - 1] + uy[k + 1] + uy[k - M] + uy[k + M]) / 8;
      }
    }
    untangle();
    for (let k = 0, o = 0; k < count; k++) {
      dyn[o++] = sx[k];
      dyn[o++] = sy[k];
      const r = k % M,
        c = (k / M) | 0;
      let shVal = 1;
      if (r > 0 && r < N && c > 0 && c < N) {
        shVal = Math.max(
          0.86,
          Math.min(1.16, 1 - (sx[k + 1] - sx[k - 1] + (sy[k + M] - sy[k - M])) * 1.8)
        );
      }
      dyn[o++] = shVal;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, dyn);

    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex[faceA] || tex.rest);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, tex[faceB] || tex.rest);
    gl.uniform1f(U.fade, Math.min(1, (now - fadeT) / fadeMs));
    gl.uniform2f(U.lean, leanX, leanY);
    gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
  }

  (async () => {
    const [base, closed, half, smile] = await Promise.all([
      load('rest'),
      load('closed'),
      load('half'),
      load('smile'),
    ]);
    if (!base || destroyed) return;
    upload('rest', base);
    if (closed) upload('closed', closed);
    if (half) upload('half', half);
    if (smile) upload('smile', smile);
    faceA = closed ? 'closed' : 'rest';
    faceB = closed ? 'closed' : 'rest';
    eyeNow = closed ? 'closed' : 'rest';
    hitMap(base);
    if (fallbackImg) {
      fallbackImg.src = base.toDataURL('image/png');
      fallbackImg.style.visibility = 'hidden';
    }
    ready = true;
    tStart = performance.now();
    rafId = requestAnimationFrame(frame);
    const take = async (n: string) => {
      if (destroyed) return;
      const img = await load(n);
      if (img && !destroyed) upload(n, img);
    };
    const names = Object.keys(IDS).filter(n => !['rest', 'closed', 'half'].includes(n));
    let i = 0;
    await Promise.all(
      Array.from({ length: 6 }, async () => {
        while (i < names.length && !destroyed) await take(names[i++]);
      })
    );
  })();

  return () => {
    destroyed = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('pointermove', onPointerMove);
    wrap.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointerup', release);
    window.removeEventListener('pointercancel', release);
    window.removeEventListener('pointerleave', onPointerLeave);
    document.removeEventListener('mouseleave', onPointerLeave);
    window.removeEventListener('blur', onPointerLeave);
    window.removeEventListener('scroll', onScroll);
    contactBtns.forEach(b => {
      b.removeEventListener('pointerenter', onContactEnter);
      b.removeEventListener('pointerleave', onContactLeave);
    });
    io.disconnect();
    ro.disconnect();
  };
}
