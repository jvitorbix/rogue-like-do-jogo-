import {
  GALLERY_H,
  GALLERY_W,
  ensureGalleryLoaded,
  getGalleryPaintingCanvas,
} from './gothicGallery';

export const RW = 640;
export const RH = 360;
export const ACT6_LENGTH = 124;

// Wider compact curved interior shaft inside the 640x360 frame
export const WALL_L = 56;
export const WALL_R = 584;
export const SHAFT_W = WALL_R - WALL_L; // 528px wide interior tower
export const FLOOR_Y = 324; // World Y of ground sanctuary floor (scrollY = 0)
export const TIER_H = 152; // Slightly taller tier spacing for gentle stairs

// Muted, weathered Gothic palette so the vivid psychedelic red Van Gogh windows pop dramatically!
const PAL = {
  outerVoid: '#060508',
  wallDark: '#0b0a0e',
  wallDeep: '#121016',
  wallMid: '#1a1720',
  wallLit: '#27232f',
  wallEdge: '#373240',
  wallRim: '#4a4354',

  stoneDark: '#121016',
  stoneMid: '#1e1b24',
  stoneLit: '#2d2936',
  stoneEdge: '#3f3a4a',
  crackDark: '#09080c',
  mossDark: '#1a1f1b',
  mossMid: '#242b24',

  // Muted antique tarnished gold/bronze
  goldDark: '#473722',
  goldMid: '#735a34',
  goldLit: '#9c7f4d',
  goldHi: '#bfa065',

  ironDark: '#0d0c11',
  ironMid: '#201d26',
  ironLit: '#332e3d',

  // Desaturated dried-wine crimson carpet & banners
  carpetDark: '#260d13',
  carpetMid: '#3d151f',
  carpetLit: '#541e2b',

  bannerDark: '#240c12',
  bannerMid: '#3a141d',

  // Detailed flat 2D coffin palette (weathered ash-walnut & forged iron)
  cofOut: '#08060a',
  cofDark: '#171117',
  cofMid: '#261c26',
  cofLit: '#382a37',
  cofHi: '#4a3848',
  cofIronDark: '#221f29',
  cofIronMid: '#393444',
  cofIronLit: '#524b60',
  cofVoid: '#020103',
};

export interface TowerPlatform {
  x: number;
  y: number;
  w: number;
  h: number;
  main: boolean;
  oneWay: boolean;
  anchorLeft?: boolean;
  anchorRight?: boolean;
}

export interface TowerStair {
  xLeft: number;
  yLeft: number;
  xRight: number;
  yRight: number;
  steps: number;
}

interface TowerTorch {
  x: number;
  y: number;
  phase: number;
}

interface TowerBanner {
  x: number;
  y: number;
  w: number;
  h: number;
  phase: number;
}

interface TowerChain {
  x: number;
  y: number;
  len: number;
  phase: number;
}

interface TowerCandle {
  x: number;
  y: number;
  h: number;
}

interface TowerWindow {
  cx: number;
  topY: number;
  w: number;
  h: number;
  isRose: boolean;
}

interface TowerGalleryPainting {
  x: number;
  y: number;
  artIndex: number; // 0..8 from the three adapted gothic triptych sheets
}

export interface TowerTierData {
  tierIndex: number;
  platforms: TowerPlatform[];
  stairs: TowerStair[];
  torches: TowerTorch[];
  banners: TowerBanner[];
  chains: TowerChain[];
  candles: TowerCandle[];
  windows: TowerWindow[];
  galleryPaintings: TowerGalleryPainting[];
}

function hash1(n: number): number {
  let x = (n ^ 61) ^ (n >>> 16);
  x = x + (x << 3);
  x = x ^ (x >>> 4);
  x = Math.imul(x, 0x27d4eb2d);
  x = x ^ (x >>> 15);
  return ((x >>> 0) % 10000) / 10000;
}

// =========================================================================
// 1. PROCEDURAL INFINITE TIER GENERATOR (WIDER + GENTLE STAIRS + GALLERY)
// =========================================================================
const tierCache = new Map<number, TowerTierData>();

