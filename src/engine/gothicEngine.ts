import {
  W,
  H,
  PAL,
  bayer,
  hash2,
  valueNoise,
  makeRng,
  setPx,
  mixPx,
  addGlowPx,
  fillBlack,
  drawFilledEllipse,
  type RGB,
} from './palette';
import { ACT6_LENGTH, RW, RH, renderAct6TowerCanvas } from './act6RoguelikeTower';

export { W, H, RW, RH, renderAct6TowerCanvas };

export const ACT6_START_FRAME = 253;
export const PRE_BAKED_FRAMES = ACT6_START_FRAME; // Only Acts 1-5 + transitions pre-baked; Act 6 renders live at 640x360!
export const TOTAL_FRAMES = ACT6_START_FRAME + ACT6_LENGTH; // 377 frames (0..376)

export interface ActButtonMeta {
  id: number;
  label: string;
  startFrame: number;
  endFrame: number;
}

export const ACT_BUTTONS: ActButtonMeta[] = [
  { id: 1, label: 'Ato 1: Torre Distante', startFrame: 0, endFrame: 27 },
  { id: 2, label: 'Ato 2: Mancha nos Arbustos', startFrame: 34, endFrame: 69 },
  { id: 3, label: 'Ato 3: Caixão & Aura', startFrame: 74, endFrame: 113 },
  { id: 4, label: 'Ato 4: Chão da Torre', startFrame: 118, endFrame: 153 },
  { id: 5, label: 'Ato 5: Tentáculos & Tijolos', startFrame: 154, endFrame: 245 },
  { id: 6, label: 'Ato 6: Mapa da Torre Infinita', startFrame: ACT6_START_FRAME, endFrame: TOTAL_FRAMES - 1 },
];

export function getActInfo(frame: number): { actId: number; name: string } {
  if (frame <= 27) return { actId: 1, name: 'Ato 1: Torre Distante' };
  if (frame <= 33) return { actId: 1, name: 'Piscada Preta' };
  if (frame <= 69) return { actId: 2, name: 'Ato 2: Mancha nos Arbustos' };
  if (frame <= 73) return { actId: 2, name: 'Brilho Rápido Preto' };
  if (frame <= 113) return { actId: 3, name: 'Ato 3: Caixão & Aura' };
  if (frame <= 117) return { actId: 3, name: 'Brilho Rápido Preto' };
  if (frame <= 153) return { actId: 4, name: 'Ato 4: Chão da Torre' };
  if (frame <= 245) return { actId: 5, name: 'Ato 5: Tentáculos & Tijolos' };
  if (frame <= 252) return { actId: 5, name: 'Piscada para a Torre' };
  return { actId: 6, name: 'Ato 6: Torre Infinita' };
}

// ============================================================
// 1. SPRITES PIXEL ART PARA OS ARBUSTOS DE ESPINHOS
// ============================================================
const BUSH_SPRITES_SMALL = [
  ['..T...t.', '.tLLMLt.', '.LMMMMD.', 'tMMMDDDt', '.DDDDDss', '..sssss.'],
  ['.t..T...', '.tHLMMt.', 'TLLMMMDs', '.MMMDDDs', '.sDDDDs.', '..ssss..'],
  ['...T..t.', '.tLMMLt.', '.LMMbMDs', 'tMMMDDDs', '.DDDDss.', '..ssss..'],
];

const BUSH_SPRITES_MED = [
  ['...T....t..', '..tHL..MLt.', '.tLLMMLLMD.', 'TLLLMMMMDDt', '.LMMMMDDDDs', '.tMMMDDDDss', '..DDDDDDss.', '...ssssss..'],
  ['..t...T....', '.tLML..tT..', '.HLMMMMLLt.', 'tLMMMMMDDDt', '.MMMDDDMDss', '.tDDDDDDss.', '..sDDDDss..', '...sssss...'],
  ['....T..t...', '..tLLMMMLt.', '.tHLMMbMMDs', '.LLLMMMMDDt', 'tLMMMDDDDss', '.DDDDDDDss.', '..sDDDDss..', '...sssss...'],
];

const BUSH_SPRITES_LARGE = [
  ['....T.....t...', '...tHL...MLt..', '..tLLMM.LLMMt.', '.THLLMMMMMMMDs', '.tLLMMMMMMMMDt', 'TLLMMMMDDDDDDs', '.tMMMMDDDDDDss', '..DDDDDDDDDss.', '..sDDDDDDDss..', '...ssssssss...'],
  ['..t....T......', '.tLML..tH..T..', '.HLLMMtLLMMMt.', 'tLLMMMMMMMMDDt', '.LMMMMbMMMMDDs', '.tMMMMDDDDDDss', '..DDDDDDDDDss.', '..sDDDDDDDss..', '...ssssssss...'],
  ['.....T...t....', '...tLLMtLLt...', '..tHLLMMMMMLt.', '.tLLLMMMMMMMDs', 'TLLMMMMDDDDDDt', '.tMMMMDDDDDDss', '..sDDDDDDDDss.', '...sDDDDDDss..', '....sssssss...'],
];

interface Bush {
  x: number;
  y: number;
  sprite: string[];
  flipX: boolean;
  phaseOffset: number;
  hasTip: boolean;
}

interface PlazaOval {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

interface CloudPuff {
  x: number;
  y: number;
  rx: number;
  ry: number;
  phase: number;
  drift: number;
  seed: number;
}

function buildGroundTemplate(
  hasTower: boolean,
  towerCX: number,
  towerBaseY: number,
  scale: number,
  hazeBottomY: number,
): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(W * H * 4);
  const rx = 56 * scale;
  const ry = 25 * scale;

  for (let y = 0; y < H; y++) {
    const distNorm = hazeBottomY > 0 ? Math.max(0, 1 - y / hazeBottomY) : 0;
    for (let x = 0; x < W; x++) {
      const n = valueNoise(x * 0.06, y * 0.08);
      let col = n > 0.54 ? PAL.soilMid : PAL.soilDeep;
      if (hazeBottomY > 0 && y < hazeBottomY && bayer(x, y) < distNorm * 0.72) {
        col = y < hazeBottomY * 0.45 ? PAL.hazeHigh : PAL.hazeFar;
      }
      if (hasTower) {
        const dx = (x - towerCX) / rx;
        const dy = (y - (towerBaseY + 2 * scale)) / ry;
        const isoR = Math.hypot(dx, dy);
        if (isoR < 1.0) {
          const ix = x - towerCX + (y - towerBaseY) * 2;
          const iy = (y - towerBaseY) * 2 - (x - towerCX);
          const tileStep = Math.max(6, Math.round(12 * scale));
          const tileX = Math.floor(ix / tileStep);
          const tileY = Math.floor(iy / tileStep);
          const edge = Math.abs(ix % tileStep) < 1 || Math.abs(iy % tileStep) < 1;
          const th = hash2(tileX, tileY);
          if (edge || (isoR > 0.88 && bayer(x, y) < 0.45)) col = PAL.flagDark;
          else if (th > 0.68) col = PAL.flagLight;
          else if (th > 0.25) col = PAL.flagMid;
          else col = PAL.flagDark;
        }
      }
      setPx(buf, x, y, col);
    }
  }
  return buf;
}

function isInsideTowerWall4(x: number, y: number): boolean {
  const tCX = 248;
  const baseY = 128;
  const adx = Math.abs(x - tCX);
  const frontHW = 58;
  const halfW = 116;
  if (adx <= halfW) {
    const isoShiftY = adx > frontHW ? Math.round((adx - frontHW) * 0.36) : 0;
    if (y <= baseY - isoShiftY) return true;
  }
  return false;
}

function buildBushField(
  hasTower: boolean,
  towerCX: number,
  towerBaseY: number,
  towerScale: number,
  sizeTier: number,
  seed: number,
  plazaOval: PlazaOval | null,
): Bush[] {
  const rng = makeRng(seed);
  const bushes: Bush[] = [];
  const stepY = sizeTier === 0 ? 4 : sizeTier === 1 ? 5 : 6;
  const baseStepX = sizeTier === 0 ? 5 : sizeTier === 1 ? 7 : 9;

  for (let gy = -4; gy <= H + 8; gy += stepY) {
    const depth = 0.72 + 0.42 * Math.min(1, Math.max(0, gy / H));
    const stepX = Math.max(4, Math.round(baseStepX * depth));

    for (let gx = -6; gx <= W + 6; gx += stepX) {
      const x = Math.round(gx + (rng() - 0.5) * 3.5);
      const y = Math.round(gy + (rng() - 0.5) * 3.0);

      if (plazaOval) {
        if (isInsideTowerWall4(x, y)) continue;
        const pdx = (x - plazaOval.cx) / plazaOval.rx;
        const pdy = (y - plazaOval.cy) / plazaOval.ry;
        const d = Math.hypot(pdx, pdy);
        if (d < 0.88) continue;
        if (d < 1.03 && rng() < 0.58) continue;
      } else if (hasTower) {
        const pdx = (x - towerCX) / (46 * towerScale);
        const pdy = (y - (towerBaseY + 2 * towerScale)) / (20 * towerScale);
        const plazaDist = Math.hypot(pdx, pdy);
        if (plazaDist < 0.84) continue;
        if (plazaDist < 1.04 && rng() < 0.58) continue;
      }

      let bank = BUSH_SPRITES_SMALL;
      if (sizeTier === 1) bank = gy < 75 ? BUSH_SPRITES_SMALL : BUSH_SPRITES_MED;
      if (sizeTier === 2) bank = BUSH_SPRITES_LARGE;

      bushes.push({
        x,
        y,
        sprite: bank[Math.floor(rng() * bank.length)],
        flipX: rng() < 0.5,
        phaseOffset: rng() * 0.8,
        hasTip: rng() < 0.45,
      });
    }
  }
  bushes.sort((a, b) => a.y - b.y || a.x - b.x);
  return bushes;
}

