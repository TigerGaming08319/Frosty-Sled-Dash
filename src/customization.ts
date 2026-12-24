export type HelmetId =
  | 'classic_beanie'
  | 'aero_racer'
  | 'viking_horned'
  | 'golden_crown'
  | 'frostpeak_visor'
  | 'nordicpulse_halo';

export type ApparelId =
  | 'classic_parka'
  | 'frostpeak_jacket'
  | 'apex_summit'
  | 'driftline_aurora';

export type SledPaintId =
  | 'classic_wood'
  | 'crimson_racer'
  | 'neon_glacier'
  | 'midnight_gold'
  | 'glacierglide_pro'
  | 'powderforge_ember';

export type GhostGlowId =
  | 'cyan'
  | 'neon_pink'
  | 'solar_gold'
  | 'emerald'
  | 'violet_pulse';

export interface GhostGlowConfig {
  id: GhostGlowId;
  name: string;
  tagline: string;
  icon: string;
  swatchPrimary: string;
  swatchAccent: string;
  bodyHex: number;
  emissiveHex: number;
  trimHex: number;
  ringHex: number;
  beaconHex: number;
  trailPrimaryHex: number;
  trailSecondaryHex: number;
}

export interface HelmetConfig {
  id: HelmetId;
  name: string;
  tagline: string;
  icon: string;
  swatchPrimary: string;
  swatchAccent: string;
  requiredBossClears: number;
  requiredBossScore: number;
  sponsorBrand?: string;
  unlockRequirementText: string;
}

export interface ApparelConfig {
  id: ApparelId;
  name: string;
  tagline: string;
  icon: string;
  swatchPrimary: string;
  swatchAccent: string;
  sponsorBrand?: string;
  unlockRequirementText: string;
  parkaHex: number;
  parkaAccentHex: number;
  scarfHex: number;
  emissiveHex: number;
  emissiveIntensity: number;
  useDefaultMaterials: boolean;
}

export interface SledPaintConfig {
  id: SledPaintId;
  name: string;
  tagline: string;
  icon: string;
  swatchPrimary: string;
  swatchAccent: string;
  requiredBossClears: number;
  requiredBossScore: number;
  sponsorBrand?: string;
  unlockRequirementText: string;
  deckHex: number;
  stripeHex: number;
  trimHex: number;
  runnerHex: number;
  roughness: number;
  metalness: number;
  emissiveHex: number;
  emissiveIntensity: number;
  useVertexColors: boolean;
}

export interface UnlockedGearNotice {
  kind: 'helmet' | 'apparel' | 'paint';
  id: string;
  name: string;
  icon: string;
}

