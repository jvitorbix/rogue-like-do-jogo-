import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Sun,
  Moon,
  ArrowLeft,
  Film,
} from 'lucide-react';
import {
  BANNER_COLORS,
  BOOTS,
  BRACER_COLORS,
  CUSTOM_TABS,
  DEFAULT_LOADOUT,
  EYE_COLORS,
  HALOS,
  HEADGEAR,
  MASK_COLORS,
  MASKS,
  METAL_COLORS,
  ORNAMENT_GROUPS,
  ORNAMENT_MAP,
  ORNAMENTS,
  PAULDRONS,
  SHOTGUN_SKINS,
  TUNICS,
  WEAPON_METAL_COLORS,
  ensureRimBuffers,
  getShotgunPreviewCanvas,
  getUnarmedIdleCanvas,
  renderRimLightCanvas,
} from '../hunter/hunterCore.js';
import type { HunterLoadout } from '../hunter/types';

interface CustomizationHubProps {
  loadout: HunterLoadout;
  mode: 'CREATOR' | 'PAUSE_EDIT';
  onChange: (next: HunterLoadout) => void;
  onConfirm: () => void;
  onBackToPause?: () => void;
  onBackToCinema?: () => void;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function CustomizationHub({
  loadout,
  mode,
  onChange,
  onConfirm,
  onBackToPause,
  onBackToCinema,
}: CustomizationHubProps) {
  const [activeTab, setActiveTab] = useState('tunic');
  const [rimLightOn, setRimLightOn] = useState(true);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rimBufRef = useRef<ReturnType<typeof ensureRimBuffers>>(null);
  const loadoutRef = useRef(loadout);
  const tabRef = useRef(activeTab);
  const lightRef = useRef(rimLightOn);

  loadoutRef.current = loadout;
  tabRef.current = activeTab;
  lightRef.current = rimLightOn;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mode === 'PAUSE_EDIT' && onBackToPause) {
        e.preventDefault();
        onBackToPause();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, onBackToPause]);

  // Live animated rim-lit preview canvas
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;

    const renderPreview = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      elapsed += dt;

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.imageSmoothingEnabled = false;
          ctx.clearRect(0, 0, w, h);

          const bg = ctx.createLinearGradient(0, 0, 0, h);
          bg.addColorStop(0, '#0f0a17');
          bg.addColorStop(0.68, '#191026');
          bg.addColorStop(1, '#120b1c');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);

          if (tabRef.current === 'weapons') {
            const rad = ctx.createRadialGradient(w / 2, 148, 12, w / 2, 148, 128);
            rad.addColorStop(0, 'rgba(201, 150, 48, 0.22)');
            rad.addColorStop(0.55, 'rgba(130, 82, 190, 0.08)');
            rad.addColorStop(1, 'rgba(15, 10, 23, 0)');
            ctx.fillStyle = rad;
            ctx.fillRect(0, 0, w, h);

            ctx.strokeStyle = 'rgba(201, 150, 48, 0.24)';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(20, 62, w - 40, 174);

            const bob = Math.sin(elapsed * 2) * 3;
            ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
            ctx.beginPath();
            ctx.ellipse(w / 2, 206, 86, 7, 0, 0, Math.PI * 2);
            ctx.fill();

            const spr = getShotgunPreviewCanvas('shotgun', loadoutRef.current);
            const dw = spr.width * 4;
            const dh = spr.height * 4;
            const dx = Math.round((w - dw) / 2);
            const dy = Math.round(142 - dh / 2 + bob);
            ctx.drawImage(spr, dx, dy, dw, dh);

            if (lightRef.current) {
              const buf = ensureRimBuffers(rimBufRef.current, spr.width, spr.height);
              rimBufRef.current = buf;
              if (buf) {
                const rim = renderRimLightCanvas(
                  spr,
                  [
                    { lx: -0.65, ly: -0.65, r: 255, g: 220, b: 130, intensity: 0.78 },
                    { lx: 0.75, ly: 0.2, r: 175, g: 132, b: 255, intensity: 0.46 },
                  ],
                  buf,
                );
                if (rim) ctx.drawImage(rim, dx, dy, dw, dh);
              }
            }
          } else {
            // Gothic arch niche behind Aurelius
            ctx.strokeStyle = 'rgba(201, 150, 48, 0.24)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(w / 2, 134, 86, Math.PI, 0);
            ctx.lineTo(w / 2 + 86, 252);
            ctx.lineTo(w / 2 - 86, 252);
            ctx.closePath();
            ctx.stroke();

            ctx.fillStyle = '#241833';
            ctx.fillRect(0, 252, w, h - 252);
            ctx.fillStyle = 'rgba(201, 150, 48, 0.34)';
            ctx.fillRect(0, 252, w, 1);

            ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
            ctx.beginPath();
            ctx.ellipse(w / 2, 255, 42, 8, 0, 0, Math.PI * 2);
            ctx.fill();

            const frame = Math.floor(elapsed * 12) % 20;
            const spr = getUnarmedIdleCanvas(frame, loadoutRef.current);
            const cx = Math.round(w / 2);

            ctx.save();
            ctx.translate(cx, 252);
            ctx.drawImage(spr, -126, -198, 252, 216);

            if (lightRef.current) {
              const buf = ensureRimBuffers(rimBufRef.current, spr.width, spr.height);
              rimBufRef.current = buf;
              if (buf) {
                const rim = renderRimLightCanvas(
                  spr,
                  [
                    { lx: -0.7, ly: -0.55, r: 255, g: 214, b: 120, intensity: 0.72 },
                    { lx: 0.78, ly: -0.1, r: 214, g: 58, b: 78, intensity: 0.48 },
                  ],
                  buf,
                );
                if (rim) ctx.drawImage(rim, -126, -198, 252, 216);
              }
            }
            ctx.restore();
          }
        }
      }

      rafId = requestAnimationFrame(renderPreview);
    };

    rafId = requestAnimationFrame(renderPreview);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const currentHeadgear = HEADGEAR.find((h) => h.id === loadout.headgear);
  const maskDisabled = Boolean(currentHeadgear?.replacesMask);

  const updateField = <K extends keyof HunterLoadout>(key: K, value: HunterLoadout[K]) => {
    onChange({ ...loadout, [key]: value });
  };

  const toggleOrnament = (id: string) => {
    const exists = loadout.ornaments.includes(id);
    const next = exists ? loadout.ornaments.filter((x) => x !== id) : [...loadout.ornaments, id];
    onChange({ ...loadout, ornaments: next });
  };

  const randomize = () => {
    const ornCount = Math.floor(Math.random() * 5);
    const pool = [...ORNAMENTS].sort(() => Math.random() - 0.5).slice(0, ornCount);
    onChange({
      tunic: pickRandom(TUNICS).id,
      pauldron: pickRandom(PAULDRONS).id,
      boots: pickRandom(BOOTS).id,
      headgear: pickRandom(HEADGEAR).id,
      mask: pickRandom(MASKS).id,
      halo: pickRandom(HALOS).id,
      ornaments: pool.map((o) => o.id),
      shotgunSkin: pickRandom(SHOTGUN_SKINS).id,
      eyeColor: pickRandom(EYE_COLORS).id,
      metalColor: pickRandom(METAL_COLORS).id,
      maskColor: pickRandom(MASK_COLORS).id,
      weaponMetalColor: pickRandom(WEAPON_METAL_COLORS).id,
      bracerColor: pickRandom(BRACER_COLORS).id,
      bannerColor: pickRandom(BANNER_COLORS).id,
    });
  };

  const resetDefault = () => {
    onChange({ ...DEFAULT_LOADOUT, ornaments: [...DEFAULT_LOADOUT.ornaments] });
  };

  const renderCardList = (
    items: Array<{ id: string; name: string; subtitle?: string; colors?: Record<string, string> }>,
    selectedId: string,
    onSelect: (id: string) => void,
    disabled = false,
  ) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      {items.map((item) => {
        const active = item.id === selectedId;
        const swatch = item.colors?.cape || item.colors?.mid || null;
        return (
          <button
            key={item.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(item.id)}
            className={`group text-left rounded-lg border px-3.5 py-2.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              active
                ? 'border-[#e5b85a] bg-[#2a1d19]/90 shadow-[0_0_18px_rgba(201,150,48,0.18)]'
                : 'border-[#3a2845] bg-[#140d1d]/85 hover:border-[#8f6a30] hover:bg-[#1e1429]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {swatch && (
                  <span
                    className="w-3.5 h-3.5 rounded-sm border border-white/25 shrink-0"
                    style={{ background: swatch }}
                  />
                )}
                <span className="font-sans-ui text-[13px] font-semibold text-[#f3e7d3] truncate">
                  {item.name}
                </span>
              </div>
              {active && <Check className="w-3.5 h-3.5 text-[#f2ca63] shrink-0" />}
            </div>
            {item.subtitle && (
              <p className="font-sans-ui text-[11px] text-[#a798b8] mt-1 leading-snug">
                {item.subtitle}
              </p>
            )}
          </button>
        );
      })}
    </div>
  );

  const renderSwatchRow = (
    title: string,
    items: Array<{ id: string; name: string; swatch?: string }>,
    selectedId: string,
    onSelect: (id: string) => void,
  ) => (
    <div className="rounded-lg border border-[#32223d] bg-[#120b1a]/80 p-3">
      <div className="flex items-center justify-between mb-2">
        <h4 className="font-display text-[11px] uppercase tracking-[0.14em] text-[#e5c16c]">
          {title}
        </h4>
        <span className="font-mono-ui text-[10px] text-[#9c8db0]">
          {items.find((i) => i.id === selectedId)?.name ?? ''}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => {
          const active = item.id === selectedId;
          return (
            <button
              key={item.id}
              type="button"
              title={item.name}
              onClick={() => onSelect(item.id)}
              className={`w-7 h-7 rounded-md border transition-transform cursor-pointer ${
                active
                  ? 'border-[#fff2c2] scale-110 ring-2 ring-[#c99630]/60'
                  : 'border-white/20 hover:scale-105'
              }`}
              style={{ background: item.swatch || '#777' }}
            />
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#040307]/92 backdrop-blur-md p-3 sm:p-6">
      <div className="relative w-full max-w-[1040px] max-h-[92vh] flex flex-col rounded-xl border border-[#c99630]/45 bg-[#0e0914]/98 shadow-[0_24px_80px_rgba(0,0,0,0.88)] overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#3a2845] bg-gradient-to-r from-[#1a1024] via-[#130b1c] to-[#1a1024]">
          <div>
            <div className="flex items-center gap-2 text-[#e5b85a]">
              <Sparkles className="w-4 h-4" />
              <span className="font-mono-ui text-[10px] uppercase tracking-[0.22em] text-[#c99630]">
                {mode === 'CREATOR' ? 'Despertar na Torre' : 'Personalização'}
              </span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-[0.06em] text-[#f7ecd7]">
              Relicário da Inquisição
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={randomize}
              className="flex items-center gap-1.5 rounded-md border border-[#4a3458] bg-[#1b1224] px-2.5 py-1.5 text-[11px] font-sans-ui text-[#e6d8f0] hover:border-[#c99630] hover:text-[#ffe8a6] transition-colors cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Aleatório
            </button>
            <button
              type="button"
              onClick={resetDefault}
              className="flex items-center gap-1.5 rounded-md border border-[#4a3458] bg-[#1b1224] px-2.5 py-1.5 text-[11px] font-sans-ui text-[#e6d8f0] hover:border-[#c99630] hover:text-[#ffe8a6] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Padrão
            </button>
          </div>
        </div>

        {/* Main Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Left: Live Character Preview */}
          <div className="md:w-[300px] shrink-0 flex flex-col items-center justify-between p-4 border-b md:border-b-0 md:border-r border-[#33223e] bg-[#0b0711]">
            <div className="relative w-full max-w-[270px] rounded-lg border border-[#c99630]/35 overflow-hidden shadow-inner">
              <canvas
                ref={canvasRef}
                width={260}
                height={292}
                className="pixelated block w-full h-auto"
              />
              <button
                type="button"
                onClick={() => setRimLightOn((v) => !v)}
                className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-md border border-[#c99630]/40 bg-[#0d0814]/85 px-2 py-1 text-[10px] font-mono-ui text-[#f2ca63] hover:bg-[#1e1428] cursor-pointer"
                title="Alternar luz de recorte"
              >
                {rimLightOn ? <Sun className="w-3 h-3" /> : <Moon className="w-3 h-3" />}
                {rimLightOn ? 'Luz' : 'Sem luz'}
              </button>
            </div>

            <div className="w-full mt-3 text-center">
              <p className="font-display text-sm tracking-[0.08em] text-[#f3e3c3]">Aurelius</p>
              <p className="font-mono-ui text-[10px] text-[#9b89ad] mt-0.5">
                {TUNICS.find((t) => t.id === loadout.tunic)?.name}
              </p>
            </div>
          </div>

          {/* Right: Tabs & Options */}
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Category Tabs */}
            <div className="flex flex-wrap gap-1.5 px-4 py-2.5 border-b border-[#2c1f36] bg-[#120b1a]">
              {CUSTOM_TABS.map((tab) => {
                const active = tab.id === activeTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`rounded-md px-2.5 py-1.5 text-[11px] font-sans-ui font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'border-[#e5b85a] bg-[#3a251a] text-[#ffe8a6]'
                        : 'border-[#33233e] bg-[#181022] text-[#c0b2cf] hover:border-[#785930] hover:text-[#f2e5d2]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Tab Content */}
            <div className="flex-1 min-h-0 overflow-y-auto gothic-scroll p-4 space-y-3">
              {activeTab === 'tunic' &&
                renderCardList(TUNICS, loadout.tunic, (id) => updateField('tunic', id))}
              {activeTab === 'headgear' &&
                renderCardList(HEADGEAR, loadout.headgear, (id) => updateField('headgear', id))}
              {activeTab === 'mask' && (
                <>
                  {maskDisabled && (
                    <div className="rounded-md border border-[#8f5c28]/50 bg-[#2a1a10]/70 px-3 py-2 text-[11px] font-sans-ui text-[#f0cf8b]">
                      O capuz selecionado substitui a máscara automaticamente.
                    </div>
                  )}
                  {renderCardList(
                    MASKS,
                    loadout.mask,
                    (id) => updateField('mask', id),
                    maskDisabled,
                  )}
                </>
              )}
              {activeTab === 'halo' &&
                renderCardList(HALOS, loadout.halo, (id) => updateField('halo', id))}
              {activeTab === 'pauldron' &&
                renderCardList(PAULDRONS, loadout.pauldron, (id) => updateField('pauldron', id))}
              {activeTab === 'boots' &&
                renderCardList(BOOTS, loadout.boots, (id) => updateField('boots', id))}
              {activeTab === 'weapons' &&
                renderCardList(SHOTGUN_SKINS, loadout.shotgunSkin, (id) =>
                  updateField('shotgunSkin', id),
                )}
              {activeTab === 'ornaments' && (
                <div className="space-y-4">
                  {ORNAMENT_GROUPS.map((group) => (
                    <div key={group.id} className="space-y-2">
                      <div>
                        <h4 className="font-display text-xs uppercase tracking-[0.14em] text-[#e5c16c]">
                          {group.title}
                        </h4>
                        <p className="font-sans-ui text-[11px] text-[#9b8dae]">{group.subtitle}</p>
                      </div>
                      {group.groups.map((sub, si) => (
                        <div key={si} className="space-y-1.5">
                          {'label' in sub && sub.label && (
                            <span className="font-mono-ui text-[10px] uppercase tracking-[0.16em] text-[#8b7ba1]">
                              {sub.label}
                            </span>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {sub.ids.map((id) => {
                              const item = ORNAMENT_MAP.get(id);
                              if (!item) return null;
                              const active = loadout.ornaments.includes(id);
                              return (
                                <button
                                  key={id}
                                  type="button"
                                  onClick={() => toggleOrnament(id)}
                                  className={`text-left rounded-lg border px-3 py-2 transition-all cursor-pointer ${
                                    active
                                      ? 'border-[#e5b85a] bg-[#2a1d19]/90'
                                      : 'border-[#33223e] bg-[#140d1d]/80 hover:border-[#785930]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-sans-ui text-[12px] font-medium text-[#f2e5d2]">
                                      {item.name}
                                    </span>
                                    {active && (
                                      <Check className="w-3.5 h-3.5 text-[#f2ca63] shrink-0" />
                                    )}
                                  </div>
                                  {item.subtitle && (
                                    <p className="font-sans-ui text-[10px] text-[#9d8eb0] mt-0.5 leading-snug">
                                      {item.subtitle}
                                    </p>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
              {activeTab === 'colors' && (
                <div className="space-y-2.5">
                  {renderSwatchRow('Olhos & Brilho', EYE_COLORS, loadout.eyeColor, (id) =>
                    updateField('eyeColor', id),
                  )}
                  {renderSwatchRow('Metais & Ornamentos', METAL_COLORS, loadout.metalColor, (id) =>
                    updateField('metalColor', id),
                  )}
                  {renderSwatchRow('Cor da Máscara', MASK_COLORS, loadout.maskColor, (id) =>
                    updateField('maskColor', id),
                  )}
                  {renderSwatchRow(
                    'Aço das Armas',
                    WEAPON_METAL_COLORS,
                    loadout.weaponMetalColor,
                    (id) => updateField('weaponMetalColor', id),
                  )}
                  {renderSwatchRow('Braçadeiras', BRACER_COLORS, loadout.bracerColor, (id) =>
                    updateField('bracerColor', id),
                  )}
                  {renderSwatchRow('Estandartes', BANNER_COLORS, loadout.bannerColor, (id) =>
                    updateField('bannerColor', id),
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-[#3a2845] bg-[#120b19]">
          <div className="flex items-center gap-2">
            {mode === 'PAUSE_EDIT' && onBackToPause && (
              <button
                type="button"
                onClick={onBackToPause}
                className="flex items-center gap-1.5 rounded-md border border-[#4a3458] bg-[#1c1326] px-3 py-2 text-xs font-sans-ui text-[#e2d4ed] hover:border-[#c99630] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Voltar à pausa
              </button>
            )}
            {mode === 'CREATOR' && onBackToCinema && (
              <button
                type="button"
                onClick={onBackToCinema}
                className="flex items-center gap-1.5 rounded-md border border-[#422f4d] bg-[#171020] px-3 py-2 text-xs font-sans-ui text-[#c7b7d4] hover:border-[#9e7634] hover:text-[#f2e2c4] transition-colors cursor-pointer"
              >
                <Film className="w-3.5 h-3.5" />
                Rever abertura
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onConfirm}
            className="flex items-center gap-2 rounded-md border border-[#f2ca63] bg-gradient-to-r from-[#6e1c28] via-[#8a2432] to-[#6e1c28] px-5 py-2.5 text-xs sm:text-sm font-display font-bold tracking-[0.08em] text-[#fff4d4] shadow-[0_0_24px_rgba(201,42,53,0.45)] hover:brightness-115 active:scale-[0.98] transition-all cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            {mode === 'CREATOR' ? 'Confirmar e Jogar' : 'Continuar jogo'}
          </button>
        </div>
      </div>
    </div>
  );
}