function drawBushSprite(
  buf: Uint8ClampedArray,
  b: Bush,
  swayX: number,
  swayY: number,
  state: 'normal' | 'wither' | 'regrow' | 'dead',
  growthRatio: number,
  index: number,
): void {
  if (state === 'dead') {
    if ((index & 1) === 0) {
      setPx(buf, b.x, b.y, PAL.ashStub);
      setPx(buf, b.x + 1, b.y - 1, PAL.wither0);
    }
    return;
  }

  const sp = b.sprite;
  const sh = sp.length;
  const sw = sp[0].length;
  const ox = b.x - (sw >> 1);
  const oy = b.y + swayY - (sh >> 1);

  if (state === 'regrow' && growthRatio < 0.45) {
    setPx(buf, b.x + swayX, b.y, PAL.sprout0);
    setPx(buf, b.x + swayX, b.y - 1, PAL.sprout1);
    if (growthRatio > 0.25) setPx(buf, b.x + 1 + swayX, b.y, PAL.sprout0);
    return;
  }

  for (let ry = 0; ry < sh; ry++) {
    const row = sp[ry];
    const topShift = ry < sh >> 1 ? swayX : 0;
    const shrinkSkip = state === 'regrow' && growthRatio < 0.82 && (ry === 0 || ry === sh - 1);
    if (shrinkSkip) continue;

    for (let rx = 0; rx < sw; rx++) {
      const ch = row[b.flipX ? sw - 1 - rx : rx];
      if (ch === '.') continue;
      if (state === 'wither' && (ch === 'H' || ch === 'T') && ((rx + ry) & 1)) continue;

      let col: RGB;
      if (state === 'wither') {
        if (ch === 's') col = PAL.bushShadow;
        else if (ch === 'T' || ch === 't' || ch === 'H' || ch === 'L') col = PAL.wither2;
        else if (ch === 'M') col = PAL.wither1;
        else col = PAL.wither0;
      } else if (state === 'regrow') {
        if (ch === 's') col = PAL.bushShadow;
        else if (ch === 'T' || ch === 't') col = PAL.thornDark;
        else if (ch === 'H' || ch === 'L') col = PAL.sprout1;
        else col = PAL.sprout0;
      } else {
        if (ch === 's') col = PAL.bushShadow;
        else if (ch === 'D') col = PAL.bushCore1;
        else if (ch === 'M') col = PAL.bushMid;
        else if (ch === 'L') col = PAL.bushLit;
        else if (ch === 'H') col = b.hasTip ? PAL.bushTip : PAL.bushLit;
        else if (ch === 't') col = PAL.thornLit;
        else if (ch === 'T') col = PAL.thornTip;
        else if (ch === 'b') col = PAL.berryDark;
        else col = PAL.bushCore0;
      }
      setPx(buf, ox + rx + topShift, oy + ry, col);
    }
  }
}

function applyHaze(buf: Uint8ClampedArray, hazeBottomY: number): void {
  for (let y = 0; y < hazeBottomY; y++) {
    const fog = Math.pow(1 - y / hazeBottomY, 1.5) * 0.72;
    const fogCol = y < hazeBottomY * 0.45 ? PAL.hazeHigh : PAL.hazeFar;
    for (let x = 0; x < W; x++) {
      if (bayer(x, y) < fog) mixPx(buf, x, y, fogCol, 0.7);
    }
  }
}

function drawDistantWindow(
  buf: Uint8ClampedArray,
  cx: number,
  topY: number,
  halfW: number,
  height: number,
  pulse: number,
): void {
  const midY = topY + Math.floor(height * 0.36);
  const botY = topY + height;

  for (let y = topY - 2; y <= botY + 2; y++) {
    for (let x = cx - halfW - 2; x <= cx + halfW + 2; x++) {
      const dx = Math.max(0, Math.abs(x - cx) - halfW);
      const dy = y < topY ? topY - y : y > botY ? y - botY : 0;
      if (dx + dy === 2 || dx + dy === 3) {
        addGlowPx(buf, x, y, PAL.redSpill1, 0.42 + pulse * 0.14);
      }
    }
  }

  for (let y = topY; y <= botY; y++) {
    let rowHW = halfW;
    if (y < midY) {
      const t = (y - topY) / Math.max(1, midY - topY);
      rowHW = Math.max(0, Math.round(halfW * t));
    }
    for (let dx = -rowHW - 1; dx <= rowHW + 1; dx++) {
      const x = cx + dx;
      const adx = Math.abs(dx);
      if (adx === rowHW + 1 || y === botY) {
        setPx(buf, x, y, PAL.ironDeep);
        continue;
      }
      if (halfW >= 2 && dx === 0 && y > topY + 1) {
        setPx(buf, x, y, PAL.ironDark);
        continue;
      }
      const core = 1 - (adx / Math.max(1, rowHW)) * 0.5 + pulse * 0.18;
      let col = PAL.redMid;
      if (core > 0.92) col = PAL.redCore;
      else if (core > 0.72) col = PAL.redHot;
      else if (core > 0.45) col = PAL.redBright;
      setPx(buf, x, y, col);
    }
  }
}

function drawDistantTower(
  buf: Uint8ClampedArray,
  cx: number,
  baseY: number,
  s: number,
  frame: number,
): void {
  const pulse = 0.5 + 0.5 * Math.sin((frame / 24) * Math.PI * 2);
  const vineSway = Math.sin((frame / 24) * Math.PI * 2 - 1.2) > 0.45 ? 1 : 0;

  const yT0 = Math.round(baseY - 32 * s);
  const yT1 = Math.round(baseY - 72 * s);
  const yT2 = Math.round(baseY - 116 * s);

  const halfWAt = (y: number) => {
    if (y >= yT0) return Math.round(26 * s);
    if (y >= yT1) return Math.round(21 * s);
    if (y >= yT2) return Math.round(17 * s);
    return Math.round(14 * s);
  };

  for (let y = baseY - 2; y <= Math.round(baseY + 14 * s); y++) {
    const span = Math.round(26 * s + (y - baseY) * 0.9);
    for (let dx = -Math.round(8 * s); dx <= span; dx++) {
      mixPx(buf, cx + dx, y, PAL.flagShadow, 0.55);
    }
  }

  const buttTop = Math.round(baseY - 35 * s);
  const buttBot = Math.round(baseY);
  for (let side = -1; side <= 1; side += 2) {
    for (let y = buttTop; y <= buttBot; y++) {
      const t = (y - buttTop) / Math.max(1, buttBot - buttTop);
      const inner = Math.round(21 * s);
      const outer = Math.round((26 + t * 11) * s);
      for (let off = inner; off <= outer; off++) {
        const x = cx + side * off;
        if (y > baseY - 4 * s + (outer - off) * 0.4) continue;
        const isEdge = off === outer || y === buttTop;
        let col: RGB;
        if (isEdge) col = side < 0 ? PAL.brickLit : PAL.ironDeep;
        else {
          const row = Math.floor(y / 3);
          const mortar = y % 3 === 0 || (x + (row & 1) * 2) % 5 === 0;
          col = mortar ? PAL.brickAbyss : side < 0 ? PAL.brickMid : PAL.brickDeep;
        }
        setPx(buf, x, y, col);
      }
    }
    const px = Math.round(cx + side * 26 * s);
    const pTop = Math.round(buttTop - 6 * s);
    for (let py = pTop; py <= buttTop; py++) {
      const w = Math.floor((py - pTop) / 3);
      for (let dx = -w; dx <= w; dx++) {
        setPx(buf, px + dx, py, dx < 0 ? PAL.ironLit : PAL.ironDeep);
      }
    }
  }

  const maxBot = Math.round(baseY + 7 * s);
  for (let y = 0; y <= maxBot; y++) {
    const halfW = halfWAt(y);
    const frontHW = Math.round(halfW * 0.45);
    const isLedge = Math.abs(y - yT0) <= 1 || Math.abs(y - yT1) <= 1 || Math.abs(y - yT2) <= 1;
    const underLedge =
      (y > yT0 + 1 && y <= yT0 + 3) ||
      (y > yT1 + 1 && y <= yT1 + 3) ||
      (y > yT2 + 1 && y <= yT2 + 3);

    for (let dx = -halfW; dx <= halfW; dx++) {
      const x = cx + dx;
      const adx = Math.abs(dx);
      const isoShiftY = adx > frontHW ? Math.round((adx - frontHW) * 0.45) : 0;
      if (y > maxBot - isoShiftY) continue;

      let face = 0;
      if (dx < -frontHW) face = -1;
      else if (dx > frontHW) face = 1;

      if (isLedge) {
        setPx(buf, x, y, y & 1 ? PAL.ironDeep : PAL.ironLit);
        continue;
      }
      if (adx === halfW || adx === frontHW) {
        setPx(buf, x, y, dx < 0 ? PAL.ironLit : PAL.ironDeep);
        continue;
      }
      if (underLedge) {
        setPx(buf, x, y, PAL.brickAbyss);
        continue;
      }

      const brickY =
        y + (face === -1 ? Math.round((-dx - frontHW) * 0.42) : face === 1 ? Math.round((dx - frontHW) * 0.42) : 0);
      const row = Math.floor(brickY / 3);
      const stagger = (row & 1) * 3;
      const brickX = Math.floor((x + stagger) / 6);
      const isMortar = brickY % 3 === 0 || (x + stagger) % 6 === 0;
      const bVar = hash2(brickX, row);

      let col: RGB;
      if (isMortar) col = PAL.brickAbyss;
      else if (face === -1) col = bVar > 0.6 ? PAL.brickLit : PAL.brickWarm;
      else if (face === 0) col = bVar > 0.6 ? PAL.brickWarm : PAL.brickMid;
      else col = bVar > 0.6 ? PAL.brickDark : PAL.brickDeep;

      setPx(buf, x, y, col);
    }
  }

  const ledges = [
    { y: yT0, hw: Math.round(23 * s) },
    { y: yT1, hw: Math.round(19 * s) },
    { y: yT2, hw: Math.round(16 * s) },
  ];
  for (const lg of ledges) {
    if (lg.y < 3) continue;
    for (const side of [-1, 1]) {
      const px = cx + side * lg.hw;
      const top = Math.round(lg.y - 5 * s);
      for (let sy = top; sy <= lg.y; sy++) {
        const w = Math.floor((sy - top) / 3);
        for (let dx = -w; dx <= w; dx++) {
          setPx(buf, px + dx, sy, dx < 0 ? PAL.ironLit : PAL.ironDeep);
        }
      }
    }
  }

  drawDistantWindow(buf, cx, Math.round(baseY - 21 * s), Math.max(2, Math.round(3.5 * s)), Math.round(18 * s), pulse);
  drawDistantWindow(buf, Math.round(cx - 15 * s), Math.round(baseY - 22 * s), 1, Math.round(12 * s), pulse * 0.9);
  drawDistantWindow(buf, Math.round(cx + 15 * s), Math.round(baseY - 22 * s), 1, Math.round(12 * s), pulse * 0.9);
  drawDistantWindow(buf, Math.round(cx - 4 * s), Math.round(yT0 - 29 * s), 1, Math.round(15 * s), pulse);
  drawDistantWindow(buf, Math.round(cx + 4 * s), Math.round(yT0 - 29 * s), 1, Math.round(15 * s), pulse);
  drawDistantWindow(buf, cx, Math.round(yT1 - 30 * s), Math.max(1, Math.round(2 * s)), Math.round(17 * s), pulse);

  let topWinY = Math.round(yT2 - 26 * s);
  while (topWinY > -12) {
    drawDistantWindow(buf, Math.round(cx - 3 * s), topWinY, 1, Math.round(13 * s), pulse);
    drawDistantWindow(buf, Math.round(cx + 3 * s), topWinY, 1, Math.round(13 * s), pulse);
    topWinY -= Math.round(28 * s);
  }

  const vineCols = [
    { sx: -26, sy: 0, dir: 1, steps: 24 },
    { sx: 24, sy: 0, dir: -1, steps: 20 },
    { sx: -16, sy: 2, dir: 1, steps: 30 },
  ];
  for (const vp of vineCols) {
    let vx = cx + vp.sx * s;
    let vy = baseY + vp.sy * s;
    for (let k = 0; k < vp.steps; k++) {
      vy -= 1.4 * s;
      vx += vp.dir * (0.3 + Math.sin(k * 0.4) * 0.4) * s;
      const ix = Math.round(vx);
      const iy = Math.round(vy);
      setPx(buf, ix, iy, PAL.vineStem);
      if (k % 3 === 0) {
        setPx(buf, ix - 1 + (k > 12 ? vineSway : 0), iy, PAL.vineLit);
        setPx(buf, ix + 1, iy + 1, PAL.vineDark);
      }
    }
  }
}