export const HELMETS: HelmetConfig[] = [
  {
    id: 'classic_beanie',
    name: 'Alpine Ski Helmet',
    tagline: 'Matte glacier shell with ear pads & reflective goggles',
    icon: '⛷️',
    swatchPrimary: '#0f8fa3',
    swatchAccent: '#f8fafc',
    requiredBossClears: 0,
    requiredBossScore: 0,
    unlockRequirementText: 'Unlocked by default',
  },
  {
    id: 'aero_racer',
    name: 'Aero Racing Helmet',
    tagline: 'Streamlined red shell & dark visor',
    icon: '🏎️',
    swatchPrimary: '#e11d48',
    swatchAccent: '#f8fafc',
    requiredBossClears: 1,
    requiredBossScore: 0,
    unlockRequirementText: 'Complete Boss Chase mode',
  },
  {
    id: 'viking_horned',
    name: 'Viking Horned Helmet',
    tagline: 'Forged iron dome with ivory horns',
    icon: '🪖',
    swatchPrimary: '#64748b',
    swatchAccent: '#fef3c7',
    requiredBossClears: 1,
    requiredBossScore: 8000,
    unlockRequirementText: 'Boss Chase score 8,000+',
  },
  {
    id: 'golden_crown',
    name: 'Golden Crown Helmet',
    tagline: 'Royal 24k crest studded with gems',
    icon: '👑',
    swatchPrimary: '#f59e0b',
    swatchAccent: '#fef08a',
    requiredBossClears: 1,
    requiredBossScore: 12500,
    unlockRequirementText: 'Boss Chase score 12,500+',
  },
  {
    id: 'frostpeak_visor',
    name: 'FrostPeak Carbon Visor',
    tagline: 'Carbon freeride shell with iridescent cyan shield',
    icon: '🥽',
    swatchPrimary: '#0f172a',
    swatchAccent: '#22d3ee',
    requiredBossClears: 0,
    requiredBossScore: 0,
    sponsorBrand: 'FrostPeak Co.',
    unlockRequirementText: 'Sponsor: FrostPeak Co. Challenge',
  },
  {
    id: 'nordicpulse_halo',
    name: 'NordicPulse Prism Lid',
    tagline: 'Pearl freestyle helmet with neon synth halo & visor',
    icon: '🎧',
    swatchPrimary: '#f8fafc',
    swatchAccent: '#e879f9',
    requiredBossClears: 0,
    requiredBossScore: 0,
    sponsorBrand: 'NordicPulse',
    unlockRequirementText: 'Sponsor: NordicPulse Challenge',
  },
];

export const APPARELS: ApparelConfig[] = [
  {
    id: 'classic_parka',
    name: 'Alpine Red Parka',
    tagline: 'Classic crimson winter coat & golden knit scarf',
    icon: '🧥',
    swatchPrimary: '#d11a24',
    swatchAccent: '#f5b31f',
    unlockRequirementText: 'Unlocked by default',
    parkaHex: 0xd11a24,
    parkaAccentHex: 0x1f293d,
    scarfHex: 0xf5b31f,
    emissiveHex: 0x000000,
    emissiveIntensity: 0,
    useDefaultMaterials: true,
  },
  {
    id: 'frostpeak_jacket',
    name: 'FrostPeak Pro Shell',
    tagline: 'Glacier-white technical jacket with electric cyan scarf',
    icon: '🏔️',
    swatchPrimary: '#e0f2fe',
    swatchAccent: '#06b6d4',
    sponsorBrand: 'FrostPeak Co.',
    unlockRequirementText: 'Sponsor: FrostPeak Co. Challenge',
    parkaHex: 0xe0f2fe,
    parkaAccentHex: 0x0e7490,
    scarfHex: 0x22d3ee,
    emissiveHex: 0x0891b2,
    emissiveIntensity: 0.22,
    useDefaultMaterials: false,
  },
  {
    id: 'apex_summit',
    name: 'Apex Summit Gold Parka',
    tagline: 'Obsidian alpine expedition shell with solar gold scarf',
    icon: '⚡',
    swatchPrimary: '#1e293b',
    swatchAccent: '#fbbf24',
    sponsorBrand: 'Apex Alpine',
    unlockRequirementText: 'Sponsor: Apex Alpine Challenge',
    parkaHex: 0x1e293b,
    parkaAccentHex: 0xf59e0b,
    scarfHex: 0xfde047,
    emissiveHex: 0xd97706,
    emissiveIntensity: 0.24,
    useDefaultMaterials: false,
  },
  {
    id: 'driftline_aurora',
    name: 'DriftLine Aurora Suit',
    tagline: 'Ultraviolet freestyle parka with neon mint & magenta scarf',
    icon: '✨',
    swatchPrimary: '#5b21b6',
    swatchAccent: '#34d399',
    sponsorBrand: 'DriftLine',
    unlockRequirementText: 'Sponsor: DriftLine Challenge',
    parkaHex: 0x6d28d9,
    parkaAccentHex: 0x10b981,
    scarfHex: 0xf472b6,
    emissiveHex: 0x7c3aed,
    emissiveIntensity: 0.28,
    useDefaultMaterials: false,
  },
];

