import {
  FLOOR_Y,
  RH,
  RW,
  TIER_H,
  WALL_L,
  WALL_R,
  drawRoundedFrameVignette,
  getVisibleTowerGeometry,
  renderAct6TowerCanvas,
  sampleColorCycleByAltitude,
} from '../engine/act6RoguelikeTower';
import {
  DASH_BASE_DURATION,
  RUNE_CATALOG,
  SPRITE_SCALE,
  WEAPON_STATS,
  ensureRimBuffers,
  getCharacterSprite,
  getDashGhostCanvas,
  getShootSpec,
  getSlashSpec,
  getThrownKnifeSprite,
  renderLightningBolt,
  renderRimLightCanvas,
  renderSlashAirWave,
  setActiveLoadout,
  setEmberBladeActive,
  soundEngine,
} from './hunterCore.js';
import type {
  HunterLoadout,
  RuneId,
  TowerHudSnapshot,
  VirtualAction,
  WeaponId,
} from './types';

// Physics constants matching Caçador Gótico exactly
const GRAVITY_RISE = 940;
const GRAVITY_FALL = 1540;
const MAX_FALL = 900;
const MOVE_SPEED = 166;
const RUN_ACCEL = 1440;
const RUN_DECEL = 1620;
const AIR_ACCEL = 980;
const AIR_DECEL = 440;
const JUMP_VEL = -462;
const DASH_SPEED = 515;
const DASH_BACK_SPEED = 355;
const DASH_DURATION = DASH_BASE_DURATION;
const DASH_BACK_DURATION = DASH_BASE_DURATION * 0.88;
const DASH_COOLDOWN = 0.44;
const DASH_COST = 18;
const PLAYER_W = 20;
const PLAYER_H = 40;
const WEAPON_ORDER: WeaponId[] = ['shotgun', 'crossbow', 'cannon'];

// Gameplay uses Act 6 localFrame 92 so the coffin sits fully open with lid on the side and subtle smoke wisps
const OPEN_COFFIN_LOCAL_FRAME = 92;

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  kind: 'pellet' | 'bolt' | 'rune';
  life: number;
  maxLife: number;
  angle: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  bounce?: number;
  rot?: number;
  vrot?: number;
  shape?: 'shell';
}

interface RingFx {
  x: number;
  y: number;
  rx: number;
  ry: number;
  color: string;
  life: number;
  maxLife: number;
  expand: boolean;
}

interface SlashAirWave {
  x: number;
  y: number;
  facing: number;
  rx: number;
  ry: number;
  maxRx: number;
  maxRy: number;
  tilt: number;
  life: number;
  maxLife: number;
  step: number;
  reverse: boolean;
}

interface DashGhost {
  x: number;
  y: number;
  facing: number;
  anim: string;
  frame: number;
  weapon: string;
  life: number;
  maxLife: number;
  tilt: number;
  shootFrame?: number;
  slashCombo?: number;
}

interface ThrownKnife {
  x: number;
  y: number;
  originX: number;
  originY: number;
  distanceTraveled: number;
  maxRange: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  life: number;
  maxLife: number;
  state: 'flying' | 'stuck';
  stuckTimer: number;
  normalX: number;
  normalY: number;
}

interface LightningBolt {
  segments: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  branches: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  life: number;
  maxLife: number;
  isSecondary: boolean;
  seed: number;
}

interface RimLightSource {
  lx: number;
  ly: number;
  r: number;
  g: number;
  b: number;
  intensity: number;
}

export interface TowerEngineCallbacks {
  onHudUpdate: (snapshot: TowerHudSnapshot) => void;
  onTogglePause?: () => void;
  onToggleRunes?: () => void;
}