export function getTowerTier(tierIndex: number): TowerTierData {
  const cached = tierCache.get(tierIndex);
  if (cached) return cached;

  const baseY = FLOOR_Y - tierIndex * TIER_H;
  const platforms: TowerPlatform[] = [];
  const stairs: TowerStair[] = [];
  const torches: TowerTorch[] = [];
  const banners: TowerBanner[] = [];
  const chains: TowerChain[] = [];
  const candles: TowerCandle[] = [];
  const windows: TowerWindow[] = [];
  const galleryPaintings: TowerGalleryPainting[] = [];

  if (tierIndex === 0) {
    // Ground sanctuary floor — gentle wide staircases connecting side balconies & center bridge
    platforms.push(
      { x: WALL_L, y: FLOOR_Y, w: SHAFT_W, h: 36, main: true, oneWay: false },
      { x: WALL_L, y: FLOOR_Y - 46, w: 112, h: 10, main: false, oneWay: true, anchorLeft: true },
      { x: WALL_R - 112, y: FLOOR_Y - 46, w: 112, h: 10, main: false, oneWay: true, anchorRight: true },
      { x: 238, y: FLOOR_Y - 94, w: 164, h: 10, main: false, oneWay: true },
    );

    // Gentle slope staircases (run ~102px for rise ~46-48px)
    stairs.push(
      { xLeft: WALL_L + 108, yLeft: FLOOR_Y - 46, xRight: WALL_L + 210, yRight: FLOOR_Y, steps: 10 },
      { xLeft: WALL_R - 210, yLeft: FLOOR_Y, xRight: WALL_R - 108, yRight: FLOOR_Y - 46, steps: 10 },
      { xLeft: WALL_L + 84, yLeft: FLOOR_Y - 46, xRight: 242, yRight: FLOOR_Y - 94, steps: 10 },
      { xLeft: 398, yLeft: FLOOR_Y - 94, xRight: WALL_R - 84, yRight: FLOOR_Y - 46, steps: 10 },
    );

    // Tier 0: Two grand Renaissance portraits on clean unobstructed side walls (NO banners on Tier 0!)
    torches.push(
      { x: WALL_L + 16, y: FLOOR_Y - 30, phase: 0.4 },
      { x: WALL_R - 16, y: FLOOR_Y - 30, phase: 2.1 },
      { x: WALL_L + 16, y: FLOOR_Y - 82, phase: 1.5 },
      { x: WALL_R - 16, y: FLOOR_Y - 82, phase: 3.7 },
      { x: 252, y: FLOOR_Y - 122, phase: 4.8 },
      { x: 388, y: FLOOR_Y - 122, phase: 0.9 },
    );

    chains.push(
      { x: WALL_L + 82, y: FLOOR_Y - 36, len: 18, phase: 1.1 },
      { x: WALL_R - 82, y: FLOOR_Y - 36, len: 22, phase: 3.3 },
      { x: 274, y: FLOOR_Y - 84, len: 18, phase: 0.5 },
      { x: 366, y: FLOOR_Y - 84, len: 20, phase: 2.6 },
    );

    candles.push(
      { x: 248, y: FLOOR_Y - 94, h: 6 },
      { x: 254, y: FLOOR_Y - 94, h: 4 },
      { x: 386, y: FLOOR_Y - 94, h: 5 },
      { x: 392, y: FLOOR_Y - 94, h: 7 },
    );

    windows.push(
      { cx: 184, topY: FLOOR_Y - 134, w: 50, h: 98, isRose: false },
      { cx: 320, topY: FLOOR_Y - 102, w: 72, h: 72, isRose: true },
      { cx: 456, topY: FLOOR_Y - 134, w: 50, h: 98, isRose: false },
    );

    galleryPaintings.push(
      { x: 96, y: FLOOR_Y - 130, artIndex: 0 },
      { x: 514, y: FLOOR_Y - 130, artIndex: 1 },
    );
  } else {
    const pattern = tierIndex % 4;
    const shift = Math.round((hash1(tierIndex * 31 + 7) - 0.5) * 16);
    // 7 paintings placed per 4-tier block; gcd(7, 9) = 1 cycles through all 9 uniquely!
    const block = Math.floor((tierIndex - 1) / 4);
    const posInBlock = (tierIndex - 1) % 4;
    const artBase = 2 + block * 7 + [0, 2, 3, 5][posInBlock];

    if (pattern === 1) {
      platforms.push(
        { x: WALL_L, y: baseY - 2, w: 146, h: 10, main: false, oneWay: true, anchorLeft: true },
        { x: WALL_R - 140, y: baseY - 44, w: 140, h: 10, main: false, oneWay: true, anchorRight: true },
        { x: WALL_L + 164 + shift, y: baseY - 88, w: 184, h: 10, main: false, oneWay: true },
        { x: WALL_L, y: baseY - 122, w: 112, h: 10, main: false, oneWay: true, anchorLeft: true },
        { x: WALL_R - 112, y: baseY - 122, w: 112, h: 10, main: false, oneWay: true, anchorRight: true },
      );
      stairs.push(
        { xLeft: WALL_L + 142, yLeft: baseY - 2, xRight: WALL_R - 136, yRight: baseY - 44, steps: 12 },
        { xLeft: WALL_L + 266 + shift, yLeft: baseY - 88, xRight: WALL_R - 136, yRight: baseY - 44, steps: 10 },
        { xLeft: WALL_L + 102, yLeft: baseY - 122, xRight: WALL_L + 186 + shift, yRight: baseY - 88, steps: 8 },
      );
      // Shadowed stone tier between window galleries — wide spacing: left wall & center above bridge
      galleryPaintings.push(
        { x: 90, y: baseY - 92, artIndex: artBase % 9 },
        { x: 303, y: baseY - 132, artIndex: (artBase + 1) % 9 },
      );
      // Right wall: banner only (cleanly opposite the paintings)
      banners.push(
        { x: WALL_R - 50, y: baseY - 94, w: 12, h: 26, phase: tierIndex * 1.3 + 1.7 },
      );
    } else if (pattern === 2) {
      platforms.push(
        { x: WALL_L, y: baseY - 4, w: 128, h: 10, main: false, oneWay: true, anchorLeft: true },
        { x: WALL_R - 128, y: baseY - 4, w: 128, h: 10, main: false, oneWay: true, anchorRight: true },
        { x: 224 + shift, y: baseY - 50, w: 192, h: 10, main: false, oneWay: true },
        { x: WALL_L, y: baseY - 98, w: 132, h: 10, main: false, oneWay: true, anchorLeft: true },
        { x: WALL_R - 132, y: baseY - 98, w: 132, h: 10, main: false, oneWay: true, anchorRight: true },
      );
      stairs.push(
        { xLeft: WALL_L + 122, yLeft: baseY - 4, xRight: 234 + shift, yRight: baseY - 50, steps: 10 },
        { xLeft: 406 + shift, yLeft: baseY - 50, xRight: WALL_R - 122, yRight: baseY - 4, steps: 10 },
        { xLeft: WALL_L + 124, yLeft: baseY - 98, xRight: 240 + shift, yRight: baseY - 50, steps: 10 },
        { xLeft: 400 + shift, yLeft: baseY - 50, xRight: WALL_R - 124, yRight: baseY - 98, steps: 10 },
      );
      windows.push(
        { cx: 184, topY: baseY - 128, w: 50, h: 102, isRose: false },
        { cx: 320, topY: baseY - 126, w: 78, h: 78, isRose: true },
        { cx: 456, topY: baseY - 128, w: 50, h: 102, isRose: false },
      );
      // Left wall: banner only. Right wall: single adapted gallery painting.
      banners.push(
        { x: WALL_L + 38, y: baseY - 82, w: 12, h: 26, phase: tierIndex * 0.9 },
      );
      galleryPaintings.push(
        { x: 512, y: baseY - 74, artIndex: artBase % 9 },
      );
    } else if (pattern === 3) {
      platforms.push(
        { x: WALL_R - 154, y: baseY - 2, w: 154, h: 10, main: false, oneWay: true, anchorRight: true },
        { x: WALL_L, y: baseY - 44, w: 140, h: 10, main: false, oneWay: true, anchorLeft: true },
        { x: 228 - shift, y: baseY - 86, w: 184, h: 10, main: false, oneWay: true },
        { x: WALL_L, y: baseY - 122, w: 112, h: 10, main: false, oneWay: true, anchorLeft: true },
        { x: WALL_R - 112, y: baseY - 122, w: 112, h: 10, main: false, oneWay: true, anchorRight: true },
      );
      stairs.push(
        { xLeft: WALL_L + 136, yLeft: baseY - 44, xRight: WALL_R - 148, yRight: baseY - 2, steps: 12 },
        { xLeft: WALL_L + 130, yLeft: baseY - 44, xRight: 240 - shift, yRight: baseY - 86, steps: 10 },
        { xLeft: 400 - shift, yLeft: baseY - 86, xRight: WALL_R - 104, yRight: baseY - 122, steps: 8 },
      );
      // Shadowed stone tier between window galleries — center above bridge & right alcove
      galleryPaintings.push(
        { x: 303, y: baseY - 133, artIndex: artBase % 9 },
        { x: 416, y: baseY - 66, artIndex: (artBase + 1) % 9 },
      );
      // Twin weathered banners on outer walls, well clear of the paintings
      banners.push(
        { x: WALL_L + 38, y: baseY - 94, w: 12, h: 28, phase: tierIndex * 0.9 },
        { x: WALL_R - 50, y: baseY - 94, w: 12, h: 28, phase: tierIndex * 1.3 + 1.7 },
      );
    } else {
      platforms.push(
        { x: WALL_L, y: baseY - 2, w: 144, h: 10, main: false, oneWay: true, anchorLeft: true },
        { x: WALL_R - 144, y: baseY - 2, w: 144, h: 10, main: false, oneWay: true, anchorRight: true },
        { x: 232, y: baseY - 48, w: 176, h: 10, main: false, oneWay: true },
        { x: WALL_L, y: baseY - 96, w: 124, h: 10, main: false, oneWay: true, anchorLeft: true },
        { x: WALL_R - 124, y: baseY - 96, w: 124, h: 10, main: false, oneWay: true, anchorRight: true },
      );
      stairs.push(
        { xLeft: WALL_L + 138, yLeft: baseY - 2, xRight: 240, yRight: baseY - 48, steps: 10 },
        { xLeft: 400, yLeft: baseY - 48, xRight: WALL_R - 138, yRight: baseY - 2, steps: 10 },
        { xLeft: WALL_L + 120, yLeft: baseY - 96, xRight: 248, yRight: baseY - 48, steps: 10 },
        { xLeft: 392, yLeft: baseY - 48, xRight: WALL_R - 120, yRight: baseY - 96, steps: 10 },
      );
      windows.push(
        { cx: 320, topY: baseY - 134, w: 84, h: 84, isRose: true },
        { cx: 180, topY: baseY - 130, w: 44, h: 98, isRose: false },
        { cx: 460, topY: baseY - 130, w: 44, h: 98, isRose: false },
      );
      // Twin adapted gallery paintings flanking rose gallery (NO banners on this tier!)
      galleryPaintings.push(
        { x: 94, y: baseY - 70, artIndex: artBase % 9 },
        { x: 514, y: baseY - 70, artIndex: (artBase + 1) % 9 },
      );
    }

    torches.push(
      { x: WALL_L + 14, y: baseY - 36, phase: tierIndex * 1.1 },
      { x: WALL_R - 14, y: baseY - 36, phase: tierIndex * 1.9 + 1.4 },
      { x: WALL_L + 14, y: baseY - 126, phase: tierIndex * 0.7 + 2.6 },
      { x: WALL_R - 14, y: baseY - 126, phase: tierIndex * 1.5 + 0.8 },
    );

    const midPlat = platforms[2];
    if (midPlat) {
      chains.push(
        { x: midPlat.x + 24, y: midPlat.y + 10, len: 18 + (tierIndex % 3) * 8, phase: tierIndex * 1.2 },
        { x: midPlat.x + midPlat.w - 24, y: midPlat.y + 10, len: 20 + ((tierIndex + 1) % 3) * 7, phase: tierIndex * 0.8 + 2.2 },
      );
      candles.push(
        { x: midPlat.x + 12, y: midPlat.y, h: 5 + (tierIndex % 3) },
        { x: midPlat.x + midPlat.w - 14, y: midPlat.y, h: 4 + ((tierIndex + 1) % 3) },
      );
    }
  }

  const data: TowerTierData = {
    tierIndex,
    platforms,
    stairs,
    torches,
    banners,
    chains,
    candles,
    windows,
    galleryPaintings,
  };
  tierCache.set(tierIndex, data);
  return data;
}

export function getVisibleTowerGeometry(scrollY: number): {
  platforms: TowerPlatform[];
  stairs: TowerStair[];
} {
  const minTier = Math.max(0, Math.floor((FLOOR_Y - (scrollY + RH)) / TIER_H) - 1);
  const maxTier = Math.max(0, Math.ceil((FLOOR_Y - scrollY + RH) / TIER_H) + 1);
  const platforms: TowerPlatform[] = [];
  const stairs: TowerStair[] = [];
  for (let t = minTier; t <= maxTier; t++) {
    const tier = getTowerTier(t);
    platforms.push(...tier.platforms);
    stairs.push(...tier.stairs);
  }
  return { platforms, stairs };
}

// =========================================================================
// 2. LOOPING VAN GOGH COLOR CYCLE + LIVE PSYCHEDELIC WINDOW SKY
// =========================================================================
type RGB = [number, number, number];

interface CyclePaletteDef {
  baseBg: RGB;
  stops: [RGB, RGB, RGB, RGB, RGB, RGB, RGB]; // dark crest -> warm luminous highlight
  starCore: RGB;
  starHalo: RGB;
  rayOuter: RGB;
  rayMid: RGB;
  rayCore: RGB;
  mote: RGB;
  sceneryWash: RGB;
}

interface SampledCyclePalette {
  baseBg: string;
  stops: [string, string, string, string, string, string, string];
  starCore: string;
  starHalo: string;
  rayOuterRgb: RGB;
  rayMidRgb: RGB;
  rayCoreRgb: RGB;
  moteRgb: RGB;
  sceneryWashRgb: RGB;
}

// 4 cohesive painterly gothic palettes that smoothly transition & loop back to Crimson
const CYCLE_PALETTES: CyclePaletteDef[] = [
  // 0: Crimson Van Gogh (original signature blood-red sky)
  {
    baseBg: [36, 4, 12],
    stops: [
      [30, 4, 11],
      [62, 8, 22],
      [102, 13, 32],
      [154, 20, 46],
      [212, 32, 56],
      [255, 76, 54],
      [255, 184, 108],
    ],
    starCore: [255, 202, 124],
    starHalo: [255, 92, 66],
    rayOuter: [228, 42, 64],
    rayMid: [188, 28, 52],
    rayCore: [255, 128, 92],
    mote: [255, 198, 152],
    sceneryWash: [148, 24, 42],
  },
  // 1: Violet Eclipse (bruised plum & spectral lavender)
  {
    baseBg: [20, 6, 32],
    stops: [
      [18, 5, 28],
      [42, 12, 66],
      [70, 22, 105],
      [109, 36, 156],
      [156, 60, 212],
      [214, 96, 252],
      [246, 192, 255],
    ],
    starCore: [248, 212, 255],
    starHalo: [188, 88, 255],
    rayOuter: [168, 62, 232],
    rayMid: [122, 36, 178],
    rayCore: [228, 152, 255],
    mote: [232, 192, 255],
    sceneryWash: [98, 34, 148],
  },
  // 2: Starry Night Cobalt-Teal (classic Van Gogh midnight blue)
  {
    baseBg: [4, 13, 28],
    stops: [
      [4, 12, 26],
      [9, 30, 58],
      [14, 52, 92],
      [24, 82, 135],
      [38, 120, 182],
      [76, 180, 228],
      [255, 228, 148],
    ],
    starCore: [255, 236, 168],
    starHalo: [84, 188, 242],
    rayOuter: [58, 152, 224],
    rayMid: [34, 98, 168],
    rayCore: [152, 222, 255],
    mote: [216, 238, 255],
    sceneryWash: [24, 76, 128],
  },
  // 3: Burnt Amber / Copper Dusk (aged rust & molten candlelight)
  {
    baseBg: [28, 11, 5],
    stops: [
      [26, 9, 4],
      [56, 22, 8],
      [92, 38, 14],
      [138, 59, 20],
      [189, 90, 30],
      [237, 142, 52],
      [255, 224, 160],
    ],
    starCore: [255, 232, 172],
    starHalo: [248, 142, 52],
    rayOuter: [232, 128, 48],
    rayMid: [182, 78, 28],
    rayCore: [255, 198, 112],
    mote: [255, 222, 168],
    sceneryWash: [138, 62, 22],
  },
];