function makeClouds(
  seed: number,
  countBack: number,
  countFront: number,
  cx: number,
  yMin: number,
  yMax: number,
): { back: CloudPuff[]; front: CloudPuff[] } {
  const rng = makeRng(seed);
  const back: CloudPuff[] = [];
  const front: CloudPuff[] = [];
  for (let i = 0; i < countBack; i++) {
    back.push({
      x: rng() * W,
      y: yMin + rng() * (yMax - yMin),
      rx: 13 + rng() * 24,
      ry: 4 + rng() * 7,
      phase: rng(),
      drift: 7 + rng() * 8,
      seed: i,
    });
  }
  for (let i = 0; i < countFront; i++) {
    front.push({
      x: cx + (rng() - 0.5) * 82,
      y: yMin + 10 + rng() * Math.max(8, (yMax - yMin) * 0.55),
      rx: 8 + rng() * 13,
      ry: 3 + rng() * 4,
      phase: rng(),
      drift: 8 + rng() * 7,
      seed: i + 100,
    });
  }
  return { back, front };
}

function drawCloudLayer(
  buf: Uint8ClampedArray,
  puffs: CloudPuff[],
  towerCX: number,
  frame: number,
  loopLen: number,
  isFront: boolean,
): void {
  for (let i = 0; i < puffs.length; i++) {
    const p = puffs[i];
    const life = (frame / loopLen + p.phase) % 1;
    const density = Math.sin(life * Math.PI);
    if (density < 0.08) continue;

    const cx = Math.round(p.x + (life - 0.5) * p.drift);
    const cy = Math.round(p.y + Math.sin(life * Math.PI * 2) * 1);
    const rx = Math.round(p.rx);
    const ry = Math.round(p.ry);

    for (let dy = -ry; dy <= ry; dy++) {
      const ny = dy / ry;
      for (let dx = -rx; dx <= rx; dx++) {
        const nx = dx / rx;
        const d = nx * nx + ny * ny;
        if (d > 1) continue;
        const px = cx + dx;
        const py = cy + dy;
        if (px < 0 || px >= W || py < 0 || py >= H) continue;

        const edgeFade = (1 - d) * density * (isFront ? 0.9 : 1.05);
        const n = valueNoise(px * 0.11 + p.seed, py * 0.16);
        const threshold = edgeFade * (0.65 + n * 0.55);
        if (bayer(px, py) > threshold) continue;

        let col: RGB;
        if (ny < -0.35) col = threshold > 0.72 ? PAL.cloudRim : PAL.cloudLit;
        else if (ny < 0.15) col = PAL.cloudMid;
        else if (ny < 0.55) col = PAL.cloudShad;
        else col = PAL.cloudDark;

        if (Math.abs(px - towerCX) < 24 && ny > 0.1 && bayer(px + 1, py) < 0.42) {
          col = PAL.cloudRed;
        }
        mixPx(buf, px, py, col, isFront ? 0.78 : 0.85);
      }
    }
  }
}

function drawBlackSilhouettePerson(
  buf: Uint8ClampedArray,
  x: number,
  y: number,
  stridePhase: number,
  pullLean: number,
): void {
  const px = Math.round(x);
  const py = Math.round(y);
  const bob = Math.abs(Math.sin(stridePhase)) > 0.72 ? -1 : 0;
  const legSwing = Math.round(Math.sin(stridePhase) * 2.0);

  drawFilledEllipse(buf, px + 1, py + 1, 4, 2, PAL.soilRut);

  const leg1X = px + legSwing;
  const leg2X = px - legSwing;
  for (let ly = -4; ly <= 0; ly++) {
    setPx(buf, leg1X, py + ly, PAL.silPure);
    setPx(buf, leg1X - 1, py + ly, PAL.silPure);
    setPx(buf, leg2X, py + ly, PAL.silPure);
    setPx(buf, leg2X + 1, py + ly, PAL.silPure);
  }

  for (let ty = -11; ty <= -4; ty++) {
    const t = (ty + 11) / 7;
    const lean = Math.round((1 - t) * pullLean);
    const hw = ty < -8 ? 3 : 2;
    for (let dx = -hw; dx <= hw; dx++) {
      setPx(buf, px + dx + lean, py + ty + bob, PAL.silPure);
    }
  }

  const headX = px + pullLean + 1;
  const headY = py - 13 + bob;
  drawFilledEllipse(buf, headX, headY, 2, 2, PAL.silPure);
  setPx(buf, headX - 1, headY - 2, PAL.silPure);

  for (let b = 0; b <= 3; b++) {
    setPx(buf, px + pullLean - b, py - 8 + bob + Math.floor(b * 0.6), PAL.silPure);
  }
}

function drawChain(
  buf: Uint8ClampedArray,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  sagExtra: number,
  lightLevel: number,
  coldMode: boolean,
): void {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(4, Math.ceil(dist));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const sag = Math.sin(t * Math.PI) * (2.6 + sagExtra);
    const px = Math.round(x0 + (x1 - x0) * t);
    const py = Math.round(y0 + (y1 - y0) * t + sag);
    let col = PAL.chainDark;
    if (i % 3 === 1) {
      if (coldMode) col = PAL.chainCold;
      else col = lightLevel > 0.35 ? PAL.chainRed : PAL.chainGlint;
    }
    setPx(buf, px, py, col);
    if (i % 3 === 0) setPx(buf, px, py + 1, PAL.chainDark);
  }
}

function drawLargeCoffin(
  buf: Uint8ClampedArray,
  cx: number,
  cy: number,
  ux: number,
  uy: number,
  nx: number,
  ny: number,
  bounce: number,
  halfLen: number,
  maxW: number,
  height: number,
  redGlow: number,
  detailReveal: number,
  scaleFactor = 1,
): void {
  if (scaleFactor <= 0.05) return;
  const hLen = halfLen * scaleFactor;
  const mW = maxW * scaleFactor;
  const hgt = Math.max(2, Math.round(height * scaleFactor));
  const by = cy + bounce;

  for (let a = -hLen - 1; a <= hLen + 1; a++) {
    const shoulder = hLen * 0.33;
    const w =
      a < shoulder
        ? mW * 0.48 + ((a + hLen) / (hLen + shoulder)) * (mW * 0.52)
        : mW - ((a - shoulder) / (hLen - shoulder)) * (mW * 0.52);
    for (let b = -w - 1; b <= w + 1; b++) {
      setPx(buf, Math.round(cx + a * ux + b * nx + 1), Math.round(by + a * uy + b * ny + 2), PAL.soilRut);
    }
  }

  for (let h = 0; h <= hgt; h++) {
    for (let a = -hLen; a <= hLen; a += 0.5) {
      const shoulder = hLen * 0.33;
      const w =
        a < shoulder
          ? mW * 0.48 + ((a + hLen) / (hLen + shoulder)) * (mW * 0.52)
          : mW - ((a - shoulder) / (hLen - shoulder)) * (mW * 0.52);
      for (let b = -w; b <= w; b += 0.5) {
        const px = Math.round(cx + a * ux + b * nx);
        const py = Math.round(by + a * uy + b * ny - h);
        let col = PAL.silPure;

        if (h === hgt) {
          const isRim = Math.abs(b) > w - 0.85 || Math.abs(a) > hLen - 0.85;
          const isCrossLong = Math.abs(b) < 0.72 && a > -hLen * 0.68 && a < hLen * 0.68;
          const isCrossBar = Math.abs(a - hLen * 0.22) < 0.72 && Math.abs(b) < w * 0.6;
          const isIronBand = Math.abs(a + hLen * 0.45) < 0.9 || Math.abs(a - hLen * 0.55) < 0.9;
          const isWoodPlank = Math.abs(Math.abs(b) - w * 0.48) < 0.5;
          const isRivet = isIronBand && Math.abs(Math.abs(b) - w * 0.72) < 0.65;

          if (redGlow > 0.12) {
            const frontLit = a > 0 || b < 0;
            if (isRim && frontLit) col = redGlow > 0.65 ? PAL.ornMid : PAL.ornDim;
            else if (isRim) col = PAL.silEdge;
            else if (isCrossLong || isCrossBar) col = redGlow > 0.55 ? PAL.ornMid : PAL.ornDim;
            else col = PAL.silDeep;
          } else if (detailReveal > 0.05) {
            if (isRivet || isCrossLong || isCrossBar) col = PAL.cofIron2;
            else if (isIronBand) col = PAL.cofIron1;
            else if (isRim) col = a > 0 || b < 0 ? PAL.cofIron1 : PAL.cofIron0;
            else if (isWoodPlank) col = PAL.cofWood0;
            else col = (Math.floor(b + 20) & 1) === 0 ? PAL.cofWood2 : PAL.cofWood1;
          } else if (isRim) {
            col = PAL.silEdge;
          }
        } else {
          if (redGlow > 0.25 && a > hLen - 1.5 && h > hgt - 3) {
            col = PAL.ornDim;
          } else if (detailReveal > 0.15) {
            const isSideBand = Math.abs(a + hLen * 0.45) < 0.9 || Math.abs(a - hLen * 0.55) < 0.9;
            const isRing = Math.abs(a - hLen * 0.92) < 0.8 && h >= 2 && h <= 4;
            if (isRing) col = PAL.cofIron2;
            else if (isSideBand) col = PAL.cofIron0;
            else if (h >= hgt - 2) col = PAL.cofWood1;
            else col = PAL.cofWood0;
          }
        }
        setPx(buf, px, py, col);
      }
    }
  }
}

