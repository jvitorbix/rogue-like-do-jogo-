import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Film,
  HelpCircle,
  Play,
  Shirt,
  Sparkles,
  ArrowDownToLine,
} from 'lucide-react';
import {
  ACT6_START_FRAME,
  ACT_BUTTONS,
  H,
  PRE_BAKED_FRAMES,
  RH,
  RW,
  TOTAL_FRAMES,
  W,
  getActInfo,
  renderAct6TowerCanvas,
  renderTimelineFrame,
} from './engine/gothicEngine';
import {
  FLOOR_Y,
  TIER_H,
  WALL_L,
  WALL_R,
  getVisibleTowerGeometry,
} from './engine/act6RoguelikeTower';
import {
  DEFAULT_LOADOUT,
  LOADOUT_STORAGE_KEY,
  RUNE_STORAGE_KEY,
  WEAPON_STATS,
  renderWeaponIconDataUrl,
  sanitizeLoadout,
  sanitizeRuneState,
} from './hunter/hunterCore.js';
import { TowerGameplayEngine } from './hunter/towerGameplayEngine';
import type {
  HunterLoadout,
  RuneId,
  RuneState,
  TowerHudSnapshot,
  VirtualAction,
  WeaponId,
} from './hunter/types';
import { CustomizationHub } from './components/CustomizationHub';
import { RuneInventoryModal } from './components/RuneInventoryModal';
import { ControlsModal } from './components/ControlsModal';
import { TowerHud } from './components/TowerHud';

const FPS_OPTIONS = [8, 12, 16] as const;

type AppMode = 'CINEMA' | 'CREATOR' | 'GAMEPLAY';

declare global {
  interface Window {
    GothicTowerMap?: {
      W: number;
      H: number;
      FLOOR_Y: number;
      WALL_L: number;
      WALL_R: number;
      TIER_H: number;
      getVisibleGeometry: typeof getVisibleTowerGeometry;
    };
  }
}

function loadInitialLoadout(): HunterLoadout {
  try {
    const raw = localStorage.getItem(LOADOUT_STORAGE_KEY);
    if (raw) return sanitizeLoadout(JSON.parse(raw)) as HunterLoadout;
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_LOADOUT, ornaments: [...DEFAULT_LOADOUT.ornaments] };
}

function loadInitialRunes(): RuneState {
  try {
    const raw = localStorage.getItem(RUNE_STORAGE_KEY);
    if (raw) return sanitizeRuneState(JSON.parse(raw)) as RuneState;
  } catch {
    // ignore storage errors
  }
  return { unlocked: ['spectral_rift', 'ember_wave'], equippedMacheteRune: 'spectral_rift' };
}

const INITIAL_HUD: TowerHudSnapshot = {
  hp: 100,
  maxHp: 100,
  energy: 100,
  maxEnergy: 100,
  weapon: 'shotgun',
  weaponName: WEAPON_STATS.shotgun.name,
  ammo: WEAPON_STATS.shotgun.magSize,
  magSize: WEAPON_STATS.shotgun.magSize,
  reloading: false,
  reloadPct: 0,
  dashReady: true,
  dashCooldownPct: 0,
  floorNum: 1,
  altitudeMeters: 0,
  paused: false,
  equippedRune: 'spectral_rift',
  runeCooldown: 0,
  runeCooldownMax: 2.4,
  runeAiming: false,
  comboLabel: null,
  muted: false,
};