const CYCLE_ALTITUDE_PX = 4400; // Wide monumental climb: 1100px per color zone, full loop back to crimson every 4400px

function lerpRgb(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function rgbStr(c: RGB): string {
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function rgbaStr(c: RGB, alpha: number): string {
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha.toFixed(3)})`;
}

export function sampleColorCycleByAltitude(worldY: number): SampledCyclePalette {
  const n = CYCLE_PALETTES.length;
  // Altitude starts at 0 at FLOOR_Y and increases smoothly as you climb upward (negative worldY)
  const altitude = Math.max(0, FLOOR_Y - worldY);
  const phase = (altitude % CYCLE_ALTITUDE_PX) / CYCLE_ALTITUDE_PX;
  const scaled = phase * n;
  const idxA = Math.floor(scaled) % n;
  const idxB = (idxA + 1) % n;
  const rawT = scaled - Math.floor(scaled);
  // Pure continuous cosine glide with no flat plateau so tones shift gradually the whole way up
  const t = 0.5 - 0.5 * Math.cos(rawT * Math.PI);

  const a = CYCLE_PALETTES[idxA];
  const b = CYCLE_PALETTES[idxB];

  return {
    baseBg: rgbStr(lerpRgb(a.baseBg, b.baseBg, t)),
    stops: [
      rgbStr(lerpRgb(a.stops[0], b.stops[0], t)),
      rgbStr(lerpRgb(a.stops[1], b.stops[1], t)),
      rgbStr(lerpRgb(a.stops[2], b.stops[2], t)),
      rgbStr(lerpRgb(a.stops[3], b.stops[3], t)),
      rgbStr(lerpRgb(a.stops[4], b.stops[4], t)),
      rgbStr(lerpRgb(a.stops[5], b.stops[5], t)),
      rgbStr(lerpRgb(a.stops[6], b.stops[6], t)),
    ],
    starCore: rgbaStr(lerpRgb(a.starCore, b.starCore, t), 0.88),
    starHalo: rgbaStr(lerpRgb(a.starHalo, b.starHalo, t), 0.48),
    rayOuterRgb: lerpRgb(a.rayOuter, b.rayOuter, t),
    rayMidRgb: lerpRgb(a.rayMid, b.rayMid, t),
    rayCoreRgb: lerpRgb(a.rayCore, b.rayCore, t),
    moteRgb: lerpRgb(a.mote, b.mote, t),
    sceneryWashRgb: lerpRgb(a.sceneryWash, b.sceneryWash, t),
  };
}

function traceRoundedChamberClip(g: CanvasRenderingContext2D): void {
  const rad = 26;
  g.beginPath();
  g.moveTo(WALL_L + rad, 0);
  g.lineTo(WALL_R - rad, 0);
  g.arcTo(WALL_R, 0, WALL_R, rad, rad);
  g.lineTo(WALL_R, RH - rad);
  g.arcTo(WALL_R, RH, WALL_R - rad, RH, rad);
  g.lineTo(WALL_L + rad, RH);
  g.arcTo(WALL_L, RH, WALL_L, RH - rad, rad);
  g.lineTo(WALL_L, rad);
  g.arcTo(WALL_L, 0, WALL_L + rad, 0, rad);
  g.closePath();
}

function drawVanGoghSkyInWindow(
  g: CanvasRenderingContext2D,
  win: TowerWindow,
  screenTopY: number,
  timeSec: number,
  cycle: SampledCyclePalette,
): void {
  const { cx, w, h, isRose } = win;
  const x0 = Math.round(cx - w / 2);
  const y0 = Math.round(screenTopY);
  if (y0 > RH + 10 || y0 + h < -10) return;

  g.save();
  g.beginPath();
  if (isRose) {
    g.arc(cx, y0 + h / 2, Math.min(w, h) / 2 - 2, 0, Math.PI * 2);
  } else {
    const r = w / 2;
    g.moveTo(x0, y0 + h);
    g.lineTo(x0, y0 + r);
    g.quadraticCurveTo(x0, y0, cx, y0);
    g.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
    g.lineTo(x0 + w, y0 + h);
    g.closePath();
  }
  g.clip();

  // Base shifting gothic canvas
  g.fillStyle = cycle.baseBg;
  g.fillRect(x0, y0, w, h);

  // Live liquid undulating brushstroke grid (Van Gogh meets psychedelic shifting waves!)
  const cell = 3;
  const startY = Math.max(0, y0);
  const endY = Math.min(RH, y0 + h);
  const startX = Math.max(WALL_L, x0);
  const endX = Math.min(WALL_R, x0 + w);

  for (let py = startY; py < endY; py += cell) {
    const wy = py - y0;
    for (let px = startX; px < endX; px += cell) {
      const wx = px - x0;
      // Layered liquid wave warp + hypnotic spiral vortex centered subtly inside the glass
      const dx = (px - cx) / Math.max(12, w * 0.5);
      const dy = (py - (y0 + h * 0.42)) / Math.max(12, h * 0.5);
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);

      const swirl = Math.sin(r * 6.5 - timeSec * 2.5 + ang * 2.0 + Math.sin(wy * 0.08 + timeSec * 1.8) * 1.4);
      const liquid = Math.sin(wx * 0.14 + Math.cos(wy * 0.11 - timeSec * 2.1) * 2.2 + timeSec * 1.6);
      const v = swirl * 0.58 + liquid * 0.42;

      let col: string;
      if (v > 0.72) col = cycle.stops[6];
      else if (v > 0.46) col = cycle.stops[5];
      else if (v > 0.22) col = cycle.stops[4];
      else if (v > -0.05) col = cycle.stops[3];
      else if (v > -0.35) col = cycle.stops[2];
      else if (v > -0.65) col = cycle.stops[1];
      else col = cycle.stops[0];

      // Slight horizontal dash offset following wave flow for authentic impasto oil brushwork
      const shiftX = Math.round(Math.sin(py * 0.09 + timeSec * 2.2) * 1.4);
      g.fillStyle = col;
      g.fillRect(px + shiftX, py, cell + 1, cell - 1);
    }
  }

  // Pulsing swirling star halos floating inside the shifting Van Gogh sky
  const starY = y0 + Math.round(h * 0.36 + Math.sin(timeSec * 1.6 + cx) * 5);
  const starX = cx + Math.round(Math.cos(timeSec * 1.1 + y0 * 0.05) * 6);
  const haloR = Math.round(6 + Math.sin(timeSec * 3.1) * 2);
  g.fillStyle = cycle.starCore;
  g.fillRect(starX - 2, starY - 2, 4, 4);
  g.fillStyle = cycle.starHalo;
  g.fillRect(starX - haloR, starY - 1, haloR * 2, 2);
  g.fillRect(starX - 1, starY - haloR, 2, haloR * 2);

  // Dark Gothic iron tracery mullions over the glowing swirling paint
  g.fillStyle = PAL.ironDark;
  if (isRose) {
    const cy = y0 + h / 2;
    const rad = Math.min(w, h) / 2 - 2;
    for (let a = 0; a < 8; a++) {
      const aRad = (a / 8) * Math.PI * 2;
      for (let d = 5; d < rad; d += 2) {
        g.fillRect(Math.round(cx + Math.cos(aRad) * d) - 1, Math.round(cy + Math.sin(aRad) * d) - 1, 2, 2);
      }
    }
    g.strokeStyle = PAL.ironDark;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(cx, cy, rad * 0.36, 0, Math.PI * 2);
    g.stroke();
  } else {
    g.fillRect(cx - 1, y0, 2, h);
    for (let my = y0 + Math.round(w * 0.55); my < y0 + h; my += 20) {
      g.fillRect(x0, my, w, 2);
    }
  }

  g.restore();

  // Muted carved rounded Gothic stone window frame & sill
  g.strokeStyle = PAL.stoneEdge;
  g.lineWidth = 3;
  g.beginPath();
  if (isRose) {
    g.arc(cx, y0 + h / 2, Math.min(w, h) / 2 - 1, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = PAL.goldDark;
    g.lineWidth = 1;
    g.beginPath();
    g.arc(cx, y0 + h / 2, Math.min(w, h) / 2 + 2, 0, Math.PI * 2);
    g.stroke();
  } else {
    const r = w / 2;
    g.moveTo(x0, y0 + h);
    g.lineTo(x0, y0 + r);
    g.quadraticCurveTo(x0, y0, cx, y0);
    g.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
    g.lineTo(x0 + w, y0 + h);
    g.stroke();

    // Damp stain under stone sill
    g.fillStyle = PAL.stoneLit;
    g.fillRect(x0 - 5, y0 + h, w + 10, 4);
    g.fillStyle = PAL.stoneDark;
    g.fillRect(x0 - 5, y0 + h + 4, w + 10, 2);
    g.fillStyle = PAL.goldDark;
    g.fillRect(x0 - 3, y0 + h + 1, w + 6, 1);

    for (let sx = x0; sx < x0 + w; sx += 7) {
      const len = 5 + Math.floor(hash1(sx * 13 + y0) * 14);
      g.fillStyle = 'rgba(12, 10, 14, 0.55)';
      g.fillRect(sx, y0 + h + 6, 2, len);
    }
  }
}

// =========================================================================
// 3. FRAMED VOLUMETRIC GOD-RAYS (CLIPPED TO EXACT ARCH/ROSE OPENING)
// =========================================================================
function drawVolumetricWindowRays(
  g: CanvasRenderingContext2D,
  win: TowerWindow,
  screenTopY: number,
  timeSec: number,
  cycle: SampledCyclePalette,
): void {
  const { cx, w, h, isRose } = win;
  const x0 = Math.round(cx - w / 2);
  const y0 = Math.round(screenTopY);
  const rayDrop = isRose ? 96 : 108;
  const endY = y0 + h + rayDrop;
  if (y0 > RH + 10 || endY < -10) return;

  const pulse = 0.88 + 0.12 * Math.sin(timeSec * 1.4 + cx * 0.05);
  // Subtle diagonal tilt toward tower interior
  const slant = cx < 320 ? 34 : cx > 320 ? -34 : 18;
  const spread = isRose ? 28 : 22;

  const ix0 = x0 + 2;
  const ix1 = x0 + w - 2;
  const iw = Math.max(4, ix1 - ix0);
  const iy0 = y0 + 2;
  const iyBot = y0 + h - 1;
  const archR = w / 2;
  const cyRose = y0 + h / 2;
  const roseRad = Math.max(4, Math.min(w, h) / 2 - 2);

  g.save();
  // 1) Never leak past the rounded tower chamber walls or corner vignette
  traceRoundedChamberClip(g);
  g.clip();

  // 2) Exact window-to-floor ray envelope so zero light pokes outside arches or rose frames!
  g.beginPath();
  if (isRose) {
    // Upper half traces strictly along the inner rose circle (PI -> 0 clockwise over top)
    g.arc(cx, cyRose, roseRad, Math.PI, 0, false);
    // Lower shaft projects cleanly downward from circle equators into the chamber
    g.lineTo(cx + roseRad + Math.max(0, slant) + spread, endY);
    g.lineTo(cx - roseRad + Math.min(0, slant) - spread, endY);
    g.closePath();
  } else {
    // Upper half traces strictly along the inner Gothic arch opening
    const shoulderY = y0 + Math.round(archR);
    g.moveTo(ix0, iyBot);
    g.lineTo(ix0, shoulderY);
    g.quadraticCurveTo(ix0, iy0, cx, iy0);
    g.quadraticCurveTo(ix1, iy0, ix1, shoulderY);
    g.lineTo(ix1, iyBot);
    // From the sill downward, the beam expands smoothly along slant toward the floor
    g.lineTo(ix1 + slant + spread * (slant >= 0 ? 1 : 0.35), endY);
    g.lineTo(ix0 + slant - spread * (slant <= 0 ? 1 : 0.35), endY);
    g.closePath();
  }
  g.clip();

  g.globalCompositeOperation = 'screen';

  // Start gradient right from the top of the real window opening down to the floor end
  const gradStartY = isRose ? cyRose - roseRad : iy0;
  const grad = g.createLinearGradient(cx, gradStartY, cx + slant, endY);
  grad.addColorStop(0, rgbaStr(cycle.rayCoreRgb, 0.16 * pulse));
  grad.addColorStop(0.28, rgbaStr(cycle.rayOuterRgb, 0.28 * pulse));
  grad.addColorStop(0.62, rgbaStr(cycle.rayMidRgb, 0.16 * pulse));
  grad.addColorStop(0.88, rgbaStr(cycle.rayMidRgb, 0.06 * pulse));
  grad.addColorStop(1, rgbaStr(cycle.rayMidRgb, 0));

  g.fillStyle = grad;
  g.fillRect(WALL_L, Math.max(0, gradStartY), SHAFT_W, Math.min(RH, endY) - Math.max(0, gradStartY));

  // Split mullion god-ray streaks strictly inside the clipped opening-to-floor cone
  const rayOffsets = isRose ? [-0.28, 0, 0.28] : [-0.24, 0.24];
  const paneStartY = isRose ? cyRose - roseRad * 0.4 : y0 + Math.round(archR * 0.85);
  for (let ri = 0; ri < rayOffsets.length; ri++) {
    const off = rayOffsets[ri] * iw;
    const beamW = isRose ? iw * 0.16 : iw * 0.20;
    const beamEndY = endY - (ri === 1 && isRose ? 4 : 14);
    const beamGrad = g.createLinearGradient(cx + off, paneStartY, cx + off + slant * 0.9, beamEndY);
    beamGrad.addColorStop(0, rgbaStr(cycle.rayCoreRgb, 0.22 * pulse));
    beamGrad.addColorStop(0.45, rgbaStr(cycle.rayOuterRgb, 0.12 * pulse));
    beamGrad.addColorStop(1, rgbaStr(cycle.rayOuterRgb, 0));

    g.fillStyle = beamGrad;
    g.beginPath();
    g.moveTo(cx + off - beamW * 0.5, paneStartY);
    g.lineTo(cx + off + beamW * 0.5, paneStartY);
    const sTop = isRose ? cyRose : iyBot;
    const topFrac = Math.max(0, Math.min(1, (sTop - paneStartY) / Math.max(1, beamEndY - paneStartY)));
    const endSlant = slant * (1 - topFrac * 0.15);
    g.lineTo(cx + off + beamW * 0.5 + endSlant + spread * 0.35, beamEndY);
    g.lineTo(cx + off - beamW * 0.5 + endSlant - spread * 0.25, beamEndY);
    g.closePath();
    g.fill();
  }

  // Subtle rim highlight flush across the exact inside width of arched window sills
  if (!isRose) {
    const sillGrad = g.createLinearGradient(cx, iyBot - 2, cx, iyBot + 16);
    sillGrad.addColorStop(0, rgbaStr(cycle.rayCoreRgb, 0.24 * pulse));
    sillGrad.addColorStop(1, rgbaStr(cycle.rayMidRgb, 0));
    g.fillStyle = sillGrad;
    g.fillRect(ix0, iyBot - 2, iw, 18);
  }

  g.globalCompositeOperation = 'source-over';

  // Shimmering dust motes floating strictly inside the clipped volumetric beam
  const totalLen = endY - paneStartY;
  for (let i = 0; i < 10; i++) {
    const mt = (timeSec * (0.11 + (i % 4) * 0.025) + i * 0.17 + hash1(cx + i)) % 1;
    const my = paneStartY + mt * totalLen * 0.88;
    const spreadNow = my <= iyBot ? 0 : ((my - iyBot) / Math.max(1, rayDrop)) * spread * 0.65;
    const mx = cx + slant * Math.max(0, mt - 0.25) + Math.sin(timeSec * 1.2 + i * 2.1 + cx) * (iw * 0.35 + spreadNow);
    const alpha = Math.sin(mt * Math.PI) * (i % 2 === 0 ? 0.68 : 0.48);
    g.fillStyle = i % 2 === 0 ? rgbaStr(cycle.moteRgb, alpha) : rgbaStr(cycle.rayCoreRgb, alpha);
    g.fillRect(Math.round(mx), Math.round(my), i % 5 === 0 ? 2 : 1, 1);
  }

  g.restore();
}

// =========================================================================
// 4. ADAPTED GOTHIC TRIPTYCH GALLERY PAINTINGS (9 UNIQUE ARTWORKS)
// =========================================================================
function drawGalleryPainting(
  g: CanvasRenderingContext2D,
  gp: TowerGalleryPainting,
  sy: number,
): void {
  const pw = GALLERY_W;
  const ph = GALLERY_H;
  if (sy < -40 || sy > RH + 40) return;

  const x = Math.round(gp.x);
  const y = Math.round(sy);

  // Subtle iron wall nail & muted antique hanging wire
  drawRect(g, x + Math.floor(pw / 2) - 1, y - 6, 2, 2, PAL.ironLit);
  g.strokeStyle = PAL.goldDark;
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x + Math.floor(pw / 2), y - 5);
  g.lineTo(x + 4, y - 2);
  g.moveTo(x + Math.floor(pw / 2), y - 5);
  g.lineTo(x + pw - 4, y - 2);
  g.stroke();

  // Drop shadow on weathered stone behind frame
  g.fillStyle = 'rgba(0, 0, 0, 0.55)';
  g.fillRect(x + 2, y + 2, pw + 6, ph + 6);

  // Tarnished antique bronze carved frame matching the game's Renaissance portraits
  drawRect(g, x - 3, y - 3, pw + 6, ph + 6, PAL.goldDark);
  drawRect(g, x - 2, y - 2, pw + 4, ph + 4, PAL.goldMid);
  drawRect(g, x - 1, y - 1, pw + 2, ph + 2, '#110d12');
  drawRect(g, x - 3, y - 3, pw + 6, 1, PAL.goldLit);
  drawRect(g, x - 3, y - 3, 1, ph + 6, PAL.goldLit);

  // Subtle checkered corner rosettes echoing the original triptych frames in muted bronze
  const corners: Array<[number, number]> = [
    [x - 4, y - 4],
    [x + pw + 1, y - 4],
    [x - 4, y + ph + 1],
    [x + pw + 1, y + ph + 1],
  ];
  for (const [cx, cy] of corners) {
    drawRect(g, cx, cy, 3, 3, PAL.goldDark);
    drawRect(g, cx, cy, 1, 1, PAL.goldHi);
    drawRect(g, cx + 2, cy, 1, 1, PAL.goldLit);
    drawRect(g, cx + 1, cy + 1, 1, 1, PAL.goldMid);
    drawRect(g, cx, cy + 2, 1, 1, PAL.goldLit);
    drawRect(g, cx + 2, cy + 2, 1, 1, PAL.goldDark);
  }

  // Draw the adapted pixel-art triptych panel (or subtle dark canvas while image loads)
  const art = getGalleryPaintingCanvas(gp.artIndex);
  if (art) {
    g.drawImage(art, x, y, pw, ph);
  } else {
    drawRect(g, x, y, pw, ph, '#120e15');
  }

  // Faint aged oil varnish edge vignette inside frame
  g.strokeStyle = 'rgba(14, 10, 14, 0.42)';
  g.lineWidth = 1;
  g.strokeRect(x + 0.5, y + 0.5, pw - 1, ph - 1);
}

// =========================================================================
// 5. WEATHERED CRACKED MASONRY & ROUNDED TOWER WALLS
// =========================================================================
function drawRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string): void {
  g.fillStyle = col;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawStoneWallRegion(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  worldYOffset: number,
  isDarkWall = false,
): void {
  const rowH = 10;
  const startRow = Math.floor((y + worldYOffset) / rowH);
  const endRow = Math.ceil((y + h + worldYOffset) / rowH);

  g.fillStyle = isDarkWall ? PAL.wallDeep : PAL.stoneDark;
  g.fillRect(x, y, w, h);

  for (let r = startRow; r <= endRow; r++) {
    const sy = r * rowH - worldYOffset;
    const drawY = Math.max(y, sy);
    const drawH = Math.min(y + h, sy + rowH) - drawY;
    if (drawH <= 0) continue;
    const stagger = (Math.abs(r) % 2) * 10;

    g.fillStyle = isDarkWall ? PAL.wallDark : '#0b0a0e';
    g.fillRect(x, drawY, w, 1);

    for (let bx = x - stagger; bx < x + w; bx += 20) {
      const cx = Math.max(x, bx);
      const cw = Math.min(x + w, bx + 20) - cx;
      if (cw <= 1) continue;
      const bi = Math.floor(bx / 20);
      const n = hash1(r * 73 + bi * 19);

      if (isDarkWall) {
        g.fillStyle = n > 0.65 ? PAL.wallLit : n > 0.25 ? PAL.wallMid : PAL.wallDeep;
      } else {
        g.fillStyle = n > 0.72 ? '#25212c' : n > 0.28 ? '#1b1821' : '#15131a';
      }
      g.fillRect(cx + 1, drawY + 1, Math.max(1, cw - 1), Math.max(1, drawH - 1));

      // Subtle worn top chip / highlight
      if (drawH > 3 && n > 0.55) {
        g.fillStyle = isDarkWall ? PAL.wallEdge : PAL.stoneLit;
        g.fillRect(cx + 2, drawY + 1, Math.max(1, Math.floor(cw * 0.45)), 1);
      }

      // Cracked bricks ("tijolos rachados e estética de gasto")
      if (n < 0.22 && cw >= 10 && drawH >= 5) {
        const crackX = cx + 4 + Math.floor(hash1(r * 13 + bi * 41) * (cw - 8));
        g.fillStyle = PAL.crackDark;
        g.fillRect(crackX, drawY + 1, 1, 3);
        g.fillRect(crackX + 1, drawY + 3, 1, 3);
        if (n < 0.11) {
          g.fillRect(crackX - 1, drawY + 5, 1, 2);
          g.fillStyle = PAL.stoneLit;
          g.fillRect(crackX + 2, drawY + 3, 1, 2); // chipped stone rim next to crack
        }
      }

      // Subtle aged moss / soot patches along damp joints
      if (n > 0.87 && cw >= 8) {
        g.fillStyle = n > 0.93 ? PAL.mossMid : PAL.mossDark;
        g.fillRect(cx + 1, drawY + drawH - 2, Math.min(5, cw - 2), 2);
      }
    }
  }
}

function drawRoundedTowerWalls(g: CanvasRenderingContext2D, worldOffsetY: number): void {
  const wallThick = 36;
  const outerL = WALL_L - wallThick;

  drawRect(g, 0, 0, WALL_L, RH, PAL.outerVoid);
  drawRect(g, WALL_R, 0, RW - WALL_R, RH, PAL.outerVoid);

  drawStoneWallRegion(g, outerL, 0, wallThick, RH, worldOffsetY, true);
  drawStoneWallRegion(g, WALL_R, 0, wallThick, RH, worldOffsetY, true);

  // Cylindrical curvature depth shading
  const shadeW = wallThick - 2;
  for (let i = 0; i < shadeW; i++) {
    const t = i / shadeW;
    const alpha = Math.pow(1 - t, 1.5) * 0.88;
    g.fillStyle = `rgba(6, 5, 8, ${alpha.toFixed(3)})`;
    g.fillRect(outerL + i, 0, 1, RH);
    g.fillRect(WALL_R + wallThick - 1 - i, 0, 1, RH);
  }

  // Crisp worn inner stone rim ribs
  drawRect(g, WALL_L - 6, 0, 6, RH, PAL.wallLit);
  drawRect(g, WALL_L - 2, 0, 2, RH, PAL.wallRim);
  drawRect(g, WALL_R, 0, 6, RH, PAL.wallLit);
  drawRect(g, WALL_R, 0, 2, RH, PAL.wallRim);

  // Horizontal weathered stone bands repeating endlessly upward
  const bandStep = 76;
  const firstBand = Math.floor(worldOffsetY / bandStep) * bandStep;
  for (let wy = firstBand; wy <= worldOffsetY + RH + bandStep; wy += bandStep) {
    const sy = wy - worldOffsetY;
    if (sy < -10 || sy > RH + 10) continue;
    drawRect(g, outerL, sy, wallThick + 2, 4, PAL.stoneEdge);
    drawRect(g, outerL, sy + 4, wallThick + 2, 2, PAL.ironDark);
    drawRect(g, WALL_L - 10, sy + 1, 8, 2, PAL.goldDark);

    drawRect(g, WALL_R - 2, sy, wallThick + 2, 4, PAL.stoneEdge);
    drawRect(g, WALL_R - 2, sy + 4, wallThick + 2, 2, PAL.ironDark);
    drawRect(g, WALL_R + 2, sy + 1, 8, 2, PAL.goldDark);
  }
}

function drawRoundedFloorCorners(g: CanvasRenderingContext2D, floorScreenY: number): void {
  if (floorScreenY < -24 || floorScreenY > RH + 40) return;
  const rad = 18;
  for (let dy = 0; dy < rad; dy++) {
    const span = Math.round(rad - Math.sqrt(Math.max(0, rad * rad - (rad - dy) * (rad - dy))));
    if (span <= 0) continue;
    drawRect(g, WALL_L, floorScreenY - rad + dy, span, 1, PAL.stoneMid);
    drawRect(g, WALL_L + span - 2, floorScreenY - rad + dy, 2, 1, PAL.stoneEdge);
    drawRect(g, WALL_R - span, floorScreenY - rad + dy, span, 1, PAL.stoneMid);
    drawRect(g, WALL_R - span, floorScreenY - rad + dy, 2, 1, PAL.stoneEdge);
  }
}

function drawIntegratedPlatform(g: CanvasRenderingContext2D, p: TowerPlatform, sy: number): void {
  const { x, w, h, anchorLeft, anchorRight } = p;
  if (sy < -26 || sy > RH + 26) return;

  drawRect(g, x, sy, w, h, PAL.stoneMid);
  drawRect(g, x, sy, w, 2, PAL.stoneEdge);
  drawRect(g, x, sy + 2, w, 1, PAL.goldMid);
  drawRect(g, x + 2, sy + 2, Math.max(0, w - 4), 1, PAL.goldLit);
  drawRect(g, x, sy + h - 2, w, 2, PAL.stoneDark);

  for (let bx = 10; bx < w - 6; bx += 16) {
    drawRect(g, x + bx, sy + 3, 1, h - 5, PAL.stoneDark);
    if (hash1(bx * 7 + Math.round(p.y)) < 0.25) {
      // Hairline crack across platform stone
      drawRect(g, x + bx + 4, sy + 3, 1, 3, PAL.crackDark);
      drawRect(g, x + bx + 5, sy + 5, 1, 3, PAL.crackDark);
    }
  }

  // Curved masonry corbel brackets integrating platform into curved walls
  if (anchorLeft) {
    for (let dy = 0; dy < 16; dy++) {
      const cw = Math.round(18 * (1 - dy / 16));
      drawRect(g, WALL_L, sy + h + dy, cw, 1, dy % 4 === 0 ? PAL.stoneDark : PAL.stoneMid);
      drawRect(g, WALL_L + cw - 2, sy + h + dy, 2, 1, PAL.stoneEdge);
    }
    drawRect(g, WALL_L, sy + h - 1, 20, 2, PAL.goldDark);
  }
  if (anchorRight) {
    for (let dy = 0; dy < 16; dy++) {
      const cw = Math.round(18 * (1 - dy / 16));
      drawRect(g, WALL_R - cw, sy + h + dy, cw, 1, dy % 4 === 0 ? PAL.stoneDark : PAL.stoneMid);
      drawRect(g, WALL_R - cw, sy + h + dy, 2, 1, PAL.stoneEdge);
    }
    drawRect(g, WALL_R - 20, sy + h - 1, 20, 2, PAL.goldDark);
  }

  // Wrought-iron underside support brackets
  for (let ax = 18; ax < w - 20; ax += 38) {
    const bx = x + ax;
    const by = sy + h;
    drawRect(g, bx, by, 10, 2, PAL.ironMid);
    drawRect(g, bx + 1, by + 2, 2, 8, PAL.ironDark);
    drawRect(g, bx + 7, by + 2, 2, 5, PAL.ironDark);
    drawRect(g, bx + 4, by + 4, 2, 2, PAL.goldDark);
  }

  // Delicate weathered spear railings
  const railTop = sy - 9;
  for (let rx = 8; rx < w - 8; rx += 9) {
    if (rx > w * 0.36 && rx < w * 0.64) continue;
    const snapped = ((rx * 5 + Math.abs(Math.round(p.y))) % 17) === 0;
    const spearH = snapped ? 5 : 9;
    drawRect(g, x + rx, sy - spearH, 2, spearH, PAL.ironDark);
    drawRect(g, x + rx, sy - spearH, 1, spearH, PAL.ironMid);
    if (!snapped) {
      drawRect(g, x + rx, railTop - 1, 1, 1, PAL.goldMid);
      if (rx + 9 < w - 8 && !(rx + 9 > w * 0.36 && rx + 9 < w * 0.64)) {
        drawRect(g, x + rx, railTop + 3, 9, 1, PAL.ironMid);
      }
    }
  }
}

// =========================================================================
// 6. DETAILED GENTLE VICTORIAN GOTHIC STAIRCASES
// =========================================================================
function drawOrnateStaircase(g: CanvasRenderingContext2D, st: TowerStair, scrollY: number): void {
  const syL = st.yLeft - scrollY;
  const syR = st.yRight - scrollY;
  if (Math.max(syL, syR) < -28 || Math.min(syL, syR) > RH + 28) return;

  const dx = st.xRight - st.xLeft;
  const dy = st.yRight - st.yLeft;
  const n = st.steps;

  // Under-shadow & continuous diagonal iron stringer beam supporting every step
  g.strokeStyle = PAL.ironDark;
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(st.xLeft, syL + 5);
  g.lineTo(st.xRight, syR + 5);
  g.stroke();

  g.strokeStyle = PAL.stoneEdge;
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(st.xLeft, syL + 3);
  g.lineTo(st.xRight, syR + 3);
  g.stroke();

  // Individual sculpted steps with rounded noses, plush muted carpet runner & gold nosing
  for (let i = 0; i < n; i++) {
    const f0 = i / n;
    const f1 = (i + 1) / n;
    const sx = Math.round(st.xLeft + dx * f0);
    const nextX = Math.round(st.xLeft + dx * f1);
    const sw = Math.max(10, nextX - sx + 2);
    const sy = Math.round(st.yLeft - scrollY + dy * ((f0 + f1) * 0.5));

    // Step stone body + underside shadow
    drawRect(g, sx, sy + 1, sw, 6, PAL.stoneDark);
    drawRect(g, sx, sy, sw, 5, PAL.stoneMid);
    drawRect(g, sx, sy, sw, 1, PAL.stoneEdge);

    // Subtle stone riser vertical crack on occasional steps
    if ((i + Math.round(st.xLeft)) % 5 === 0) {
      drawRect(g, sx + Math.floor(sw * 0.65), sy + 2, 1, 3, PAL.crackDark);
    }

    // Muted burgundy carpet strip + tarnished gold brass stair rod
    drawRect(g, sx + 1, sy, sw - 2, 2, PAL.carpetMid);
    drawRect(g, sx + 1, sy, sw - 2, 1, PAL.carpetLit);
    drawRect(g, sx + 1, sy + 2, sw - 2, 1, PAL.goldDark);
    drawRect(g, sx + 2, sy, 1, 1, PAL.goldMid);
    drawRect(g, sx + sw - 3, sy, 1, 1, PAL.goldMid);

    // Ornate wrought-iron baluster post with small brass collar
    const postX = sx + Math.floor(sw * 0.5);
    const isNewel = i === 0 || i === n - 1;
    const postH = isNewel ? 12 : 10;
    drawRect(g, postX, sy - postH, isNewel ? 3 : 2, postH, PAL.ironDark);
    drawRect(g, postX, sy - postH, 1, postH, PAL.ironLit);
    if (isNewel) {
      drawRect(g, postX - 1, sy - postH - 2, 5, 2, PAL.goldMid);
      drawRect(g, postX + 1, sy - postH - 3, 1, 1, PAL.goldHi);
    } else if (i % 2 === 0) {
      drawRect(g, postX, sy - Math.floor(postH * 0.5), 2, 1, PAL.goldDark);
    }
  }

  // Continuous sloped ornate iron handrail connecting all balusters
  g.strokeStyle = PAL.ironLit;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(st.xLeft + 2, syL - 10);
  g.lineTo(st.xRight - 2, syR - 10);
  g.stroke();

  g.strokeStyle = PAL.goldDark;
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(st.xLeft + 2, syL - 11);
  g.lineTo(st.xRight - 2, syR - 11);
  g.stroke();
}

function drawGroundFloorAndCarpet(g: CanvasRenderingContext2D, floorSy: number): void {
  if (floorSy > RH + 40 || floorSy < -40) return;

  drawStoneWallRegion(g, WALL_L, floorSy, SHAFT_W, RH - floorSy + 8, floorSy, false);
  drawRect(g, WALL_L, floorSy, SHAFT_W, 2, PAL.stoneEdge);

  const cLeft = WALL_L + 18;
  const cW = SHAFT_W - 36;
  drawRect(g, cLeft, floorSy - 1, cW, 2, PAL.goldMid);
  drawRect(g, cLeft + 2, floorSy - 1, cW - 4, 1, PAL.goldLit);
  drawRect(g, cLeft, floorSy + 1, cW, 7, PAL.carpetMid);
  drawRect(g, cLeft, floorSy + 8, cW, 2, PAL.goldDark);
  drawRect(g, cLeft, floorSy + 10, cW, 1, PAL.stoneDark);

  for (let tx = cLeft + 10; tx < cLeft + cW - 10; tx += 14) {
    drawRect(g, tx, floorSy + 2, 4, 4, PAL.carpetDark);
    drawRect(g, tx + 1, floorSy + 3, 1, 1, PAL.carpetLit);
    drawRect(g, tx + 2, floorSy + 3, 1, 1, PAL.goldMid);
  }

  // Flat weathered stone altar slab under the coffin
  drawRect(g, 276, floorSy - 4, 88, 4, PAL.stoneMid);
  drawRect(g, 276, floorSy - 4, 88, 1, PAL.stoneEdge);
  drawRect(g, 282, floorSy - 4, 76, 1, PAL.carpetLit);
  drawRect(g, 278, floorSy - 1, 84, 1, PAL.goldDark);
  drawRect(g, 294, floorSy - 3, 1, 3, PAL.crackDark);
}

// =========================================================================
// 7. DETAILED FLAT 2D COFFIN + SNAPPY REALISTIC GRAVITY/BOUNCE LID PHYSICS
// =========================================================================
function drawDetailed2DCoffinAndLid(
  g: CanvasRenderingContext2D,
  floorSy: number,
  localFrame: number,
  timeSec: number,
): void {
  const baseCX = 320;
  const baseY = floorSy - 4;
  const cw = 56;
  const ch = 18;

  // Snappy timeline + realistic ballistic projectile kinematics for the lid!
  let shakeX = 0;
  let lidOpen = false;
  let lidX = baseCX;
  let lidY = baseY - ch - 3;
  let lidAngle = 0;
  let smokePower = 0;
  let dustT = 0;

  if (localFrame >= 24 && localFrame < 42) {
    // Quick building tension tremor
    shakeX = localFrame % 2 === 0 ? -1 : 1;
    if (localFrame >= 33 && localFrame <= 35) {
      lidOpen = true;
      lidY = baseY - ch - (localFrame === 34 ? 7 : 5);
      lidAngle = -0.05;
      smokePower = 0.25;
    }
  } else if (localFrame >= 42 && localFrame < 50) {
    // Harder final rattle before launch
    shakeX = localFrame % 2 === 0 ? -1 : 1;
    smokePower = 0.35;
  } else if (localFrame >= 50) {
    // EXPLOSIVE projectile launch + fast gravity + crisp double bounce!
    lidOpen = true;
    const tSec = (localFrame - 50) / 12; // 12 FPS timeline base
    const vx = 78; // fast rightward kick (px/s)
    const vy0 = -295; // crisp strong upward burst (px/s)
    const grav = 1040; // snappy heavy wood gravity (px/s^2)
    const startY = baseY - ch - 3;
    const floorHitY = baseY - 3;

    // Exact time of first floor impact: y0 + vy0*t + 0.5*g*t^2 = floorHitY
    const dY = floorHitY - startY;
    const tHit1 = (-vy0 + Math.sqrt(Math.max(0, vy0 * vy0 + 2 * grav * dY))) / grav; // ~0.62s (~7.4 frames!)

    const bounceV1 = -(vy0 + grav * tHit1) * 0.34; // restitution bounce #1
    const tDur1 = (2 * Math.abs(bounceV1)) / grav;
    const tHit2 = tHit1 + tDur1;

    const bounceV2 = Math.abs(bounceV1) * 0.32; // tiny crisp settle bounce #2
    const tDur2 = (2 * bounceV2) / grav;
    const tSettle = tHit2 + tDur2;

    if (tSec <= tHit1) {
      lidX = baseCX + vx * tSec;
      lidY = startY + vy0 * tSec + 0.5 * grav * tSec * tSec;
      lidAngle = -0.42 * Math.sin((tSec / tHit1) * Math.PI * 0.7) + (tSec / tHit1) * 0.28;
      smokePower = 0.48 + (tSec / tHit1) * 0.52;
    } else if (tSec <= tHit2) {
      const bt = tSec - tHit1;
      lidX = baseCX + vx * tHit1 + vx * 0.38 * bt;
      lidY = floorHitY - Math.abs(bounceV1) * bt + 0.5 * grav * bt * bt;
      lidAngle = 0.26 - 0.14 * (bt / Math.max(0.01, tDur1));
      dustT = Math.min(1, bt / 0.48);
      smokePower = 1.0;
    } else if (tSec <= tSettle) {
      const bt = tSec - tHit2;
      const xAfter1 = baseCX + vx * tHit1 + vx * 0.38 * tDur1;
      lidX = xAfter1 + vx * 0.14 * bt;
      lidY = floorHitY - bounceV2 * bt + 0.5 * grav * bt * bt;
      lidAngle = 0.12 - 0.06 * (bt / Math.max(0.01, tDur2));
      dustT = Math.min(1, (tSec - tHit1) / 0.48);
      smokePower = 1.0;
    } else {
      const xFinal = baseCX + vx * tHit1 + vx * 0.38 * tDur1 + vx * 0.14 * tDur2;
      lidX = xFinal;
      lidY = floorHitY;
      lidAngle = 0.06;
      dustT = Math.min(1, (tSec - tHit1) / 0.48);
      smokePower = localFrame < 104 ? 0.94 : Math.max(0.28, 0.94 - (localFrame - 104) * 0.04);
    }
  }

  const bx = Math.round(baseCX - cw / 2 + shakeX);
  const by = Math.round(baseY - ch);
  if (by > RH + 60 || baseY < -60) return;

  // Ground contact shadow on carpet
  g.fillStyle = 'rgba(0, 0, 0, 0.55)';
  g.fillRect(bx - 2, baseY, cw + 4, 2);

  // Detailed flat 2D coffin body (no 3D perspective!)
  drawRect(g, bx - 1, by, cw + 2, ch + 1, PAL.cofOut);
  drawRect(g, bx, by + 1, cw, ch - 1, PAL.cofDark);
  // Subtle wood panel planks
  drawRect(g, bx + 1, by + 2, cw - 2, ch - 3, PAL.cofMid);
  drawRect(g, bx + 1, by + 2, cw - 2, 2, PAL.cofLit);
  drawRect(g, bx + 1, by + ch - 3, cw - 2, 2, PAL.cofDark);
  drawRect(g, bx + 2, by + 6, cw - 4, 1, PAL.cofDark);
  drawRect(g, bx + 2, by + 12, cw - 4, 1, PAL.cofDark);
  // Weathered wood highlight grain
  drawRect(g, bx + 5, by + 8, 9, 1, PAL.cofHi);
  drawRect(g, bx + 32, by + 4, 11, 1, PAL.cofLit);

  // Forged vertical iron reinforcement bands with brass rivets
  for (const bandOff of [6, 26, 46]) {
    drawRect(g, bx + bandOff, by + 1, 4, ch - 1, PAL.cofIronDark);
    drawRect(g, bx + bandOff + 1, by + 1, 2, ch - 1, PAL.cofIronMid);
    drawRect(g, bx + bandOff + 1, by + 2, 1, 2, PAL.cofIronLit);
    drawRect(g, bx + bandOff + 1, by + 3, 1, 1, PAL.goldMid);
    drawRect(g, bx + bandOff + 1, by + ch - 4, 1, 1, PAL.goldMid);
  }

  // Carved Gothic recessed side panels & antique brass drop-ring handles!
  for (const hx of [16, 36]) {
    drawRect(g, bx + hx - 3, by + 5, 10, 8, PAL.cofDark);
    drawRect(g, bx + hx - 2, by + 6, 8, 6, PAL.cofMid);
    // Brass plate & ring handle
    drawRect(g, bx + hx, by + 6, 4, 3, PAL.goldDark);
    drawRect(g, bx + hx + 1, by + 7, 2, 1, PAL.goldLit);
    drawRect(g, bx + hx, by + 9, 1, 3, PAL.goldMid);
    drawRect(g, bx + hx + 3, by + 9, 1, 3, PAL.goldMid);
    drawRect(g, bx + hx + 1, by + 11, 2, 1, PAL.goldDark);
  }

  // Small weathered corner iron plates
  drawRect(g, bx, by + 1, 2, 3, PAL.cofIronLit);
  drawRect(g, bx + cw - 2, by + 1, 2, 3, PAL.cofIronLit);
  drawRect(g, bx, by + ch - 3, 2, 3, PAL.cofIronDark);
  drawRect(g, bx + cw - 2, by + ch - 3, 2, 3, PAL.cofIronDark);

  // Pitch-black hollow interior cavity when opened ("dentro esta todo preto")
  if (lidOpen) {
    drawRect(g, bx + 2, by, cw - 4, 6, PAL.cofVoid);
    drawRect(g, bx + 1, by, 1, 5, PAL.cofHi);
    drawRect(g, bx + cw - 2, by, 1, 5, PAL.cofLit);
  }

  // Subtle mysterious smoke wisps drifting out of the black void
  if (smokePower > 0.02) {
    for (let i = 0; i < 16; i++) {
      const life = (timeSec * 0.5 + i * 0.14) % 1;
      const sx = baseCX + shakeX + Math.sin(timeSec * 2.2 + i * 1.4) * (10 + life * 16) + ((i % 3) - 1) * 9;
      const sy = by - life * (36 + smokePower * 24);
      const sz = Math.round(3 + life * 6);
      const alpha = Math.sin(life * Math.PI) * 0.22 * smokePower;
      if (alpha > 0.02) {
        g.fillStyle = i % 2 === 0
          ? `rgba(110, 96, 128, ${alpha.toFixed(3)})`
          : `rgba(68, 56, 82, ${alpha.toFixed(3)})`;
        g.fillRect(Math.round(sx - sz / 2), Math.round(sy - sz / 2), sz, Math.max(2, Math.round(sz * 0.65)));
      }
    }
  }

  // Detailed flat 2D coffin lid (snappy fast launch, rotation & bounces!)
  g.save();
  g.translate(Math.round(lidX + (localFrame < 50 ? shakeX : 0)), Math.round(lidY));
  g.rotate(lidAngle);
  drawRect(g, -30, -4, 60, 7, PAL.cofOut);
  drawRect(g, -29, -3, 58, 5, PAL.cofDark);
  drawRect(g, -28, -3, 56, 3, PAL.cofMid);
  drawRect(g, -28, -3, 56, 1, PAL.cofHi);
  // Lid iron straps & brass studs
  for (const lx of [-21, -2, 17]) {
    drawRect(g, lx, -3, 4, 5, PAL.cofIronMid);
    drawRect(g, lx + 1, -3, 1, 1, PAL.cofIronLit);
    drawRect(g, lx + 1, -1, 1, 1, PAL.goldMid);
  }
  // Ornate antique-gold crest cross on top center
  drawRect(g, -10, -2, 12, 1, PAL.goldMid);
  drawRect(g, -4, -3, 2, 3, PAL.goldLit);
  g.restore();

  // Sharp directional dust burst on lid landing impact
  if (dustT > 0 && dustT < 1) {
    for (let i = 0; i < 14; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const spread = (8 + (i % 4) * 9) * dustT;
      const dy = -Math.sin(dustT * Math.PI) * (5 + (i % 3) * 4);
      g.fillStyle = `rgba(145, 132, 152, ${((1 - dustT) * 0.8).toFixed(3)})`;
      g.fillRect(Math.round(lidX + side * spread), Math.round(baseY - 1 + dy), 2, 2);
    }
  }
}

// =========================================================================
// 8. SWAYING PROPS, TORCHES, CANDLES & AMBIENT PARTICLES
// =========================================================================
function drawBanner(g: CanvasRenderingContext2D, b: TowerBanner, sy: number, timeSec: number): void {
  if (sy < -40 || sy > RH + 10) return;
  const sway = Math.round(Math.sin(timeSec * 2.1 + b.phase) * 2);
  for (let row = 0; row < b.h; row += 2) {
    const off = Math.round(sway * (row / b.h));
    const trim = row > b.h - 8;
    const wNow = trim ? Math.max(2, b.w - (row - (b.h - 8))) : b.w;
    drawRect(
      g,
      b.x + off + Math.floor((b.w - wNow) / 2),
      sy + row,
      wNow,
      2,
      row % 4 === 0 ? PAL.bannerDark : PAL.bannerMid,
    );
    if (!trim) {
      drawRect(g, b.x + off, sy + row, 1, 2, PAL.goldDark);
      drawRect(g, b.x + off + wNow - 1, sy + row, 1, 2, PAL.goldDark);
    }
  }
  drawRect(g, b.x - 1, sy, b.w + 2, 2, PAL.goldMid);
}

function drawChain(g: CanvasRenderingContext2D, ch: TowerChain, sy: number, timeSec: number): void {
  if (sy < -50 || sy > RH + 10) return;
  const sway = Math.sin(timeSec * 2.4 + ch.phase) * 2.2;
  for (let d = 0; d < ch.len; d += 3) {
    const f = d / ch.len;
    const cx = Math.round(ch.x + sway * f * f);
    drawRect(g, cx, sy + d, 2, 2, (d / 3) % 2 === 0 ? PAL.ironLit : PAL.ironDark);
  }
}

function drawTorch(g: CanvasRenderingContext2D, t: TowerTorch, sy: number, timeSec: number): void {
  if (sy < -26 || sy > RH + 26) return;
  drawRect(g, t.x - 2, sy + 4, 4, 6, PAL.ironDark);
  drawRect(g, t.x - 1, sy + 4, 2, 5, PAL.ironMid);
  drawRect(g, t.x - 3, sy + 2, 6, 3, PAL.ironDark);
  drawRect(g, t.x - 2, sy + 2, 4, 2, PAL.goldDark);

  const flick = Math.sin(timeSec * 14 + t.phase) * 0.5 + Math.cos(timeSec * 22 + t.phase) * 0.5;
  const fh = 7 + Math.round(flick * 2.2);
  const fx = t.x + Math.round(Math.sin(timeSec * 10 + t.phase) * 0.8);

  g.save();
  g.globalAlpha = 0.07 + Math.max(0, flick) * 0.04;
  g.fillStyle = '#e07a34';
  g.fillRect(t.x - 16, sy - 14, 32, 32);
  g.globalAlpha = 0.11;
  g.fillStyle = '#f2cc7e';
  g.fillRect(t.x - 8, sy - 8, 16, 18);
  g.restore();

  drawRect(g, fx - 3, sy - fh + 4, 6, fh - 2, '#c73a2c');
  drawRect(g, fx - 2, sy - fh + 2, 4, fh - 1, '#eb8c3b');
  drawRect(g, fx - 1, sy - fh + 4, 2, Math.max(2, fh - 4), '#f7ebd0');
  drawRect(g, fx, sy - fh, 1, 1, flick > 0 ? '#eb8c3b' : '#c73a2c');

  const sparkLife = (timeSec * 1.15 + t.phase) % 1;
  const sx = t.x + Math.sin(sparkLife * 8 + t.phase) * 3;
  const spy = sy - 6 - sparkLife * 18;
  g.fillStyle = `rgba(242, 208, 134, ${((1 - sparkLife) * 0.78).toFixed(3)})`;
  g.fillRect(Math.round(sx), Math.round(spy), 1, 1);
}

function drawCandle(g: CanvasRenderingContext2D, c: TowerCandle, sy: number, timeSec: number): void {
  if (sy < -16 || sy > RH + 16) return;
  drawRect(g, c.x, sy - c.h, 2, c.h, '#b8aa96');
  const fl = Math.sin(timeSec * 16 + c.x) > 0 ? 1 : 0;
  drawRect(g, c.x, sy - c.h - 2 - fl, 1, 1, '#db8c3d');
  drawRect(g, c.x + 1, sy - c.h - 1, 1, 1, '#f0e2bd');
}

function drawAmbientParticles(
  g: CanvasRenderingContext2D,
  timeSec: number,
  scrollY: number,
): void {
  for (let i = 0; i < 42; i++) {
    const px = WALL_L + 10 + ((hash1(i * 17) * (SHAFT_W - 20) + Math.sin(timeSec * 0.9 + i) * 14 + SHAFT_W) % (SHAFT_W - 20));
    const speed = 9 + (i % 4) * 5;
    const rawY = hash1(i * 31) * RH - timeSec * speed - scrollY * 0.3;
    const py = ((rawY % RH) + RH) % RH;
    const pulse = 0.22 + 0.38 * Math.sin(timeSec * 3.1 + i);
    const pCycle = sampleColorCycleByAltitude(py + scrollY);
    g.save();
    g.globalAlpha = pulse;
    g.fillStyle = i % 3 === 0 ? rgbStr(pCycle.rayCoreRgb) : i % 3 === 1 ? rgbStr(pCycle.moteRgb) : '#7d728a';
    g.fillRect(Math.round(px), Math.round(py), 1, 1);
    g.restore();
  }
}

export function drawRoundedFrameVignette(g: CanvasRenderingContext2D): void {
  const rad = 26;
  g.fillStyle = PAL.outerVoid;

  for (let y = 0; y < rad; y++) {
    const dx = Math.round(rad - Math.sqrt(Math.max(0, rad * rad - (rad - y) * (rad - y))));
    if (dx > 0) {
      g.fillRect(WALL_L, y, dx, 1);
      g.fillRect(WALL_R - dx, y, dx, 1);
      g.fillRect(WALL_L, RH - 1 - y, dx, 1);
      g.fillRect(WALL_R - dx, RH - 1 - y, dx, 1);
    }
  }

  // Deeper cylindrical edge shadow for moodier gothic lighting
  const gradL = g.createLinearGradient(WALL_L, 0, WALL_L + 58, 0);
  gradL.addColorStop(0, 'rgba(5, 4, 7, 0.72)');
  gradL.addColorStop(1, 'rgba(5, 4, 7, 0)');
  g.fillStyle = gradL;
  g.fillRect(WALL_L, 0, 58, RH);

  const gradR = g.createLinearGradient(WALL_R, 0, WALL_R - 58, 0);
  gradR.addColorStop(0, 'rgba(5, 4, 7, 0.72)');
  gradR.addColorStop(1, 'rgba(5, 4, 7, 0)');
  g.fillStyle = gradR;
  g.fillRect(WALL_R - 58, 0, 58, RH);

  // Subtle top & bottom shadow vignette so the volumetric shafts read boldly
  const gradTop = g.createLinearGradient(0, 0, 0, 42);
  gradTop.addColorStop(0, 'rgba(5, 4, 7, 0.48)');
  gradTop.addColorStop(1, 'rgba(5, 4, 7, 0)');
  g.fillStyle = gradTop;
  g.fillRect(WALL_L, 0, SHAFT_W, 42);

  const gradBot = g.createLinearGradient(0, RH, 0, RH - 36);
  gradBot.addColorStop(0, 'rgba(5, 4, 7, 0.52)');
  gradBot.addColorStop(1, 'rgba(5, 4, 7, 0)');
  g.fillStyle = gradBot;
  g.fillRect(WALL_L, RH - 36, SHAFT_W, 36);
}

// =========================================================================
// 9. MAIN LIVE ACT 6 RENDERER (INFINITE VERTICAL ROGUELIKE TOWER)
// =========================================================================
export function renderAct6TowerCanvas(
  g: CanvasRenderingContext2D,
  localFrame: number,
  timeSec: number,
  scrollY: number,
  allowFade: boolean,
): void {
  g.imageSmoothingEnabled = false;

  // Altitude-driven Van Gogh palette shift (changes gradually as you climb upward!)
  const topCycle = sampleColorCycleByAltitude(scrollY);
  const midCycle = sampleColorCycleByAltitude(scrollY + RH * 0.5);
  const botCycle = sampleColorCycleByAltitude(scrollY + RH);

  // Back weathered masonry stone wall (desaturated charcoal-slate)
  drawStoneWallRegion(g, WALL_L, 0, SHAFT_W, RH, scrollY, false);

  const minTier = Math.max(0, Math.floor((FLOOR_Y - (scrollY + RH)) / TIER_H) - 1);
  const maxTier = Math.max(0, Math.ceil((FLOOR_Y - scrollY) / TIER_H) + 1);

  // Layer 1: Live liquid wavy psychedelic Van Gogh windows (each window tinted by its own altitude!)
  for (let t = minTier; t <= maxTier; t++) {
    const tier = getTowerTier(t);
    for (const win of tier.windows) {
      const winCycle = sampleColorCycleByAltitude(win.topY + win.h * 0.5);
      drawVanGoghSkyInWindow(g, win, win.topY - scrollY, timeSec, winCycle);
    }
  }

  // Layer 2: Adapted gothic triptych paintings distributed cleanly across the tower
  ensureGalleryLoaded();
  for (let t = minTier; t <= maxTier; t++) {
    const tier = getTowerTier(t);
    for (const gp of tier.galleryPaintings) {
      drawGalleryPainting(g, gp, gp.y - scrollY);
    }
  }

  // Layer 3: Swaying weathered banners & hanging chains
  for (let t = minTier; t <= maxTier; t++) {
    const tier = getTowerTier(t);
    for (const b of tier.banners) drawBanner(g, b, b.y - scrollY, timeSec);
    for (const ch of tier.chains) drawChain(g, ch, ch.y - scrollY, timeSec);
  }

  // Layer 4: Detailed gentle Victorian staircases
  for (let t = minTier; t <= maxTier; t++) {
    const tier = getTowerTier(t);
    for (const st of tier.stairs) drawOrnateStaircase(g, st, scrollY);
  }

  // Layer 5: Integrated stone platforms & candles
  for (let t = minTier; t <= maxTier; t++) {
    const tier = getTowerTier(t);
    for (const p of tier.platforms) {
      if (!p.main) drawIntegratedPlatform(g, p, p.y - scrollY);
    }
    for (const c of tier.candles) drawCandle(g, c, c.y - scrollY, timeSec);
  }

  // Layer 6: Ground sanctuary floor, carpet & rounded corner coving
  const floorSy = FLOOR_Y - scrollY;
  drawGroundFloorAndCarpet(g, floorSy);
  drawRoundedFloorCorners(g, floorSy);

  // Layer 7: Detailed flat 2D coffin + fast ballistic lid drop + smoke
  drawDetailed2DCoffinAndLid(g, floorSy, localFrame, timeSec);

  // Layer 8: Darker ambient shadow veil + vertical altitude-synced scenery wash
  g.fillStyle = 'rgba(4, 3, 7, 0.30)';
  g.fillRect(WALL_L, 0, SHAFT_W, RH);
  const washGrad = g.createLinearGradient(0, 0, 0, RH);
  washGrad.addColorStop(0, rgbaStr(topCycle.sceneryWashRgb, 0.09));
  washGrad.addColorStop(0.5, rgbaStr(midCycle.sceneryWashRgb, 0.08));
  washGrad.addColorStop(1, rgbaStr(botCycle.sceneryWashRgb, 0.09));
  g.fillStyle = washGrad;
  g.fillRect(WALL_L, 0, SHAFT_W, RH);

  // Layer 9: Flickering wall torches
  for (let t = minTier; t <= maxTier; t++) {
    const tier = getTowerTier(t);
    for (const torch of tier.torches) drawTorch(g, torch, torch.y - scrollY, timeSec);
  }

  // Layer 10: Frame-clipped layered volumetric god-rays pouring cleanly from each window!
  for (let t = minTier; t <= maxTier; t++) {
    const tier = getTowerTier(t);
    for (const win of tier.windows) {
      const winCycle = sampleColorCycleByAltitude(win.topY + win.h * 0.5);
      drawVolumetricWindowRays(g, win, win.topY - scrollY, timeSec, winCycle);
    }
  }

  // Layer 11: Cylindrical rounded masonry walls + vertical altitude-synced rim sheen
  drawRoundedTowerWalls(g, scrollY);
  const rimGrad = g.createLinearGradient(0, 0, 0, RH);
  rimGrad.addColorStop(0, rgbaStr(topCycle.rayOuterRgb, 0.18));
  rimGrad.addColorStop(0.5, rgbaStr(midCycle.rayOuterRgb, 0.16));
  rimGrad.addColorStop(1, rgbaStr(botCycle.rayOuterRgb, 0.18));
  g.fillStyle = rimGrad;
  g.fillRect(WALL_L - 2, 0, 2, RH);
  g.fillRect(WALL_R, 0, 2, RH);

  // Layer 12: Ambient floating motes tinted by altitude
  drawAmbientParticles(g, timeSec, scrollY);

  // Layer 13: Rounded chamber shadow vignette
  drawRoundedFrameVignette(g);

  // Layer 13: Smooth end fade to black (suppressed when exploring upper floors while paused)
  if (allowFade && localFrame >= 106) {
    const fade = Math.min(1, (localFrame - 106) / 16);
    g.fillStyle = `rgba(4, 3, 6, ${fade.toFixed(3)})`;
    g.fillRect(0, 0, RW, RH);
  }
}