function drawOccultistFigure(
  buf: Uint8ClampedArray,
  x: number,
  y: number,
  stridePhase: number,
  moving: boolean,
  lightLevel: number,
  facingBack: boolean,
): void {
  const px = Math.round(x);
  const py = Math.round(y);
  const bob = moving && Math.abs(Math.sin(stridePhase)) > 0.72 ? -1 : 0;
  const hemSway = moving ? Math.round(Math.sin(stridePhase) * 1.2) : 0;
  const leanDir = facingBack ? -2 : 2;

  drawFilledEllipse(buf, px + 1, py + 1, 5, 3, PAL.soilRut);

  for (let ty = -13; ty <= 0; ty++) {
    const t = (ty + 13) / 13;
    const hw = Math.round(3.5 + t * 2.4);
    const lean = Math.round((1 - t) * leanDir);
    const trail = t > 0.65 ? hemSway : 0;

    for (let dx = -hw; dx <= hw; dx++) {
      const rx = px + dx + lean + trail;
      const ry = py + ty + bob;
      let col = PAL.silPure;
      if (dx >= 1 && ty > -9 && (dx === 2 || dx === 3)) col = PAL.silDeep;
      if (dx >= hw - 1 && lightLevel > 0.15) {
        col = lightLevel > 0.65 ? PAL.ornMid : PAL.ornDim;
      } else if (ty >= -2 && ((dx + ty) & 1) === 0 && dx >= -1 && lightLevel > 0.22) {
        col = lightLevel > 0.65 ? PAL.ornGold : PAL.ornDim;
      } else if (dx === 1 && ty >= -8 && ty <= -2 && lightLevel > 0.2) {
        col = ty % 2 === 0 ? (lightLevel > 0.7 ? PAL.ornBright : PAL.ornMid) : PAL.ornDim;
      }
      setPx(buf, rx, ry, col);
    }
  }

  for (let ty = -15; ty <= -9; ty++) {
    const t = (ty + 15) / 6;
    const hw = Math.round(3.5 + t * 2.4);
    for (let dx = -hw; dx <= hw; dx++) {
      const rx = px + dx + leanDir;
      const ry = py + ty + bob;
      let col = dx < 0 ? PAL.silPure : PAL.silCloth;
      const isCross = (dx === 2 && ty >= -14 && ty <= -10) || (ty === -12 && dx >= 1 && dx <= 3);
      const isMedallion = ty === -12 && (dx === 4 || dx === -2);
      const isTrim = ty === -9 && dx >= 0 && (dx & 1) === 0;
      if (isCross && lightLevel > 0.25) col = lightLevel > 0.68 ? PAL.ornGold : PAL.ornBright;
      else if (isMedallion && lightLevel > 0.2) col = dx > 0 ? PAL.ornBright : PAL.ornSilver;
      else if (isTrim && lightLevel > 0.25) col = PAL.ornMid;
      else if (dx === hw && lightLevel > 0.15) col = lightLevel > 0.6 ? PAL.ornMid : PAL.ornDim;
      setPx(buf, rx, ry, col);
    }
  }

  for (let ty = -21; ty <= -14; ty++) {
    const t = (ty + 21) / 7;
    const hw = ty < -18 ? Math.max(0, ty + 21) : Math.round(2 + t * 2.0);
    for (let dx = -hw; dx <= hw; dx++) {
      const rx = px + dx + leanDir;
      const ry = py + ty + bob;
      let col = PAL.silPure;
      if (dx === hw && lightLevel > 0.15) col = lightLevel > 0.65 ? PAL.ornBright : PAL.ornMid;
      else if (ty === -21 || (ty < -18 && dx === 0)) col = lightLevel > 0.5 ? PAL.ornDim : PAL.silEdge;
      setPx(buf, rx, ry, col);
    }
  }

  if (!facingBack) {
    for (let b = 0; b <= 4; b++) {
      setPx(buf, px + 1 - b, py - 10 + bob + Math.floor(b * 0.6), PAL.silPure);
    }
  }
}

function drawTentacle(
  buf: Uint8ClampedArray,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  reach: number,
  bendSign: number,
  timePhase: number,
  rStart: number,
  rEnd: number,
): void {
  if (reach <= 0.02) return;
  const steps = 32;
  const maxS = Math.max(1, Math.floor(steps * Math.min(1, reach)));

  for (let s = 0; s <= maxS; s++) {
    const t = s / steps;
    const wave = Math.sin(t * Math.PI * 2.2 - timePhase) * (5 * Math.sin(t * Math.PI)) * bendSign;
    const arch = Math.sin(t * Math.PI) * 8 * bendSign;
    const bx = x0 + (x1 - x0) * t + wave + arch * 0.3;
    const by = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 5 + wave * 0.3;
    const rad = rStart + (rEnd - rStart) * (s / Math.max(1, maxS));
    const ir = Math.ceil(rad);

    for (let dy = -ir; dy <= ir; dy++) {
      for (let dx = -ir; dx <= ir; dx++) {
        const d = Math.hypot(dx, dy);
        if (d <= rad) {
          const px = Math.round(bx + dx);
          const py = Math.round(by + dy);
          let col = PAL.tentCore;
          if (dx < -rad * 0.3 || dy < -rad * 0.3) col = PAL.tentRim;
          else if (d > rad * 0.65) col = PAL.tentMid;
          setPx(buf, px, py, col);
        }
      }
    }
  }
}

const ACT4_PLAZA: PlazaOval = { cx: 220, cy: 158, rx: 146, ry: 46 };

function drawVineBranch4(
  buf: Uint8ClampedArray,
  sx: number,
  sy: number,
  steps: number,
  dir: number,
  hasBerries: boolean,
  nearLight: boolean,
): void {
  let vx = sx;
  let vy = sy;
  for (let k = 0; k < steps; k++) {
    vy -= 1.3;
    vx += dir * (0.22 + Math.sin(k * 0.35) * 0.48);
    const ix = Math.round(vx);
    const iy = Math.round(vy);
    setPx(buf, ix, iy, PAL.vineBark1);
    setPx(buf, ix + 1, iy, PAL.vineStem);
    setPx(buf, ix + 1, iy + 1, PAL.vineBark0);

    if (k % 3 === 1) {
      const side = k & 1 ? 1 : -1;
      const lx = ix + side * 2;
      const ly = iy;
      setPx(buf, lx, ly - 1, PAL.vineTip);
      setPx(buf, lx, ly, nearLight && side < 0 ? PAL.vineRedRim : PAL.vineLit);
      setPx(buf, lx + side, ly, PAL.vineMid);
      setPx(buf, lx, ly + 1, PAL.vineDark);
      setPx(buf, lx + side, ly + 1, PAL.vineDark);
      if (hasBerries && k % 9 === 4) {
        setPx(buf, lx, ly + 1, PAL.berryDark);
      }
    }
  }
}

function buildAct4StaticScene(): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(W * H * 4);
  const tCX = 248;
  const baseY = 128;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const n = valueNoise(x * 0.04, y * 0.055);
      let col = n > 0.52 ? PAL.soilMid : PAL.soilDeep;
      const dx = (x - ACT4_PLAZA.cx) / ACT4_PLAZA.rx;
      const dy = (y - ACT4_PLAZA.cy) / ACT4_PLAZA.ry;
      const isoR = Math.hypot(dx, dy);

      if (isoR < 1.0 && y >= 112) {
        const ix = x - ACT4_PLAZA.cx + (y - ACT4_PLAZA.cy) * 2;
        const iy = (y - ACT4_PLAZA.cy) * 2 - (x - ACT4_PLAZA.cx);
        const tileStep = 18;
        const tileX = Math.floor(ix / tileStep);
        const tileY = Math.floor(iy / tileStep);
        const edge = Math.abs(ix % tileStep) < 1 || Math.abs(iy % tileStep) < 1;
        const crack = valueNoise(x * 0.16, y * 0.16) > 0.78 && hash2(x, y) > 0.5;
        const th = hash2(tileX, tileY);
        if (edge || crack || (isoR > 0.9 && bayer(x, y) < 0.45)) col = PAL.flagDark;
        else if (th > 0.68) col = PAL.flagLight;
        else if (th > 0.24) col = PAL.flagMid;
        else col = PAL.flagDark;
      }
      setPx(buf, x, y, col);
    }
  }

  for (let y = 108; y <= baseY + 30; y++) {
    const t = Math.max(0, (y - baseY + 4) / 34);
    const leftReach = Math.round(122 - t * 14);
    const rightReach = Math.round(372 + t * 14);
    for (let x = leftReach; x <= rightReach; x++) {
      const nearWall = y < baseY + 10;
      const underPier = x < 166 || x > 328;
      if (nearWall || underPier || ((x + y) & 1) === 0) {
        mixPx(buf, x, y, PAL.flagShadow, nearWall ? 0.72 : 0.45);
      }
    }
  }

  const halfW = 116;
  const frontHW = 58;
  for (let y = 0; y <= baseY; y++) {
    const isCornice = y >= 16 && y <= 20;
    const underCorniceShadow = y >= 21 && y <= 25;

    for (let dx = -halfW; dx <= halfW; dx++) {
      const x = tCX + dx;
      const adx = Math.abs(dx);
      const isoShiftY = adx > frontHW ? Math.round((adx - frontHW) * 0.36) : 0;
      const botY = baseY - isoShiftY;
      if (y > botY) continue;

      let face = 0;
      if (dx < -frontHW) face = -1;
      else if (dx > frontHW) face = 1;

      if (isCornice) {
        const isBracket = y >= 18 && Math.abs(dx) % 8 <= 2;
        let col = PAL.ironMid;
        if (y === 16) col = PAL.ironLit;
        else if (y === 20 || (y >= 18 && !isBracket)) col = PAL.ironDeep;
        setPx(buf, x, y, col);
        continue;
      }

      if (adx >= 104) {
        const isPierEdge = adx === 104 || adx === 105 || adx >= 115;
        const isTierRing = y === 54 || y === 55;
        if (isPierEdge || isTierRing) {
          const lit = (dx < 0 && adx === 115) || (dx > 0 && adx === 104) || isTierRing;
          setPx(buf, x, y, lit ? PAL.ironLit : PAL.ironDark);
        } else {
          const row = Math.floor(y / 4);
          const mortar = y % 4 === 0 || (x + (row & 1) * 4) % 8 === 0;
          let col = mortar ? PAL.brickAbyss : dx < 0 ? PAL.brickMid : PAL.brickDeep;
          if (botY - y < 6) col = PAL.brickDeep;
          setPx(buf, x, y, col);
        }
        continue;
      }

      const isRibCorner = adx === frontHW || adx === frontHW + 1;
      const isInnerPilaster = adx === 31 || adx === 32;
      if (isRibCorner || isInnerPilaster) {
        const litSide = (dx < 0 && (adx === frontHW + 1 || adx === 32)) || (dx > 0 && adx === 31);
        setPx(buf, x, y, litSide ? PAL.ironLit : face === 1 ? PAL.ironDeep : PAL.ironDark);
        continue;
      }

      if (underCorniceShadow) {
        setPx(buf, x, y, y <= 22 ? PAL.brickAbyss : PAL.brickDeep);
        continue;
      }

      const inBlindArch = y >= 34 && y <= 112 && adx >= 35 && adx <= 41;
      if (inBlindArch && (adx === 35 || adx === 41 || y === 34)) {
        setPx(buf, x, y, PAL.brickAbyss);
        continue;
      }

      const brickY =
        y + (face === -1 ? Math.round((-dx - frontHW) * 0.36) : face === 1 ? Math.round((dx - frontHW) * 0.36) : 0);
      const row = Math.floor(brickY / 4);
      const stagger = (row & 1) * 5;
      const brickX = Math.floor((x + stagger) / 10);
      const isMortar = brickY % 4 === 0 || (x + stagger) % 10 === 0;
      const bVar = hash2(brickX, row);

      let col: RGB;
      if (isMortar) col = PAL.brickAbyss;
      else if (face === -1) col = bVar > 0.65 ? PAL.brickLit : bVar > 0.28 ? PAL.brickWarm : PAL.brickMid;
      else if (face === 0) col = bVar > 0.7 ? PAL.brickWarm : bVar > 0.3 ? PAL.brickMid : PAL.brickShad;
      else col = bVar > 0.65 ? PAL.brickDark : PAL.brickDeep;

      const distBottom = botY - y;
      if (distBottom < 7) col = distBottom < 3 ? PAL.brickAbyss : PAL.brickDeep;
      else if ((Math.abs(adx - frontHW) <= 3 || Math.abs(adx - 32) <= 2) && (face === 1 || dx > 0)) {
        col = PAL.brickDeep;
      }
      setPx(buf, x, y, col);
    }
  }

  for (let step = 0; step < 3; step++) {
    const syTop = 125 + step * 4;
    const syBot = syTop + 4;
    const sw = 26 + step * 6;
    for (let y = syTop; y < syBot; y++) {
      for (let dx = -sw; dx <= sw; dx++) {
        const x = tCX + dx;
        const isEdge = y === syTop || Math.abs(dx) === sw;
        const isRise = y === syBot - 1;
        setPx(buf, x, y, isEdge ? PAL.flagStep : isRise ? PAL.flagShadow : PAL.flagLight);
      }
    }
  }

  for (let ring = 0; ring < 3; ring++) {
    const rTop = 46 - ring * 3;
    const rHW = 17 + ring * 3;
    const rMid = 72;
    for (let y = rTop; y <= 124; y++) {
      let rowHW = rHW;
      if (y < rMid) {
        const t = (y - rTop) / Math.max(1, rMid - rTop);
        rowHW = Math.max(0, Math.round(rHW * Math.pow(t, 0.72)));
      }
      for (const side of [-1, 1]) {
        const rx = tCX + side * rowHW;
        setPx(buf, rx, y, ring === 1 ? PAL.ironLit : PAL.ironDeep);
        if (ring === 2) setPx(buf, rx + side, y, PAL.brickAbyss);
      }
    }
  }

  drawVineBranch4(buf, 138, 108, 44, 1, true, false);
  drawVineBranch4(buf, 174, 114, 38, 1, false, true);
  drawVineBranch4(buf, 206, 124, 22, -1, true, true);
  drawVineBranch4(buf, 316, 122, 52, -1, true, true);
  drawVineBranch4(buf, 356, 106, 40, -1, false, false);

  return buf;
}

