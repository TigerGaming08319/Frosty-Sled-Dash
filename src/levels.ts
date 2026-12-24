export const TOTAL_LEVELS = 55;

export interface ZoneTheme {
  id: string;
  name: string;
  difficultyLabel: string;
  difficultyTier: number;
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  snowTint: number;
  auroraIntensity: number;
  snowfallRate: number;
  sunbeamColor: number;
  sunbeamIntensity: number;
  accentHex: string;
}

export const ZONE_THEMES: ZoneTheme[] = [
  {
    id: 'meadow',
    name: 'Sunlit Meadow',
    difficultyLabel: 'EASY',
    difficultyTier: 1,
    skyTop: 0x0b43a8,
    skyHorizon: 0xa4dafc,
    fogColor: 0xc2e4f8,
    fogDensity: 0.0036,
    sunColor: 0xfff0c4,
    sunIntensity: 3.25,
    sunPos: [38, 44, -28],
    hemiSky: 0x9ad2ff,
    hemiGround: 0x486d99,
    hemiIntensity: 1.24,
    snowTint: 0xf8fcff,
    auroraIntensity: 0.0,
    snowfallRate: 0.65,
    sunbeamColor: 0xfff2c2,
    sunbeamIntensity: 0.22,
    accentHex: '#38bdf8',
  },
  {
    id: 'ridge',
    name: 'Crystal Pine Ridge',
    difficultyLabel: 'MODERATE',
    difficultyTier: 2,
    skyTop: 0x0d3b8c,
    skyHorizon: 0x9cd2f7,
    fogColor: 0xb2d9f5,
    fogDensity: 0.0042,
    sunColor: 0xffe6b8,
    sunIntensity: 3.2,
    sunPos: [-40, 40, -32],
    hemiSky: 0x8cc4fa,
    hemiGround: 0x46668f,
    hemiIntensity: 1.22,
    snowTint: 0xf4faff,
    auroraIntensity: 0.0,
    snowfallRate: 0.85,
    sunbeamColor: 0xdff5ff,
    sunbeamIntensity: 0.20,
    accentHex: '#2dd4bf',
  },
  {
    id: 'glacier',
    name: 'Glacier Gorge',
    difficultyLabel: 'CHALLENGING',
    difficultyTier: 3,
    skyTop: 0x08385c,
    skyHorizon: 0x8ce2f4,
    fogColor: 0xa0e2f0,
    fogDensity: 0.0047,
    sunColor: 0xdff7ff,
    sunIntensity: 3.25,
    sunPos: [44, 36, -24],
    hemiSky: 0x82e2fa,
    hemiGround: 0x3e6888,
    hemiIntensity: 1.28,
    snowTint: 0xecfaff,
    auroraIntensity: 0.0,
    snowfallRate: 1.0,
    sunbeamColor: 0x9ef0ff,
    sunbeamIntensity: 0.24,
    accentHex: '#22d3ee',
  },
  {
    id: 'sunset',
    name: 'Golden Sunset Peaks',
    difficultyLabel: 'HARD',
    difficultyTier: 4,
    skyTop: 0x242666,
    skyHorizon: 0xff9f68,
    fogColor: 0xebb28a,
    fogDensity: 0.0046,
    sunColor: 0xff9642,
    sunIntensity: 3.5,
    sunPos: [-52, 20, -40],
    hemiSky: 0xffb98a,
    hemiGround: 0x4d436e,
    hemiIntensity: 1.22,
    snowTint: 0xfff0e6,
    auroraIntensity: 0.0,
    snowfallRate: 0.9,
    sunbeamColor: 0xffb56b,
    sunbeamIntensity: 0.28,
    accentHex: '#fb923c',
  },
  {
    id: 'aurora',
    name: 'Twilight Aurora Pass',
    difficultyLabel: 'EXPERT',
    difficultyTier: 5,
    skyTop: 0x08112e,
    skyHorizon: 0x205280,
    fogColor: 0x1b4066,
    fogDensity: 0.0048,
    sunColor: 0x96f7e8,
    sunIntensity: 2.75,
    sunPos: [30, 44, -36],
    hemiSky: 0x62d0e4,
    hemiGround: 0x2a4068,
    hemiIntensity: 1.68,
    snowTint: 0xe2f6ff,
    auroraIntensity: 1.0,
    snowfallRate: 1.15,
    sunbeamColor: 0x4ef5c8,
    sunbeamIntensity: 0.22,
    accentHex: '#34d399',
  },
  {
    id: 'blizzard',
    name: 'Summit Blizzard Crown',
    difficultyLabel: 'MASTER',
    difficultyTier: 6,
    skyTop: 0x22364f,
    skyHorizon: 0xa6c0db,
    fogColor: 0xa4bcd4,
    fogDensity: 0.0058,
    sunColor: 0xe8f4ff,
    sunIntensity: 2.95,
    sunPos: [20, 48, -25],
    hemiSky: 0xbcd6f0,
    hemiGround: 0x546b87,
    hemiIntensity: 1.48,
    snowTint: 0xf0f6fc,
    auroraIntensity: 0.28,
    snowfallRate: 1.65,
    sunbeamColor: 0xcbe4ff,
    sunbeamIntensity: 0.16,
    accentHex: '#a78bfa',
  },
];

