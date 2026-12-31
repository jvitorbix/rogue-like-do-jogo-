export type WeaponId = 'shotgun' | 'crossbow' | 'cannon';
export type RuneId = 'spectral_rift' | 'ember_wave';
export type VirtualAction = 'left' | 'right' | 'down' | 'jump' | 'dash' | 'shoot' | 'bash' | 'reload';

export interface HunterLoadout {
  tunic: string;
  pauldron: string;
  boots: string;
  headgear: string;
  mask: string;
  halo: string;
  ornaments: string[];
  shotgunSkin: string;
  eyeColor: string;
  metalColor: string;
  maskColor: string;
  weaponMetalColor: string;
  bracerColor: string;
  bannerColor: string;
}

export interface RuneState {
  unlocked: RuneId[];
  equippedMacheteRune: RuneId | null;
}

export interface TowerHudSnapshot {
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  weapon: WeaponId;
  weaponName: string;
  ammo: number;
  magSize: number;
  reloading: boolean;
  reloadPct: number;
  dashReady: boolean;
  dashCooldownPct: number;
  floorNum: number;
  altitudeMeters: number;
  paused: boolean;
  equippedRune: RuneId | null;
  runeCooldown: number;
  runeCooldownMax: number;
  runeAiming: boolean;
  comboLabel: string | null;
  muted: boolean;
}

export interface CatalogItem {
  id: string;
  name: string;
  subtitle?: string;
  description?: string;
  swatch?: string;
  colors?: Record<string, string>;
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  magSize: number;
  fireCooldown: number;
  reloadTime: number;
  damage: number;
  pellets: number;
  spreadDeg: number;
  projectileSpeed: number;
  bashDamage: number;
  bashKnockback: number;
  bashRange: number;
  auto: boolean;
  recoil: number;
  accentHex: string;
  hint: string;
}

export interface RuneSpec {
  id: RuneId;
  name: string;
  shortName: string;
  subtitle: string;
  description: string;
  accentHex: string;
  glowHex: string;
  cooldown: number;
  level: number;
  maxRange: number;
}