export const SLED_PAINTS: SledPaintConfig[] = [
  {
    id: 'classic_wood',
    name: 'Classic Wood',
    tagline: 'Handcrafted alpine oak & steel',
    icon: '🪵',
    swatchPrimary: '#8c4720',
    swatchAccent: '#cbd5e1',
    requiredBossClears: 0,
    requiredBossScore: 0,
    unlockRequirementText: 'Unlocked by default',
    deckHex: 0xffffff,
    stripeHex: 0xffffff,
    trimHex: 0xffffff,
    runnerHex: 0xffffff,
    roughness: 0.42,
    metalness: 0.0,
    emissiveHex: 0x000000,
    emissiveIntensity: 0,
    useVertexColors: true,
  },
  {
    id: 'crimson_racer',
    name: 'Crimson Racer',
    tagline: 'Glossy scarlet deck & racing stripe',
    icon: '🔥',
    swatchPrimary: '#dc2626',
    swatchAccent: '#fef08a',
    requiredBossClears: 1,
    requiredBossScore: 0,
    unlockRequirementText: 'Complete Boss Chase mode',
    deckHex: 0xdc2626,
    stripeHex: 0xfef08a,
    trimHex: 0x1e293b,
    runnerHex: 0xe2e8f0,
    roughness: 0.24,
    metalness: 0.28,
    emissiveHex: 0x450a0a,
    emissiveIntensity: 0.16,
    useVertexColors: false,
  },
  {
    id: 'neon_glacier',
    name: 'Neon Glacier',
    tagline: 'Luminous frost-cyan glacier finish',
    icon: '❄️',
    swatchPrimary: '#06b6d4',
    swatchAccent: '#67e8f9',
    requiredBossClears: 1,
    requiredBossScore: 6000,
    unlockRequirementText: 'Boss Chase score 6,000+',
    deckHex: 0x0891b2,
    stripeHex: 0x67e8f9,
    trimHex: 0x0f172a,
    runnerHex: 0x38bdf8,
    roughness: 0.18,
    metalness: 0.42,
    emissiveHex: 0x06b6d4,
    emissiveIntensity: 0.42,
    useVertexColors: false,
  },
  {
    id: 'midnight_gold',
    name: 'Midnight Gold',
    tagline: 'Obsidian carbon with gilded runners',
    icon: '✨',
    swatchPrimary: '#111827',
    swatchAccent: '#fbbf24',
    requiredBossClears: 1,
    requiredBossScore: 10500,
    unlockRequirementText: 'Boss Chase score 10,500+',
    deckHex: 0x111827,
    stripeHex: 0xfbbf24,
    trimHex: 0xd97706,
    runnerHex: 0xfacc15,
    roughness: 0.2,
    metalness: 0.72,
    emissiveHex: 0x78350f,
    emissiveIntensity: 0.26,
    useVertexColors: false,
  },
  {
    id: 'glacierglide_pro',
    name: 'GlacierGlide Pro Deck',
    tagline: 'Chrome-mint carbon snowboard finish with emerald rails',
    icon: '🏂',
    swatchPrimary: '#065f46',
    swatchAccent: '#34d399',
    requiredBossClears: 0,
    requiredBossScore: 0,
    sponsorBrand: 'GlacierGlide',
    unlockRequirementText: 'Sponsor: GlacierGlide Challenge',
    deckHex: 0x064e3b,
    stripeHex: 0x34d399,
    trimHex: 0xe2e8f0,
    runnerHex: 0x6ee7b7,
    roughness: 0.16,
    metalness: 0.65,
    emissiveHex: 0x10b981,
    emissiveIntensity: 0.34,
    useVertexColors: false,
  },
  {
    id: 'powderforge_ember',
    name: 'PowderForge Ember',
    tagline: 'Forged volcanic charcoal deck with molten orange rails',
    icon: '🔥',
    swatchPrimary: '#292524',
    swatchAccent: '#fb923c',
    requiredBossClears: 0,
    requiredBossScore: 0,
    sponsorBrand: 'PowderForge',
    unlockRequirementText: 'Sponsor: PowderForge Challenge',
    deckHex: 0x1c1917,
    stripeHex: 0xf97316,
    trimHex: 0x44403c,
    runnerHex: 0xfb923c,
    roughness: 0.22,
    metalness: 0.6,
    emissiveHex: 0xea580c,
    emissiveIntensity: 0.38,
    useVertexColors: false,
  },
];