function drawDetailedLancetWindow4(
  buf: Uint8ClampedArray,
  cx: number,
  topY: number,
  halfW: number,
  height: number,
  pulse: number,
): void {
  const midY = topY + Math.floor(height * 0.28);
  const botY = topY + height;

  for (let dx = -halfW - 3; dx <= halfW + 3; dx++) {
    setPx(buf, cx + dx, botY + 1, PAL.ironLit);
    setPx(buf, cx + dx, botY + 2, PAL.ironMid);
    setPx(buf, cx + dx, botY + 3, PAL.brickAbyss);
    setPx(buf, cx + dx, botY + 4, PAL.brickAbyss);
  }

  for (let y = topY - 4; y <= botY + 3; y++) {
    for (let x = cx - halfW - 5; x <= cx + halfW + 5; x++) {
      const dx = Math.max(0, Math.abs(x - cx) - halfW);
      const dy = y < topY ? topY - y : y > botY ? y - botY : 0;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d <= 5) {
        const str = (1 - d / 5) * (0.42 + pulse * 0.14);
        if (bayer(x, y) < str * 1.2) addGlowPx(buf, x, y, PAL.redSpill1, str * 0.85);
      }
    }
  }

  for (let y = topY; y <= botY; y++) {
    let rowHW = halfW;
    if (y < midY) {
      const t = (y - topY) / Math.max(1, midY - topY);
      rowHW = Math.max(0, Math.round(halfW * Math.pow(t, 0.72)));
    }
    for (let dx = -rowHW - 2; dx <= rowHW + 2; dx++) {
      const x = cx + dx;
      const adx = Math.abs(dx);
      if (adx === rowHW + 2) {
        setPx(buf, x, y, PAL.ironLit);
        continue;
      }
      if (adx === rowHW + 1 || y === botY) {
        setPx(buf, x, y, PAL.ironDeep);
        continue;
      }
      const isMullion = (dx === 0 && y > topY + 3) || ((Math.abs(dx) + y) % 6 === 0 && y > midY);
      if (isMullion) {
        setPx(buf, x, y, PAL.ironDark);
        continue;
      }
      const distC = adx / Math.max(1, rowHW);
      const core = 1 - distC * 0.55 + pulse * 0.18;
      let col = PAL.redMid;
      if (core > 0.92) col = PAL.redCore;
      else if (core > 0.74) col = PAL.redHot;
      else if (core > 0.5) col = PAL.redBright;
      setPx(buf, x, y, col);
    }
  }
}

function drawColossalPortalAndGlow4(
  buf: Uint8ClampedArray,
  localFrame: number,
  spillIntensity: number,
): void {
  const pulse = 0.5 + 0.5 * Math.sin(localFrame * 0.25);
  const vineSway = Math.sin(localFrame * 0.22) > 0.35 ? 1 : 0;
  const tCX = 248;

  const pTop = 50;
  const pMid = 74;
  const pBot = 124;
  const pHW = 15;

  for (let y = pTop; y <= pBot; y++) {
    let rowHW = pHW;
    if (y < pMid) {
      const t = (y - pTop) / Math.max(1, pMid - pTop);
      rowHW = Math.max(0, Math.round(pHW * Math.pow(t, 0.72)));
    }
    for (let dx = -rowHW; dx <= rowHW; dx++) {
      const x = tCX + dx;
      const adx = Math.abs(dx);
      const inTympanum = y < 74;
      const isRose = inTympanum && Math.abs(Math.hypot(dx, y - 64) - 5.5) < 1.1;
      const isArchBar =
        y === 74 || (!inTympanum && (adx === 6 || adx === 12 || (y === 98 && (adx & 1) === 0)));

      if (isRose || isArchBar) {
        setPx(buf, x, y, PAL.ironDeep);
        continue;
      }
      const distC = adx / Math.max(1, rowHW);
      const vertC = Math.abs((y - 94) / 36);
      const core = (1 - distC * 0.55) * (1 - vertC * 0.38) + pulse * 0.16;

      let col = PAL.redDeep;
      if (core > 0.88) col = PAL.redCore;
      else if (core > 0.7) col = PAL.redHot;
      else if (core > 0.48) col = PAL.redBright;
      else if (core > 0.25) col = PAL.redMid;
      setPx(buf, x, y, col);
    }
  }

  drawDetailedLancetWindow4(buf, tCX - 46, 32, 6, 56, pulse * 0.92);
  drawDetailedLancetWindow4(buf, tCX + 46, 32, 6, 56, pulse * 0.92);
  drawDetailedLancetWindow4(buf, tCX - 16, -10, 4, 22, pulse);
  drawDetailedLancetWindow4(buf, tCX + 16, -10, 4, 22, pulse);

  const hangingSpots = [
    { x: 184, y: 21, len: 7 },
    { x: 216, y: 21, len: 9 },
    { x: 280, y: 21, len: 8 },
    { x: 312, y: 21, len: 6 },
    { x: 200, y: 92, len: 6 },
    { x: 296, y: 92, len: 7 },
  ];
  for (const hs of hangingSpots) {
    for (let h = 0; h < hs.len; h++) {
      const sx = hs.x + (h > 2 ? vineSway : 0);
      const sy = hs.y + h;
      setPx(buf, sx, sy, h === hs.len - 1 ? PAL.vineTip : h % 2 === 0 ? PAL.vineLit : PAL.vineMid);
    }
  }

  if (spillIntensity > 0.02) {
    for (let y = 122; y <= 198; y++) {
      for (let x = 136; x <= 346; x++) {
        const dx = (x - 232) / 96;
        const dy = (y - 134) / 58;
        const d = Math.hypot(dx, dy);
        if (d < 1.0) {
          const str = (1 - d) * (0.34 + pulse * 0.1) * spillIntensity;
          if (bayer(x, y) < str * 1.25) {
            addGlowPx(buf, x, y, PAL.redSpill1, str * 0.85);
          }
        }
      }
    }
  }
}

function applyLeftBrickOpening(buf: Uint8ClampedArray, openAmt: number): void {
  if (openAmt <= 0.01) return;
  const leftBound = 145;
  const rightBound = 188;
  const rCX = 167;
  const yTop = 44;
  const yBot = 112;
  const copy = new Uint8ClampedArray(buf);

  for (let y = yTop; y <= yBot; y++) {
    const brickRow = Math.floor(y / 4);
    const rowMidY = brickRow * 4 + 2;
    const vNorm = Math.max(0, Math.min(1, (rowMidY - yTop) / (yBot - yTop)));
    const profile = Math.sin(vNorm * Math.PI);
    const stagger = brickRow & 1 ? 4 : -3;
    const jitter = Math.round((hash2(brickRow, 77) - 0.5) * 4);
    const splitCenter = rCX + stagger + jitter;
    const halfGap = Math.round((12 * profile + hash2(brickRow, 19) * 3) * openAmt);
    if (halfGap < 1) continue;

    const gapL = splitCenter - halfGap;
    const gapR = splitCenter + halfGap;

    for (let x = leftBound; x < gapL; x++) {
      const srcX = Math.min(rightBound, x + halfGap);
      const si = (y * W + srcX) << 2;
      const di = (y * W + x) << 2;
      buf[di] = copy[si];
      buf[di + 1] = copy[si + 1];
      buf[di + 2] = copy[si + 2];
    }
    for (let x = rightBound; x > gapR; x--) {
      const srcX = Math.max(leftBound, x - halfGap);
      const si = (y * W + srcX) << 2;
      const di = (y * W + x) << 2;
      buf[di] = copy[si];
      buf[di + 1] = copy[si + 1];
      buf[di + 2] = copy[si + 2];
    }
    for (let x = gapL - 2; x <= gapR + 2; x++) {
      if (x < leftBound || x > rightBound) continue;
      if (x >= gapL && x <= gapR) {
        const nearEdge = x <= gapL + 1 || x >= gapR - 1;
        setPx(buf, x, y, nearEdge ? PAL.riftGlow : PAL.riftVoid);
      } else if (x === gapL - 1 || x === gapR + 1) {
        setPx(buf, x, y, PAL.brickAbyss);
      } else {
        setPx(buf, x, y, x < gapL ? PAL.brickLit : PAL.ironDark);
      }
    }
  }
}