export default function App() {
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const framesRef = useRef<Array<HTMLCanvasElement | null>>(new Array(PRE_BAKED_FRAMES).fill(null));
  const currentFrameRef = useRef<number>(ACT6_START_FRAME);
  const playingRef = useRef<boolean>(true);
  const fpsIndexRef = useRef<number>(1);
  const lastTickRef = useRef<number>(0);

  const scrollYRef = useRef<number>(0);
  const targetScrollYRef = useRef<number>(0);
  const dragStateRef = useRef<{ active: boolean; lastY: number }>({ active: false, lastY: 0 });
  const stageTimeRef = useRef<number>(0);

  const engineRef = useRef<TowerGameplayEngine | null>(null);

  const [ready, setReady] = useState(false);
  const [buildCount, setBuildCount] = useState(0);
  const [mode, setMode] = useState<AppMode>('CINEMA');
  const [currentFrame, setCurrentFrame] = useState(ACT6_START_FRAME);
  const [playing, setPlaying] = useState(true);
  const [fpsIndex, setFpsIndex] = useState(1);
  const [containMode, setContainMode] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [scrollYDisplay, setScrollYDisplay] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  // Character & gameplay state
  const [loadout, setLoadout] = useState<HunterLoadout>(loadInitialLoadout);
  const [runeState, setRuneState] = useState<RuneState>(loadInitialRunes);
  const [hud, setHud] = useState<TowerHudSnapshot>(INITIAL_HUD);
  const [pauseMenuOpen, setPauseMenuOpen] = useState(false);
  const [pauseCustomizerOpen, setPauseCustomizerOpen] = useState(false);
  const [runesModalOpen, setRunesModalOpen] = useState(false);
  const [controlsModalOpen, setControlsModalOpen] = useState(false);

  const modeRef = useRef<AppMode>(mode);
  modeRef.current = mode;

  // Generate pixel-art weapon icons whenever loadout colors/skin change
  const weaponIcons = useMemo<Record<WeaponId, string>>(
    () => ({
      shotgun: renderWeaponIconDataUrl('shotgun', loadout),
      crossbow: renderWeaponIconDataUrl('crossbow', loadout),
      cannon: renderWeaponIconDataUrl('cannon', loadout),
    }),
    [loadout],
  );

  // Persist loadout & rune choices in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(LOADOUT_STORAGE_KEY, JSON.stringify(loadout));
    } catch {
      // ignore
    }
    engineRef.current?.setCustomization(loadout);
  }, [loadout]);

  useEffect(() => {
    try {
      localStorage.setItem(RUNE_STORAGE_KEY, JSON.stringify(runeState));
    } catch {
      // ignore
    }
    engineRef.current?.setEquippedRune(runeState.equippedMacheteRune);
  }, [runeState]);

  useEffect(() => {
    engineRef.current?.setContainMode(containMode);
  }, [containMode]);

  // Expose live roguelike map geometry on window
  useEffect(() => {
    window.GothicTowerMap = {
      W: RW,
      H: RH,
      FLOOR_Y,
      WALL_L,
      WALL_R,
      TIER_H,
      getVisibleGeometry: getVisibleTowerGeometry,
    };
    return () => {
      delete window.GothicTowerMap;
    };
  }, []);

  const drawCinemaFrame = useCallback((idx: number) => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (idx >= ACT6_START_FRAME) {
      if (canvas.width !== RW || canvas.height !== RH) {
        canvas.width = RW;
        canvas.height = RH;
      }
      ctx.imageSmoothingEnabled = false;
      const allowFade = playingRef.current || scrollYRef.current >= -4;
      renderAct6TowerCanvas(
        ctx,
        idx - ACT6_START_FRAME,
        stageTimeRef.current,
        scrollYRef.current,
        allowFade,
      );
      return;
    }

    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    ctx.imageSmoothingEnabled = false;
    const frameCanvas = framesRef.current[idx];
    if (frameCanvas) {
      ctx.drawImage(frameCanvas, 0, 0);
    }
  }, []);

  const showFrame = useCallback(
    (idx: number) => {
      const clamped = ((idx % TOTAL_FRAMES) + TOTAL_FRAMES) % TOTAL_FRAMES;
      currentFrameRef.current = clamped;
      setCurrentFrame(clamped);
      drawCinemaFrame(clamped);
    },
    [drawCinemaFrame],
  );

  const openCreatorAfterFade = useCallback(() => {
    playingRef.current = false;
    setPlaying(false);
    setPauseMenuOpen(false);
    setPauseCustomizerOpen(false);
    setRunesModalOpen(false);
    setControlsModalOpen(false);
    setMode('CREATOR');
  }, []);

  const confirmAndPlay = useCallback(() => {
    setPauseMenuOpen(false);
    setPauseCustomizerOpen(false);
    setRunesModalOpen(false);
    setControlsModalOpen(false);
    setMode('GAMEPLAY');
  }, []);

  const returnToCinema = useCallback(
    (startFrame = ACT6_START_FRAME) => {
      engineRef.current?.destroy();
      engineRef.current = null;
      setPauseMenuOpen(false);
      setPauseCustomizerOpen(false);
      setRunesModalOpen(false);
      setControlsModalOpen(false);
      scrollYRef.current = 0;
      targetScrollYRef.current = 0;
      setScrollYDisplay(0);
      playingRef.current = true;
      setPlaying(true);
      setMode('CINEMA');
      requestAnimationFrame(() => showFrame(startFrame));
    },
    [showFrame],
  );

  // Mount & manage the live TowerGameplayEngine when in GAMEPLAY mode
  useEffect(() => {
    if (mode !== 'GAMEPLAY') return;
    const canvas = displayCanvasRef.current;
    if (!canvas) return;

    const engine = new TowerGameplayEngine(
      canvas,
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onTogglePause: () => {
          setRunesModalOpen((rOpen) => {
            if (rOpen) return false;
            setControlsModalOpen((cOpen) => {
              if (cOpen) return false;
              setPauseCustomizerOpen((pcOpen) => {
                if (pcOpen) return false;
                setPauseMenuOpen((prev) => !prev);
                return false;
              });
              return false;
            });
            return false;
          });
        },
        onToggleRunes: () => {
          setPauseCustomizerOpen(false);
          setControlsModalOpen(false);
          setRunesModalOpen((prev) => !prev);
        },
      },
      loadout,
      runeState.equippedMacheteRune,
      containMode,
    );

    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // Intentionally mount once per entering GAMEPLAY mode; updates propagate via setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Pause & block gameplay input whenever any modal/overlay is open
  useEffect(() => {
    if (mode !== 'GAMEPLAY') return;
    const blocked = pauseMenuOpen || pauseCustomizerOpen || runesModalOpen || controlsModalOpen;
    engineRef.current?.setPaused(blocked);
    engineRef.current?.setInputBlocked(blocked);
  }, [mode, pauseMenuOpen, pauseCustomizerOpen, runesModalOpen, controlsModalOpen]);

  const togglePlay = useCallback(() => {
    playingRef.current = !playingRef.current;
    setPlaying(playingRef.current);
    if (playingRef.current && targetScrollYRef.current < 0) {
      targetScrollYRef.current = 0;
    }
  }, []);

  const resetToGround = useCallback(() => {
    targetScrollYRef.current = 0;
    scrollYRef.current = 0;
    setScrollYDisplay(0);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  const downloadFrame = useCallback(() => {
    const idx = currentFrameRef.current;
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.download = `torre_gotica_quadro_${String(idx + 1).padStart(3, '0')}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  }, []);

  // Pre-render Acts 1-5 + transitions (frames 0..252)
  useEffect(() => {
    let cancelled = false;
    let rafId = 0;
    let buildIdx = 0;

    const buildNextBatch = () => {
      if (cancelled) return;
      const start = performance.now();
      while (buildIdx < PRE_BAKED_FRAMES && performance.now() - start < 24) {
        framesRef.current[buildIdx] = renderTimelineFrame(buildIdx);
        buildIdx++;
      }
      setBuildCount(buildIdx);
      if (buildIdx < PRE_BAKED_FRAMES) {
        rafId = requestAnimationFrame(buildNextBatch);
      } else {
        setReady(true);
        showFrame(ACT6_START_FRAME);
      }
    };

    rafId = requestAnimationFrame(buildNextBatch);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [showFrame]);

  // Cinema playback loop — transitions to Relicário (CREATOR) right after Act 6 coffin fades to black!
  useEffect(() => {
    if (!ready || mode !== 'CINEMA') return;
    let rafId = 0;
    let lastNow = performance.now();
    let lastUiSync = 0;

    const loop = (now: number) => {
      if (modeRef.current !== 'CINEMA') return;
      const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;
      stageTimeRef.current += dt;

      const diff = targetScrollYRef.current - scrollYRef.current;
      if (Math.abs(diff) > 0.2) {
        scrollYRef.current += diff * Math.min(1, dt * 10);
      } else {
        scrollYRef.current = targetScrollYRef.current;
      }

      if (scrollYRef.current > 0) {
        scrollYRef.current = 0;
        targetScrollYRef.current = 0;
      }

      if (playingRef.current) {
        const interval = 1000 / FPS_OPTIONS[fpsIndexRef.current];
        if (now - lastTickRef.current >= interval) {
          lastTickRef.current = now;
          const nextFrame = currentFrameRef.current + 1;
          if (nextFrame >= TOTAL_FRAMES) {
            // Coffin opened and screen faded to black -> open character creation!
            currentFrameRef.current = TOTAL_FRAMES - 1;
            drawCinemaFrame(TOTAL_FRAMES - 1);
            openCreatorAfterFade();
            return;
          }
          showFrame(nextFrame);
        } else if (currentFrameRef.current >= ACT6_START_FRAME) {
          drawCinemaFrame(currentFrameRef.current);
        }
      } else if (currentFrameRef.current >= ACT6_START_FRAME) {
        drawCinemaFrame(currentFrameRef.current);
      }

      if (now - lastUiSync > 90) {
        lastUiSync = now;
        const rounded = Math.round(scrollYRef.current);
        setScrollYDisplay((prev) => (prev === rounded ? prev : rounded));
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [drawCinemaFrame, mode, openCreatorAfterFade, ready, showFrame]);

  // Cinema scroll & drag handlers (only active in CINEMA mode)
  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (mode !== 'CINEMA' || !ready || currentFrameRef.current < ACT6_START_FRAME) return;
      if (playingRef.current) {
        playingRef.current = false;
        setPlaying(false);
      }
      targetScrollYRef.current = Math.min(0, targetScrollYRef.current + e.deltaY * 0.72);
    },
    [mode, ready],
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (mode !== 'CINEMA' || !ready || currentFrameRef.current < ACT6_START_FRAME) return;
      if (e.button !== 0) return;
      dragStateRef.current = { active: true, lastY: e.clientY };
      setIsDragging(true);
      if (playingRef.current) {
        playingRef.current = false;
        setPlaying(false);
      }
    },
    [mode, ready],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (mode !== 'CINEMA' || !dragStateRef.current.active) return;
      const dy = e.clientY - dragStateRef.current.lastY;
      dragStateRef.current.lastY = e.clientY;
      const scale = RH / Math.max(1, window.innerHeight);
      const next = Math.min(0, targetScrollYRef.current - dy * scale * 1.45);
      targetScrollYRef.current = next;
      scrollYRef.current = next;
    },
    [mode],
  );

  const handlePointerUp = useCallback(() => {
    if (!dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    setIsDragging(false);
  }, []);

  // Cinema-only keyboard shortcuts
  useEffect(() => {
    if (mode !== 'CINEMA') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!ready) return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft') {
        if (playingRef.current) togglePlay();
        showFrame(currentFrameRef.current - 1);
      } else if (e.key === 'ArrowRight') {
        if (playingRef.current) togglePlay();
        showFrame(currentFrameRef.current + 1);
      } else if (e.key === 'ArrowUp' && currentFrameRef.current >= ACT6_START_FRAME) {
        if (playingRef.current) togglePlay();
        targetScrollYRef.current -= 48;
      } else if (e.key === 'ArrowDown' && currentFrameRef.current >= ACT6_START_FRAME) {
        if (playingRef.current) togglePlay();
        targetScrollYRef.current = Math.min(0, targetScrollYRef.current + 48);
      } else if (e.key >= '1' && e.key <= '6') {
        const target = ACT_BUTTONS[Number(e.key) - 1];
        if (target) {
          resetToGround();
          showFrame(target.startFrame);
        }
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      } else if (e.key === 'h' || e.key === 'H') {
        setHudHidden((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, ready, resetToGround, showFrame, toggleFullscreen, togglePlay]);

  const handleEquipRune = useCallback((runeId: RuneId | null) => {
    setRuneState((prev) => ({ ...prev, equippedMacheteRune: runeId }));
  }, []);

  const handleVirtualInput = useCallback((action: VirtualAction, down: boolean) => {
    engineRef.current?.setVirtualInput(action, down);
  }, []);

  const actInfo = getActInfo(currentFrame);
  const progressPct = (buildCount / PRE_BAKED_FRAMES) * 100;
  const inAct6 = currentFrame >= ACT6_START_FRAME;
  const floorNum = Math.floor(Math.max(0, -scrollYDisplay) / TIER_H) + 1;
  const altitudeMeters = Math.round(Math.max(0, -scrollYDisplay) * 0.25);

  const anyGameplayModal =
    pauseMenuOpen || pauseCustomizerOpen || runesModalOpen || controlsModalOpen;

  return (
    <div
      className="fixed inset-0 bg-[#050408] text-[#dfd6e6] overflow-hidden select-none"
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      {/* Loading overlay */}
      {!ready && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#060409] text-[#d9b8b0] text-[13px] tracking-[0.5px]">
          <span>
            Preparando a torre gótica... ({buildCount}/{PRE_BAKED_FRAMES})
          </span>
          <div className="w-64 h-1.5 rounded-full bg-[#1a131b] border border-[#3c2830] overflow-hidden">
            <div
              className="h-full bg-[#c92a35] transition-all duration-75"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Unified pixel-art stage canvas */}
      <div
        className={`fixed inset-0 flex items-center justify-center bg-[#050408] ${
          mode === 'GAMEPLAY'
            ? anyGameplayModal
              ? 'cursor-default'
              : 'cursor-none'
            : inAct6
              ? isDragging
                ? 'cursor-grabbing'
                : 'cursor-grab'
              : 'cursor-default'
        }`}
      >
        <canvas
          ref={displayCanvasRef}
          width={RW}
          height={RH}
          className={`pixel-canvas block w-screen h-screen ${
            containMode ? 'object-contain' : 'object-cover'
          }`}
        />
      </div>

      {/* ===== CINEMA MODE UI ===== */}
      {mode === 'CINEMA' && ready && (
        <>
          {inAct6 && !hudHidden && (
            <div
              className="fixed top-3.5 right-3.5 z-20 flex items-center gap-2 px-2.5 py-1.5 bg-[#0a070e]/85 border border-[#4a2e34] rounded-md text-[11px] text-[#f2ca63] shadow-lg backdrop-blur-sm"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <span>
                Andar {String(floorNum).padStart(2, '0')} •{' '}
                {altitudeMeters > 0 ? `+${altitudeMeters}m` : 'Térreo'}
              </span>
              {scrollYDisplay < -8 && (
                <button
                  type="button"
                  onClick={resetToGround}
                  className="bg-[#1a131b] text-[#e6dce8] border border-[#4a2e34] rounded px-1.5 py-0.5 cursor-pointer hover:bg-[#5c1620] hover:border-[#e03c34] transition-colors"
                >
                  Descer
                </button>
              )}
            </div>
          )}

          <div
            className={`fixed left-3.5 bottom-3.5 z-15 text-[11px] text-[#d7c8dc]/65 bg-[#08060c]/65 px-2 py-1 rounded border border-[#3c2830]/40 pointer-events-none transition-opacity duration-300 ${
              hudHidden ? 'opacity-0' : 'opacity-100'
            }`}
          >
            {inAct6
              ? 'Role o mouse / arraste para subir a torre • [Espaço] Pausar • [1..6] Atos • Ao final abre o Relicário'
              : 'Atalhos: [F] Tela cheia • [Espaço] Pausar • [←/→] Quadros • [1..6] Ir ao Ato • [H] Ocultar menu'}
          </div>

          <div
            onPointerDown={(e) => e.stopPropagation()}
            className={`fixed right-3.5 bottom-3.5 z-20 flex flex-col gap-1.5 px-2.5 py-2 bg-[#0a070e]/90 border border-[#3c2830] rounded-md shadow-[0_6px_20px_rgba(0,0,0,0.72)] backdrop-blur-sm text-[11px] transition-all duration-200 ${
              hudHidden ? 'opacity-0 pointer-events-none translate-y-2' : 'opacity-100 translate-y-0'
            }`}
          >
            <div className="flex items-center gap-2 px-0.5">
              <div className="relative flex-1 h-4 flex items-center">
                <div className="absolute inset-x-0 h-1 rounded bg-[#231924] overflow-hidden flex">
                  {ACT_BUTTONS.map((act) => {
                    const widthPct = ((act.endFrame - act.startFrame + 1) / TOTAL_FRAMES) * 100;
                    const isActive = actInfo.actId === act.id;
                    return (
                      <div
                        key={act.id}
                        className={`h-full border-r border-[#0a070e] ${
                          isActive ? 'bg-[#8f1f2b]' : 'bg-[#362632]'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    );
                  })}
                </div>
                <input
                  type="range"
                  min={0}
                  max={TOTAL_FRAMES - 1}
                  value={currentFrame}
                  onChange={(e) => {
                    if (playingRef.current) togglePlay();
                    showFrame(Number(e.target.value));
                  }}
                  aria-label="Linha do tempo dos quadros"
                  className="relative z-10 w-full h-4 opacity-0 cursor-pointer"
                />
                <div
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2 h-3 rounded-[2px] bg-[#ffb899] border border-[#0a070e] pointer-events-none shadow"
                  style={{ left: `${(currentFrame / (TOTAL_FRAMES - 1)) * 100}%` }}
                />
              </div>
              <span className="min-w-[148px] text-right text-[#d69bb0] truncate">
                {actInfo.name}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {ACT_BUTTONS.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  title={`${act.label} (tecla ${act.id})`}
                  onClick={() => {
                    resetToGround();
                    showFrame(act.startFrame);
                  }}
                  className={`rounded px-2 py-1 border cursor-pointer transition-colors ${
                    actInfo.actId === act.id
                      ? 'bg-[#5c1620] border-[#e03c34] text-white'
                      : 'bg-[#1a131b] border-[#4a2e34] text-[#e6dce8] hover:bg-[#2f1b24] hover:border-[#b02836]'
                  }`}
                >
                  {act.id}
                </button>
              ))}

              <div className="w-px h-4 bg-[#352732] mx-0.5" />

              <button
                type="button"
                title="Quadro anterior (←)"
                onClick={() => {
                  if (playingRef.current) togglePlay();
                  showFrame(currentFrameRef.current - 1);
                }}
                className="bg-[#1a131b] text-[#e6dce8] border border-[#4a2e34] rounded px-2 py-1 cursor-pointer hover:bg-[#2f1b24] hover:border-[#b02836]"
              >
                ◀
              </button>

              <span className="min-w-[78px] text-center text-[#ffb899]">
                {String(currentFrame + 1).padStart(3, '0')} / {TOTAL_FRAMES}
              </span>

              <button
                type="button"
                title="Próximo quadro (→)"
                onClick={() => {
                  if (playingRef.current) togglePlay();
                  showFrame(currentFrameRef.current + 1);
                }}
                className="bg-[#1a131b] text-[#e6dce8] border border-[#4a2e34] rounded px-2 py-1 cursor-pointer hover:bg-[#2f1b24] hover:border-[#b02836]"
              >
                ▶
              </button>

              <button
                type="button"
                onClick={togglePlay}
                className={`rounded px-2 py-1 border cursor-pointer transition-colors ${
                  playing
                    ? 'bg-[#5c1620] border-[#e03c34] text-white'
                    : 'bg-[#1a131b] border-[#4a2e34] text-[#e6dce8] hover:bg-[#2f1b24] hover:border-[#b02836]'
                }`}
              >
                {playing ? 'Pausar' : 'Tocar'}
              </button>

              <div className="w-px h-4 bg-[#352732] mx-0.5" />

              <button
                type="button"
                onClick={() => {
                  const next = (fpsIndexRef.current + 1) % FPS_OPTIONS.length;
                  fpsIndexRef.current = next;
                  setFpsIndex(next);
                }}
                className="bg-[#1a131b] text-[#e6dce8] border border-[#4a2e34] rounded px-2 py-1 cursor-pointer hover:bg-[#2f1b24] hover:border-[#b02836]"
              >
                {FPS_OPTIONS[fpsIndex]} FPS
              </button>

              <button
                type="button"
                onClick={() => setContainMode((prev) => !prev)}
                className="bg-[#1a131b] text-[#e6dce8] border border-[#4a2e34] rounded px-2 py-1 cursor-pointer hover:bg-[#2f1b24] hover:border-[#b02836]"
              >
                {containMode ? 'Ajustar' : 'Preencher'}
              </button>

              <button
                type="button"
                onClick={downloadFrame}
                className="bg-[#1a131b] text-[#e6dce8] border border-[#4a2e34] rounded px-2 py-1 cursor-pointer hover:bg-[#2f1b24] hover:border-[#b02836]"
              >
                PNG
              </button>

              <button
                type="button"
                onClick={openCreatorAfterFade}
                className="flex items-center gap-1 rounded px-2.5 py-1 border border-[#c99630] bg-[#2e1e19] text-[#ffe8a6] cursor-pointer hover:bg-[#472c22] transition-colors font-medium"
              >
                <Shirt className="w-3 h-3" />
                Montar
              </button>
            </div>
          </div>
        </>
      )}

      {/* ===== CREATOR MODE (Opens automatically after Act 6 coffin fades to black!) ===== */}
      {mode === 'CREATOR' && (
        <CustomizationHub
          loadout={loadout}
          mode="CREATOR"
          onChange={setLoadout}
          onConfirm={confirmAndPlay}
          onBackToCinema={() => returnToCinema(ACT6_START_FRAME)}
        />
      )}

      {/* ===== LIVE GAMEPLAY MODE ===== */}
      {mode === 'GAMEPLAY' && (
        <>
          <TowerHud
            hud={hud}
            weaponIcons={weaponIcons}
            onSelectWeapon={(w) => engineRef.current?.selectWeapon(w)}
            onOpenRunes={() => setRunesModalOpen(true)}
            onOpenControls={() => setControlsModalOpen(true)}
            onOpenCustomizer={() => setPauseCustomizerOpen(true)}
            onToggleMute={() => engineRef.current?.toggleMute()}
            onTogglePause={() => setPauseMenuOpen((prev) => !prev)}
            onResetGround={() => engineRef.current?.resetToGround()}
            onVirtualInput={handleVirtualInput}
          />

          {/* Pause Menu */}
          {pauseMenuOpen && !pauseCustomizerOpen && !runesModalOpen && !controlsModalOpen && (
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#040307]/78 backdrop-blur-sm p-4">
              <div className="w-full max-w-[340px] rounded-xl border border-[#c99630]/45 bg-[#100a18]/98 shadow-[0_20px_70px_rgba(0,0,0,0.88)] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#34233f] bg-[#160e21] text-center">
                  <span className="font-mono-ui text-[10px] uppercase tracking-[0.22em] text-[#c99630]">
                    Torre Gótica
                  </span>
                  <h3 className="font-display text-xl font-bold text-[#f7ecd7] mt-0.5">Pausa</h3>
                  <p className="font-mono-ui text-[11px] text-[#a798b8] mt-1">
                    Andar {String(hud.floorNum).padStart(2, '0')} •{' '}
                    {hud.altitudeMeters > 0 ? `+${hud.altitudeMeters}m` : 'Térreo'}
                  </p>
                </div>

                <div className="p-4 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => setPauseMenuOpen(false)}
                    className="flex items-center justify-center gap-2 rounded-md border border-[#f2ca63] bg-gradient-to-r from-[#6e1c28] to-[#8a2432] py-2.5 text-sm font-display font-bold text-[#fff4d4] hover:brightness-115 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Continuar
                  </button>
                  <button
                    type="button"
                    onClick={() => setPauseCustomizerOpen(true)}
                    className="flex items-center justify-center gap-2 rounded-md border border-[#4a3458] bg-[#1a1124] py-2 text-xs font-sans-ui text-[#eee0f5] hover:border-[#c99630] cursor-pointer"
                  >
                    <Shirt className="w-3.5 h-3.5 text-[#f2ca63]" />
                    Relicário (Personalizar)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRunesModalOpen(true)}
                    className="flex items-center justify-center gap-2 rounded-md border border-[#4a3458] bg-[#1a1124] py-2 text-xs font-sans-ui text-[#eee0f5] hover:border-[#78e8ff] cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#78e8ff]" />
                    Runas da Lâmina
                  </button>
                  <button
                    type="button"
                    onClick={() => setControlsModalOpen(true)}
                    className="flex items-center justify-center gap-2 rounded-md border border-[#4a3458] bg-[#1a1124] py-2 text-xs font-sans-ui text-[#eee0f5] hover:border-[#c99630] cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    Controles
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engineRef.current?.resetToGround();
                      setPauseMenuOpen(false);
                    }}
                    className="flex items-center justify-center gap-2 rounded-md border border-[#4a3458] bg-[#1a1124] py-2 text-xs font-sans-ui text-[#eee0f5] hover:border-[#c99630] cursor-pointer"
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5" />
                    Voltar ao térreo
                  </button>
                  <button
                    type="button"
                    onClick={() => returnToCinema(ACT6_START_FRAME)}
                    className="flex items-center justify-center gap-2 rounded-md border border-[#3c2a47] bg-[#140d1d] py-2 text-xs font-sans-ui text-[#bba9cc] hover:border-[#8f6a30] hover:text-[#f2e2c4] cursor-pointer"
                  >
                    <Film className="w-3.5 h-3.5" />
                    Rever Cinemática
                  </button>
                </div>
              </div>
            </div>
          )}

          {pauseCustomizerOpen && (
            <CustomizationHub
              loadout={loadout}
              mode="PAUSE_EDIT"
              onChange={setLoadout}
              onConfirm={() => {
                setPauseCustomizerOpen(false);
                setPauseMenuOpen(false);
              }}
              onBackToPause={() => {
                setPauseCustomizerOpen(false);
                setPauseMenuOpen(true);
              }}
            />
          )}

          {runesModalOpen && (
            <RuneInventoryModal
              runeState={runeState}
              onEquipRune={handleEquipRune}
              onClose={() => setRunesModalOpen(false)}
            />
          )}

          {controlsModalOpen && (
            <ControlsModal onClose={() => setControlsModalOpen(false)} />
          )}
        </>
      )}
    </div>
  );
}
