import { DEFAULT_RECORDS, PersistedRecords } from './types';
import { TOTAL_LEVELS } from './levels';
import {
  isApparelUnlocked,
  isHelmetUnlocked,
  isSledPaintUnlocked,
  isValidApparelId,
  isValidGhostGlowId,
  isValidHelmetId,
  isValidSledPaintId,
} from './customization';
import { getLocalDateKey } from './challenges';
import { exportPackedGhost, importPackedGhost, registerGhostCloudSync } from './ghost';
import { getUtf8ByteLength, ytPlayables } from './ytPlayables';

const STORAGE_KEY = 'frosty_sled_records';
const MAX_CLOUD_SAVE_BYTES = 2.5 * 1024 * 1024; // Safety margin below 3 MiB ytgame.game.saveData limit
const memoryFallback = new Map<string, unknown>();

interface UnifiedCloudPayload {
  v: 1;
  records: PersistedRecords;
  ghost?: ReturnType<typeof exportPackedGhost>;
}

let cloudHydrationDone = false;
let cloudSaveInFlight = false;
let cloudSavePendingPayload: string | null = null;
let latestCachedRecords: PersistedRecords | null = null;

function readLocalFallback(key: string): unknown {
  if (memoryFallback.has(key)) {
    return memoryFallback.get(key);
  }
  if (!ytPlayables.isInPlayablesEnv()) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        memoryFallback.set(key, parsed);
        return parsed;
      }
    } catch {
      // Sandboxed iframes block localStorage; fall back to in-memory map.
    }
  }
  return null;
}

function writeLocalFallback(key: string, value: unknown): void {
  memoryFallback.set(key, value);
  if (!ytPlayables.isInPlayablesEnv()) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore SecurityError in sandboxed iframes.
    }
  }
}