export const GHOST_GLOWS: GhostGlowConfig[] = [
  {
    id: 'cyan',
    name: 'Electric Cyan',
    tagline: 'Crisp glacier-blue hologram with icy sparkle wake',
    icon: '💎',
    swatchPrimary: '#06b6d4',
    swatchAccent: '#67e8f9',
    bodyHex: 0x38e8ff,
    emissiveHex: 0x06b6d4,
    trimHex: 0xa5f3fc,
    ringHex: 0x22d3ee,
    beaconHex: 0x67e8f9,
    trailPrimaryHex: 0x22d3ee,
    trailSecondaryHex: 0xa5f3fc,
  },
  {
    id: 'neon_pink',
    name: 'Neon Pink',
    tagline: 'High-contrast cyber-magenta glow that pops on white snow',
    icon: '🌸',
    swatchPrimary: '#ec4899',
    swatchAccent: '#f9a8d4',
    bodyHex: 0xff3da5,
    emissiveHex: 0xdb2777,
    trimHex: 0xfbcfe8,
    ringHex: 0xf43f8e,
    beaconHex: 0xf472b6,
    trailPrimaryHex: 0xf43f8e,
    trailSecondaryHex: 0xfde047,
  },
  {
    id: 'solar_gold',
    name: 'Solar Gold',
    tagline: 'Radiant golden-amber racer with blazing comet sparks',
    icon: '☀️',
    swatchPrimary: '#f59e0b',
    swatchAccent: '#fef08a',
    bodyHex: 0xfbbf24,
    emissiveHex: 0xd97706,
    trimHex: 0xfef08a,
    ringHex: 0xfacc15,
    beaconHex: 0xfde047,
    trailPrimaryHex: 0xfbbf24,
    trailSecondaryHex: 0xfb923c,
  },
  {
    id: 'emerald',
    name: 'Emerald Surge',
    tagline: 'Vivid aurora-green phantom with crystalline mint trail',
    icon: '🍀',
    swatchPrimary: '#059669',
    swatchAccent: '#6ee7b7',
    bodyHex: 0x10b981,
    emissiveHex: 0x047857,
    trimHex: 0xa7f3d0,
    ringHex: 0x34d399,
    beaconHex: 0x6ee7b7,
    trailPrimaryHex: 0x10b981,
    trailSecondaryHex: 0x67e8f9,
  },
  {
    id: 'violet_pulse',
    name: 'Ultraviolet',
    tagline: 'Deep neon-violet phantom with electric plasma sparks',
    icon: '🔮',
    swatchPrimary: '#7c3aed',
    swatchAccent: '#e879f9',
    bodyHex: 0xa855f7,
    emissiveHex: 0x6d28d9,
    trimHex: 0xe9d5ff,
    ringHex: 0xc084fc,
    beaconHex: 0xe879f9,
    trailPrimaryHex: 0xa855f7,
    trailSecondaryHex: 0xf472b6,
  },
];

export function isValidHelmetId(val: unknown): val is HelmetId {
  return typeof val === 'string' && HELMETS.some((h) => h.id === val);
}

export function isValidApparelId(val: unknown): val is ApparelId {
  return typeof val === 'string' && APPARELS.some((a) => a.id === val);
}

