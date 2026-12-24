import { ytPlayables } from './ytPlayables';

export interface GhostSample {
  /** Elapsed race time in seconds */
  t: number;
  /** Positive downhill distance (-z) in meters */
  d: number;
  /** Lateral X position on the slope */
  x: number;
  /** Vertical Y height above the slope */
  y: number;
  /** Visual pitch rotation (radians) */
  rx: number;
  /** Visual yaw rotation (radians) */
  ry: number;
  /** Visual roll/bank rotation (radians) */
  rz: number;
  /** Trick state: 0 = grounded, 1 = airborne, 2 = active stunt/flip/spin */
  tr: number;
}

export interface GhostRunData {
  version: number;
  courseId: string;
  finishTime: number;
  score: number;
  recordedAt: number;
  samples: GhostSample[];
}

type PackedSample = [number, number, number, number, number, number, number, number];

interface PackedGhostRun {
  v: number;
  c: string;
  ft: number;
  sc: number;
  at: number;
  s: PackedSample[];
}

const GHOST_STORAGE_KEY = 'frosty_sled_ghost_best';
const GHOST_SCHEMA_VERSION = 1;
const MAX_STORED_SAMPLES = 960;

let memoryGhostFallback: PackedGhostRun | null = null;
let cloudGhostChangeListener: (() => void) | null = null;

export function registerGhostCloudSync(listener: () => void): void {
  cloudGhostChangeListener = listener;
}

export function exportPackedGhost(): PackedGhostRun | null {
  if (memoryGhostFallback) return memoryGhostFallback;
  if (!ytPlayables.isInPlayablesEnv()) {
    const raw = readLocalGhost();
    if (raw && typeof raw === 'object' && 'c' in (raw as Record<string, unknown>)) {
      memoryGhostFallback = raw as PackedGhostRun;
      return memoryGhostFallback;
    }
  }
  return null;
}