function hydrateRecords(raw: unknown): PersistedRecords {
  const todayKey = getLocalDateKey();
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_RECORDS,
      completedLevels: [],
      unlockedSponsorGear: [],
      adUnlockedGear: [],
      dailyChallengeDate: todayKey,
      dailyChallengeProgress: {},
      dailyChallengesCompleted: [],
    };
  }
  const obj = raw as Record<string, unknown>;
  const completedRaw = Array.isArray(obj.completedLevels) ? obj.completedLevels : [];
  const completedSet = new Set<number>();
  for (const item of completedRaw) {
    if (typeof item === 'number' && Number.isFinite(item)) {
      const lv = Math.floor(item);
      if (lv >= 1 && lv <= TOTAL_LEVELS) {
        completedSet.add(lv);
      }
    }
  }
  const highestRaw =
    typeof obj.highestUnlockedLevel === 'number' && Number.isFinite(obj.highestUnlockedLevel)
      ? Math.floor(obj.highestUnlockedLevel)
      : 1;
  const highestUnlockedLevel = Math.max(1, Math.min(TOTAL_LEVELS, highestRaw));

  const bossChaseClears =
    typeof obj.bossChaseClears === 'number' &&
    Number.isFinite(obj.bossChaseClears) &&
    obj.bossChaseClears >= 0
      ? Math.floor(obj.bossChaseClears)
      : DEFAULT_RECORDS.bossChaseClears;

  const bestBossScore =
    typeof obj.bestBossScore === 'number' &&
    Number.isFinite(obj.bestBossScore) &&
    obj.bestBossScore >= 0
      ? Math.floor(obj.bestBossScore)
      : DEFAULT_RECORDS.bestBossScore;

  const unlockedSponsorGearRaw = Array.isArray(obj.unlockedSponsorGear)
    ? obj.unlockedSponsorGear
    : [];
  const unlockedSponsorGearSet = new Set<string>();
  for (const item of unlockedSponsorGearRaw) {
    if (typeof item === 'string' && item.length > 0 && item.length <= 48) {
      unlockedSponsorGearSet.add(item);
    }
  }
  const unlockedSponsorGear = Array.from(unlockedSponsorGearSet);

  const adUnlockedGearRaw = Array.isArray(obj.adUnlockedGear) ? obj.adUnlockedGear : [];
  const adUnlockedGearSet = new Set<string>();
  for (const item of adUnlockedGearRaw) {
    if (typeof item === 'string' && item.length > 0 && item.length <= 48) {
      adUnlockedGearSet.add(item);
    }
  }
  const adUnlockedGear = Array.from(adUnlockedGearSet);

  const candidateHelmet = isValidHelmetId(obj.equippedHelmet)
    ? obj.equippedHelmet
    : DEFAULT_RECORDS.equippedHelmet;
  const equippedHelmet = isHelmetUnlocked(
    candidateHelmet,
    bossChaseClears,
    bestBossScore,
    unlockedSponsorGear,
    adUnlockedGear,
  )
    ? candidateHelmet
    : DEFAULT_RECORDS.equippedHelmet;

  const candidateApparel = isValidApparelId(obj.equippedApparel)
    ? obj.equippedApparel
    : DEFAULT_RECORDS.equippedApparel;
  const equippedApparel = isApparelUnlocked(candidateApparel, unlockedSponsorGear, adUnlockedGear)
    ? candidateApparel
    : DEFAULT_RECORDS.equippedApparel;

  const candidatePaint = isValidSledPaintId(obj.equippedSledPaint)
    ? obj.equippedSledPaint
    : DEFAULT_RECORDS.equippedSledPaint;
  const equippedSledPaint = isSledPaintUnlocked(
    candidatePaint,
    bossChaseClears,
    bestBossScore,
    unlockedSponsorGear,
    adUnlockedGear,
  )
    ? candidatePaint
    : DEFAULT_RECORDS.equippedSledPaint;

  // Daily sponsor challenges: reset progress automatically when local date rolls over
  const savedDate = typeof obj.dailyChallengeDate === 'string' ? obj.dailyChallengeDate : '';
  const isSameDay = savedDate === todayKey;
  const dailyChallengeProgress: Record<string, number> = {};
  if (isSameDay && obj.dailyChallengeProgress && typeof obj.dailyChallengeProgress === 'object') {
    for (const [k, v] of Object.entries(obj.dailyChallengeProgress as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        dailyChallengeProgress[k] = v;
      }
    }
  }
  const dailyChallengesCompleted: string[] = [];
  if (isSameDay && Array.isArray(obj.dailyChallengesCompleted)) {
    for (const id of obj.dailyChallengesCompleted) {
      if (typeof id === 'string' && id.length > 0 && !dailyChallengesCompleted.includes(id)) {
        dailyChallengesCompleted.push(id);
      }
    }
  }

  const avalancheEscapeClears =
    typeof obj.avalancheEscapeClears === 'number' &&
    Number.isFinite(obj.avalancheEscapeClears) &&
    obj.avalancheEscapeClears >= 0
      ? Math.floor(obj.avalancheEscapeClears)
      : DEFAULT_RECORDS.avalancheEscapeClears;

  const bestAvalancheEscapeScore =
    typeof obj.bestAvalancheEscapeScore === 'number' &&
    Number.isFinite(obj.bestAvalancheEscapeScore) &&
    obj.bestAvalancheEscapeScore >= 0
      ? Math.floor(obj.bestAvalancheEscapeScore)
      : DEFAULT_RECORDS.bestAvalancheEscapeScore;

  const equippedGhostGlow = isValidGhostGlowId(obj.equippedGhostGlow)
    ? obj.equippedGhostGlow
    : DEFAULT_RECORDS.equippedGhostGlow;

  return {
    schemaVersion: 8,
    bestScore:
      typeof obj.bestScore === 'number' && Number.isFinite(obj.bestScore) && obj.bestScore >= 0
        ? Math.floor(obj.bestScore)
        : DEFAULT_RECORDS.bestScore,
    bestDistance:
      typeof obj.bestDistance === 'number' &&
      Number.isFinite(obj.bestDistance) &&
      obj.bestDistance >= 0
        ? Math.floor(obj.bestDistance)
        : DEFAULT_RECORDS.bestDistance,
    bestEndlessScore:
      typeof obj.bestEndlessScore === 'number' &&
      Number.isFinite(obj.bestEndlessScore) &&
      obj.bestEndlessScore >= 0
        ? Math.floor(obj.bestEndlessScore)
        : DEFAULT_RECORDS.bestEndlessScore,
    bestTrickAttackScore:
      typeof obj.bestTrickAttackScore === 'number' &&
      Number.isFinite(obj.bestTrickAttackScore) &&
      obj.bestTrickAttackScore >= 0
        ? Math.floor(obj.bestTrickAttackScore)
        : DEFAULT_RECORDS.bestTrickAttackScore,
    bestGhostTime:
      typeof obj.bestGhostTime === 'number' &&
      Number.isFinite(obj.bestGhostTime) &&
      obj.bestGhostTime > 0.5 &&
      obj.bestGhostTime < 600
        ? Math.round(obj.bestGhostTime * 1000) / 1000
        : DEFAULT_RECORDS.bestGhostTime,
    bestGifts:
      typeof obj.bestGifts === 'number' && Number.isFinite(obj.bestGifts) && obj.bestGifts >= 0
        ? Math.floor(obj.bestGifts)
        : DEFAULT_RECORDS.bestGifts,
    totalCloseCalls:
      typeof obj.totalCloseCalls === 'number' &&
      Number.isFinite(obj.totalCloseCalls) &&
      obj.totalCloseCalls >= 0
        ? Math.floor(obj.totalCloseCalls)
        : DEFAULT_RECORDS.totalCloseCalls,
    highestUnlockedLevel,
    completedLevels: Array.from(completedSet).sort((a, b) => a - b),
    bossChaseClears,
    bestBossScore,
    avalancheEscapeClears,
    bestAvalancheEscapeScore,
    equippedHelmet,
    equippedApparel,
    equippedSledPaint,
    equippedGhostGlow,
    unlockedSponsorGear,
    adUnlockedGear,
    dailyChallengeDate: todayKey,
    dailyChallengeProgress,
    dailyChallengesCompleted,
    muted: typeof obj.muted === 'boolean' ? obj.muted : DEFAULT_RECORDS.muted,
    musicEnabled:
      typeof obj.musicEnabled === 'boolean' ? obj.musicEnabled : DEFAULT_RECORDS.musicEnabled,
    graphicsQuality:
      obj.graphicsQuality === 'high' || obj.graphicsQuality === 'ultra'
        ? obj.graphicsQuality
        : DEFAULT_RECORDS.graphicsQuality,
  };
}

