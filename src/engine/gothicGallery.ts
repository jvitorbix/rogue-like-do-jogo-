// Crops, downsamples to crisp pixel art, and subtly color-grades the 6 gothic
// oil paintings from the two attached triptych PNG sheets so they blend
// naturally into the weathered stone walls of the tower.

export const GALLERY_W = 34;
export const GALLERY_H = 26;

interface PaintingCropSpec {
  src: string;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

// Exact inner painting coordinates inside the 2172x724 triptych sheets
// (excluding pure-black backdrop and original outer bronze frame)
const PAINTING_SPECS: PaintingCropSpec[] = [
  // 0: Mourning woman in crimson cloak with skull
  { src: '/assets/aistudio/Tr_ptico_Pixel_Art_de_Melancolia_b16e418e.png', sx: 78, sy: 196, sw: 572, sh: 420 },
  // 1: Moonlit ruined gothic tower silhouette & twisted tree
  { src: '/assets/aistudio/Tr_ptico_Pixel_Art_de_Melancolia_b16e418e.png', sx: 792, sy: 196, sw: 588, sh: 420 },
  // 2: Winged stone angel leaning over pale wildflowers
  { src: '/assets/aistudio/Tr_ptico_Pixel_Art_de_Melancolia_b16e418e.png', sx: 1522, sy: 196, sw: 574, sh: 420 },
  // 3: Skull on crimson tome beside lit candle
  { src: '/assets/aistudio/Tr_ptico_G_tico_em_Pixel_Art_552230a9.png', sx: 70, sy: 172, sw: 578, sh: 440 },
  // 4: Ruined classical colonnade beside moonlit water
  { src: '/assets/aistudio/Tr_ptico_G_tico_em_Pixel_Art_552230a9.png', sx: 796, sy: 172, sw: 578, sh: 440 },
  // 5: Antique hourglass with crimson drapes & dark roses
  { src: '/assets/aistudio/Tr_ptico_G_tico_em_Pixel_Art_552230a9.png', sx: 1522, sy: 172, sw: 578, sh: 440 },
  // 6: Classical stone bust with laurel wreath & crimson drape
  { src: '/assets/aistudio/Tr_ptico_G_tico_em_Tons_Sombrios_94b19b4f.png', sx: 58, sy: 252, sw: 474, sh: 424 },
  // 7: Vaulted gothic sanctuary arch with violet stained glass & candelabras
  { src: '/assets/aistudio/Tr_ptico_G_tico_em_Tons_Sombrios_94b19b4f.png', sx: 649, sy: 252, sw: 476, sh: 424 },
  // 8: Pale lilies in stone vase beside stacked tomes & crimson cloth
  { src: '/assets/aistudio/Tr_ptico_G_tico_em_Tons_Sombrios_94b19b4f.png', sx: 1242, sy: 252, sw: 474, sh: 424 },
];

const bakedCanvases: Array<HTMLCanvasElement | null> = new Array(PAINTING_SPECS.length).fill(null);
const loadedSheets = new Set<string>();
let bootStarted = false;

function adaptPixelToTowerPalette(r: number, g: number, b: number, px: number, py: number): [number, number, number] {
  // Subtle desaturation so reds & warm highlights match the tower's dried-wine & stone tones
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  const sat = 0.80;
  let nr = luma + (r - luma) * sat;
  let ng = luma + (g - luma) * sat;
  let nb = luma + (b - luma) * sat;

  // Slightly darken overall luminance so the paintings sit quietly inside the shadowed stone chamber
  const dim = 0.84;
  nr *= dim;
  ng *= dim;
  nb *= dim;

  // Lift ultra-dark pure blacks gently toward the tower's deep plum-charcoal canvas shadow (#120e15)
  const lift = Math.max(0, 1 - luma / 64);
  nr += lift * 14;
  ng += lift * 10;
  nb += lift * 18;

  // Subtle aged bronze/sepia oil glaze (10%) for museum unity with the antique gold frames
  nr = nr * 0.90 + 18 * 0.10;
  ng = ng * 0.90 + 14 * 0.10;
  nb = nb * 0.90 + 16 * 0.10;

  // Faint edge varnish vignette inside the canvas
  const edgeX = Math.min(px, GALLERY_W - 1 - px);
  const edgeY = Math.min(py, GALLERY_H - 1 - py);
  const edgeDist = Math.min(edgeX, edgeY);
  if (edgeDist < 2) {
    const vig = edgeDist === 0 ? 0.68 : 0.86;
    nr *= vig;
    ng *= vig;
    nb *= vig;
  }

  // Gentle color quantization for crisp hand-crafted pixel-art coherence
  const step = 12;
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v / step) * step));
  return [clamp(nr), clamp(ng), clamp(nb)];
}

function bakeSheetPaintings(src: string, img: HTMLImageElement): void {
  const scratch = document.createElement('canvas');
  scratch.width = GALLERY_W;
  scratch.height = GALLERY_H;
  const sctx = scratch.getContext('2d', { willReadFrequently: true });
  if (!sctx) return;

  PAINTING_SPECS.forEach((spec, idx) => {
    if (spec.src !== src) return;

    // Slight box-smoothing downsample first, then pixel-palette adaptation & quantization
    sctx.clearRect(0, 0, GALLERY_W, GALLERY_H);
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'medium';
    sctx.drawImage(img, spec.sx, spec.sy, spec.sw, spec.sh, 0, 0, GALLERY_W, GALLERY_H);

    const imgData = sctx.getImageData(0, 0, GALLERY_W, GALLERY_H);
    const data = imgData.data;

    for (let y = 0; y < GALLERY_H; y++) {
      for (let x = 0; x < GALLERY_W; x++) {
        const i = (y * GALLERY_W + x) * 4;
        const [r, g, b] = adaptPixelToTowerPalette(data[i], data[i + 1], data[i + 2], x, y);
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = 255;
      }
    }

    const out = document.createElement('canvas');
    out.width = GALLERY_W;
    out.height = GALLERY_H;
    const octx = out.getContext('2d');
    if (octx) {
      octx.imageSmoothingEnabled = false;
      octx.putImageData(imgData, 0, 0);
      bakedCanvases[idx] = out;
    }
  });
}

export function ensureGalleryLoaded(): void {
  if (bootStarted || typeof window === 'undefined') return;
  bootStarted = true;

  const uniqueSources = Array.from(new Set(PAINTING_SPECS.map((s) => s.src)));
  for (const src of uniqueSources) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      loadedSheets.add(src);
      bakeSheetPaintings(src, img);
    };
    img.src = src;
  }
}

export function getGalleryPaintingCanvas(index: number): HTMLCanvasElement | null {
  const safeIdx = ((index % PAINTING_SPECS.length) + PAINTING_SPECS.length) % PAINTING_SPECS.length;
  return bakedCanvases[safeIdx];
}

export function isGalleryReady(): boolean {
  return loadedSheets.size >= 3;
}