export interface LevelConfig {
  level: number;
  name: string;
  zone: ZoneTheme;
  zoneIndex: number;
  targetDistance: number;
  baseSpeed: number;
  maxSpeed: number;
  slopeHalfWidth: number;
  obstacleRowSpacing: number;
  snowballChance: number;
  snowballCrossSpeed: number;
  treeClusterChance: number;
  icePatchChance: number;
  giftChance: number;
  goldenGiftChance: number;
  turboChance: number;
  rampChance: number;
  blizzardFirstDelay: number;
  blizzardDuration: number;
  blizzardCooldown: number;
  seed: number;
}

const STAGE_TITLES = [
  'Powder Trail',
  'Pine Bend',
  'Frost Hollow',
  'Snowdrift Run',
  'Silver Slalom',
  'Icicle Drop',
  'Spruce Chute',
  'Glacier Sprint',
  'Avalanche Alley',
  'Summit Dash',
];

export function getZoneIndexForLevel(level: number): number {
  const clamped = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(level)));
  if (clamped <= 9) return 0;
  if (clamped <= 18) return 1;
  if (clamped <= 27) return 2;
  if (clamped <= 36) return 3;
  if (clamped <= 45) return 4;
  return 5;
}

export function getLevelConfig(level: number): LevelConfig {
  const lv = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(level)));
  const t = (lv - 1) / (TOTAL_LEVELS - 1); // 0.0 at Lv 1 -> 1.0 at Lv 55
  const zoneIndex = getZoneIndexForLevel(lv);
  const zone = ZONE_THEMES[zoneIndex];

  // Smoothly escalating distance: ~280m on Lv 1 up to ~940m on Lv 55
  const targetDistance = Math.round(280 + t * 660 + (lv % 5 === 0 ? 45 : 0));

  // Smoothly escalating downhill speed (m/s): 23 -> 52
  const baseSpeed = 23 + t * 26;
  const maxSpeed = baseSpeed + 5.5 + t * 4.5;

  // Slope narrows subtly at higher levels for tighter carving (10.2m -> 7.0m half-width)
  const slopeHalfWidth = 10.2 - t * 3.2;

  // Obstacle row spacing tightens smoothly (19m -> 10.5m)
  const obstacleRowSpacing = 19.0 - t * 8.5;

  // Snowball frequency & lateral roll speed increase level by level
  const snowballChance = Math.min(0.86, 0.36 + t * 0.48);
  const snowballCrossSpeed = 2.0 + t * 6.8;

  // Static pine tree obstacles on the slope increase level by level
  const treeClusterChance = Math.min(0.82, 0.28 + t * 0.52);

  // Slippery ice patches become more frequent in mid-to-high levels
  const icePatchChance = lv === 1 ? 0.16 : Math.min(0.56, 0.20 + t * 0.36);

  // Generous gifts with slightly higher golden gift rate on higher levels
  const giftChance = 0.68;
  const goldenGiftChance = Math.min(0.24, 0.12 + t * 0.12);

  // Turbo boost pickups stay rewarding throughout all 55 levels (extra on Lv 55 boss climax)
  const turboChance = (lv === TOTAL_LEVELS ? 0.28 : 0.18) + (lv % 4 === 0 ? 0.05 : 0);

  // Snow ramps for launching over obstacles and chaining trick combos
  const rampChance = lv === TOTAL_LEVELS ? 0.50 : Math.min(0.46, 0.30 + t * 0.16);

  // Dynamic blizzard weather cadence (faster/longer in Summit Blizzard Crown zone)
  const isBlizzardZone = zoneIndex === 5;
  const blizzardFirstDelay = isBlizzardZone ? 4.5 : Math.max(6.5, 9.5 - t * 3.0);
  const blizzardDuration = isBlizzardZone ? 12.0 : 8.5 + t * 3.0;
  const blizzardCooldown = isBlizzardZone ? 7.5 : Math.max(9.5, 13.5 - t * 3.5);

  const stageTitle = lv === TOTAL_LEVELS ? 'Avalanche Climax' : STAGE_TITLES[(lv - 1) % STAGE_TITLES.length];
  return {
    level: lv,
    name: `${zone.name} · ${stageTitle}`,
    zone,
    zoneIndex,
    targetDistance,
    baseSpeed,
    maxSpeed,
    slopeHalfWidth,
    obstacleRowSpacing,
    snowballChance,
    snowballCrossSpeed,
    treeClusterChance,
    icePatchChance,
    giftChance,
    goldenGiftChance,
    turboChance,
    rampChance,
    blizzardFirstDelay,
    blizzardDuration,
    blizzardCooldown,
    seed: lv * 7919 + 104729,
  };
}