export function importPackedGhost(raw: unknown): void {
  if (!raw || typeof raw !== 'object') {
    memoryGhostFallback = null;
    return;
  }
  const obj = raw as Record<string, unknown>;
  const courseId = typeof obj.c === 'string' ? obj.c : typeof obj.courseId === 'string' ? obj.courseId : '';
  if (!courseId) return;
  const hydrated = hydrateGhostRun(raw, courseId);
  if (!hydrated) return;
  const packed = packGhostRun(hydrated);
  memoryGhostFallback = packed;
  if (!ytPlayables.isInPlayablesEnv()) {
    writeLocalGhost(packed);
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function packGhostRun(run: GhostRunData): PackedGhostRun {
  let source = run.samples;
  if (source.length > MAX_STORED_SAMPLES) {
    // Uniformly downsample while keeping first and last samples exact
    const sampled: GhostSample[] = [];
    const lastIdx = source.length - 1;
    const step = lastIdx / (MAX_STORED_SAMPLES - 1);
    for (let i = 0; i < MAX_STORED_SAMPLES - 1; i++) {
      sampled.push(source[Math.floor(i * step)]);
    }
    sampled.push(source[lastIdx]);
    source = sampled;
  }

  const packedSamples: PackedSample[] = source.map((s) => [
    round3(s.t),
    round2(s.d),
    round2(s.x),
    round2(s.y),
    round3(s.rx),
    round3(s.ry),
    round3(s.rz),
    s.tr >= 2 ? 2 : s.tr >= 1 ? 1 : 0,
  ]);

  return {
    v: GHOST_SCHEMA_VERSION,
    c: run.courseId,
    ft: round3(run.finishTime),
    sc: Math.max(0, Math.floor(run.score)),
    at: Number.isFinite(run.recordedAt) ? Math.floor(run.recordedAt) : Date.now(),
    s: packedSamples,
  };
}

function hydrateGhostRun(raw: unknown, expectedCourseId: string): GhostRunData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const courseId = typeof obj.c === 'string' ? obj.c : typeof obj.courseId === 'string' ? obj.courseId : '';
  if (courseId !== expectedCourseId) return null;

  const finishTime =
    typeof obj.ft === 'number'
      ? obj.ft
      : typeof obj.finishTime === 'number'
        ? obj.finishTime
        : NaN;
  if (!Number.isFinite(finishTime) || finishTime <= 0.5 || finishTime > 600) {
    return null;
  }

  const scoreRaw = typeof obj.sc === 'number' ? obj.sc : typeof obj.score === 'number' ? obj.score : 0;
  const score = Number.isFinite(scoreRaw) && scoreRaw >= 0 ? Math.floor(scoreRaw) : 0;
  const recordedAtRaw =
    typeof obj.at === 'number' ? obj.at : typeof obj.recordedAt === 'number' ? obj.recordedAt : Date.now();
  const recordedAt = Number.isFinite(recordedAtRaw) ? Math.floor(recordedAtRaw) : Date.now();

  const rawSamples = Array.isArray(obj.s) ? obj.s : Array.isArray(obj.samples) ? obj.samples : null;
  if (!rawSamples || rawSamples.length < 2) return null;

  const samples: GhostSample[] = [];
  for (const item of rawSamples) {
    if (Array.isArray(item) && item.length >= 7) {
      const [t, d, x, y, rx, ry, rz, tr = 0] = item;
      if (
        typeof t === 'number' &&
        Number.isFinite(t) &&
        typeof d === 'number' &&
        Number.isFinite(d) &&
        typeof x === 'number' &&
        Number.isFinite(x) &&
        typeof y === 'number' &&
        Number.isFinite(y) &&
        typeof rx === 'number' &&
        Number.isFinite(rx) &&
        typeof ry === 'number' &&
        Number.isFinite(ry) &&
        typeof rz === 'number' &&
        Number.isFinite(rz)
      ) {
        samples.push({
          t,
          d,
          x,
          y,
          rx,
          ry,
          rz,
          tr: typeof tr === 'number' && Number.isFinite(tr) ? tr : 0,
        });
      }
    } else if (item && typeof item === 'object') {
      const o = item as Record<string, unknown>;
      if (
        typeof o.t === 'number' &&
        Number.isFinite(o.t) &&
        typeof o.d === 'number' &&
        Number.isFinite(o.d) &&
        typeof o.x === 'number' &&
        Number.isFinite(o.x) &&
        typeof o.y === 'number' &&
        Number.isFinite(o.y)
      ) {
        samples.push({
          t: o.t,
          d: o.d,
          x: o.x,
          y: o.y,
          rx: typeof o.rx === 'number' && Number.isFinite(o.rx) ? o.rx : 0,
          ry: typeof o.ry === 'number' && Number.isFinite(o.ry) ? o.ry : 0,
          rz: typeof o.rz === 'number' && Number.isFinite(o.rz) ? o.rz : 0,
          tr: typeof o.tr === 'number' && Number.isFinite(o.tr) ? o.tr : 0,
        });
      }
    }
  }

  if (samples.length < 2) return null;
  samples.sort((a, b) => a.t - b.t);

  return {
    version: GHOST_SCHEMA_VERSION,
    courseId,
    finishTime,
    score,
    recordedAt,
    samples,
  };
}

function readLocalGhost(): unknown {
  if (ytPlayables.isInPlayablesEnv()) {
    return memoryGhostFallback;
  }
  try {
    const raw = window.localStorage.getItem(GHOST_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // Sandboxed iframe may disallow localStorage
  }
  return memoryGhostFallback;
}

function writeLocalGhost(packed: PackedGhostRun | null): void {
  memoryGhostFallback = packed;
  if (ytPlayables.isInPlayablesEnv()) {
    return;
  }
  try {
    if (packed === null) {
      window.localStorage.removeItem(GHOST_STORAGE_KEY);
    } else {
      window.localStorage.setItem(GHOST_STORAGE_KEY, JSON.stringify(packed));
    }
  } catch {
    // Ignore SecurityError or quota errors in restricted frames
  }
}

export async function loadGhostRun(expectedCourseId: string): Promise<GhostRunData | null> {
  if (memoryGhostFallback) {
    const cached = hydrateGhostRun(memoryGhostFallback, expectedCourseId);
    if (cached) return cached;
  }
  if (!ytPlayables.isInPlayablesEnv()) {
    const storage = window.pillowfort?.storage;
    if (storage) {
      try {
        const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 600));
        const raw = await Promise.race([storage.get(GHOST_STORAGE_KEY, null), timeout]);
        const hydrated = hydrateGhostRun(raw, expectedCourseId);
        if (hydrated) {
          memoryGhostFallback = packGhostRun(hydrated);
          return hydrated;
        }
      } catch {
        // Fall through to localStorage fallback
      }
    }
  }
  return hydrateGhostRun(readLocalGhost(), expectedCourseId);
}

