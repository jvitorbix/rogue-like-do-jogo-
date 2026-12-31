import {
  Flame,
  HelpCircle,
  Pause,
  Play,
  Shirt,
  Sparkles,
  Volume2,
  VolumeX,
  ArrowDownToLine,
} from 'lucide-react';
import { RUNE_CATALOG, WEAPON_STATS } from '../hunter/hunterCore.js';
import type { TowerHudSnapshot, VirtualAction, WeaponId } from '../hunter/types';

interface TowerHudProps {
  hud: TowerHudSnapshot;
  weaponIcons: Record<WeaponId, string>;
  onSelectWeapon: (weapon: WeaponId) => void;
  onOpenRunes: () => void;
  onOpenControls: () => void;
  onOpenCustomizer: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onResetGround: () => void;
  onVirtualInput: (action: VirtualAction, down: boolean) => void;
}

const WEAPON_IDS: WeaponId[] = ['shotgun', 'crossbow', 'cannon'];

export function TowerHud({
  hud,
  weaponIcons,
  onSelectWeapon,
  onOpenRunes,
  onOpenControls,
  onOpenCustomizer,
  onToggleMute,
  onTogglePause,
  onResetGround,
  onVirtualInput,
}: TowerHudProps) {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const enPct = Math.max(0, Math.min(100, (hud.energy / Math.max(1, hud.maxEnergy)) * 100));
  const runeSpec = hud.equippedRune ? RUNE_CATALOG[hud.equippedRune] : null;
  const RuneIcon = hud.equippedRune === 'ember_wave' ? Flame : Sparkles;

  return (
    <>
      {/* Top-left: Health, Energy & Altitude */}
      <div className="fixed top-3 left-3 z-20 flex flex-col gap-1.5 pointer-events-none">
        <div className="w-[212px] rounded-lg border border-[#c99630]/35 bg-[#0a070f]/88 backdrop-blur-sm px-3 py-2 shadow-lg">
          <div className="flex items-center justify-between text-[10px] font-mono-ui text-[#f2ca63] mb-1">
            <span>AURELIUS</span>
            <span>
              Andar {String(hud.floorNum).padStart(2, '0')} •{' '}
              {hud.altitudeMeters > 0 ? `+${hud.altitudeMeters}m` : 'Térreo'}
            </span>
          </div>

          {/* HP Bar */}
          <div className="h-2.5 rounded-sm bg-[#1f131b] border border-[#4a2631] overflow-hidden mb-1">
            <div
              className="h-full bg-gradient-to-r from-[#8e1b2d] to-[#e63950] transition-all duration-150"
              style={{ width: `${hpPct}%` }}
            />
          </div>

          {/* Dash / Energy Bar */}
          <div className="h-1.5 rounded-sm bg-[#151822] border border-[#2d384f] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#2c8eb8] to-[#78e8ff] transition-all duration-75"
              style={{ width: `${enPct}%` }}
            />
          </div>
        </div>

        {/* Active Combo Callout */}
        {hud.comboLabel && (
          <div className="inline-flex w-fit items-center gap-1.5 rounded-md border border-[#ff4d6d]/55 bg-[#1b0b13]/88 px-2.5 py-1 text-[11px] font-display tracking-[0.06em] text-[#ffd4de] shadow-md">
            <span className="w-1.5 h-1.5 rounded-full bg-[#ff4d6d]" />
            {hud.comboLabel}
          </div>
        )}
      </div>

      {/* Top-right: Quick Actions */}
      <div className="fixed top-3 right-3 z-20 flex items-center gap-1.5">
        {hud.altitudeMeters >= 20 && (
          <button
            type="button"
            title="Voltar ao térreo"
            onClick={onResetGround}
            className="flex items-center gap-1 rounded-md border border-[#4a3458] bg-[#0e0916]/88 px-2 py-1.5 text-[11px] font-sans-ui text-[#e2d4ed] hover:border-[#c99630] hover:text-[#ffe8a6] transition-colors cursor-pointer backdrop-blur-sm"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          title="Runas da Lâmina [I]"
          onClick={onOpenRunes}
          className="flex items-center gap-1 rounded-md border border-[#4a3458] bg-[#0e0916]/88 px-2.5 py-1.5 text-[11px] font-sans-ui text-[#e2d4ed] hover:border-[#c99630] hover:text-[#ffe8a6] transition-colors cursor-pointer backdrop-blur-sm"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#78e8ff]" />
          <span className="hidden sm:inline">Runas</span>
        </button>
        <button
          type="button"
          title="Personalizar (Relicário)"
          onClick={onOpenCustomizer}
          className="flex items-center gap-1 rounded-md border border-[#4a3458] bg-[#0e0916]/88 px-2.5 py-1.5 text-[11px] font-sans-ui text-[#e2d4ed] hover:border-[#c99630] hover:text-[#ffe8a6] transition-colors cursor-pointer backdrop-blur-sm"
        >
          <Shirt className="w-3.5 h-3.5 text-[#f2ca63]" />
          <span className="hidden sm:inline">Relicário</span>
        </button>
        <button
          type="button"
          title="Controles"
          onClick={onOpenControls}
          className="rounded-md border border-[#4a3458] bg-[#0e0916]/88 p-1.5 text-[#e2d4ed] hover:border-[#c99630] hover:text-[#ffe8a6] transition-colors cursor-pointer backdrop-blur-sm"
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title={hud.muted ? 'Ativar som' : 'Silenciar'}
          onClick={onToggleMute}
          className="rounded-md border border-[#4a3458] bg-[#0e0916]/88 p-1.5 text-[#e2d4ed] hover:border-[#c99630] hover:text-[#ffe8a6] transition-colors cursor-pointer backdrop-blur-sm"
        >
          {hud.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          title="Pausar [ESC / P]"
          onClick={onTogglePause}
          className="rounded-md border border-[#c99630]/55 bg-[#1a1120]/90 p-1.5 text-[#ffe8a6] hover:bg-[#2f1d28] transition-colors cursor-pointer backdrop-blur-sm"
        >
          {hud.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Bottom-left: Weapon slots & Ammo + Equipped Rune */}
      <div className="fixed bottom-3 left-3 z-20 flex flex-wrap items-end gap-2">
        <div className="flex items-center gap-1.5 rounded-lg border border-[#3a2845] bg-[#0a070f]/88 backdrop-blur-sm p-1.5 shadow-lg">
          {WEAPON_IDS.map((id, idx) => {
            const spec = WEAPON_STATS[id];
            const active = hud.weapon === id;
            return (
              <button
                key={id}
                type="button"
                title={`${spec.name} [${idx + 1}]`}
                onClick={() => onSelectWeapon(id)}
                className={`relative flex flex-col items-center justify-center rounded-md border px-2 py-1 transition-all cursor-pointer ${
                  active
                    ? 'border-[#e5b85a] bg-[#2a1d1a] shadow-[0_0_12px_rgba(201,150,48,0.22)]'
                    : 'border-[#2f203a] bg-[#120b1a] opacity-75 hover:opacity-100 hover:border-[#6e5028]'
                }`}
              >
                <span className="absolute top-0.5 left-1 font-mono-ui text-[9px] text-[#9c8db0]">
                  {idx + 1}
                </span>
                {weaponIcons[id] && (
                  <img
                    src={weaponIcons[id]}
                    alt={spec.shortName}
                    className="pixelated h-6 w-auto object-contain"
                  />
                )}
              </button>
            );
          })}

          <div className="pl-2 pr-1.5 border-l border-[#2e2038] flex flex-col min-w-[72px]">
            <span className="font-mono-ui text-[10px] text-[#b4a3c7] truncate">
              {WEAPON_STATS[hud.weapon].shortName}
            </span>
            {hud.reloading ? (
              <div className="mt-1">
                <span className="font-mono-ui text-[9px] text-[#f2ca63]">Recarregando</span>
                <div className="h-1 mt-0.5 rounded bg-[#23192c] overflow-hidden">
                  <div
                    className="h-full bg-[#f2ca63]"
                    style={{ width: `${Math.round(hud.reloadPct * 100)}%` }}
                  />
                </div>
              </div>
            ) : (
              <span className="font-mono-ui text-sm font-semibold text-[#ffe8a6] leading-tight">
                {hud.ammo}
                <span className="text-[10px] text-[#8f7ea3]">/{hud.magSize}</span>
              </span>
            )}
          </div>
        </div>

        {/* Equipped Rune Indicator */}
        <button
          type="button"
          onClick={onOpenRunes}
          className="flex items-center gap-2 rounded-lg border border-[#3a2845] bg-[#0a070f]/88 backdrop-blur-sm px-2.5 py-2 shadow-lg hover:border-[#c99630] transition-colors cursor-pointer"
        >
          <div
            className="w-7 h-7 rounded flex items-center justify-center border"
            style={{
              borderColor: runeSpec ? `${runeSpec.accentHex}80` : '#3b2b47',
              backgroundColor: runeSpec ? `${runeSpec.accentHex}1c` : '#140e1c',
              color: runeSpec ? runeSpec.accentHex : '#736582',
            }}
          >
            <RuneIcon className="w-3.5 h-3.5" />
          </div>
          <div className="text-left leading-tight">
            <div className="font-mono-ui text-[9px] uppercase tracking-[0.14em] text-[#9b8dae]">
              Runa [I]
            </div>
            <div className="font-sans-ui text-[11px] font-medium text-[#ede1f5]">
              {runeSpec ? runeSpec.shortName : 'Nenhuma'}
            </div>
            {hud.runeCooldown > 0.05 && (
              <div className="font-mono-ui text-[9px] text-[#78e8ff]">
                {hud.runeCooldown.toFixed(1)}s
              </div>
            )}
          </div>
        </button>
      </div>

      {/* Bottom-right: Compact hint (desktop) */}
      <div className="hidden md:block fixed bottom-3 right-3 z-15 pointer-events-none rounded-md border border-[#36243d]/60 bg-[#0a070f]/75 px-2.5 py-1.5 text-[10px] font-mono-ui text-[#cbbcd9]/80 backdrop-blur-sm">
        A/D Mover • W Pular • Shift Dash • Esq. Atirar • E Facão • Dir. Runa
      </div>

      {/* Mobile Touch Controls */}
      <div className="md:hidden fixed inset-x-3 bottom-24 z-20 flex items-end justify-between pointer-events-none">
        <div className="flex gap-1.5 pointer-events-auto">
          <button
            type="button"
            onPointerDown={() => onVirtualInput('left', true)}
            onPointerUp={() => onVirtualInput('left', false)}
            onPointerCancel={() => onVirtualInput('left', false)}
            onPointerLeave={() => onVirtualInput('left', false)}
            className="w-12 h-12 rounded-lg border border-[#c99630]/40 bg-[#0e0916]/80 text-[#f2ca63] font-bold active:bg-[#2a1d19]"
          >
            ◀
          </button>
          <button
            type="button"
            onPointerDown={() => onVirtualInput('right', true)}
            onPointerUp={() => onVirtualInput('right', false)}
            onPointerCancel={() => onVirtualInput('right', false)}
            onPointerLeave={() => onVirtualInput('right', false)}
            className="w-12 h-12 rounded-lg border border-[#c99630]/40 bg-[#0e0916]/80 text-[#f2ca63] font-bold active:bg-[#2a1d19]"
          >
            ▶
          </button>
        </div>
        <div className="grid grid-cols-2 gap-1.5 pointer-events-auto">
          <button
            type="button"
            onPointerDown={() => onVirtualInput('jump', true)}
            onPointerUp={() => onVirtualInput('jump', false)}
            onPointerCancel={() => onVirtualInput('jump', false)}
            className="w-12 h-11 rounded-lg border border-[#78e8ff]/45 bg-[#0e0916]/80 text-[10px] font-mono-ui text-[#78e8ff] active:bg-[#1a2936]"
          >
            PULO
          </button>
          <button
            type="button"
            onPointerDown={() => onVirtualInput('dash', true)}
            onPointerUp={() => onVirtualInput('dash', false)}
            onPointerCancel={() => onVirtualInput('dash', false)}
            className="w-12 h-11 rounded-lg border border-[#c98bff]/45 bg-[#0e0916]/80 text-[10px] font-mono-ui text-[#c98bff] active:bg-[#241633]"
          >
            DASH
          </button>
          <button
            type="button"
            onPointerDown={() => onVirtualInput('bash', true)}
            onPointerUp={() => onVirtualInput('bash', false)}
            onPointerCancel={() => onVirtualInput('bash', false)}
            className="w-12 h-11 rounded-lg border border-[#ff4d6d]/55 bg-[#1b0b13]/85 text-[10px] font-mono-ui text-[#ff9eb1] active:bg-[#381423]"
          >
            FACÃO
          </button>
          <button
            type="button"
            onPointerDown={() => onVirtualInput('shoot', true)}
            onPointerUp={() => onVirtualInput('shoot', false)}
            onPointerCancel={() => onVirtualInput('shoot', false)}
            className="w-12 h-11 rounded-lg border border-[#f2ca63]/55 bg-[#1d1410]/85 text-[10px] font-mono-ui text-[#ffe8a6] active:bg-[#38271c]"
          >
            TIRO
          </button>
        </div>
      </div>
    </>
  );
}
