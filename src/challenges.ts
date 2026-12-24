import { ytPlayables } from './ytPlayables';

export type SponsorChallengeKind =
  | 'airtime_total'
  | 'airtime_single'
  | 'flips_total'
  | 'spin_degrees'
  | 'combo_peak'
  | 'stunts_total'
  | 'grabs_total'
  | 'trick_score';

export interface SponsorBrand {
  id: string;
  name: string;
  accentHex: string;
  badgeBg: string;
  icon: string;
}

export interface SponsorChallengeDef {
  id: string;
  sponsor: SponsorBrand;
  title: string;
  description: string;
  kind: SponsorChallengeKind;
  target: number;
  unit: string;
  rewardGearId: string;
  rewardGearKind: 'helmet' | 'apparel' | 'paint';
  rewardGearName: string;
  rewardGearIcon: string;
}

export interface SponsorChallengeProgressView {
  def: SponsorChallengeDef;
  current: number;
  target: number;
  pct: number;
  completed: boolean;
  progressText: string;
}

export interface SponsorCompletionEvent {
  challenge: SponsorChallengeDef;
  newlyUnlockedGear: boolean;
}

export const SPONSOR_BRANDS: Record<string, SponsorBrand> = {
  frostpeak: {
    id: 'frostpeak',
    name: 'FrostPeak Co.',
    accentHex: '#38bdf8',
    badgeBg: 'rgba(14, 116, 144, 0.55)',
    icon: '🏔️',
  },
  glacierglide: {
    id: 'glacierglide',
    name: 'GlacierGlide',
    accentHex: '#34d399',
    badgeBg: 'rgba(6, 95, 70, 0.55)',
    icon: '🏂',
  },
  apexalpine: {
    id: 'apexalpine',
    name: 'Apex Alpine',
    accentHex: '#fbbf24',
    badgeBg: 'rgba(146, 64, 14, 0.55)',
    icon: '⚡',
  },
  nordicpulse: {
    id: 'nordicpulse',
    name: 'NordicPulse',
    accentHex: '#e879f9',
    badgeBg: 'rgba(112, 26, 117, 0.55)',
    icon: '🎧',
  },
  powderforge: {
    id: 'powderforge',
    name: 'PowderForge',
    accentHex: '#fb923c',
    badgeBg: 'rgba(154, 52, 18, 0.55)',
    icon: '🔥',
  },
  driftline: {
    id: 'driftline',
    name: 'DriftLine',
    accentHex: '#a78bfa',
    badgeBg: 'rgba(76, 29, 149, 0.55)',
    icon: '✨',
  },
};

export const SPONSOR_CHALLENGE_POOL: SponsorChallengeDef[] = [
  {
    id: 'fp_airtime_10',
    sponsor: SPONSOR_BRANDS.frostpeak,
    title: 'Skyline Hangtime',
    description: 'Catch 10s of total air-time across runs',
    kind: 'airtime_total',
    target: 10,
    unit: 's',
    rewardGearId: 'frostpeak_jacket',
    rewardGearKind: 'apparel',
    rewardGearName: 'FrostPeak Pro Shell',
    rewardGearIcon: '🧥',
  },
  {
    id: 'fp_single_air',
    sponsor: SPONSOR_BRANDS.frostpeak,
    title: 'Summit Launch',
    description: 'Hold 1.5s of air-time in a single jump',
    kind: 'airtime_single',
    target: 1.5,
    unit: 's',
    rewardGearId: 'frostpeak_visor',
    rewardGearKind: 'helmet',
    rewardGearName: 'FrostPeak Carbon Visor',
    rewardGearIcon: '🥽',
  },
  {
    id: 'gg_spins_1080',
    sponsor: SPONSOR_BRANDS.glacierglide,
    title: 'Glacier Rotation',
    description: 'Land 1080° of total mid-air spins',
    kind: 'spin_degrees',
    target: 1080,
    unit: '°',
    rewardGearId: 'glacierglide_pro',
    rewardGearKind: 'paint',
    rewardGearName: 'GlacierGlide Pro Deck',
    rewardGearIcon: '🏂',
  },
  {
    id: 'aa_flips_4',
    sponsor: SPONSOR_BRANDS.apexalpine,
    title: 'Apex Aerials',
    description: 'Land 4 clean Backflips or Frontflips',
    kind: 'flips_total',
    target: 4,
    unit: ' flips',
    rewardGearId: 'apex_summit',
    rewardGearKind: 'apparel',
    rewardGearName: 'Apex Summit Gold Parka',
    rewardGearIcon: '🧥',
  },
  {
    id: 'np_combo_6x',
    sponsor: SPONSOR_BRANDS.nordicpulse,
    title: 'Drop The Bass',
    description: 'Reach a 6x Trick Combo streak',
    kind: 'combo_peak',
    target: 6,
    unit: 'x',
    rewardGearId: 'nordicpulse_halo',
    rewardGearKind: 'helmet',
    rewardGearName: 'NordicPulse Prism Lid',
    rewardGearIcon: '🎧',
  },
  {
    id: 'pf_stunts_5',
    sponsor: SPONSOR_BRANDS.powderforge,
    title: 'Forge The Line',
    description: 'Stomp 5 aerial stunts on the slopes',
    kind: 'stunts_total',
    target: 5,
    unit: ' stunts',
    rewardGearId: 'powderforge_ember',
    rewardGearKind: 'paint',
    rewardGearName: 'PowderForge Ember',
    rewardGearIcon: '🔥',
  },
  {
    id: 'dl_grabs_3',
    sponsor: SPONSOR_BRANDS.driftline,
    title: 'Style Grab Session',
    description: 'Land 3 Indy or Super Grabs in mid-air',
    kind: 'grabs_total',
    target: 3,
    unit: ' grabs',
    rewardGearId: 'driftline_aurora',
    rewardGearKind: 'apparel',
    rewardGearName: 'DriftLine Aurora Suit',
    rewardGearIcon: '🧥',
  },
  {
    id: 'aa_score_5000',
    sponsor: SPONSOR_BRANDS.apexalpine,
    title: 'Sponsor Showcase',
    description: 'Score 5,000+ pts in a single run',
    kind: 'trick_score',
    target: 5000,
    unit: ' pts',
    rewardGearId: 'glacierglide_pro',
    rewardGearKind: 'paint',
    rewardGearName: 'GlacierGlide Pro Deck',
    rewardGearIcon: '🏂',
  },
];