export async function saveGhostRun(run: GhostRunData): Promise<void> {
  const packed = packGhostRun(run);
  writeLocalGhost(packed);
  if (!ytPlayables.isInPlayablesEnv()) {
    const storage = window.pillowfort?.storage;
    if (storage) {
      try {
        await storage.set(GHOST_STORAGE_KEY, packed);
      } catch {
        // Ignore transient host storage errors
      }
    }
  }
  cloudGhostChangeListener?.();
}

export async function clearGhostRun(): Promise<void> {
  writeLocalGhost(null);
  if (!ytPlayables.isInPlayablesEnv()) {
    const storage = window.pillowfort?.storage;
    if (storage?.delete) {
      try {
        await storage.delete(GHOST_STORAGE_KEY);
      } catch {
        // Ignore transient errors
      }
    }
  }
  cloudGhostChangeListener?.();
}

/** Smoothly interpolate a recorded Ghost Sled pose at elapsed race time `t`. */
export function sampleGhostAtTime(ghost: GhostRunData, elapsed: number): GhostSample {
  const samples = ghost.samples;
  const n = samples.length;
  if (n === 0) {
    return { t: 0, d: 0, x: 0, y: 0, rx: 0, ry: 0, rz: 0, tr: 0 };
  }
  if (elapsed <= samples[0].t) {
    return samples[0];
  }
  if (elapsed >= samples[n - 1].t) {
    return samples[n - 1];
  }

  // Binary search for highest index with samples[lo].t <= elapsed
  let lo = 0;
  let hi = n - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t <= elapsed) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const a = samples[lo];
  const b = samples[hi];
  const span = Math.max(0.0001, b.t - a.t);
  const alpha = Math.max(0, Math.min(1, (elapsed - a.t) / span));

  return {
    t: elapsed,
    d: a.d + (b.d - a.d) * alpha,
    x: a.x + (b.x - a.x) * alpha,
    y: a.y + (b.y - a.y) * alpha,
    rx: a.rx + (b.rx - a.rx) * alpha,
    ry: a.ry + (b.ry - a.ry) * alpha,
    rz: a.rz + (b.rz - a.rz) * alpha,
    tr: Math.max(a.tr, b.tr),
  };
}

/** Find the elapsed time at which the recorded ghost reached `distance` meters. */
export function findGhostTimeAtDistance(ghost: GhostRunData, distance: number): number {
  const samples = ghost.samples;
  const n = samples.length;
  if (n === 0) return 0;
  if (distance <= samples[0].d) return samples[0].t;
  if (distance >= samples[n - 1].d) return ghost.finishTime;

  let lo = 0;
  let hi = n - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].d <= distance) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const a = samples[lo];
  const b = samples[hi];
  const dSpan = Math.max(0.0001, b.d - a.d);
  const alpha = Math.max(0, Math.min(1, (distance - a.d) / dSpan));
  return a.t + (b.t - a.t) * alpha;
}

export function formatGhostTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  if (safe >= 60) {
    const mins = Math.floor(safe / 60);
    const rem = safe - mins * 60;
    return `${mins}:${rem < 10 ? '0' : ''}${rem.toFixed(2)}`;
  }
  return `${safe.toFixed(2)}s`;
}

export function formatSplitDelta(deltaSeconds: number): string {
  const safe = Number.isFinite(deltaSeconds) ? deltaSeconds : 0;
  const sign = safe >= 0 ? '+' : '-';
  return `${sign}${Math.abs(safe).toFixed(2)}s`;
}