function applyCloudPayload(raw: unknown): PersistedRecords {
  if (!raw || typeof raw !== 'object') {
    return hydrateRecords(null);
  }
  const obj = raw as Record<string, unknown>;
  if ('records' in obj && obj.records && typeof obj.records === 'object') {
    if ('ghost' in obj && obj.ghost) {
      importPackedGhost(obj.ghost);
    }
    return hydrateRecords(obj.records);
  }
  return hydrateRecords(raw);
}

function buildCloudSaveString(clean: PersistedRecords): string {
  const ghost = exportPackedGhost();
  const payload: UnifiedCloudPayload = {
    v: 1,
    records: clean,
    ...(ghost ? { ghost } : {}),
  };
  let serialized = JSON.stringify(payload);
  if (getUtf8ByteLength(serialized) > MAX_CLOUD_SAVE_BYTES) {
    serialized = JSON.stringify({ v: 1, records: clean });
  }
  return serialized;
}

async function flushCloudSaveString(serialized: string): Promise<void> {
  if (cloudSaveInFlight) {
    cloudSavePendingPayload = serialized;
    return;
  }
  cloudSaveInFlight = true;
  try {
    let next: string | null = serialized;
    while (next !== null) {
      cloudSavePendingPayload = null;
      await ytPlayables.saveData(next);
      next = cloudSavePendingPayload;
    }
  } catch {
    ytPlayables.logWarning();
  } finally {
    cloudSaveInFlight = false;
  }
}