// ============================================================
// STATIC CACHE FOR ACTS 1–5
// ============================================================
const ACT1_TOWER = { cx: 192, baseY: 94, scale: 0.56 };
const ACT2_TOWER = { cx: 262, baseY: 74, scale: 0.78 };

const ground1 = buildGroundTemplate(true, ACT1_TOWER.cx, ACT1_TOWER.baseY, ACT1_TOWER.scale, 74);
const ground2 = buildGroundTemplate(true, ACT2_TOWER.cx, ACT2_TOWER.baseY, ACT2_TOWER.scale, 56);
const ground3 = buildGroundTemplate(false, 0, 0, 1.4, 0);
const groundTower4 = buildAct4StaticScene();

const bushes1 = buildBushField(true, ACT1_TOWER.cx, ACT1_TOWER.baseY, ACT1_TOWER.scale, 0, 1337, null);
const bushes2 = buildBushField(true, ACT2_TOWER.cx, ACT2_TOWER.baseY, ACT2_TOWER.scale, 1, 2448, null);
const bushes3 = buildBushField(false, 0, 0, 1, 2, 3559, null);
const bushes4 = buildBushField(false, 0, 0, 1, 2, 4660, ACT4_PLAZA);

const clouds1 = makeClouds(9091, 56, 16, ACT1_TOWER.cx, 11, 50);
const clouds2 = makeClouds(7071, 40, 12, ACT2_TOWER.cx, 8, 38);

function renderAct1(buf: Uint8ClampedArray, localFrame: number): void {
  buf.set(ground1);
  const phase = (localFrame / 28) * Math.PI * 2;
  for (let i = 0; i < bushes1.length; i++) {
    const b = bushes1[i];
    const gust = Math.sin(phase - b.x * 0.04 - b.y * 0.03 + b.phaseOffset);
    const sway = gust > 0.36 ? 1 : gust < -0.58 ? -1 : 0;
    drawBushSprite(buf, b, sway, 0, 'normal', 1, i);
  }
  applyHaze(buf, 74);
  drawCloudLayer(buf, clouds1.back, ACT1_TOWER.cx, localFrame, 28, false);
  drawDistantTower(buf, ACT1_TOWER.cx, ACT1_TOWER.baseY, ACT1_TOWER.scale, localFrame);
  drawCloudLayer(buf, clouds1.front, ACT1_TOWER.cx, localFrame, 28, true);
}

const ACT2_START = { x: 70, y: 178 };
const ACT2_END = { x: 122, y: 152 };

function renderAct2(buf: Uint8ClampedArray, localFrame: number): void {
  buf.set(ground2);
  const t = localFrame / 35;
  const vx = ACT2_END.x - ACT2_START.x;
  const vy = ACT2_END.y - ACT2_START.y;
  const pathLen = Math.hypot(vx, vy);
  const ux = vx / pathLen;
  const uy = vy / pathLen;
  const nx = -uy;
  const ny = ux;

  const headDist = t * pathLen;
  const mx = ACT2_START.x + ux * headDist;
  const my = ACT2_START.y + uy * headDist;
  const tailDist = headDist - 20;

  for (let dy = -14; dy <= 14; dy++) {
    for (let dx = -24; dx <= 16; dx++) {
      const px = Math.round(mx + dx);
      const py = Math.round(my + dy);
      const rx = px - ACT2_START.x;
      const ry = py - ACT2_START.y;
      const proj = rx * ux + ry * uy;
      const perp = Math.abs(rx * nx + ry * ny);
      if (proj <= headDist + 6 && proj >= tailDist - 6 && perp < 9 && bayer(px, py) < 0.72) {
        mixPx(buf, px, py, PAL.soilBurn, 0.78);
      }
    }
  }

  const phase = (localFrame / 36) * Math.PI * 2;
  for (let i = 0; i < bushes2.length; i++) {
    const b = bushes2[i];
    const rx = b.x - ACT2_START.x;
    const ry = b.y - ACT2_START.y;
    const proj = rx * ux + ry * uy;
    const perp = Math.abs(rx * nx + ry * ny);
    const gust = Math.sin(phase - b.x * 0.036 - b.y * 0.025 + b.phaseOffset);
    let swayX = gust > 0.36 ? 1 : gust < -0.58 ? -1 : 0;
    let swayY = 0;
    let state: 'normal' | 'wither' | 'regrow' | 'dead' = 'normal';
    let growth = 1;

    if (perp < 10) {
      const front = headDist + 7;
      const back = tailDist - 4;
      const regrow = 18;
      if (proj <= front && proj >= back) {
        swayX = (b.x < mx ? -1 : 1) * 2;
        swayY = b.y < my ? -1 : 1;
        state = perp < 5.5 && proj <= headDist + 3 && proj >= tailDist ? 'dead' : 'wither';
      } else if (proj < back && proj > back - regrow) {
        const g = (back - proj) / regrow;
        if (g < 0.22) state = 'wither';
        else if (g < 0.85) {
          state = 'regrow';
          growth = 0.3 + g * 0.7;
        }
      }
    }
    drawBushSprite(buf, b, swayX, swayY, state, growth, i);
  }

  for (let dy = -10; dy <= 10; dy++) {
    for (let dx = -20; dx <= 10; dx++) {
      const px = Math.round(mx + dx);
      const py = Math.round(my + dy);
      const rx = px - ACT2_START.x;
      const ry = py - ACT2_START.y;
      const proj = rx * ux + ry * uy;
      const perp = Math.abs(rx * nx + ry * ny);
      if (proj <= headDist + 5 && proj >= tailDist - 2 && perp < 9 && bayer(px, py) < (1 - perp / 9) * 0.55) {
        addGlowPx(buf, px, py, PAL.auraMid, 0.55);
      }
    }
  }

  applyHaze(buf, 56);
  drawCloudLayer(buf, clouds2.back, ACT2_TOWER.cx, localFrame, 36, false);
  drawDistantTower(buf, ACT2_TOWER.cx, ACT2_TOWER.baseY, ACT2_TOWER.scale, localFrame);
  drawCloudLayer(buf, clouds2.front, ACT2_TOWER.cx, localFrame, 36, true);
}

const ACT3_START = { x: 132, y: 156 };
const ACT3_END = { x: 214, y: 118 };

function renderAct3(buf: Uint8ClampedArray, localFrame: number): void {
  buf.set(ground3);
  const t = localFrame / 39;
  const vx = ACT3_END.x - ACT3_START.x;
  const vy = ACT3_END.y - ACT3_START.y;
  const pathLen = Math.hypot(vx, vy);
  const ux = vx / pathLen;
  const uy = vy / pathLen;
  const nx = -uy;
  const ny = ux;

  const headDist = t * pathLen;
  const headX = ACT3_START.x + ux * headDist;
  const headY = ACT3_START.y + uy * headDist;
  const coffinDist = headDist - 36;
  const coffinX = ACT3_START.x + ux * coffinDist;
  const coffinY = ACT3_START.y + uy * coffinDist;
  const coffinTailDist = coffinDist - 16;

  const minX = Math.max(0, Math.floor(Math.min(headX, coffinX) - 38));
  const maxX = Math.min(W - 1, Math.ceil(Math.max(headX, coffinX) + 38));
  const minY = Math.max(0, Math.floor(Math.min(headY, coffinY) - 34));
  const maxY = Math.min(H - 1, Math.ceil(Math.max(headY, coffinY) + 34));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const rx = x - ACT3_START.x;
      const ry = y - ACT3_START.y;
      const proj = rx * ux + ry * uy;
      const perp = Math.abs(rx * nx + ry * ny);
      if (proj <= headDist + 20 && proj >= coffinTailDist - 22 && perp < 20) {
        const dHead = Math.hypot(x - headX, (y - headY) * 1.25);
        const dCoffin = Math.hypot(x - coffinX, (y - coffinY) * 1.25);
        const auraStrength = Math.max(0, 1 - Math.min(dHead / 28, dCoffin / 24));
        if (auraStrength > 0.12 && bayer(x, y) < auraStrength * 0.9) {
          mixPx(buf, x, y, PAL.soilBurn, 0.72);
        }
        if (proj <= coffinDist && proj >= coffinTailDist - 20 && perp < 5) {
          setPx(buf, x, y, PAL.soilRut);
        }
      }
    }
  }

  const windPhase = (localFrame / 40) * Math.PI * 2;
  for (let i = 0; i < bushes3.length; i++) {
    const b = bushes3[i];
    const rx = b.x - ACT3_START.x;
    const ry = b.y - ACT3_START.y;
    const proj = rx * ux + ry * uy;
    const perp = Math.abs(rx * nx + ry * ny);
    const gust = Math.sin(windPhase - b.x * 0.03 - b.y * 0.025 + b.phaseOffset);
    const swayX = gust > 0.36 ? 1 : gust < -0.58 ? -1 : 0;
    let state: 'normal' | 'wither' | 'regrow' | 'dead' = 'normal';
    let growth = 1;

    if (perp < 18) {
      const widthFade = 1 - (perp / 18) * 0.35;
      const frontReach = headDist + 16 * widthFade;
      const deadRear = coffinTailDist - 4;
      const regrowLen = 30;
      if (proj <= frontReach && proj >= deadRear) {
        state = proj > headDist + 7 * widthFade || perp > 12 ? 'wither' : 'dead';
      } else if (proj < deadRear && proj > deadRear - regrowLen) {
        const g = (deadRear - proj) / regrowLen;
        if (g < 0.14) state = 'dead';
        else if (g < 0.85) {
          state = 'regrow';
          growth = 0.25 + ((g - 0.14) / 0.71) * 0.75;
        }
      }
    }
    drawBushSprite(buf, b, swayX, 0, state, growth, i);
  }

  const auraPulse = 0.5 + 0.5 * Math.sin(localFrame * 0.55);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dP = Math.hypot(x - headX, (y - headY) * 1.2);
      const dC = Math.hypot(x - coffinX, (y - coffinY) * 1.2);
      const n = valueNoise(x * 0.2 + localFrame * 0.3, y * 0.2 - localFrame * 0.2);
      const ringP = Math.max(0, 1 - Math.abs(dP - 15) / 8) + Math.max(0, 1 - dP / 20) * 0.5;
      const ringC = Math.max(0, 1 - Math.abs(dC - 14) / 7) * 0.75;
      const energy = Math.max(ringP, ringC) * (0.55 + n * 0.65) + auraPulse * 0.08;
      if (energy > 0.62 && bayer(x, y) < (energy - 0.45) * 0.95) {
        const col =
          energy > 1.05 ? PAL.auraHot : energy > 0.85 ? PAL.auraCrim : energy > 0.7 ? PAL.auraMid : PAL.auraDark;
        mixPx(buf, x, y, col, 0.68);
      }
    }
  }

  const stride = localFrame * 0.56;
  const jolt = Math.abs(Math.sin(stride)) > 0.75 ? 1 : 0;
  const s1x = headX - 4 * nx - 2 * ux;
  const s1y = headY - 4 * ny - 2 * uy;
  const s2x = headX + 6 * nx + 3 * ux;
  const s2y = headY + 6 * ny + 3 * uy;
  const coffFrontX = coffinX + 14 * ux;
  const coffFrontY = coffinY + 14 * uy;

  drawLargeCoffin(buf, coffinX, coffinY, ux, uy, nx, ny, jolt, 15, 7, 5, 0, 0, 1);
  drawChain(buf, s1x - 1, s1y - 5, coffFrontX - 3 * nx, coffFrontY - 3 * ny - 2, jolt * 0.5, 0, false);
  drawChain(buf, s2x - 1, s2y - 5, coffFrontX + 3 * nx, coffFrontY + 3 * ny - 2, jolt * 0.5, 0, false);

  if (s1y <= s2y) {
    drawBlackSilhouettePerson(buf, s1x, s1y, stride, 2);
    drawBlackSilhouettePerson(buf, s2x, s2y, stride + 0.8, 2);
  } else {
    drawBlackSilhouettePerson(buf, s2x, s2y, stride + 0.8, 2);
    drawBlackSilhouettePerson(buf, s1x, s1y, stride, 2);
  }
}