/** Returns local calendar date key YYYY-MM-DD so challenges refresh daily at local midnight. */
export function getLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashDateSeed(dateKey: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically picks 3 distinct daily sponsor challenges for `dateKey`,
 * ensuring varied goal kinds (air-time, rotation/stunt, combo/score) and distinct reward gears.
 */
export function getDailyChallenges(dateKey = getLocalDateKey()): SponsorChallengeDef[] {
  const rng = mulberry32(hashDateSeed(`frosty_sponsors_${dateKey}`));
  const pool = [...SPONSOR_CHALLENGE_POOL];

  // Deterministic Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const chosen: SponsorChallengeDef[] = [];
  const usedKinds = new Set<SponsorChallengeKind>();
  const usedRewards = new Set<string>();
  const usedSponsors = new Set<string>();

  // Pass 1: distinct sponsor, distinct goal kind, distinct reward
  for (const item of pool) {
    if (chosen.length >= 3) break;
    if (
      !usedKinds.has(item.kind) &&
      !usedRewards.has(item.rewardGearId) &&
      !usedSponsors.has(item.sponsor.id)
    ) {
      chosen.push(item);
      usedKinds.add(item.kind);
      usedRewards.add(item.rewardGearId);
      usedSponsors.add(item.sponsor.id);
    }
  }

  // Pass 2: fallback if needed
  for (const item of pool) {
    if (chosen.length >= 3) break;
    if (!chosen.some((c) => c.id === item.id)) {
      chosen.push(item);
    }
  }

  return chosen;
}

export function formatChallengeProgress(def: SponsorChallengeDef, current: number): string {
  const clamped = Math.min(def.target, Math.max(0, current));
  if (def.kind === 'airtime_total' || def.kind === 'airtime_single') {
    return `${clamped.toFixed(1)}s / ${def.target.toFixed(1).replace(/\.0$/, '')}s`;
  }
  if (def.kind === 'spin_degrees') {
    return `${Math.round(clamped)}° / ${def.target}°`;
  }
  if (def.kind === 'combo_peak') {
    return `x${Math.floor(clamped)} / x${def.target}`;
  }
  if (def.kind === 'trick_score') {
    return `${ytPlayables.formatNumber(Math.floor(clamped))} / ${ytPlayables.formatNumber(def.target)}`;
  }
  return `${Math.floor(clamped)} / ${def.target}`;
}

export function buildDailyChallengeViews(
  dateKey: string,
  progressMap: Record<string, number>,
  completedIds: readonly string[],
): SponsorChallengeProgressView[] {
  const defs = getDailyChallenges(dateKey);
  const doneSet = new Set(completedIds);
  return defs.map((def) => {
    const raw = progressMap[def.id] ?? 0;
    const completed = doneSet.has(def.id) || raw >= def.target;
    const current = completed ? def.target : Math.max(0, raw);
    const pct = Math.max(0, Math.min(100, (current / Math.max(0.001, def.target)) * 100));
    return {
      def,
      current,
      target: def.target,
      pct,
      completed,
      progressText: formatChallengeProgress(def, current),
    };
  });
}