/** Dedicated Giant Avalanche Boss Chase mode configuration */
export function getBossChaseConfig(): LevelConfig {
  const zone = ZONE_THEMES[5]; // Summit Blizzard Crown dramatic atmosphere
  return {
    level: TOTAL_LEVELS,
    name: 'Avalanche Boss Chase',
    zone,
    zoneIndex: 5,
    targetDistance: 640,
    baseSpeed: 29,
    maxSpeed: 42,
    slopeHalfWidth: 8.8,
    obstacleRowSpacing: 13.8,
    snowballChance: 0.52,
    snowballCrossSpeed: 4.4,
    treeClusterChance: 0.48,
    icePatchChance: 0.36,
    giftChance: 0.72,
    goldenGiftChance: 0.24,
    turboChance: 0.28,
    rampChance: 0.50,
    blizzardFirstDelay: 9.5,
    blizzardDuration: 9.0,
    blizzardCooldown: 11.0,
    seed: 550091,
  };
}

/** Major checkpoint levels that unlock a bonus Avalanche Escape sequence upon clearing */
export function isMajorCheckpointLevel(level: number): boolean {
  const lv = Math.floor(level);
  return lv === 5 || lv === 9 || lv === 18 || lv === 27 || lv === 36 || lv === 45;
}

/** Dedicated Avalanche Escape Bonus Mode: outrun a wide, collapsing wall of snow past 3 checkpoints to the Escape Gate */
export function getAvalancheEscapeConfig(): LevelConfig {
  const zone = ZONE_THEMES[2]; // Crisp Glacier Gorge lighting so the towering snow wall & powder plumes read vividly
  return {
    level: 1,
    name: 'Avalanche Escape Bonus',
    zone,
    zoneIndex: 2,
    targetDistance: 720,
    baseSpeed: 29,
    maxSpeed: 43,
    slopeHalfWidth: 9.4,
    obstacleRowSpacing: 15.0,
    snowballChance: 0.44,
    snowballCrossSpeed: 3.6,
    treeClusterChance: 0.42,
    icePatchChance: 0.30,
    giftChance: 0.72,
    goldenGiftChance: 0.25,
    turboChance: 0.32,
    rampChance: 0.50,
    blizzardFirstDelay: 999,
    blizzardDuration: 0,
    blizzardCooldown: 999,
    seed: (Date.now() ^ 0x3b8c1d73) >>> 0,
  };
}

