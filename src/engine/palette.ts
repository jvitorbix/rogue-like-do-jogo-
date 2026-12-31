export const W = 384;
export const H = 216;

export type RGB = [number, number, number];

const BAYER4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

export function bayer(x: number, y: number): number {
  return BAYER4[((y & 3) << 2) | (x & 3)] / 16;
}

export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function hex(h: string): RGB {
  const v = parseInt(h.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export const PAL = {
  black: hex('#030205'),
  voidPure: hex('#010002'),
  silPure: hex('#040307'),
  silDeep: hex('#0a080f'),
  silCloth: hex('#120e18'),
  silEdge: hex('#17121c'),
  chainDark: hex('#08070c'),
  chainGlint: hex('#2d2636'),
  chainCold: hex('#433b4f'),
  chainRed: hex('#6e2329'),

  cofWood0: hex('#120f16'),
  cofWood1: hex('#1c1721'),
  cofWood2: hex('#28212e'),
  cofIron0: hex('#2b2636'),
  cofIron1: hex('#3e384c'),
  cofIron2: hex('#564f69'),

  tentCore: hex('#040306'),
  tentMid: hex('#110d17'),
  tentRim: hex('#231b2e'),
  riftVoid: hex('#020104'),
  riftGlow: hex('#240e28'),
  riftEdge: hex('#3f1538'),

  ornDim: hex('#541d25'),
  ornMid: hex('#912d33'),
  ornBright: hex('#d44f3f'),
  ornGold: hex('#de8959'),
  ornSilver: hex('#846e7b'),

  soilDeep: hex('#0c0c10'),
  soilMid: hex('#131619'),
  soilBurn: hex('#0b070b'),
  soilRut: hex('#060407'),
  hazeFar: hex('#1a1524'),
  hazeHigh: hex('#221b2e'),

  flagShadow: hex('#09070c'),
  flagDark: hex('#131016'),
  flagMid: hex('#1e1922'),
  flagLight: hex('#29222e'),
  flagStep: hex('#342b3a'),

  bushShadow: hex('#08080c'),
  bushCore0: hex('#121916'),
  bushCore1: hex('#1a241e'),
  bushMid: hex('#243528'),
  bushLit: hex('#314732'),
  bushTip: hex('#445c3d'),
  thornDark: hex('#2b1e1a'),
  thornLit: hex('#4e372d'),
  thornTip: hex('#705041'),
  berryDark: hex('#691924'),

  wither0: hex('#170d12'),
  wither1: hex('#2e131d'),
  wither2: hex('#4f1a27'),
  ashStub: hex('#1e151a'),
  sprout0: hex('#161e18'),
  sprout1: hex('#223023'),

  auraDark: hex('#1f0b21'),
  auraMid: hex('#3d122f'),
  auraCrim: hex('#69172c'),
  auraHot: hex('#961f32'),

  brickAbyss: hex('#0d0606'),
  brickDeep: hex('#170c0a'),
  brickDark: hex('#22130f'),
  brickShad: hex('#2f1a14'),
  brickMid: hex('#3d231b'),
  brickWarm: hex('#4d2e22'),
  brickLit: hex('#5f3b2c'),
  ironDeep: hex('#0c0a10'),
  ironDark: hex('#15131b'),
  ironMid: hex('#25212e'),
  ironLit: hex('#383244'),

  vineBark0: hex('#1b110e'),
  vineStem: hex('#2d1d17'),
  vineBark1: hex('#422b22'),
  vineDark: hex('#111c14'),
  vineMid: hex('#1d301f'),
  vineLit: hex('#2c472b'),
  vineTip: hex('#3f6039'),
  vineRedRim: hex('#6b2528'),

  redSpill1: hex('#6b161b'),
  redDeep: hex('#8f141c'),
  redMid: hex('#cc1f26'),
  redBright: hex('#f53d2d'),
  redHot: hex('#ff7b47'),
  redCore: hex('#ffc880'),

  cloudDark: hex('#191625'),
  cloudShad: hex('#252035'),
  cloudMid: hex('#342e49'),
  cloudLit: hex('#473f61'),
  cloudRim: hex('#5e557c'),
  cloudRed: hex('#5a2432'),

  // Act 6 — Interior da Torre Gótica
  intAbyss: hex('#060409'),
  intStone0: hex('#110d14'),
  intStone1: hex('#1b1520'),
  intStone2: hex('#271f2e'),
  intStone3: hex('#352a3d'),
  intStone4: hex('#473952'),
  intStoneLit: hex('#5c4a66'),

  intMortar: hex('#09060d'),
  intWarmStone0: hex('#241418'),
  intWarmStone1: hex('#371e22'),
  intWarmStone2: hex('#4f2d2c'),

  carpetShadow: hex('#1a060b'),
  carpetDark: hex('#320a12'),
  carpetMid: hex('#52111d'),
  carpetLit: hex('#731826'),
  carpetBright: hex('#942230'),

  goldDark: hex('#5e3b17'),
  goldMid: hex('#9c6927'),
  goldLit: hex('#d49e42'),
  goldBright: hex('#f7cf78'),

  brassDark: hex('#382817'),
  brassMid: hex('#634725'),
  brassLit: hex('#99713b'),
  brassSpec: hex('#d1a662'),

  waxShadow: hex('#635449'),
  waxMid: hex('#a8937e'),
  waxLit: hex('#d9c7ad'),
  waxHot: hex('#f5ebd6'),

  flameCore: hex('#fff5cf'),
  flameGold: hex('#ffc754'),
  flameOrange: hex('#f27427'),
  flameRed: hex('#ad231f'),
  flameGlow: hex('#d96f24'),

  woodDark: hex('#140c10'),
  woodMid: hex('#24151a'),
  woodLit: hex('#382026'),
  woodHi: hex('#4f2e34'),

  smokeDark: hex('#1e1928'),
  smokeMid: hex('#322b42'),
  smokeLit: hex('#4b4160'),
  smokeRim: hex('#6c5d80'),
  smokeWarm: hex('#734d63'),
  dustGold: hex('#f2ca88'),
  dustRed: hex('#db5a53'),
};

export function setPx(buf: Uint8ClampedArray, x: number, y: number, col: RGB): void {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) << 2;
  buf[i] = col[0];
  buf[i + 1] = col[1];
  buf[i + 2] = col[2];
  buf[i + 3] = 255;
}

export function mixPx(buf: Uint8ClampedArray, x: number, y: number, col: RGB, t: number): void {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) << 2;
  const inv = 1 - t;
  buf[i] = (buf[i] * inv + col[0] * t) | 0;
  buf[i + 1] = (buf[i + 1] * inv + col[1] * t) | 0;
  buf[i + 2] = (buf[i + 2] * inv + col[2] * t) | 0;
  buf[i + 3] = 255;
}

export function addGlowPx(buf: Uint8ClampedArray, x: number, y: number, col: RGB, strength: number): void {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) << 2;
  buf[i] = Math.min(255, (buf[i] + col[0] * strength) | 0);
  buf[i + 1] = Math.min(255, (buf[i + 1] + col[1] * strength) | 0);
  buf[i + 2] = Math.min(255, (buf[i + 2] + col[2] * strength) | 0);
}

export function fillBlack(buf: Uint8ClampedArray): void {
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = PAL.black[0];
    buf[i + 1] = PAL.black[1];
    buf[i + 2] = PAL.black[2];
    buf[i + 3] = 255;
  }
}

export function drawFilledEllipse(
  buf: Uint8ClampedArray,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  col: RGB,
): void {
  for (let dy = -ry; dy <= ry; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      if ((dx * dx) / Math.max(1, rx * rx) + (dy * dy) / Math.max(1, ry * ry) <= 1) {
        setPx(buf, Math.round(cx + dx), Math.round(cy + dy), col);
      }
    }
  }
}