const ACT4_START = { x: 84, y: 192 };
const ACT4_END = { x: 158, y: 162 };

function renderAct4(buf: Uint8ClampedArray, localFrame: number): void {
  buf.set(groundTower4);
  drawColossalPortalAndGlow4(buf, localFrame, 1.0);

  const rawT = Math.min(1, localFrame / 25);
  const t = 1 - Math.pow(1 - rawT, 1.75);
  const moving = localFrame < 25;
  const vx = ACT4_END.x - ACT4_START.x;
  const vy = ACT4_END.y - ACT4_START.y;
  const pathLen = Math.hypot(vx, vy);
  const ux = vx / pathLen;
  const uy = vy / pathLen;
  const nx = -uy;
  const ny = ux;

  const headDist = t * pathLen;
  const headX = ACT4_START.x + ux * headDist;
  const headY = ACT4_START.y + uy * headDist;
  const coffinDist = headDist - 46;
  const coffinX = ACT4_START.x + ux * coffinDist;
  const coffinY = ACT4_START.y + uy * coffinDist;
  const coffinTailDist = coffinDist - 21;
  const lightLevel = 0.34 + 0.66 * t;

  const minX = Math.max(0, Math.floor(Math.min(headX, coffinX) - 48));
  const maxX = Math.min(W - 1, Math.ceil(Math.max(headX, coffinX) + 48));
  const minY = Math.max(0, Math.floor(Math.min(headY, coffinY) - 42));
  const maxY = Math.min(H - 1, Math.ceil(Math.max(headY, coffinY) + 42));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const rx = x - ACT4_START.x;
      const ry = y - ACT4_START.y;
      const proj = rx * ux + ry * uy;
      const perp = Math.abs(rx * nx + ry * ny);
      if (proj <= coffinDist && proj >= coffinTailDist - 26 && perp < 6 && bayer(x, y) < 0.65) {
        mixPx(buf, x, y, PAL.soilRut, 0.65);
      }
    }
  }

  const windPhase = (localFrame / 36) * Math.PI * 2;
  for (let i = 0; i < bushes4.length; i++) {
    const b = bushes4[i];
    const rx = b.x - ACT4_START.x;
    const ry = b.y - ACT4_START.y;
    const proj = rx * ux + ry * uy;
    const perp = Math.abs(rx * nx + ry * ny);
    const gust = Math.sin(windPhase - b.x * 0.025 - b.y * 0.02 + b.phaseOffset);
    const swayX = gust > 0.36 ? 1 : gust < -0.58 ? -1 : 0;
    let state: 'normal' | 'wither' | 'regrow' | 'dead' = 'normal';
    let growth = 1;
    if (perp < 22) {
      const frontReach = headDist + 20;
      const deadRear = coffinTailDist - 4;
      const regrowLen = 36;
      if (proj <= frontReach && proj >= deadRear) {
        state = proj > headDist + 9 || perp > 14 ? 'wither' : 'dead';
      } else if (proj < deadRear && proj > deadRear - regrowLen) {
        const g = (deadRear - proj) / regrowLen;
        if (g < 0.16) state = 'dead';
        else if (g < 0.86) {
          state = 'regrow';
          growth = 0.25 + ((g - 0.16) / 0.7) * 0.75;
        }
      }
    }
    drawBushSprite(buf, b, swayX, 0, state, growth, i);
  }

  const auraPulse = 0.5 + 0.5 * Math.sin(localFrame * 0.42);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dP = Math.hypot(x - headX, (y - headY) * 1.2);
      const dC = Math.hypot(x - coffinX, (y - coffinY) * 1.2);
      const n = valueNoise(x * 0.18 + localFrame * 0.24, y * 0.18 - localFrame * 0.16);
      const ringP = Math.max(0, 1 - Math.abs(dP - 19) / 10) + Math.max(0, 1 - dP / 26) * 0.45;
      const ringC = Math.max(0, 1 - Math.abs(dC - 18) / 9) * 0.7;
      const energy = Math.max(ringP, ringC) * (0.55 + n * 0.6) + auraPulse * 0.08;
      if (energy > 0.64 && bayer(x, y) < (energy - 0.48) * 0.88) {
        const col = energy > 1.05 ? PAL.auraHot : energy > 0.86 ? PAL.auraCrim : PAL.auraMid;
        mixPx(buf, x, y, col, 0.58);
      }
    }
  }

  const stride = moving ? localFrame * 0.62 : 0;
  const jolt = moving && Math.abs(Math.sin(stride)) > 0.75 ? 1 : 0;
  const s1x = headX - 5 * nx - 2 * ux;
  const s1y = headY - 5 * ny - 2 * uy;
  const s2x = headX + 8 * nx + 3 * ux;
  const s2y = headY + 8 * ny + 3 * uy;
  const coffFrontX = coffinX + 19 * ux;
  const coffFrontY = coffinY + 19 * uy;

  drawLargeCoffin(buf, coffinX, coffinY, ux, uy, nx, ny, jolt, 20, 9, 6, lightLevel, 0, 1);
  drawChain(buf, s1x - 1, s1y - 7, coffFrontX - 4 * nx, coffFrontY - 4 * ny - 2, jolt * 0.5, lightLevel, false);
  drawChain(buf, s2x - 1, s2y - 7, coffFrontX + 4 * nx, coffFrontY + 4 * ny - 2, jolt * 0.5, lightLevel, false);

  if (s1y <= s2y) {
    drawOccultistFigure(buf, s1x, s1y, stride, moving, lightLevel, false);
    drawOccultistFigure(buf, s2x, s2y, stride + 0.8, moving, lightLevel, false);
  } else {
    drawOccultistFigure(buf, s2x, s2y, stride + 0.8, moving, lightLevel, false);
    drawOccultistFigure(buf, s1x, s1y, stride, moving, lightLevel, false);
  }
}