export function isValidSledPaintId(val: unknown): val is SledPaintId {
  return typeof val === 'string' && SLED_PAINTS.some((p) => p.id === val);
}

export function isValidGhostGlowId(val: unknown): val is GhostGlowId {
  return typeof val === 'string' && GHOST_GLOWS.some((g) => g.id === val);
}

export function getHelmetConfig(id: HelmetId): HelmetConfig {
  return HELMETS.find((h) => h.id === id) ?? HELMETS[0];
}

export function getApparelConfig(id: ApparelId): ApparelConfig {
  return APPARELS.find((a) => a.id === id) ?? APPARELS[0];
}

export function getSledPaintConfig(id: SledPaintId): SledPaintConfig {
  return SLED_PAINTS.find((p) => p.id === id) ?? SLED_PAINTS[0];
}

export function getGhostGlowConfig(id: GhostGlowId): GhostGlowConfig {
  return GHOST_GLOWS.find((g) => g.id === id) ?? GHOST_GLOWS[0];
}

export function isHelmetUnlocked(
  id: HelmetId,
  bossChaseClears: number,
  bestBossScore: number,
  unlockedSponsorGear: readonly string[] = [],
  adUnlockedGear: readonly string[] = [],
): boolean {
  if (adUnlockedGear.includes(id)) {
    return true;
  }
  const cfg = getHelmetConfig(id);
  if (cfg.sponsorBrand) {
    return unlockedSponsorGear.includes(id);
  }
  return bossChaseClears >= cfg.requiredBossClears && bestBossScore >= cfg.requiredBossScore;
}

export function isApparelUnlocked(
  id: ApparelId,
  unlockedSponsorGear: readonly string[] = [],
  adUnlockedGear: readonly string[] = [],
): boolean {
  if (adUnlockedGear.includes(id)) {
    return true;
  }
  const cfg = getApparelConfig(id);
  if (cfg.sponsorBrand) {
    return unlockedSponsorGear.includes(id);
  }
  return true;
}

export function isSledPaintUnlocked(
  id: SledPaintId,
  bossChaseClears: number,
  bestBossScore: number,
  unlockedSponsorGear: readonly string[] = [],
  adUnlockedGear: readonly string[] = [],
): boolean {
  if (adUnlockedGear.includes(id)) {
    return true;
  }
  const cfg = getSledPaintConfig(id);
  if (cfg.sponsorBrand) {
    return unlockedSponsorGear.includes(id);
  }
  return bossChaseClears >= cfg.requiredBossClears && bestBossScore >= cfg.requiredBossScore;
}

export function getNewlyUnlockedGear(
  prevClears: number,
  prevBestBossScore: number,
  nextClears: number,
  nextBestBossScore: number,
  unlockedSponsorGear: readonly string[] = [],
  adUnlockedGear: readonly string[] = [],
): UnlockedGearNotice[] {
  const unlocked: UnlockedGearNotice[] = [];
  for (const h of HELMETS) {
    if (h.sponsorBrand) continue;
    const was = isHelmetUnlocked(h.id, prevClears, prevBestBossScore, unlockedSponsorGear, adUnlockedGear);
    const now = isHelmetUnlocked(h.id, nextClears, nextBestBossScore, unlockedSponsorGear, adUnlockedGear);
    if (!was && now) {
      unlocked.push({ kind: 'helmet', id: h.id, name: h.name, icon: h.icon });
    }
  }
  for (const p of SLED_PAINTS) {
    if (p.sponsorBrand) continue;
    const was = isSledPaintUnlocked(p.id, prevClears, prevBestBossScore, unlockedSponsorGear, adUnlockedGear);
    const now = isSledPaintUnlocked(p.id, nextClears, nextBestBossScore, unlockedSponsorGear, adUnlockedGear);
    if (!was && now) {
      unlocked.push({ kind: 'paint', id: p.id, name: p.name, icon: p.icon });
    }
  }
  return unlocked;
}