/** Dedicated Endless Runner mode configuration (no finish line; escalates dynamically by distance) */
export function getEndlessRunConfig(): LevelConfig {
  const zone = ZONE_THEMES[0];
  return {
    level: 1,
    name: 'Endless Alpine Run',
    zone,
    zoneIndex: 0,
    targetDistance: 1_000_000,
    baseSpeed: 24,
    maxSpeed: 56,
    slopeHalfWidth: 9.8,
    obstacleRowSpacing: 18.0,
    snowballChance: 0.42,
    snowballCrossSpeed: 2.6,
    treeClusterChance: 0.34,
    icePatchChance: 0.22,
    giftChance: 0.72,
    goldenGiftChance: 0.16,
    turboChance: 0.22,
    rampChance: 0.36,
    blizzardFirstDelay: 12.0,
    blizzardDuration: 10.0,
    blizzardCooldown: 14.0,
    seed: (Date.now() ^ 0x5f3759df) >>> 0,
  };
}

export const TRICK_ATTACK_DURATION = 90;

/** Dedicated 90-second Trick Attack stunt mode configuration (packed with snow ramps & open landing zones) */
export function getTrickAttackConfig(): LevelConfig {
  const zone = ZONE_THEMES[2]; // Crisp high-contrast Glacier Gorge atmosphere for clear stunt visibility
  return {
    level: 1,
    name: 'Trick Attack Arena',
    zone,
    zoneIndex: 2,
    targetDistance: 1_000_000,
    baseSpeed: 28,
    maxSpeed: 40,
    slopeHalfWidth: 10.6,
    obstacleRowSpacing: 15.5,
    snowballChance: 0.20,
    snowballCrossSpeed: 2.2,
    treeClusterChance: 0.14,
    icePatchChance: 0.14,
    giftChance: 0.78,
    goldenGiftChance: 0.28,
    turboChance: 0.24,
    rampChance: 0.80,
    blizzardFirstDelay: 999,
    blizzardDuration: 0,
    blizzardCooldown: 999,
    seed: (Date.now() ^ 0x7a2b9c41) >>> 0,
  };
}

export const GHOST_RACE_COURSE_ID = 'alpine_ghost_sprint_v1';

/** Dedicated Ghost Sled Racing time-trial slope (deterministic layout, clear visibility, ramps & turbo boosts) */
export function getGhostRaceConfig(): LevelConfig {
  const zone = ZONE_THEMES[3]; // Golden Sunset Peaks — warm sunset snow gives high contrast for the icy-cyan Ghost Sled
  return {
    level: 1,
    name: 'Alpine Ghost Sprint',
    zone,
    zoneIndex: 3,
    targetDistance: 560,
    baseSpeed: 28,
    maxSpeed: 42,
    slopeHalfWidth: 9.4,
    obstacleRowSpacing: 15.2,
    snowballChance: 0.42,
    snowballCrossSpeed: 3.4,
    treeClusterChance: 0.36,
    icePatchChance: 0.24,
    giftChance: 0.72,
    goldenGiftChance: 0.22,
    turboChance: 0.28,
    rampChance: 0.44,
    blizzardFirstDelay: 999,
    blizzardDuration: 0,
    blizzardCooldown: 999,
    seed: 884217,
  };
}

/** Deterministic PRNG (Mulberry32) so each of the 55 levels has a consistent, fair layout */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