registerGhostCloudSync(() => {
  if (ytPlayables.isSdkPresent() && cloudHydrationDone && latestCachedRecords) {
    void flushCloudSaveString(buildCloudSaveString(latestCachedRecords));
  }
});

export async function flushCloudSaveNow(records?: PersistedRecords): Promise<void> {
  if (!ytPlayables.isSdkPresent() || !cloudHydrationDone) return;
  const target = records ? hydrateRecords(records) : latestCachedRecords;
  if (!target) return;
  latestCachedRecords = target;
  await flushCloudSaveString(buildCloudSaveString(target));
}

export async function loadRecords(): Promise<PersistedRecords> {
  if (ytPlayables.isInPlayablesEnv()) {
    const sdkRaw = await ytPlayables.loadData();
    let hydrated = hydrateRecords(null);
    if (sdkRaw) {
      try {
        hydrated = applyCloudPayload(JSON.parse(sdkRaw) as unknown);
      } catch {
        ytPlayables.logWarning();
      }
    }
    latestCachedRecords = hydrated;
    memoryFallback.set(STORAGE_KEY, hydrated);
    cloudHydrationDone = true;
    return hydrated;
  }

  // Hybrid / Playables Test Suite / Local fallback
  const sdkRaw = await ytPlayables.loadData();
  if (sdkRaw) {
    try {
      const hydrated = applyCloudPayload(JSON.parse(sdkRaw) as unknown);
      latestCachedRecords = hydrated;
      writeLocalFallback(STORAGE_KEY, hydrated);
      cloudHydrationDone = true;
      return hydrated;
    } catch {
      ytPlayables.logWarning();
    }
  }

  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 600));
      const raw = await Promise.race([storage.get(STORAGE_KEY, null), timeout]);
      const hydrated = hydrateRecords(raw);
      latestCachedRecords = hydrated;
      cloudHydrationDone = true;
      return hydrated;
    } catch {
      const hydrated = hydrateRecords(null);
      latestCachedRecords = hydrated;
      cloudHydrationDone = true;
      return hydrated;
    }
  }

  const hydrated = hydrateRecords(readLocalFallback(STORAGE_KEY));
  latestCachedRecords = hydrated;
  cloudHydrationDone = true;
  return hydrated;
}

export async function saveRecords(records: PersistedRecords): Promise<void> {
  const clean = hydrateRecords(records);
  latestCachedRecords = clean;
  writeLocalFallback(STORAGE_KEY, clean);

  if (!ytPlayables.isInPlayablesEnv()) {
    const storage = window.pillowfort?.storage;
    if (storage) {
      try {
        await storage.set(STORAGE_KEY, clean);
      } catch {
        // Ignore transient storage errors.
      }
    }
  }

  if (ytPlayables.isSdkPresent() && cloudHydrationDone) {
    void flushCloudSaveString(buildCloudSaveString(clean));
  }
}

export function registerAutoSave(getRecords: () => PersistedRecords): () => void {
  if (ytPlayables.isInPlayablesEnv()) {
    return () => {};
  }
  const storage = window.pillowfort?.storage;
  if (storage?.onAutoSave) {
    return storage.onAutoSave(
      () => ({
        [STORAGE_KEY]: hydrateRecords(getRecords()),
      }),
      { intervalMs: 10000 },
    );
  }
  return () => {};
}

export function pulseHaptic(ms: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // Ignore unsupported platforms.
  }
}

export function isCoarsePointer(): boolean {
  try {
    return window.matchMedia?.('(pointer: coarse)').matches ?? false;
  } catch {
    return false;
  }
}