export class TowerGameplayEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: TowerEngineCallbacks;
  private containMode = false;

  private rafId: number | null = null;
  private lastTs = 0;
  private elapsed = 0;
  private hudThrottle = 0;
  private paused = false;
  private inputBlocked = false;

  // Camera (0 = ground floor, negative = climbing infinitely up the tower!)
  private camY = 0;
  private targetCamY = 0;
  private shake = 0;

  // Player state
  private px = 320;
  private py = FLOOR_Y;
  private pvx = 0;
  private pvy = 0;
  private facing = 1;
  private grounded = true;
  private coyoteTimer = 0.1;
  private jumpBuffer = 0;
  private jumpsLeft = 1;
  private jumpCutting = false;
  private jumpSquatTimer = 0;
  private jumpSquatShortHop = false;
  private readonly jumpSquatDuration = 0.125;
  private dropThroughTimer = 0;
  private lastDownTap = 0;
  private landTimer = 0;
  private groundComboAir = false;
  private onStairSlope = false;

  // Stats
  private hp = 100;
  private maxHp = 100;
  private energy = 100;
  private maxEnergy = 100;
  private iFrames = 0;

  // Dash
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashDir = 1;
  private dashIsBack = false;
  private activeDashDuration = DASH_DURATION;
  private dashGhostTimer = 0;

  // Weapons
  private weapon: WeaponId = 'shotgun';
  private ammo: Record<WeaponId, number> = {
    shotgun: WEAPON_STATS.shotgun.magSize,
    crossbow: WEAPON_STATS.crossbow.magSize,
    cannon: WEAPON_STATS.cannon.magSize,
  };
  private fireCooldown = 0;
  private reloadTimer = 0;
  private reloadTotal = 0;
  private reloading = false;

  // Facão Gótico (11 combos)
  private bashTimer = 0;
  private bashCooldown = 0;
  private slashCombo = 0;
  private activeSlashCombo = 0;
  private airSlashCombo = 0;
  private slashComboReset = 0;
  private bashBuffer = 0;
  private sinceLastSlash = 99;
  private bashClickGap = 99;
  private macheteStanceTimer = 0;
  private slashFxStage = 0;
  private comboLabel: string | null = null;
  private comboLabelTimer = 0;

  // Animation & Secondary motion
  private anim = 'idle';
  private animTime = 0;
  private animFrame = 0;
  private actionLock: 'shoot' | 'machete' | null = null;
  private actionTimer = 0;
  private actionFrame = 0;
  private shootAnimFrame = -1;
  private squashX = 1;
  private squashY = 1;
  private squashVelX = 0;
  private squashVelY = 0;
  private moveTilt = 0;
  private clothSway = 0;
  private clothSwayVel = 0;
  private prevPvx = 0;
  private peakAirVy = 0;
  private aimStance = 0;
  private aimHoldTimer = 0;
  private crosshairBloom = 0;
  private muzzleGlowTimer = 0;
  private muzzleGlowDuration = 0.085;
  private lastMuzzleOffsetX = 0;
  private lastMuzzleOffsetY = -24;

  // Runes
  private equippedMacheteRune: RuneId | null = null;
  private runeCooldown = 0;
  private runeAimHolding = false;
  private runeAimRealTime = 0;
  private readonly runeAimSlowDelay = 0.16;
  private readonly runeAimMaxDuration = 2;
  private runeAimSlowActive = false;
  private runeAimAngle = 0;
  private runeAimTargetX = 0;
  private runeAimTargetY = 0;
  private runeThrowAnimTimer = 0;
  private readonly runeThrowAnimDuration = 0.24;
  private runeThrowCombo = 2;
  private emberBladeEmitTimer = 0;
  private hasDrawnMachete = false;
  private lastBladeBaseX = 0;
  private lastBladeBaseY = 0;
  private lastBladeTipX = 0;
  private lastBladeTipY = 0;
  private thrownKnife: ThrownKnife | null = null;
  private lightningBolts: LightningBolt[] = [];

  // VFX arrays
  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private rings: RingFx[] = [];
  private slashAirWaves: SlashAirWave[] = [];
  private dashGhosts: DashGhost[] = [];

  // Lighting buffers
  private rimBuffers: ReturnType<typeof ensureRimBuffers> = null;
  private glowCanvas: HTMLCanvasElement;
  private glowCtx: CanvasRenderingContext2D | null;

  // Input
  private keys = new Set<string>();
  private virtualKeys = new Set<VirtualAction>();
  private mouseDownLeft = false;
  private mouseDownRight = false;
  private mouseCanvasX = RW / 2 + 60;
  private mouseCanvasY = FLOOR_Y - 24;
  private mouseActive = false;
  private aimUsingMouse = false;
  private prevJumpHeld = false;
  private prevDashHeld = false;
  private prevBashHeld = false;

  // Bound event listeners
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onMouseDownBound: (e: MouseEvent) => void;
  private onMouseUpBound: (e: MouseEvent) => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onBlurBound: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    callbacks: TowerEngineCallbacks,
    loadout: HunterLoadout,
    equippedRune: RuneId | null,
    containMode: boolean,
  ) {
    this.canvas = canvas;
    this.canvas.width = RW;
    this.canvas.height = RH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.callbacks = callbacks;
    this.containMode = containMode;

    this.glowCanvas = document.createElement('canvas');
    this.glowCanvas.width = 168;
    this.glowCanvas.height = 144;
    this.glowCtx = this.glowCanvas.getContext('2d');

    setActiveLoadout(loadout);
    this.equippedMacheteRune = equippedRune;
    setEmberBladeActive(equippedRune === 'ember_wave');
    soundEngine.unlock();

    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onMouseDownBound = (e) => this.handleMouseDown(e);
    this.onMouseUpBound = (e) => this.handleMouseUp(e);
    this.onMouseMoveBound = (e) => this.handleMouseMove(e);
    this.onWheelBound = (e) => this.handleWheel(e);
    this.onContextMenuBound = (e) => e.preventDefault();
    this.onBlurBound = () => this.clearHeldInputs();

    this.attachEvents();
    this.pushHud();
    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  public setCustomization(loadout: HunterLoadout): void {
    setActiveLoadout(loadout);
  }

  public setEquippedRune(runeId: RuneId | null): void {
    this.equippedMacheteRune = runeId;
    setEmberBladeActive(runeId === 'ember_wave');
    if (runeId !== 'spectral_rift') {
      this.runeAimHolding = false;
      this.runeAimSlowActive = false;
      this.thrownKnife = null;
    }
    this.pushHud();
  }

  public setContainMode(contain: boolean): void {
    this.containMode = contain;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.clearHeldInputs();
    this.pushHud();
  }

  public setInputBlocked(blocked: boolean): void {
    this.inputBlocked = blocked;
    if (blocked) this.clearHeldInputs();
  }

  public selectWeapon(weapon: WeaponId): void {
    if (this.weapon === weapon) return;
    this.weapon = weapon;
    this.reloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = Math.min(this.fireCooldown, 0.1);
    this.macheteStanceTimer = 0;
    this.actionLock = null;
    this.shootAnimFrame = -1;
    soundEngine.playSwitch();
    this.pushHud();
  }

  public cycleWeapon(dir: number): void {
    const idx = WEAPON_ORDER.indexOf(this.weapon);
    const next = (idx + dir + WEAPON_ORDER.length) % WEAPON_ORDER.length;
    this.selectWeapon(WEAPON_ORDER[next]);
  }

  public setVirtualInput(action: VirtualAction, down: boolean): void {
    soundEngine.unlock();
    if (down) {
      this.virtualKeys.add(action);
      if (action === 'reload') this.startReload();
    } else {
      this.virtualKeys.delete(action);
    }
  }

  public resetToGround(): void {
    this.px = 320;
    this.py = FLOOR_Y;
    this.pvx = 0;
    this.pvy = 0;
    this.camY = 0;
    this.targetCamY = 0;
    this.grounded = true;
    this.thrownKnife = null;
    this.lightningBolts = [];
    this.spawnRing(this.px, this.py - 20, 26, 26, '#ffe066', 0.25, true);
    this.pushHud();
  }

  public toggleMute(): boolean {
    const muted = !soundEngine.muted;
    soundEngine.muted = muted;
    if (!muted) soundEngine.unlock();
    this.pushHud();
    return muted;
  }

  public clearHeldInputs(): void {
    this.keys.clear();
    this.virtualKeys.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.runeAimHolding = false;
    this.runeAimSlowActive = false;
    this.runeAimRealTime = 0;
    this.prevJumpHeld = false;
    this.prevDashHeld = false;
    this.prevBashHeld = false;
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    this.canvas.removeEventListener('mousedown', this.onMouseDownBound);
    this.canvas.removeEventListener('wheel', this.onWheelBound);
    this.canvas.removeEventListener('contextmenu', this.onContextMenuBound);
  }

  private attachEvents(): void {
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('blur', this.onBlurBound);
    this.canvas.addEventListener('mousedown', this.onMouseDownBound);
    this.canvas.addEventListener('wheel', this.onWheelBound, { passive: false });
    this.canvas.addEventListener('contextmenu', this.onContextMenuBound);
  }

  // Maps viewport client coordinates accurately onto the 640x360 pixel canvas regardless of cover/contain
  private mapClientToCanvas(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const cw = Math.max(1, rect.width);
    const ch = Math.max(1, rect.height);
    const canvasAspect = RW / RH;
    const rectAspect = cw / ch;

    let renderW = cw;
    let renderH = ch;
    let offsetX = 0;
    let offsetY = 0;

    if (this.containMode) {
      if (rectAspect > canvasAspect) {
        renderH = ch;
        renderW = ch * canvasAspect;
        offsetX = (cw - renderW) * 0.5;
      } else {
        renderW = cw;
        renderH = cw / canvasAspect;
        offsetY = (ch - renderH) * 0.5;
      }
    } else {
      if (rectAspect > canvasAspect) {
        renderW = cw;
        renderH = cw / canvasAspect;
        offsetY = (ch - renderH) * 0.5;
      } else {
        renderH = ch;
        renderW = ch * canvasAspect;
        offsetX = (cw - renderW) * 0.5;
      }
    }

    const x = ((clientX - rect.left - offsetX) / renderW) * RW;
    const y = ((clientY - rect.top - offsetY) / renderH) * RH;
    return {
      x: Math.max(0, Math.min(RW, x)),
      y: Math.max(0, Math.min(RH, y)),
    };
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (
      ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code) &&
      !this.inputBlocked
    ) {
      e.preventDefault();
    }

    if (code === 'KeyI' && !e.repeat) {
      if (this.callbacks.onToggleRunes) {
        this.callbacks.onToggleRunes();
      }
      return;
    }

    if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
      if (this.callbacks.onTogglePause) {
        this.callbacks.onTogglePause();
      }
      return;
    }

    if (this.inputBlocked || this.paused) return;

    soundEngine.unlock();

    if ((code === 'KeyS' || code === 'ArrowDown') && !e.repeat) {
      const now = performance.now() / 1000;
      if (now - this.lastDownTap < 0.28 && this.grounded) {
        this.dropThroughTimer = 0.28;
        this.grounded = false;
        this.onStairSlope = false;
        this.pvy = Math.max(this.pvy, 45);
      }
      this.lastDownTap = now;
    }

    this.keys.add(code);

    if (code === 'Digit1') this.selectWeapon('shotgun');
    else if (code === 'Digit2') this.selectWeapon('crossbow');
    else if (code === 'Digit3') this.selectWeapon('cannon');
    else if (code === 'KeyQ' && !e.repeat) this.cycleWeapon(1);
    else if (code === 'KeyR' && !e.repeat) this.startReload();
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleMouseDown(e: MouseEvent): void {
    if (this.inputBlocked || this.paused) return;
    soundEngine.unlock();
    const pos = this.mapClientToCanvas(e.clientX, e.clientY);
    this.mouseCanvasX = pos.x;
    this.mouseCanvasY = pos.y;
    this.mouseActive = true;
    this.aimUsingMouse = true;
    if (e.button === 0) {
      this.mouseDownLeft = true;
    } else if (e.button === 2) {
      this.mouseDownRight = true;
      this.beginRuneAim();
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    if (e.button === 0) {
      this.mouseDownLeft = false;
    } else if (e.button === 2) {
      this.mouseDownRight = false;
      this.releaseRuneAim();
    }
  }

  private handleMouseMove(e: MouseEvent): void {
    const pos = this.mapClientToCanvas(e.clientX, e.clientY);
    this.mouseCanvasX = pos.x;
    this.mouseCanvasY = pos.y;
    this.mouseActive = true;
    this.aimUsingMouse = true;
    if (this.runeAimHolding) this.updateRuneAimTarget();
  }

  private handleWheel(e: WheelEvent): void {
    if (this.inputBlocked || this.paused) return;
    e.preventDefault();
    this.cycleWeapon(e.deltaY > 0 ? 1 : -1);
  }

  private isLeft(): boolean {
    return this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.virtualKeys.has('left');
  }

  private isRight(): boolean {
    return this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.virtualKeys.has('right');
  }

  private isDown(): boolean {
    return this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.virtualKeys.has('down');
  }

  private isJumpHeld(): boolean {
    return this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.virtualKeys.has('jump');
  }

  private isDashHeld(): boolean {
    return (
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.keys.has('KeyL') ||
      this.virtualKeys.has('dash')
    );
  }

  private isShootHeld(): boolean {
    return (
      this.mouseDownLeft ||
      this.keys.has('KeyJ') ||
      this.keys.has('KeyZ') ||
      this.virtualKeys.has('shoot')
    );
  }

  private isBashHeld(): boolean {
    return (
      this.keys.has('KeyE') ||
      this.keys.has('KeyK') ||
      this.keys.has('KeyX') ||
      this.virtualKeys.has('bash')
    );
  }

  private loop(ts: number): void {
    const realDt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    if (!this.paused) {
      this.elapsed += realDt;
      this.update(realDt);
    }

    this.render();
    this.rafId = requestAnimationFrame((nextTs) => this.loop(nextTs));
  }

  private update(realDt: number): void {
    let timeScale = 1;
    if (this.runeAimHolding) {
      this.runeAimRealTime += realDt;
      this.updateRuneAimTarget();
      if (this.runeAimRealTime >= this.runeAimSlowDelay) {
        if (!this.runeAimSlowActive) soundEngine.playRuneAimStart();
        this.runeAimSlowActive = true;
        timeScale = 0.22;
      }
      if (this.runeAimRealTime >= this.runeAimMaxDuration) {
        this.releaseRuneAim();
      }
    }

    const dt = realDt * timeScale;

    this.shake = Math.max(0, this.shake - realDt * 24);
    this.iFrames = Math.max(0, this.iFrames - dt);
    this.runeCooldown = Math.max(0, this.runeCooldown - realDt);
    this.crosshairBloom = Math.max(0, this.crosshairBloom - realDt * 3.8);
    this.muzzleGlowTimer = Math.max(0, this.muzzleGlowTimer - realDt);
    if (this.comboLabelTimer > 0) {
      this.comboLabelTimer -= realDt;
      if (this.comboLabelTimer <= 0) this.comboLabel = null;
    }

    this.updatePlayer(dt);
    this.updateThrownKnife(dt);
    this.updateProjectiles(dt);
    this.updateParticles(dt);
    this.updateRings(dt);
    this.updateSlashAirWaves(dt);
    this.updateDashGhosts(dt);
    this.updateLightningBolts(realDt);
    this.updateEmberBladeParticles(realDt);
    this.updateAnimation(dt);

    // Smooth infinite upward camera (ground = 0, negative = climbing higher forever!)
    this.targetCamY = Math.min(0, this.py - 210);
    const diff = this.targetCamY - this.camY;
    this.camY += diff * Math.min(1, realDt * 8.5);
    if (this.camY > 0) {
      this.camY = 0;
      this.targetCamY = 0;
    }

    this.hudThrottle += realDt;
    if (this.hudThrottle >= 0.06) {
      this.hudThrottle = 0;
      this.pushHud();
    }
  }

  private getActiveSpriteWeapon(): string {
    if (this.isRuneThrowPoseActive() || this.actionLock === 'machete' || this.macheteStanceTimer > 0) {
      return 'machete';
    }
    return this.weapon;
  }

  private isRuneThrowPoseActive(): boolean {
    return this.runeThrowAnimTimer > 0;
  }

  private getWeaponLocalAngle(): number {
    if (this.paused || this.dashTimer > 0 || this.actionLock === 'machete') return 0;
    if (!this.aimUsingMouse || !this.mouseActive) return 0;

    const spr = getCharacterSprite(
      this.anim,
      this.animFrame,
      this.getActiveSpriteWeapon(),
      0,
      this.aimStance,
      this.shootAnimFrame,
      this.activeSlashCombo,
    );
    const pivotX = this.px + (spr.pivotWX - 42) * this.facing;
    const pivotY = this.py + (spr.pivotWY - 66);
    const targetX = this.mouseCanvasX;
    const targetY = this.mouseCanvasY + this.camY;
    const dx = Math.max(6, (targetX - pivotX) * this.facing);
    const dy = targetY - pivotY;
    return Math.max(-(38 * Math.PI) / 180, Math.min((26 * Math.PI) / 180, Math.atan2(dy, dx)));
  }

  private updatePlayer(dt: number): void {
    const moveL = this.isLeft();
    const moveR = this.isRight();
    const moveDir = (moveR ? 1 : 0) - (moveL ? 1 : 0);
    const downHeld = this.isDown();
    const jumpHeld = this.isJumpHeld();
    const dashHeld = this.isDashHeld();
    const shootHeld = this.isShootHeld();
    const bashHeld = this.isBashHeld();

    const jumpPressed = jumpHeld && !this.prevJumpHeld;
    const dashPressed = dashHeld && !this.prevDashHeld;
    const bashPressed = bashHeld && !this.prevBashHeld;
    this.prevJumpHeld = jumpHeld;
    this.prevDashHeld = dashHeld;
    this.prevBashHeld = bashHeld;

    this.dropThroughTimer = Math.max(0, this.dropThroughTimer - dt);
    this.landTimer = Math.max(0, this.landTimer - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.bashCooldown = Math.max(0, this.bashCooldown - dt);
    this.sinceLastSlash += dt;
    this.bashClickGap += dt;
    this.runeThrowAnimTimer = Math.max(0, this.runeThrowAnimTimer - dt);

    if (this.macheteStanceTimer > 0 && this.actionLock !== 'machete') {
      this.macheteStanceTimer = Math.max(0, this.macheteStanceTimer - dt);
    }

    if (this.slashComboReset > 0) {
      this.slashComboReset -= dt;
      if (this.slashComboReset <= 0 && this.actionLock !== 'machete') {
        this.slashCombo = 0;
        this.airSlashCombo = 0;
      }
    }

    // Energy regen
    this.energy = Math.min(this.maxEnergy, this.energy + dt * 26);

    // Reloading
    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloading = false;
        this.ammo[this.weapon] = WEAPON_STATS[this.weapon].magSize;
        soundEngine.playReload();
        this.pushHud();
      }
    }

    // Facing from mouse when aiming (not dashing or mid-machete)
    if (this.aimUsingMouse && this.mouseActive && this.dashTimer <= 0 && this.actionLock !== 'machete') {
      const mdx = this.mouseCanvasX - this.px;
      if (Math.abs(mdx) > 6) this.facing = mdx >= 0 ? 1 : -1;
    } else if (moveDir !== 0 && this.dashTimer <= 0 && this.actionLock !== 'machete') {
      this.facing = moveDir;
    }

    // Aim stance smoothness
    if (this.aimHoldTimer > 0) {
      this.aimHoldTimer -= dt;
      this.aimStance = Math.min(1, this.aimStance + dt * 9);
    } else if (this.aimUsingMouse && this.mouseActive && this.macheteStanceTimer <= 0 && this.actionLock !== 'machete') {
      this.aimStance = Math.min(0.65, this.aimStance + dt * 4);
    } else {
      this.aimStance = Math.max(0, this.aimStance - dt * 5);
    }

    // Jump buffering & coyote
    if (jumpPressed) {
      if (downHeld && this.grounded && this.py < FLOOR_Y - 2) {
        this.dropThroughTimer = 0.28;
        this.grounded = false;
        this.onStairSlope = false;
        this.pvy = Math.max(this.pvy, 48);
      } else {
        this.jumpBuffer = 0.12;
      }
    } else {
      this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    }

    if (this.grounded) {
      this.coyoteTimer = 0.11;
      this.jumpsLeft = 1;
      this.groundComboAir = false;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    // Machete slash trigger / buffer
    if (bashPressed) {
      this.bashBuffer = 0.16;
      this.bashClickGap = 0;
    } else {
      this.bashBuffer = Math.max(0, this.bashBuffer - dt);
    }

    if (this.bashBuffer > 0 && this.bashCooldown <= 0 && this.dashTimer <= 0) {
      this.bashBuffer = 0;
      this.startMacheteSlash(moveDir, this.sinceLastSlash);
    }

    // Dash
    if (dashPressed && this.dashCooldown <= 0 && this.energy >= DASH_COST && this.dashTimer <= 0) {
      const targetDir = moveDir !== 0 ? moveDir : this.facing;
      this.dashIsBack = targetDir !== this.facing && this.aimUsingMouse;
      this.dashDir = targetDir;
      this.activeDashDuration = this.dashIsBack ? DASH_BACK_DURATION : DASH_DURATION;
      this.dashTimer = this.activeDashDuration;
      this.dashCooldown = DASH_COOLDOWN;
      this.energy = Math.max(0, this.energy - DASH_COST);
      this.iFrames = Math.max(this.iFrames, this.activeDashDuration + 0.08);
      this.actionLock = null;
      this.bashTimer = 0;
      this.pvy = 0;
      this.pvx = this.dashDir * (this.dashIsBack ? DASH_BACK_SPEED : DASH_SPEED);
      this.squashX = 1.28;
      this.squashY = 0.78;
      this.moveTilt = this.dashDir * this.facing * 0.18;
      soundEngine.playDash();
      this.spawnDust(this.px - this.dashDir * 8, this.py, 6);
    }

    // Update dash or regular movement
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.pvx = this.dashDir * (this.dashIsBack ? DASH_BACK_SPEED : DASH_SPEED);
      this.pvy = 0;
      this.dashGhostTimer -= dt;
      if (this.dashGhostTimer <= 0) {
        this.dashGhostTimer = 0.036;
        this.dashGhosts.push({
          x: this.px,
          y: this.py,
          facing: this.facing,
          anim: this.dashIsBack ? 'backdash' : 'dash',
          frame: Math.min(19, Math.floor((1 - this.dashTimer / this.activeDashDuration) * 20)),
          weapon: this.getActiveSpriteWeapon(),
          life: 0.24,
          maxLife: 0.24,
          tilt: this.dashIsBack ? -0.14 : 0.18,
        });
        if (this.equippedMacheteRune === 'ember_wave') {
          for (let i = 0; i < 2; i++) {
            this.particles.push({
              x: this.px + (Math.random() - 0.5) * 14,
              y: this.py - 8 - Math.random() * 26,
              vx: -this.dashDir * (20 + Math.random() * 40),
              vy: -18 - Math.random() * 35,
              size: Math.random() > 0.4 ? 2 : 1.5,
              color: Math.random() > 0.5 ? '#ff944d' : '#ff4d6d',
              alpha: 0.95,
              life: 0.22 + Math.random() * 0.14,
              maxLife: 0.36,
              gravity: -35,
            });
          }
        }
      }
    } else {
      // Machete scripted combat updates
      if (this.actionLock === 'machete') {
        this.bashTimer -= dt;
        const spec = getSlashSpec(this.activeSlashCombo);
        const dur = Math.max(0.18, spec.frames / 26);
        const progress = Math.min(1, this.actionTimer / dur);
        this.updateMacheteScriptedCombat(progress);
        this.pvx *= Math.pow(0.08, dt);
        if (this.bashTimer <= 0) {
          this.actionLock = null;
          this.shootAnimFrame = -1;
        }
      } else {
        // Horizontal run acceleration
        const isBack = moveDir !== 0 && moveDir !== this.facing;
        const targetVx = moveDir * MOVE_SPEED * (isBack ? 0.78 : 1);
        const accel = this.grounded
          ? moveDir !== 0
            ? RUN_ACCEL
            : RUN_DECEL
          : moveDir !== 0
            ? AIR_ACCEL
            : AIR_DECEL;
        if (this.pvx < targetVx) this.pvx = Math.min(targetVx, this.pvx + accel * dt);
        else if (this.pvx > targetVx) this.pvx = Math.max(targetVx, this.pvx - accel * dt);
      }

      // Shooting
      const spec = WEAPON_STATS[this.weapon];
      if (
        shootHeld &&
        !this.reloading &&
        this.fireCooldown <= 0 &&
        this.actionLock !== 'machete' &&
        !this.runeAimHolding
      ) {
        if (this.ammo[this.weapon] > 0) {
          this.fireWeapon();
        } else {
          this.startReload();
        }
      }
      if (!spec.auto && !shootHeld) {
        // keep manual trigger snappy
      }

      // Jump squat -> launch
      if (this.jumpSquatTimer > 0) {
        this.jumpSquatTimer -= dt;
        if (!jumpHeld) this.jumpSquatShortHop = true;
        if (this.jumpSquatTimer <= 0) {
          this.pvy = this.jumpSquatShortHop ? JUMP_VEL * 0.76 : JUMP_VEL;
          this.grounded = false;
          this.onStairSlope = false;
          this.coyoteTimer = 0;
          this.jumpsLeft = Math.max(0, this.jumpsLeft - 1);
          this.jumpCutting = false;
          this.squashX = 0.82;
          this.squashY = 1.24;
          soundEngine.playJump();
          this.spawnDust(this.px, this.py, 5);
        }
      } else if (this.jumpBuffer > 0 && (this.coyoteTimer > 0 || this.jumpsLeft > 0) && this.actionLock !== 'machete') {
        this.jumpBuffer = 0;
        if (this.grounded) {
          this.jumpSquatTimer = this.jumpSquatDuration * 0.52;
          this.jumpSquatShortHop = !jumpHeld;
          this.squashX = 1.18;
          this.squashY = 0.84;
        } else {
          this.pvy = JUMP_VEL * 0.94;
          this.jumpsLeft = Math.max(0, this.jumpsLeft - 1);
          this.coyoteTimer = 0;
          this.onStairSlope = false;
          this.squashX = 0.84;
          this.squashY = 1.2;
          soundEngine.playJump();
          this.spawnRing(this.px, this.py, 14, 5, '#d8c8ff', 0.18, true);
        }
      }

      // Variable jump height cut
      if (!jumpHeld && this.pvy < -160 && !this.jumpCutting) {
        this.jumpCutting = true;
        this.pvy *= 0.56;
      }

      // Gravity
      if (!this.grounded) {
        const grav = this.pvy < 0 ? GRAVITY_RISE : GRAVITY_FALL;
        this.pvy = Math.min(MAX_FALL, this.pvy + grav * dt);
        if (this.pvy > this.peakAirVy) this.peakAirVy = this.pvy;
      }
    }

    // Integrate position & collide against tower walls, ground, platforms, and gentle stairs
    const prevY = this.py;
    const wasGrounded = this.grounded;
    const wasOnStair = this.onStairSlope;

    this.px += this.pvx * dt;
    this.py += this.pvy * dt;

    // Horizontal clamp to interior stone walls of the Gothic Tower
    const halfW = PLAYER_W * 0.5;
    if (this.px < WALL_L + halfW) {
      this.px = WALL_L + halfW;
      if (this.pvx < 0) this.pvx = 0;
    } else if (this.px > WALL_R - halfW) {
      this.px = WALL_R - halfW;
      if (this.pvx > 0) this.pvx = 0;
    }

    // Check visible tower platforms & stairs
    const geom = getVisibleTowerGeometry(this.camY);
    this.grounded = false;
    this.onStairSlope = false;

    // 1. Solid sanctuary ground floor
    if (this.py >= FLOOR_Y) {
      this.py = FLOOR_Y;
      this.pvy = 0;
      this.grounded = true;
    }

    // 2. Walkable gentle Victorian staircases
    if (!this.grounded && this.dropThroughTimer <= 0 && this.pvy >= -18) {
      let bestStairY: number | null = null;
      let bestDist = 999;

      for (const st of geom.stairs) {
        const minX = Math.min(st.xLeft, st.xRight) - 4;
        const maxX = Math.max(st.xLeft, st.xRight) + 4;
        if (this.px < minX || this.px > maxX) continue;
        const span = Math.max(1, st.xRight - st.xLeft);
        const t = Math.max(0, Math.min(1, (this.px - st.xLeft) / span));
        const stairY = st.yLeft + (st.yRight - st.yLeft) * t;

        // Landing from above OR smoothly staying glued while walking up/down the slope
        const catchTop = wasOnStair && wasGrounded ? 14 : 9;
        const catchBot = wasOnStair && wasGrounded ? 14 : 10;
        if (prevY <= stairY + catchTop && this.py >= stairY - catchBot) {
          const dist = Math.abs(this.py - stairY);
          if (dist < bestDist) {
            bestDist = dist;
            bestStairY = stairY;
          }
        }
      }

      if (bestStairY !== null) {
        this.py = bestStairY;
        this.pvy = 0;
        this.grounded = true;
        this.onStairSlope = true;
      }
    }

    // 3. One-way integrated stone platforms
    if (!this.grounded && this.dropThroughTimer <= 0 && this.pvy >= 0) {
      for (const p of geom.platforms) {
        if (p.main) continue;
        if (this.px + halfW - 2 > p.x && this.px - halfW + 2 < p.x + p.w) {
          if (prevY <= p.y + 7 && this.py >= p.y) {
            this.py = p.y;
            this.pvy = 0;
            this.grounded = true;
            break;
          }
        }
      }
    }

    // Landing impact feedback
    if (this.grounded && !wasGrounded) {
      if (this.peakAirVy > 150) {
        this.landTimer = 0.14;
        const impact = Math.min(1, this.peakAirVy / 520);
        this.squashX = 1 + impact * 0.22;
        this.squashY = 1 - impact * 0.2;
        soundEngine.playLand();
        this.spawnDust(this.px, this.py, Math.round(3 + impact * 5));
      }
      this.peakAirVy = 0;
    }

    // Spring-damper squash & stretch
    const sqK = 210;
    const sqD = 18;
    this.squashVelX += ((1 - this.squashX) * sqK - this.squashVelX * sqD) * dt;
    this.squashVelY += ((1 - this.squashY) * sqK - this.squashVelY * sqD) * dt;
    this.squashX += this.squashVelX * dt;
    this.squashY += this.squashVelY * dt;

    // Secondary cloth sway from horizontal acceleration
    const accelX = (this.pvx - this.prevPvx) / Math.max(0.001, dt);
    this.prevPvx = this.pvx;
    const targetTilt = Math.max(-0.14, Math.min(0.14, this.pvx * this.facing * 0.00055));
    this.moveTilt += (targetTilt - this.moveTilt) * Math.min(1, dt * 10);
    const targetSway = Math.max(-3.5, Math.min(3.5, -accelX * 0.0012 - this.pvx * 0.008));
    this.clothSwayVel += ((targetSway - this.clothSway) * 58 - this.clothSwayVel * 8) * dt;
    this.clothSway += this.clothSwayVel * dt;
  }

  private startReload(): void {
    const spec = WEAPON_STATS[this.weapon];
    if (this.reloading || this.ammo[this.weapon] >= spec.magSize) return;
    this.reloading = true;
    this.reloadTotal = spec.reloadTime;
    this.reloadTimer = spec.reloadTime;
    soundEngine.playReload();
    this.pushHud();
  }

  private startMacheteSlash(moveDir: number, sinceLast: number): void {
    if (moveDir !== 0) this.facing = moveDir > 0 ? 1 : -1;
    const downHeld = this.isDown();
    const inAir = !this.grounded && !this.groundComboAir;

    let combo = 0;
    if (inAir) {
      this.groundComboAir = false;
      if (downHeld) {
        combo = 7;
        this.airSlashCombo = 0;
      } else if (this.airSlashCombo === 0) {
        combo = 5;
        this.airSlashCombo = 1;
      } else if (this.airSlashCombo === 1) {
        combo = 6;
        this.airSlashCombo = 2;
      } else if (this.airSlashCombo === 2) {
        combo = 8;
        this.airSlashCombo = 3;
      } else if (this.airSlashCombo === 3) {
        combo = 2;
        this.airSlashCombo = 4;
      } else {
        combo = 3;
        this.airSlashCombo = 0;
      }
    } else if (downHeld || (this.slashCombo > 0 && sinceLast >= 0.44 && sinceLast <= 0.96)) {
      combo = 4;
      this.slashCombo = 0;
    } else if (this.slashCombo === 0) {
      combo = 0;
      this.slashCombo = 1;
    } else if (this.slashCombo === 1) {
      combo = 1;
      this.slashCombo = 9;
    } else if (this.slashCombo === 9) {
      combo = 9;
      this.slashCombo = 10;
    } else if (this.slashCombo === 10) {
      combo = 10;
      this.slashCombo = 2;
    } else if (this.slashCombo === 2) {
      combo = 2;
      this.slashCombo = 8;
    } else if (this.slashCombo === 8) {
      combo = 8;
      this.slashCombo = 3;
    } else {
      combo = 3;
      this.slashCombo = 0;
    }

    const spec = getSlashSpec(combo);
    this.activeSlashCombo = combo;
    this.comboLabel = spec.label;
    this.comboLabelTimer = 1.1;
    this.slashFxStage = 0;
    this.sinceLastSlash = 0;
    this.actionLock = 'machete';
    this.actionTimer = 0;
    this.actionFrame = 0;
    this.shootAnimFrame = 0;
    this.bashTimer =
      combo === 3 ? 0.48 : combo === 4 ? 0.46 : combo === 8 ? 0.44 : combo === 7 ? 0.42 : combo === 10 ? 0.34 : 0.31;
    this.bashCooldown =
      combo === 8 ? 0.34 : combo === 10 ? 0.26 : combo === 9 ? 0.24 : combo === 3 || combo === 4 ? 0.33 : 0.21;
    this.macheteStanceTimer = 2.0;
    this.slashComboReset = combo === 8 || combo === 9 || combo === 10 ? 1.15 : 1.02;
    this.crosshairBloom = 0.85;
    this.aimHoldTimer = 0;

    const lunge = (v: number) => {
      this.pvx = this.facing * Math.max(Math.abs(this.pvx) * 0.45, v);
    };
    if (combo === 0 || combo === 1) lunge(155);
    else if (combo === 9) lunge(185);
    else if (combo === 10) lunge(235);
    else if (combo === 2) {
      lunge(210);
      if (inAir) this.pvy = Math.min(this.pvy, -68);
    } else if (combo === 8) {
      if (inAir) {
        this.pvy = Math.min(this.pvy, -110);
        lunge(165);
      } else {
        this.groundComboAir = true;
        this.pvy = -132;
        this.grounded = false;
        lunge(165);
      }
    } else if (combo === 3 && inAir) {
      this.pvy = Math.min(this.pvy, -85);
      lunge(185);
    } else if (combo === 7) {
      this.pvy = Math.min(this.pvy, -95);
    } else if (combo === 6) {
      this.pvy = -128;
    } else if (combo === 5) {
      this.pvy = Math.min(this.pvy, -24);
    }

    this.moveTilt =
      combo === 8 ? -0.11 : combo === 10 ? 0.16 : combo === 9 ? 0.12 : combo === 1 || combo === 6 ? -0.05 : combo === 2 ? 0.13 : 0.06;
  }

  private spawnSlashWaveAndSparks(
    step: number,
    tilt: number,
    maxRx: number,
    maxRy: number,
    life: number,
    reverse: boolean,
    sparks: number,
    ox = 14,
    oy = -22,
  ): void {
    const x = this.px + this.facing * ox;
    const y = this.py + oy;
    this.slashAirWaves.push({
      x,
      y,
      facing: this.facing,
      rx: Math.round(maxRx * 0.42),
      ry: Math.round(maxRy * 0.58),
      maxRx,
      maxRy,
      tilt,
      life,
      maxLife: life,
      step,
      reverse,
    });
    const isEmber = this.equippedMacheteRune === 'ember_wave';
    for (let i = 0; i < sparks; i++) {
      const ang = tilt + (Math.random() - 0.5) * 0.42;
      const dist = 16 + maxRx * 0.68 * Math.random();
      const spd = 80 + Math.random() * 135;
      this.particles.push({
        x: Math.round(this.px + this.facing * Math.cos(ang) * dist * 0.65),
        y: Math.round(y + Math.sin(ang) * dist * 0.45 + (Math.random() - 0.5) * 8),
        vx: this.facing * Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.6 + (Math.random() - 0.5) * 28,
        size: i % 3 === 0 ? 2 : 1,
        color: isEmber
          ? i % 3 === 0
            ? '#ffe6a3'
            : i % 2 === 0
              ? '#ff944d'
              : '#e62e53'
          : i % 3 === 0
            ? '#ffffff'
            : i % 2 === 0
              ? '#ffe066'
              : '#ff4d6d',
        alpha: 1,
        life: 0.16 + Math.random() * 0.13,
        maxLife: 0.29,
        gravity: 28,
      });
    }
  }

  private updateMacheteScriptedCombat(progress: number): void {
    const c = this.activeSlashCombo;
    if (c === 0) {
      if (progress >= 0.24 && this.slashFxStage === 0) {
        this.slashFxStage = 1;
        this.pvx = this.facing * Math.max(Math.abs(this.pvx) * 0.45, 184);
        this.moveTilt = 0.19;
        this.squashX = 1.18;
        this.squashY = 0.85;
        soundEngine.playSlash(0);
        this.shake = Math.max(this.shake, 1.8);
        this.spawnSlashWaveAndSparks(0, 0.44, 68, 22, 0.23, false, 8, 15, -23);
      }
    } else if (c === 1) {
      if (progress >= 0.2 && this.slashFxStage === 0) {
        this.slashFxStage = 1;
        this.pvx = this.facing * Math.max(Math.abs(this.pvx) * 0.45, 174);
        this.moveTilt = -0.13;
        soundEngine.playSlash(1);
        this.shake = Math.max(this.shake, 2);
        this.spawnSlashWaveAndSparks(1, -0.48, 68, 24, 0.24, true, 9, 14, -24);
      }
    } else if (c === 9) {
      if (progress >= 0.24 && this.slashFxStage === 0) {
        this.slashFxStage = 1;
        this.pvx = this.facing * 248;
        this.moveTilt = 0.16;
        soundEngine.playPunch();
        this.shake = Math.max(this.shake, 4.2);
        const fx = this.px + this.facing * 21;
        const fy = this.py - 22;
        if (this.grounded) this.spawnDust(this.px + this.facing * 5, this.py, 7);
        this.spawnRing(fx, fy, 26, 13, '#ffe066', 0.23, true);
        this.spawnRing(fx + this.facing * 6, fy - 1, 17, 9, '#ffffff', 0.17, true);
        this.spawnRing(fx - this.facing * 3, fy + 1, 32, 10, '#ff4d6d', 0.21, true);
        this.dashGhosts.push({
          x: this.px - this.facing * 8,
          y: this.py,
          facing: this.facing,
          anim: 'shoot',
          frame: 5,
          weapon: 'machete',
          life: 0.19,
          maxLife: 0.19,
          tilt: 0.16,
          shootFrame: 5,
          slashCombo: 9,
        });
      }
    } else if (c === 10) {
      if (progress >= 0.18 && this.slashFxStage === 0) {
        this.slashFxStage = 1;
        this.pvx = this.facing * 298;
        this.moveTilt = 0.18;
        soundEngine.playShoulderBash();
        this.shake = Math.max(this.shake, 4.6);
        const fx = this.px + this.facing * 16;
        const fy = this.py - 21;
        if (this.grounded) this.spawnDust(this.px - this.facing * 2, this.py, 10);
        this.spawnRing(fx, fy, 28, 12, '#ffe066', 0.24, true);
        this.spawnRing(fx + this.facing * 5, fy, 18, 9, '#ffffff', 0.17, true);
        this.dashGhosts.push({
          x: this.px - this.facing * 9,
          y: this.py,
          facing: this.facing,
          anim: 'shoot',
          frame: 5,
          weapon: 'machete',
          life: 0.2,
          maxLife: 0.2,
          tilt: 0.19,
          shootFrame: 5,
          slashCombo: 10,
        });
      }
    } else if (c === 2) {
      if (progress >= 0.2 && this.slashFxStage === 0) {
        this.slashFxStage = 1;
        this.pvx = this.facing * Math.max(Math.abs(this.pvx) * 0.4, 240);
        this.moveTilt = 0.26;
        this.squashX = 1.24;
        this.squashY = 0.82;
        soundEngine.playSlash(0);
        this.shake = Math.max(this.shake, 2.2);
        this.spawnSlashWaveAndSparks(1, -0.06, 74, 13, 0.19, false, 10, 22, -21);
        this.dashGhosts.push({
          x: this.px - this.facing * 7,
          y: this.py,
          facing: this.facing,
          anim: 'shoot',
          frame: 5,
          weapon: 'machete',
          life: 0.16,
          maxLife: 0.16,
          tilt: 0.2,
          shootFrame: 5,
          slashCombo: 2,
        });
      }
    } else if (c === 8) {
      if (progress >= 0.24 && this.slashFxStage === 0) {
        this.slashFxStage = 1;
        this.pvx = this.facing * 205;
        this.moveTilt = -0.18;
        this.squashX = 1.24;
        this.squashY = 0.8;
        soundEngine.playSpartanKick();
        this.shake = Math.max(this.shake, 4.4);
        const fx = this.px + this.facing * 19;
        const fy = this.py - 18;
        this.spawnRing(fx, fy, 24, 13, '#ffe066', 0.24, true);
        this.spawnRing(fx + this.facing * 5, fy, 15, 9, '#ffffff', 0.19, true);
        this.spawnBurst(fx, fy, '#ffe066', 11, 185);
        this.spawnBurst(fx, fy, '#ff4d6d', 6, 135);
      }
    } else if (c === 4) {
      if (progress >= 0.08 && this.slashFxStage === 0) {
        this.slashFxStage = 1;
        this.groundComboAir = true;
        if (this.grounded) {
          this.pvy = -195;
          this.grounded = false;
        }
        this.pvx = this.facing * Math.max(Math.abs(this.pvx) * 0.45, 200);
      }
      if (progress >= 0.3 && this.slashFxStage === 1) {
        this.slashFxStage = 2;
        this.pvx = this.facing * 235;
        this.pvy = Math.max(this.pvy, 110);
        this.moveTilt = 0.28;
        this.squashX = 1.26;
        this.squashY = 0.78;
        soundEngine.playSlash(2);
        this.shake = Math.max(this.shake, 3.8);
        this.spawnSlashWaveAndSparks(2, 0.62, 82, 26, 0.29, false, 13, 18, -22);
        this.spawnRing(this.px + this.facing * 16, this.py - 18, 24, 7, '#ff4d6d', 0.24, true);
      }
    } else if (c === 5) {
      if (progress >= 0.2 && this.slashFxStage === 0) {
        this.slashFxStage = 1;
        this.pvx = this.facing * Math.max(Math.abs(this.pvx) * 0.5, 130);
        this.pvy = Math.min(this.pvy, 18);
        this.moveTilt = 0.16;
        soundEngine.playSlash(0);
        this.shake = Math.max(this.shake, 1.6);
        this.spawnSlashWaveAndSparks(0, 0.28, 64, 20, 0.21, false, 7, 15, -23);
      }
    } else if (c === 6) {
      if (progress >= 0.2 && this.slashFxStage === 0) {
        this.slashFxStage = 1;
        this.pvx = this.facing * Math.max(Math.abs(this.pvx) * 0.5, 115);
        this.pvy = -95;
        this.moveTilt = -0.15;
        soundEngine.playSlash(1);
        this.shake = Math.max(this.shake, 2);
        this.spawnSlashWaveAndSparks(1, -0.54, 66, 24, 0.24, true, 9, 14, -25);
      }
    } else if (c === 7) {
      if (progress >= 0.24 && this.slashFxStage === 0) {
        this.slashFxStage = 1;
        this.pvx = this.facing * 135;
        this.pvy = 325;
        this.moveTilt = 0.28;
        this.squashX = 0.84;
        this.squashY = 1.24;
        soundEngine.playSlash(2);
        this.shake = Math.max(this.shake, 2.6);
        this.spawnSlashWaveAndSparks(2, 0.72, 74, 24, 0.28, false, 11, 14, -18);
      }
    } else {
      // Combo 3: double slash finisher
      if (progress >= 0.16 && this.slashFxStage === 0) {
        this.slashFxStage = 1;
        if (this.grounded) {
          this.pvy = -152;
          this.grounded = false;
        }
        this.pvx = this.facing * Math.max(Math.abs(this.pvx) * 0.5, 190);
        this.moveTilt = 0.18;
        soundEngine.playSlash(0);
        this.shake = Math.max(this.shake, 2.1);
        this.spawnSlashWaveAndSparks(0, 0.46, 62, 22, 0.21, false, 8, 13, -24);
      }
      if (progress >= 0.52 && this.slashFxStage === 1) {
        this.slashFxStage = 2;
        this.pvx = this.facing * Math.max(Math.abs(this.pvx) * 0.4, 275);
        this.moveTilt = -0.18;
        this.squashX = 1.24;
        this.squashY = 0.8;
        soundEngine.playSlash(2);
        this.shake = Math.max(this.shake, 4);
        this.spawnSlashWaveAndSparks(2, -0.36, 86, 26, 0.31, true, 14, 19, -23);
        this.spawnRing(this.px + this.facing * 12, this.py - 21, 28, 8, '#ff4d6d', 0.24, true);
        this.spawnRing(this.px + this.facing * 16, this.py - 21, 18, 6, '#ffe066', 0.2, true);
      }
    }
  }

  private fireWeapon(): void {
    const spec = WEAPON_STATS[this.weapon];
    const animSpec = getShootSpec(this.weapon);
    this.ammo[this.weapon] = Math.max(0, this.ammo[this.weapon] - 1);
    this.fireCooldown = spec.fireCooldown;
    this.actionLock = 'shoot';
    this.actionTimer = 0;
    this.actionFrame = 0;
    this.shootAnimFrame = 0;
    this.aimHoldTimer = 0.92;
    this.aimStance = 1;
    this.crosshairBloom = 1;
    this.muzzleGlowDuration = animSpec.muzzleGlowDuration;
    this.muzzleGlowTimer = animSpec.muzzleGlowDuration;

    const localAngle = this.getWeaponLocalAngle();
    const spr = getCharacterSprite(
      this.anim === 'shoot' ? 'idle' : this.anim,
      this.animFrame,
      this.weapon,
      localAngle,
      1,
      -1,
      0,
    );
    const ox = (spr.pivotWX - 42) * this.facing + spr.muzzleOffsetWX * this.facing;
    const oy = spr.pivotWY - 66 + spr.muzzleOffsetWY;
    this.lastMuzzleOffsetX = ox;
    this.lastMuzzleOffsetY = oy;

    const mx = this.px + ox;
    const my = this.py + oy;
    const angle = this.facing === 1 ? localAngle : Math.PI - localAngle;

    if (this.weapon === 'shotgun') {
      soundEngine.playShotgun();
      this.shake = Math.max(this.shake, 4.2);
      this.squashX = Math.max(this.squashX, 1.11);
      this.squashY = Math.min(this.squashY, 0.91);
      this.moveTilt -= 0.09;
      this.pvx -= Math.cos(angle) * spec.recoil * (this.grounded ? 0.65 : 0.95);
      if (!this.grounded && this.pvy > -120) this.pvy -= Math.sin(angle) * 28;
      for (let i = 0; i < spec.pellets; i++) {
        const a =
          angle +
          ((i / (spec.pellets - 1) - 0.5) * spec.spreadDeg + (Math.random() - 0.5) * 3.5) *
            (Math.PI / 180);
        const spd = spec.projectileSpeed * (0.9 + Math.random() * 0.22);
        this.projectiles.push({
          x: mx,
          y: my,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          radius: 2.5,
          kind: 'pellet',
          life: 0.42 + Math.random() * 0.08,
          maxLife: 0.5,
          angle: a,
        });
      }
      // Ejected brass/crimson shotgun shells bouncing off tower floor & stairs
      for (let i = 0; i < 2; i++) {
        this.particles.push({
          x: this.px + this.facing * 2,
          y: this.py - 24,
          vx: -this.facing * (45 + Math.random() * 45),
          vy: -(95 + Math.random() * 55),
          size: 3,
          color: '#e62e53',
          alpha: 1,
          life: 1.1,
          maxLife: 1.1,
          gravity: 480,
          bounce: 0.45,
          rot: Math.random() * 6,
          vrot: (Math.random() > 0.5 ? 1 : -1) * 14,
          shape: 'shell',
        });
      }
      this.spawnBurst(mx, my, '#ffe066', 6, 130);
      for (let i = 0; i < 6; i++) {
        const a = angle + (Math.random() - 0.5) * 0.52;
        const spd = 120 + Math.random() * 145;
        this.particles.push({
          x: mx,
          y: my,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: Math.random() > 0.5 ? 2.5 : 1.5,
          color: i % 2 === 0 ? '#ffffff' : '#ff9933',
          alpha: 0.95,
          life: 0.14 + Math.random() * 0.08,
          maxLife: 0.22,
          gravity: 160,
        });
      }
    } else if (this.weapon === 'cannon') {
      soundEngine.playCannon();
      this.shake = Math.max(this.shake, 5);
      this.squashX = Math.max(this.squashX, 1.16);
      this.squashY = Math.min(this.squashY, 0.86);
      this.moveTilt -= 0.13;
      this.pvx -= Math.cos(angle) * spec.recoil * (this.grounded ? 0.72 : 1);
      if (!this.grounded && this.pvy > -110) this.pvy -= Math.sin(angle) * 34;
      const a = angle + (Math.random() - 0.5) * spec.spreadDeg * (Math.PI / 180);
      this.projectiles.push({
        x: mx,
        y: my,
        vx: Math.cos(a) * spec.projectileSpeed,
        vy: Math.sin(a) * spec.projectileSpeed,
        radius: 5.2,
        kind: 'rune',
        life: 1.05,
        maxLife: 1.05,
        angle: a,
      });
      this.spawnRing(mx, my, 6, 20, '#c98bff', 0.22, true);
      this.spawnBurst(mx, my, '#c98bff', 7, 130);
    } else {
      soundEngine.playCrossbow();
      this.shake = Math.max(this.shake, 1.3);
      this.squashX = Math.max(this.squashX, 1.04);
      this.squashY = Math.min(this.squashY, 0.97);
      this.moveTilt -= 0.025;
      this.pvx -= Math.cos(angle) * spec.recoil * 0.4;
      const a = angle + (Math.random() - 0.5) * spec.spreadDeg * (Math.PI / 180);
      this.projectiles.push({
        x: mx,
        y: my,
        vx: Math.cos(a) * spec.projectileSpeed,
        vy: Math.sin(a) * spec.projectileSpeed,
        radius: 2.8,
        kind: 'bolt',
        life: 0.85,
        maxLife: 0.85,
        angle: a,
      });
      this.spawnBurst(mx, my, '#78e8ff', 2, 75);
    }

    if (this.ammo[this.weapon] === 0) this.startReload();
    this.pushHud();
  }

  private detonateRuneOrb(x: number, y: number): void {
    soundEngine.playExplosion();
    this.shake = Math.max(this.shake, 4.5);
    this.spawnRing(x, y, 10, 38, '#c98bff', 0.26, true);
    this.spawnRing(x, y, 6, 24, '#f3d9ff', 0.2, true);
    this.spawnBurst(x, y, '#c98bff', 12, 165);
    this.spawnBurst(x, y, '#ffffff', 6, 120);
  }

  // ===== Spectral Rift Rune (Right Click slow-mo aim -> throw knife -> lightning teleport!) =====
  private beginRuneAim(): void {
    if (this.equippedMacheteRune !== 'spectral_rift') return;
    if (this.runeCooldown > 0 || this.thrownKnife) return;
    this.runeThrowCombo = 2;
    this.runeAimHolding = true;
    this.runeAimRealTime = 0;
    this.runeAimSlowActive = false;
    this.updateRuneAimTarget();
  }

  private updateRuneAimTarget(): void {
    const ox = this.px;
    const oy = this.py - 22;
    const tx = this.mouseCanvasX;
    const ty = this.mouseCanvasY + this.camY;
    const dx = tx - ox;
    const dy = ty - oy;
    this.runeAimAngle = Math.atan2(dy, dx);
    const maxR = RUNE_CATALOG.spectral_rift.maxRange;
    const dist = Math.min(maxR, Math.hypot(dx, dy));
    this.runeAimTargetX = ox + Math.cos(this.runeAimAngle) * dist;
    this.runeAimTargetY = oy + Math.sin(this.runeAimAngle) * dist;
    if (Math.abs(dx) > 4 && this.dashTimer <= 0 && this.actionLock !== 'machete') {
      this.facing = dx >= 0 ? 1 : -1;
    }
  }

  private releaseRuneAim(): void {
    if (!this.runeAimHolding) return;
    this.updateRuneAimTarget();
    this.runeAimHolding = false;
    this.runeAimSlowActive = false;
    this.runeAimRealTime = 0;
    if (this.equippedMacheteRune !== 'spectral_rift' || this.runeCooldown > 0 || this.thrownKnife) return;

    const sx = this.px + this.facing * 10;
    const sy = this.py - 22;
    const ang = this.runeAimAngle;
    this.thrownKnife = {
      x: sx,
      y: sy,
      originX: this.px,
      originY: this.py - 20,
      distanceTraveled: 0,
      maxRange: RUNE_CATALOG.spectral_rift.maxRange,
      vx: Math.cos(ang) * 780,
      vy: Math.sin(ang) * 780,
      angle: ang,
      spin: 0,
      life: 0.42,
      maxLife: 0.42,
      state: 'flying',
      stuckTimer: 0,
      normalX: -Math.cos(ang),
      normalY: -Math.sin(ang),
    };
    this.runeThrowCombo = 2;
    this.runeThrowAnimTimer = this.runeThrowAnimDuration;
    this.moveTilt = 0.22;
    this.macheteStanceTimer = 1.6;
    this.crosshairBloom = 0.85;
    soundEngine.playKnifeThrow();
    this.spawnRing(sx, sy, 14, 14, '#63e2ff', 0.18, true);
    this.spawnBurst(sx, sy, '#63e2ff', 6, 120);
  }

  private updateThrownKnife(dt: number): void {
    const k = this.thrownKnife;
    if (!k) return;
    if (k.state === 'stuck') {
      k.stuckTimer -= dt;
      if (k.stuckTimer <= 0) {
        this.triggerRuneTeleport(k);
        this.thrownKnife = null;
      }
      return;
    }

    k.life -= dt;
    k.spin += dt * 32 * (k.vx >= 0 ? 1 : -1);
    const geom = getVisibleTowerGeometry(this.camY);
    const sub = 4;
    const subDt = dt / sub;

    for (let s = 0; s < sub; s++) {
      const prevX = k.x;
      const prevY = k.y;
      k.vy += 40 * subDt;
      k.x += k.vx * subDt;
      k.y += k.vy * subDt;
      const stepDist = Math.hypot(k.x - prevX, k.y - prevY);

      if (k.distanceTraveled + stepDist >= k.maxRange) {
        const remain = Math.max(0, k.maxRange - k.distanceTraveled);
        const ratio = stepDist > 0.001 ? remain / stepDist : 0;
        k.x = prevX + (k.x - prevX) * ratio;
        k.y = prevY + (k.y - prevY) * ratio;
        k.angle = Math.atan2(k.vy, k.vx);
        k.normalX = 0;
        k.normalY = -1;
        this.pinThrownKnife(k, false);
        return;
      }
      k.distanceTraveled += stepDist;
      k.angle = Math.atan2(k.vy, k.vx);

      if (s === 0 && Math.random() < 0.85) {
        this.particles.push({
          x: k.x + (Math.random() - 0.5) * 3,
          y: k.y + (Math.random() - 0.5) * 3,
          vx: -k.vx * 0.08 + (Math.random() - 0.5) * 24,
          vy: -k.vy * 0.08 + (Math.random() - 0.5) * 24,
          size: 2,
          color: Math.random() > 0.35 ? '#63e2ff' : '#c98bff',
          alpha: 0.88,
          life: 0.14,
          maxLife: 0.14,
          gravity: 0,
        });
      }

      // Collide with tower inner walls & sanctuary floor
      if (k.x < WALL_L + 4 || k.x > WALL_R - 4 || k.y > FLOOR_Y) {
        if (k.x < WALL_L + 4) {
          k.x = WALL_L + 4;
          k.normalX = 1;
          k.normalY = 0;
        } else if (k.x > WALL_R - 4) {
          k.x = WALL_R - 4;
          k.normalX = -1;
          k.normalY = 0;
        } else {
          k.y = FLOOR_Y;
          k.normalX = 0;
          k.normalY = -1;
        }
        this.pinThrownKnife(k, true);
        return;
      }

      // Collide with tower platforms
      for (const p of geom.platforms) {
        if (p.main) continue;
        if (k.x >= p.x && k.x <= p.x + p.w && k.y >= p.y && k.y <= p.y + p.h) {
          if (prevY <= p.y) {
            k.y = p.y;
            k.normalX = 0;
            k.normalY = -1;
          } else {
            k.y = p.y + p.h;
            k.normalX = 0;
            k.normalY = 1;
          }
          this.pinThrownKnife(k, true);
          return;
        }
      }
    }

    if (k.life <= 0) {
      k.normalX = 0;
      k.normalY = -1;
      this.pinThrownKnife(k, false);
    }
  }

  private pinThrownKnife(k: ThrownKnife, playSound: boolean): void {
    k.state = 'stuck';
    k.stuckTimer = 0.13;
    k.vx = 0;
    k.vy = 0;
    if (playSound) soundEngine.playRuneStick();
    this.spawnRing(k.x, k.y, 16, 16, '#63e2ff', 0.2, true);
    this.spawnBurst(k.x, k.y, '#c98bff', 5, 105);
  }

  private triggerRuneTeleport(k: ThrownKnife): void {
    const ox = this.px;
    const oy = this.py - 20;
    let nx = k.x + k.normalX * 16;
    let ny = k.normalY < -0.5 ? k.y : k.normalY > 0.5 ? k.y + PLAYER_H + 6 : k.y + PLAYER_H * 0.5;
    const halfW = PLAYER_W * 0.5;
    nx = Math.max(WALL_L + halfW + 2, Math.min(WALL_R - halfW - 2, nx));
    ny = Math.min(FLOOR_Y, ny);

    const nCenterY = ny - 20;
    for (let i = 0; i < 4; i++) {
      const f = i / 4;
      this.dashGhosts.push({
        x: ox + (nx - ox) * f,
        y: this.py + (ny - this.py) * f,
        facing: this.facing,
        anim: 'dash',
        frame: Math.min(19, Math.floor(f * 20)),
        weapon: 'machete',
        life: 0.24 + (1 - f) * 0.08,
        maxLife: 0.32,
        tilt: nx >= ox ? 0.16 : -0.16,
      });
    }
    this.spawnLightningTrail(ox, oy, nx, nCenterY);
    this.px = nx;
    this.py = ny;
    if (Math.abs(nx - ox) > 2) this.facing = nx >= ox ? 1 : -1;
    this.pvx = Math.sign(nx - ox || this.facing) * 115;
    this.pvy = k.normalY < -0.5 ? 0 : -115;
    this.grounded = false;
    this.jumpsLeft = 1;
    this.iFrames = Math.max(this.iFrames, 0.24);
    this.dashTimer = 0;
    this.actionLock = null;
    this.macheteStanceTimer = 1.8;
    this.runeCooldown = RUNE_CATALOG.spectral_rift.cooldown;
    this.shake = Math.max(this.shake, 4.2);
    soundEngine.playRuneTeleport();
    this.spawnRing(ox, oy, 26, 26, '#63e2ff', 0.28, true);
    this.spawnRing(nx, nCenterY, 34, 34, '#c98bff', 0.32, true);
    this.spawnRing(nx, nCenterY, 20, 20, '#ffffff', 0.2, true);
    this.spawnBurst(ox, oy, '#63e2ff', 10, 150);
    this.spawnBurst(nx, nCenterY, '#63e2ff', 12, 190);
    this.spawnBurst(nx, nCenterY, '#c98bff', 8, 165);
    this.pushHud();
  }

  private spawnLightningTrail(x1: number, y1: number, x2: number, y2: number): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) return;
    const perpX = -dy / dist;
    const perpY = dx / dist;
    const segs = Math.max(5, Math.min(13, Math.round(dist / 18)));

    for (let layer = 0; layer < 2; layer++) {
      const segments: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
      const branches: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
      const jitter = layer === 0 ? 9 : 14;
      let prevX = x1;
      let prevY = y1;
      for (let i = 1; i <= segs; i++) {
        const t = i / segs;
        const env = Math.sin(t * Math.PI);
        const off = i === segs ? 0 : (Math.random() - 0.5) * 2 * jitter * env;
        const curX = Math.round(x1 + dx * t + perpX * off);
        const curY = Math.round(y1 + dy * t + perpY * off);
        segments.push({ x1: Math.round(prevX), y1: Math.round(prevY), x2: curX, y2: curY });
        if (i < segs && Math.random() < (layer === 0 ? 0.42 : 0.25)) {
          const sign = Math.random() > 0.5 ? 1 : -1;
          const bLen = 8 + Math.random() * 12;
          branches.push({
            x1: curX,
            y1: curY,
            x2: Math.round(curX + (dx / dist) * (bLen * 0.55) + perpX * sign * bLen),
            y2: Math.round(curY + (dy / dist) * (bLen * 0.55) + perpY * sign * bLen),
          });
        }
        prevX = curX;
        prevY = curY;
      }
      this.lightningBolts.push({
        segments,
        branches,
        life: layer === 0 ? 0.34 : 0.26,
        maxLife: layer === 0 ? 0.34 : 0.26,
        isSecondary: layer === 1,
        seed: Math.random() * 100,
      });
    }
  }

  private updateEmberBladeParticles(dt: number): void {
    if (this.equippedMacheteRune !== 'ember_wave' || !this.hasDrawnMachete) return;
    this.emberBladeEmitTimer -= dt;
    if (this.emberBladeEmitTimer <= 0) {
      this.emberBladeEmitTimer = this.actionLock === 'machete' ? 0.02 : 0.055;
      const t = Math.random();
      const bx = this.lastBladeBaseX + (this.lastBladeTipX - this.lastBladeBaseX) * t;
      const by = this.lastBladeBaseY + (this.lastBladeTipY - this.lastBladeBaseY) * t;
      this.particles.push({
        x: bx + (Math.random() - 0.5) * 3,
        y: by + (Math.random() - 0.5) * 3,
        vx: (Math.random() - 0.5) * 18,
        vy: -18 - Math.random() * 28,
        size: Math.random() > 0.45 ? 2 : 1,
        color: Math.random() > 0.65 ? '#ffe6a3' : Math.random() > 0.3 ? '#ff944d' : '#e62e53',
        alpha: 0.95,
        life: 0.26 + Math.random() * 0.2,
        maxLife: 0.46,
        gravity: -40,
      });
    }
  }

  private updateProjectiles(dt: number): void {
    const geom = getVisibleTowerGeometry(this.camY);
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      let hitWall = p.x < WALL_L || p.x > WALL_R || p.y > FLOOR_Y;
      if (!hitWall && p.kind === 'rune') {
        for (const plat of geom.platforms) {
          if (plat.main) continue;
          if (p.x >= plat.x && p.x <= plat.x + plat.w && p.y >= plat.y && p.y <= plat.y + plat.h) {
            hitWall = true;
            break;
          }
        }
      }

      if (hitWall) {
        if (p.kind === 'rune') {
          this.detonateRuneOrb(p.x, p.y);
        } else {
          this.spawnBurst(p.x, Math.min(FLOOR_Y, p.y), p.kind === 'bolt' ? '#78e8ff' : '#ffe066', 4, 85);
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.life <= 0) {
        if (p.kind === 'rune') this.detonateRuneOrb(p.x, p.y);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.rot !== undefined && pt.vrot !== undefined) pt.rot += pt.vrot * dt;

      if (pt.bounce && pt.y >= FLOOR_Y) {
        pt.y = FLOOR_Y;
        pt.vy *= -pt.bounce;
        pt.vx *= 0.72;
      }
    }
  }

  private updateRings(dt: number): void {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      this.rings[i].life -= dt;
      if (this.rings[i].life <= 0) this.rings.splice(i, 1);
    }
  }

  private updateSlashAirWaves(dt: number): void {
    for (let i = this.slashAirWaves.length - 1; i >= 0; i--) {
      const w = this.slashAirWaves[i];
      w.life -= dt;
      if (w.life <= 0) {
        this.slashAirWaves.splice(i, 1);
        continue;
      }
      const p = 1 - w.life / w.maxLife;
      w.rx = w.maxRx * (0.42 + 0.58 * p);
      w.ry = w.maxRy * (0.58 + 0.42 * p);
    }
  }

  private updateDashGhosts(dt: number): void {
    for (let i = this.dashGhosts.length - 1; i >= 0; i--) {
      this.dashGhosts[i].life -= dt;
      if (this.dashGhosts[i].life <= 0) this.dashGhosts.splice(i, 1);
    }
  }

  private updateLightningBolts(dt: number): void {
    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      this.lightningBolts[i].life -= dt;
      if (this.lightningBolts[i].life <= 0) this.lightningBolts.splice(i, 1);
    }
  }

  private updateAnimation(dt: number): void {
    this.animTime += dt;
    if (this.actionLock === 'machete') {
      this.actionTimer += dt;
      const spec = getSlashSpec(this.activeSlashCombo);
      const dur = Math.max(0.18, spec.frames / 26);
      this.shootAnimFrame = Math.min(spec.frames - 1, Math.floor((this.actionTimer / dur) * spec.frames));
      this.anim = 'shoot';
      this.animFrame = this.shootAnimFrame;
      return;
    }

    if (this.actionLock === 'shoot') {
      this.actionTimer += dt;
      const spec = getShootSpec(this.weapon);
      const f = Math.floor(this.actionTimer * spec.fps);
      if (f >= spec.count) {
        this.actionLock = null;
        this.shootAnimFrame = -1;
      } else {
        this.shootAnimFrame = f;
        this.anim = 'shoot';
        this.animFrame = f;
        return;
      }
    }

    if (this.isRuneThrowPoseActive()) {
      this.anim = 'shoot';
      const p = 1 - this.runeThrowAnimTimer / this.runeThrowAnimDuration;
      this.shootAnimFrame = Math.min(9, Math.floor(p * 10));
      this.animFrame = this.shootAnimFrame;
      return;
    }

    this.shootAnimFrame = -1;
    if (this.dashTimer > 0) {
      this.anim = this.dashIsBack ? 'backdash' : 'dash';
      this.animFrame = Math.min(19, Math.floor((1 - this.dashTimer / this.activeDashDuration) * 20));
    } else if (!this.grounded) {
      this.anim = this.pvy < -30 ? 'jump' : 'fall';
      this.animFrame = Math.floor(this.animTime * 14) % 20;
    } else if (this.landTimer > 0) {
      this.anim = 'land';
      this.animFrame = Math.floor((1 - this.landTimer / 0.14) * 20);
    } else if (Math.abs(this.pvx) > 18) {
      const moveBack = Math.sign(this.pvx) !== this.facing;
      this.anim = moveBack ? 'backwalk' : 'run';
      this.animFrame = Math.floor(this.animTime * 22) % 20;
    } else {
      this.anim = 'idle';
      this.animFrame = Math.floor(this.animTime * 12) % 20;
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.75);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        size: Math.random() > 0.45 ? 2 : 1,
        color,
        alpha: 1,
        life: 0.18 + Math.random() * 0.16,
        maxLife: 0.34,
        gravity: 160,
      });
    }
  }

  private spawnDust(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 12,
        y: y - 1,
        vx: (Math.random() - 0.5) * 45,
        vy: -12 - Math.random() * 24,
        size: 2 + Math.random() * 2,
        color: '#8f8699',
        alpha: 0.55,
        life: 0.25 + Math.random() * 0.18,
        maxLife: 0.43,
        gravity: -14,
      });
    }
  }

  private spawnRing(x: number, y: number, rx: number, ry: number, color: string, life: number, expand: boolean): void {
    this.rings.push({ x, y, rx, ry, color, life, maxLife: life, expand });
  }

  private pushHud(): void {
    const spec = WEAPON_STATS[this.weapon];
    const floorNum = Math.floor(Math.max(0, FLOOR_Y - this.py) / TIER_H) + 1;
    const altitudeMeters = Math.round(Math.max(0, FLOOR_Y - this.py) * 0.25);
    const runeCooldownMax =
      this.equippedMacheteRune === 'spectral_rift' ? RUNE_CATALOG.spectral_rift.cooldown : 0;

    this.callbacks.onHudUpdate({
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      energy: Math.round(this.energy),
      maxEnergy: this.maxEnergy,
      weapon: this.weapon,
      weaponName: spec.name,
      ammo: this.ammo[this.weapon],
      magSize: spec.magSize,
      reloading: this.reloading,
      reloadPct: this.reloading && this.reloadTotal > 0 ? 1 - this.reloadTimer / this.reloadTotal : 0,
      dashReady: this.dashCooldown <= 0 && this.energy >= DASH_COST,
      dashCooldownPct: this.dashCooldown > 0 ? Math.min(1, this.dashCooldown / DASH_COOLDOWN) : 0,
      floorNum,
      altitudeMeters,
      paused: this.paused,
      equippedRune: this.equippedMacheteRune,
      runeCooldown: Math.max(0, this.runeCooldown),
      runeCooldownMax,
      runeAiming: this.runeAimHolding,
      comboLabel: this.comboLabel,
      muted: soundEngine.muted,
    });
  }

  // ===== Rendering inside our live infinite Gothic Tower! =====
  private render(): void {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    const shakeX = this.shake > 0.1 ? Math.round((Math.random() - 0.5) * this.shake * 2) : 0;
    const shakeY = this.shake > 0.1 ? Math.round((Math.random() - 0.5) * this.shake * 1.6) : 0;
    const renderCamY = this.camY + shakeY;

    // 1. Live infinite Gothic Tower backdrop (altitude-driven Van Gogh windows, triptychs, stairs, open coffin, god-rays!)
    renderAct6TowerCanvas(ctx, OPEN_COFFIN_LOCAL_FRAME, this.elapsed, renderCamY, false);

    // 2. World-space gameplay layer (shifted cleanly by camY)
    ctx.save();
    ctx.translate(shakeX, -Math.round(renderCamY));

    this.renderRings(ctx);
    this.renderDashGhosts(ctx);
    this.renderRuneAimGuide(ctx);
    this.renderPlayer(ctx);
    this.renderSlashAirWaves(ctx);
    this.renderThrownKnife(ctx);
    this.renderLightningBolts(ctx);
    this.renderProjectiles(ctx);
    this.renderParticles(ctx);

    ctx.restore();

    // 3. Slow-mo spectral vignette while aiming Fenda Espectral
    if (this.runeAimSlowActive) {
      const grad = ctx.createRadialGradient(RW * 0.5, RH * 0.5, 95, RW * 0.5, RH * 0.5, 380);
      grad.addColorStop(0, 'rgba(99, 226, 255, 0)');
      grad.addColorStop(1, 'rgba(20, 48, 86, 0.36)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, RW, RH);
    }

    // 4. Re-apply soft chamber vignette corner framing cleanly over edge particles
    drawRoundedFrameVignette(ctx);

    // 5. Crisp pixel crosshair when playing
    if (!this.paused && !this.inputBlocked) {
      this.renderCrosshair(ctx);
    }
  }

  private renderPlayer(ctx: CanvasRenderingContext2D): void {
    if (this.grounded) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(Math.round(this.px - 10), Math.round(this.py - 1), 20, 3);
    }

    const activeWeapon = this.getActiveSpriteWeapon();
    const isMachete = activeWeapon === 'machete';
    const localAngle = this.getWeaponLocalAngle();
    const useAim =
      !isMachete &&
      this.dashTimer <= 0 &&
      this.actionLock !== 'machete' &&
      ((this.aimUsingMouse && this.mouseActive && Math.abs(localAngle) > 0.025) || this.aimStance > 0.05);

    ctx.save();
    ctx.translate(Math.round(this.px), Math.round(this.py));
    if (this.iFrames > 0 && this.dashTimer <= 0 && Math.floor(this.elapsed * 20) % 2 === 0) {
      ctx.globalAlpha = 0.78;
    }
    ctx.scale(this.facing * this.squashX, this.squashY);
    if (Math.abs(this.moveTilt) > 0.004) ctx.rotate(this.moveTilt);

    const swayFlag = this.dashTimer > 0 ? 0 : Math.abs(this.clothSway) > 0.65 ? Math.sign(this.clothSway) : 0;
    const comboIdx = this.isRuneThrowPoseActive() ? this.runeThrowCombo : this.activeSlashCombo;
    const spr = getCharacterSprite(
      this.anim,
      this.animFrame,
      activeWeapon,
      useAim && Math.abs(localAngle) > 0.025 ? localAngle : 0,
      this.aimStance,
      this.shootAnimFrame,
      comboIdx,
      swayFlag,
    );

    if (
      isMachete &&
      spr.bladeBaseWX !== undefined &&
      spr.bladeBaseWY !== undefined &&
      spr.bladeTipWX !== undefined &&
      spr.bladeTipWY !== undefined
    ) {
      const cosT = Math.cos(this.moveTilt);
      const sinT = Math.sin(this.moveTilt);
      const bx = spr.bladeBaseWX * cosT - spr.bladeBaseWY * sinT;
      const by = spr.bladeBaseWX * sinT + spr.bladeBaseWY * cosT;
      const tx = spr.bladeTipWX * cosT - spr.bladeTipWY * sinT;
      const ty = spr.bladeTipWX * sinT + spr.bladeTipWY * cosT;
      this.hasDrawnMachete = true;
      this.lastBladeBaseX = this.px + this.facing * bx;
      this.lastBladeBaseY = this.py + by;
      this.lastBladeTipX = this.px + this.facing * tx;
      this.lastBladeTipY = this.py + ty;
    } else {
      this.hasDrawnMachete = false;
    }

    const canvas = spr.canvas;
    ctx.drawImage(canvas, -42, -66, 84, 72);

    // Dynamic altitude-synced pixel rim-light from the Gothic Tower's Van Gogh sky & torches!
    const rimCanvas = this.computeTowerRimLight(canvas, isMachete);
    if (rimCanvas) {
      ctx.drawImage(rimCanvas, -42, -66, 84, 72);
    }

    // Muzzle flash additive glow
    if (this.muzzleGlowTimer > 0 && this.glowCtx) {
      const ratio = this.muzzleGlowTimer / Math.max(0.01, this.muzzleGlowDuration);
      const col = this.weapon === 'cannon' ? '201,139,255' : this.weapon === 'crossbow' ? '120,232,255' : '255,205,110';
      const gx = this.px + this.lastMuzzleOffsetX;
      const gy = this.py + this.lastMuzzleOffsetY;
      ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createRadialGradient(gx, gy, 1, gx, gy, 28 * ratio + 8);
      grad.addColorStop(0, `rgba(${col}, ${(0.55 * ratio).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${col}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(gx, gy, 28 * ratio + 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    ctx.restore();
  }

  private computeTowerRimLight(spriteCanvas: HTMLCanvasElement, isMachete: boolean): HTMLCanvasElement | null {
    const bufs = ensureRimBuffers(this.rimBuffers, spriteCanvas.width, spriteCanvas.height);
    if (!bufs) return null;
    this.rimBuffers = bufs;

    const cycle = sampleColorCycleByAltitude(this.py);
    const flicker = 0.85 + Math.sin(this.elapsed * 11) * 0.08 + Math.sin(this.elapsed * 23) * 0.05;
    const lights: RimLightSource[] = [
      // Ambient tower sky light from upper center windows
      {
        lx: -0.35 * this.facing,
        ly: -0.82,
        r: cycle.rayCoreRgb[0],
        g: cycle.rayCoreRgb[1],
        b: cycle.rayCoreRgb[2],
        intensity: 0.72 * flicker,
      },
      // Opposite subtle bounce light from opposite masonry wall
      {
        lx: 0.78 * this.facing,
        ly: -0.18,
        r: cycle.rayOuterRgb[0],
        g: cycle.rayOuterRgb[1],
        b: cycle.rayOuterRgb[2],
        intensity: 0.44,
      },
    ];

    if (isMachete && this.equippedMacheteRune === 'ember_wave') {
      lights.push({ lx: 0.85, ly: 0.1, r: 255, g: 138, b: 68, intensity: 0.7 });
    }
    if (this.runeAimHolding || this.thrownKnife) {
      lights.push({ lx: 0.65, ly: -0.25, r: 99, g: 226, b: 255, intensity: 0.75 });
    }
    if (this.muzzleGlowTimer > 0) {
      const mRatio = this.muzzleGlowTimer / Math.max(0.01, this.muzzleGlowDuration);
      const isCannon = this.weapon === 'cannon';
      const isCross = this.weapon === 'crossbow';
      lights.push({
        lx: 0.9,
        ly: -0.1,
        r: isCannon ? 201 : isCross ? 120 : 255,
        g: isCannon ? 139 : isCross ? 232 : 210,
        b: isCannon ? 255 : isCross ? 255 : 110,
        intensity: 0.95 * mRatio,
      });
    }

    return renderRimLightCanvas(spriteCanvas, lights, bufs);
  }

  private renderDashGhosts(ctx: CanvasRenderingContext2D): void {
    for (const g of this.dashGhosts) {
      const alpha = Math.max(0, g.life / g.maxLife) * 0.55;
      const canvas = getDashGhostCanvas(
        g.anim,
        g.frame,
        g.weapon,
        0,
        g.shootFrame ?? -1,
        g.slashCombo ?? 0,
        0,
      );
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(Math.round(g.x), Math.round(g.y));
      ctx.scale(g.facing, 1);
      if (g.tilt) ctx.rotate(g.tilt);
      ctx.drawImage(canvas, -42, -66, 84, 72);
      ctx.restore();
    }
  }

  private renderSlashAirWaves(ctx: CanvasRenderingContext2D): void {
    for (const w of this.slashAirWaves) {
      const lifeRatio = Math.max(0, Math.min(1, w.life / w.maxLife));
      const isFinisher = w.step === 2;
      renderSlashAirWave(ctx, {
        x: Math.round(w.x),
        y: Math.round(w.y),
        facing: w.facing,
        rx: w.rx,
        ry: w.ry,
        tilt: w.tilt,
        lifeRatio,
        isFinisher,
        reverse: w.reverse,
        pixelSize: 2,
        withDissolve: true,
      });
    }
  }

  private renderRuneAimGuide(ctx: CanvasRenderingContext2D): void {
    if (!this.runeAimHolding || this.equippedMacheteRune !== 'spectral_rift') return;
    const ox = this.px;
    const oy = this.py - 22;
    ctx.save();
    ctx.strokeStyle = 'rgba(99, 226, 255, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(this.runeAimTargetX, this.runeAimTargetY);
    ctx.stroke();
    ctx.setLineDash([]);

    const pulse = 5 + Math.sin(this.elapsed * 20) * 1.5;
    ctx.strokeStyle = '#c98bff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(this.runeAimTargetX, this.runeAimTargetY, pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#63e2ff';
    ctx.fillRect(Math.round(this.runeAimTargetX - 1), Math.round(this.runeAimTargetY - 1), 2, 2);
    ctx.restore();
  }

  private renderThrownKnife(ctx: CanvasRenderingContext2D): void {
    const k = this.thrownKnife;
    if (!k) return;
    const spr = getThrownKnifeSprite();
    const w = spr.canvas.width * SPRITE_SCALE;
    const h = spr.canvas.height * SPRITE_SCALE;

    ctx.save();
    ctx.translate(Math.round(k.x), Math.round(k.y));
    if (k.state === 'stuck') {
      const r = Math.round(6 + Math.sin(this.elapsed * 42) * 1.5);
      ctx.strokeStyle = 'rgba(99, 226, 255, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.rotate(k.state === 'flying' ? k.angle + k.spin : k.angle);
    ctx.fillStyle = 'rgba(99, 226, 255, 0.22)';
    ctx.fillRect(-10, -2, 20, 4);
    const ox = k.state === 'stuck' ? -(spr.tipX - 8) * SPRITE_SCALE : -spr.anchorX * SPRITE_SCALE;
    const oy = -spr.anchorY * SPRITE_SCALE;
    ctx.drawImage(spr.canvas, ox, oy, w, h);
    ctx.restore();
  }

  private renderLightningBolts(ctx: CanvasRenderingContext2D): void {
    if (this.lightningBolts.length === 0) return;
    ctx.save();
    for (const b of this.lightningBolts) {
      const r = Math.max(0, Math.min(1, b.life / b.maxLife));
      ctx.globalAlpha = r * (Math.sin(this.elapsed * 85 + b.seed) > -0.5 ? 1 : 0.6) * (b.isSecondary ? 0.72 : 0.96);
      renderLightningBolt(ctx, {
        segments: b.segments,
        branches: b.branches,
        lifeRatio: r,
        isSecondary: b.isSecondary,
        pixelSize: 2,
      });
    }
    ctx.restore();
  }

  private renderProjectiles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.projectiles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      if (p.kind === 'pellet') {
        ctx.fillStyle = '#ffe066';
        ctx.fillRect(-4, -1, 6, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, -1, 3, 2);
      } else if (p.kind === 'bolt') {
        ctx.fillStyle = '#1ca6cc';
        ctx.fillRect(-7, -1, 10, 2);
        ctx.fillStyle = '#78e8ff';
        ctx.fillRect(-3, -1, 8, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(3, -1, 4, 2);
        ctx.fillStyle = '#ffe066';
        ctx.fillRect(-7, -2, 2, 1);
        ctx.fillRect(-7, 1, 2, 1);
      } else {
        const pulse = 1 + Math.sin(this.elapsed * 26) * 0.14;
        const r = p.radius * pulse;
        ctx.fillStyle = 'rgba(123, 44, 191, 0.36)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.rotate(this.elapsed * 12);
        ctx.fillStyle = '#c98bff';
        ctx.fillRect(-r, -r, r * 2, r * 2);
        ctx.fillStyle = '#7b2cbf';
        ctx.fillRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44);
        ctx.fillStyle = '#f3d9ff';
        ctx.fillRect(-r * 0.45, -r * 0.45, r * 0.9, r * 0.9);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-1.5, -1.5, 3, 3);
      }
      ctx.restore();
    }
  }

  private renderRings(ctx: CanvasRenderingContext2D): void {
    for (const r of this.rings) {
      const p = 1 - r.life / r.maxLife;
      const rx = r.expand ? r.rx * (0.35 + p * 0.9) : r.rx;
      const ry = r.expand ? r.ry * (0.35 + p * 0.9) : r.ry;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p) * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(Math.round(r.x), Math.round(r.y), rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (const pt of this.particles) {
      const a = Math.max(0, pt.life / pt.maxLife) * pt.alpha;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      if (pt.shape === 'shell') {
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot || 0);
        ctx.fillRect(-2, -1, 4, 2);
        ctx.fillStyle = '#ffd666';
        ctx.fillRect(-2, -1, 1.5, 2);
      } else {
        const s = pt.size;
        ctx.fillRect(Math.round(pt.x - s * 0.5), Math.round(pt.y - s * 0.5), s, s);
      }
      ctx.restore();
    }
  }

  private renderCrosshair(ctx: CanvasRenderingContext2D): void {
    const cx = Math.round(this.mouseCanvasX);
    const cy = Math.round(this.mouseCanvasY);
    const color =
      this.actionLock === 'machete'
        ? '#ff4d6d'
        : this.weapon === 'crossbow'
          ? '#78e8ff'
          : this.weapon === 'cannon'
            ? '#c98bff'
            : '#ffe066';
    const gap = Math.round(6 - this.aimStance * 2 + this.crosshairBloom * 7);
    const arm = 5;
    const dia = Math.round(4 + this.crosshairBloom * 3);

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.25;
    ctx.globalAlpha = 0.55 + this.aimStance * 0.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy - dia);
    ctx.lineTo(cx + dia, cy);
    ctx.lineTo(cx, cy + dia);
    ctx.lineTo(cx - dia, cy);
    ctx.closePath();
    ctx.stroke();

    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - gap - arm, cy);
    ctx.lineTo(cx - gap, cy);
    ctx.moveTo(cx + gap, cy);
    ctx.lineTo(cx + gap + arm, cy);
    ctx.moveTo(cx, cy - gap - arm);
    ctx.lineTo(cx, cy - gap);
    ctx.moveTo(cx, cy + gap);
    ctx.lineTo(cx, cy + gap + arm);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 1, cy - 1, 2, 2);
    ctx.restore();
  }
}