function renderAct5(buf: Uint8ClampedArray, localFrame: number): void {
  buf.set(groundTower4);
  const vx = ACT4_END.x - ACT4_START.x;
  const vy = ACT4_END.y - ACT4_START.y;
  const pathLen = Math.hypot(vx, vy);
  const ux = vx / pathLen;
  const uy = vy / pathLen;
  const nx = -uy;
  const ny = ux;

  const restHeadX = ACT4_END.x;
  const restHeadY = ACT4_END.y;
  const restCoffDist = pathLen - 46;
  const restCoffX = ACT4_START.x + ux * restCoffDist;
  const restCoffY = ACT4_START.y + uy * restCoffDist;

  let spillIntensity = 1.0;
  if (localFrame >= 24 && localFrame <= 45) {
    spillIntensity = Math.max(0.28, 1.0 - ((localFrame - 24) / 21) * 0.72);
  } else if (localFrame > 45) {
    spillIntensity = 0.28;
  }
  drawColossalPortalAndGlow4(buf, 36 + localFrame, spillIntensity);

  let riftOpen = 0;
  if (localFrame >= 46 && localFrame <= 55) riftOpen = (localFrame - 45) / 10;
  else if (localFrame > 55 && localFrame <= 80) riftOpen = 1;
  else if (localFrame >= 81 && localFrame <= 86) riftOpen = Math.max(0, 1 - (localFrame - 80) / 6);
  applyLeftBrickOpening(buf, riftOpen);

  const leaving = localFrame >= 8 && localFrame <= 31;
  const leaveT = localFrame < 8 ? 0 : Math.min(1, (localFrame - 7) / 24);
  const occDist = pathLen - leaveT * (pathLen + 48);
  const sideBulge = localFrame < 8 ? 0 : Math.sin(Math.min(1, leaveT * 1.45) * Math.PI * 0.85);
  const lat1 = -5 - 15 * sideBulge;
  const lat2 = 8 + 15 * sideBulge;
  const s1x = ACT4_START.x + ux * (occDist - 2) + nx * lat1;
  const s1y = ACT4_START.y + uy * (occDist - 2) + ny * lat1;
  const s2x = ACT4_START.x + ux * (occDist + 3) + nx * lat2;
  const s2y = ACT4_START.y + uy * (occDist + 3) + ny * lat2;
  const occVisible = localFrame <= 31 && (s2x > -16 || s1x > -16);

  const windPhase = (localFrame / 48) * Math.PI * 2;
  for (let i = 0; i < bushes4.length; i++) {
    const b = bushes4[i];
    const rx = b.x - ACT4_START.x;
    const ry = b.y - ACT4_START.y;
    const proj = rx * ux + ry * uy;
    const perp = Math.abs(rx * nx + ry * ny);
    const gust = Math.sin(windPhase - b.x * 0.025 - b.y * 0.02 + b.phaseOffset);
    const swayX = gust > 0.36 ? 1 : gust < -0.58 ? -1 : 0;
    let state: 'normal' | 'wither' | 'regrow' | 'dead' = 'normal';
    let growth = 1;

    if (localFrame <= 40) {
      if (localFrame < 8 && perp < 22) {
        const g = Math.max(0, (restCoffDist - 21 - proj) / 36);
        if (proj <= restCoffDist - 21 && proj > restCoffDist - 57) {
          state = g < 0.2 ? 'dead' : g < 0.85 ? 'regrow' : 'normal';
          growth = 0.3 + g * 0.7;
        }
      } else if (localFrame >= 8) {
        const d1 = Math.hypot(b.x - s1x, b.y - s1y);
        const d2 = Math.hypot(b.x - s2x, b.y - s2y);
        if (d1 < 13 || d2 < 13) {
          state = d1 < 8 || d2 < 8 ? 'dead' : 'wither';
        } else if (
          proj > occDist + 6 &&
          proj < occDist + 40 &&
          (Math.abs(rx * nx + ry * ny - lat1) < 12 || Math.abs(rx * nx + ry * ny - lat2) < 12)
        ) {
          const g = (proj - (occDist + 6)) / 34;
          state = g < 0.2 ? 'dead' : g < 0.85 ? 'regrow' : 'normal';
          growth = 0.3 + g * 0.7;
        }
      }
    }
    drawBushSprite(buf, b, swayX, 0, state, growth, i);
  }

  if (occVisible) {
    const auraFade = localFrame < 8 ? 1 : Math.max(0, 1 - leaveT * 0.45);
    for (const pt of [
      { x: s1x, y: s1y },
      { x: s2x, y: s2y },
    ]) {
      const minX = Math.max(0, Math.floor(pt.x - 18));
      const maxX = Math.min(W - 1, Math.ceil(pt.x + 18));
      const minY = Math.max(0, Math.floor(pt.y - 16));
      const maxY = Math.min(H - 1, Math.ceil(pt.y + 16));
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const dP = Math.hypot(x - pt.x, (y - pt.y) * 1.2);
          const n = valueNoise(x * 0.2 + localFrame * 0.24, y * 0.2 - localFrame * 0.16);
          const ringP =
            (Math.max(0, 1 - Math.abs(dP - 11) / 6) + Math.max(0, 1 - dP / 15) * 0.35) * auraFade;
          const energy = ringP * (0.55 + n * 0.6);
          if (energy > 0.62 && bayer(x, y) < (energy - 0.46) * 0.85) {
            mixPx(buf, x, y, energy > 0.9 ? PAL.auraCrim : PAL.auraMid, 0.52);
          }
        }
      }
    }
  }

  let redGlow = 1.0;
  let detailReveal = 0.0;
  if (localFrame >= 24 && localFrame <= 45) {
    const k = (localFrame - 24) / 21;
    redGlow = 1 - k;
    detailReveal = k;
  } else if (localFrame > 45) {
    redGlow = 0;
    detailReveal = 1;
  }

  const riftTargetX = 166;
  const riftTargetY = 86;
  let coffX = restCoffX;
  let coffY = restCoffY;
  let coffScale = 1.0;
  let coffUx = ux;
  let coffUy = uy;
  let coffVisible = true;

  if (localFrame >= 65 && localFrame <= 77) {
    const dragT = (localFrame - 65) / 12;
    const ease = dragT * dragT * (3 - 2 * dragT);
    coffX = restCoffX + (riftTargetX - restCoffX) * ease;
    coffY = restCoffY + (riftTargetY - restCoffY) * ease;
    if (dragT > 0.6) coffScale = Math.max(0, 1 - (dragT - 0.6) / 0.4);
    const ddx = riftTargetX - restCoffX;
    const ddy = riftTargetY - restCoffY;
    const dLen = Math.hypot(ddx, ddy);
    coffUx = ux + (ddx / dLen - ux) * ease * 0.55;
    coffUy = uy + (ddy / dLen - uy) * ease * 0.55;
    const nLen = Math.hypot(coffUx, coffUy);
    coffUx /= nLen;
    coffUy /= nLen;
  } else if (localFrame >= 78) {
    coffX = riftTargetX;
    coffY = riftTargetY;
    coffVisible = false;
  }

  const coffNx = -coffUy;
  const coffNy = coffUx;
  const stride = leaving ? localFrame * 0.6 : 0;
  const light = Math.max(0.15, (1 - leaveT) * 0.95);

  if (occVisible && s1y < coffY) {
    drawOccultistFigure(buf, s1x, s1y, stride, leaving, light, leaving);
  }

  if (coffVisible && coffScale > 0.22) {
    const dropT = Math.min(1, localFrame / 6);
    const coffFrontX = coffX + 19 * coffScale * coffUx;
    const coffFrontY = coffY + 19 * coffScale * coffUy;
    const coldChains = redGlow < 0.35;

    if (localFrame < 8) {
      const s1HandX = restHeadX - 5 * nx - 2 * ux;
      const s1HandY = restHeadY - 5 * ny - 2 * uy - 7;
      const s2HandX = restHeadX + 8 * nx + 3 * ux;
      const s2HandY = restHeadY + 8 * ny + 3 * uy - 7;
      const floor1X = coffFrontX + 10 * ux - 5 * nx;
      const floor1Y = coffFrontY + 10 * uy - 5 * ny + 1;
      const floor2X = coffFrontX + 9 * ux + 6 * nx;
      const floor2Y = coffFrontY + 9 * uy + 6 * ny + 1;
      const e1x = s1HandX + (floor1X - s1HandX) * dropT;
      const e1y = s1HandY + (floor1Y - s1HandY) * dropT;
      const e2x = s2HandX + (floor2X - s2HandX) * dropT;
      const e2y = s2HandY + (floor2Y - s2HandY) * dropT;
      drawChain(buf, coffFrontX - 4 * nx, coffFrontY - 4 * ny - 2, e1x, e1y, dropT * 2.5, 1, false);
      drawChain(buf, coffFrontX + 4 * nx, coffFrontY + 4 * ny - 2, e2x, e2y, dropT * 2.5, 1, false);
    } else {
      const floor1X = coffFrontX + 10 * coffUx - 5 * coffNx;
      const floor1Y = coffFrontY + 10 * coffUy - 5 * coffNy + 1;
      const floor2X = coffFrontX + 9 * coffUx + 6 * coffNx;
      const floor2Y = coffFrontY + 9 * coffUy + 6 * coffNy + 1;
      drawChain(buf, coffFrontX - 4 * coffNx, coffFrontY - 4 * coffNy - 2, floor1X, floor1Y, 2.2, redGlow, coldChains);
      drawChain(buf, coffFrontX + 4 * coffNx, coffFrontY + 4 * coffNy - 2, floor2X, floor2Y, 2.2, redGlow, coldChains);
    }
  }

  if (coffVisible) {
    drawLargeCoffin(buf, coffX, coffY, coffUx, coffUy, coffNx, coffNy, 0, 20, 9, 6, redGlow, detailReveal, coffScale);
  }
  if (occVisible && s1y >= coffY) {
    drawOccultistFigure(buf, s1x, s1y, stride, leaving, light, leaving);
  }
  if (occVisible) {
    drawOccultistFigure(buf, s2x, s2y, stride + 0.8, leaving, light, leaving);
  }

  if (localFrame >= 56 && localFrame <= 81) {
    const tTime = localFrame * 0.35;
    if (localFrame <= 77) {
      const reach = localFrame <= 64 ? (localFrame - 55) / 9 : 1;
      drawTentacle(buf, 164, 76, coffX - 5, coffY - 5, reach, -1, tTime, 4.0, 1.4);
      drawTentacle(buf, 170, 90, coffX + 6, coffY - 2, reach, 1, tTime + 1.1, 4.4, 1.5);
      drawTentacle(buf, 162, 94, coffX - 9, coffY + 3, reach * 0.92, -1, tTime + 2.0, 3.4, 1.2);
      drawTentacle(buf, 168, 68, coffX + 2, coffY - 9, reach * 0.85, 1, tTime + 0.6, 3.0, 1.0);

      if (localFrame >= 64 && coffVisible && coffScale > 0.25) {
        for (const aOff of [-6, 6]) {
          const gx = coffX + aOff * coffUx;
          const gy = coffY + aOff * coffUy - 3;
          for (let b = -9 * coffScale; b <= 9 * coffScale; b += 0.6) {
            const px = Math.round(gx + b * coffNx);
            const py = Math.round(gy + b * coffNy - Math.cos((b / 9) * 1.4) * 3);
            setPx(buf, px, py, PAL.tentCore);
            setPx(buf, px, py - 1, PAL.tentRim);
            setPx(buf, px + 1, py, PAL.tentMid);
          }
        }
      }
    } else {
      const retract = Math.max(0, 1 - (localFrame - 77) / 4);
      drawTentacle(buf, 165, 78, 162, 84, retract, -1, tTime, 2.8, 1.0);
      drawTentacle(buf, 170, 88, 165, 92, retract, 1, tTime + 1.1, 3.0, 1.0);
    }
  }
}

export function renderTimelineFrame(frame: number): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = W;
  off.height = H;
  const octx = off.getContext('2d')!;
  const img = octx.createImageData(W, H);
  const buf = img.data;

  if (frame <= 27) {
    renderAct1(buf, frame);
  } else if (frame <= 33) {
    if (frame === 29) renderAct1(buf, 27);
    else if (frame === 32) renderAct2(buf, 0);
    else fillBlack(buf);
  } else if (frame <= 69) {
    renderAct2(buf, frame - 34);
  } else if (frame <= 73) {
    if (frame === 71) renderAct2(buf, 35);
    else fillBlack(buf);
  } else if (frame <= 113) {
    renderAct3(buf, frame - 74);
  } else if (frame <= 117) {
    if (frame === 115) renderAct3(buf, 39);
    else fillBlack(buf);
  } else if (frame <= 153) {
    renderAct4(buf, frame - 118);
  } else if (frame <= 245) {
    renderAct5(buf, frame - 154);
  } else if (frame <= 252) {
    // Crisp black flicker transition from Act 5 exterior into Act 6 roguelike tower interior!
    if (frame === 247) {
      renderAct5(buf, 91);
    } else if (frame === 249 || frame === 251) {
      const tmp = document.createElement('canvas');
      tmp.width = RW;
      tmp.height = RH;
      const tctx = tmp.getContext('2d')!;
      renderAct6TowerCanvas(tctx, frame === 249 ? 0 : 2, frame === 249 ? 0.1 : 0.25, 0, false);
      octx.imageSmoothingEnabled = false;
      octx.drawImage(tmp, 0, 0, W, H);
      const dimmed = octx.getImageData(0, 0, W, H);
      const k = frame === 249 ? 0.5 : 0.8;
      for (let i = 0; i < dimmed.data.length; i += 4) {
        dimmed.data[i] = (dimmed.data[i] * k) | 0;
        dimmed.data[i + 1] = (dimmed.data[i + 1] * k) | 0;
        dimmed.data[i + 2] = (dimmed.data[i + 2] * k) | 0;
      }
      octx.putImageData(dimmed, 0, 0);
      return off;
    } else {
      fillBlack(buf);
    }
  } else {
    fillBlack(buf);
  }

  octx.putImageData(img, 0, 0);
  return off;
}
