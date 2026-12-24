import { ApparelId, GhostGlowId, HelmetId, SledPaintId, UnlockedGearNotice } from './customization';

export type ScreenState = 'title' | 'playing' | 'levelcomplete' | 'gameover';

export type GiftVariant = 'red' | 'teal' | 'gold';

export type CrashCause = 'snowball' | 'tree' | 'avalanche' | 'chasm' | 'fallen_pine' | 'animal' | 'bail';

export type WeatherState = 'clear' | 'incoming' | 'blizzard' | 'clearing';

export type GraphicsQuality = 'ultra' | 'high';

export interface PlayerSnapshot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  rotation: number;
  alive: boolean;
  isAirborne: boolean;
}

export interface GameStateSnapshot {
  screen: ScreenState;
  level: number;
  totalLevels: number;
  levelName: string;
  zoneName: string;
  levelTargetDistance: number;
  levelProgress: number;
  highestUnlockedLevel: number;
  endlessMode: boolean;
  bossMode: boolean;
  avalancheEscapeMode: boolean;
  avalancheEscapeCheckpointsCleared: number;
  avalancheEscapeTotalCheckpoints: number;
  avalancheEscapeCheckpointTimer: number;
  avalancheEscapeCheckpointMaxTime: number;
  avalancheEscapeWallSurging: boolean;
  avalancheWallGap: number;
  avalancheWallDanger: number;
  bestAvalancheEscapeScore: number;
  avalancheEscapeClears: number;
  isMajorCheckpointLevel: boolean;
  trickAttackMode: boolean;
  ghostRaceMode: boolean;
  ghostActive: boolean;
  ghostElapsed: number;
  ghostBestTime: number | null;
  ghostSplitSeconds: number | null;
  ghostDistance: number;
  ghostX: number;
  ghostY: number;
  ghostNewPersonalBest: boolean;
  ghostIsBenchmarkRun: boolean;
  ghostRecordedSamples: number;
  equippedGhostGlow: GhostGlowId;
  trickAttackTimeRemaining: number;
  trickAttackDuration: number;
  trickAttackStunts: number;
  trickAttackBestChain: number;
  avalancheActive: boolean;
  avalancheGap: number;
  avalancheDanger: number;
  avalancheScale: number;
  avalancheAudioIntensity: number;
  rescueActive: boolean;
  rescueProgress: number;
  helicopterAudioIntensity: number;
  score: number;
  bestScore: number;
  bestDistance: number;
  bestEndlessScore: number;
  bestTrickAttackScore: number;
  bossChaseClears: number;
  bestBossScore: number;
  equippedHelmet: HelmetId;
  equippedApparel: ApparelId;
  equippedSledPaint: SledPaintId;
  newlyUnlockedGear: UnlockedGearNotice[];
  garageOpen: boolean;
  sponsorsOpen: boolean;
  dailyChallengesCompletedCount: number;
  dailyChallengesTotal: number;
  gifts: number;
  goldenGifts: number;
  closeCalls: number;
  jumps: number;
  lives: number;
  distance: number;
  speed: number;
  timeScale: number;
  slowMoRemaining: number;
  boostRemaining: number;
  isBoosted: boolean;
  magnetRemaining: number;
  isMagnetActive: boolean;
  ploughRemaining: number;
  isPloughActive: boolean;
  smashedCount: number;
  iceSlipRemaining: number;
  onIce: boolean;
  isAirborne: boolean;
  inStuntZone: boolean;
  stuntZoneMultiplier: number;
  airFlipDegrees: number;
  airSpinDegrees: number;
  airCompletedTricks: number;
  airChainMultiplier: number;
  airPendingPoints: number;
  airTrickSummary: string | null;
  totalFlipsLanded: number;
  wobbleRemaining: number;
  comboCount: number;
  comboMultiplier: number;
  comboTimer: number;
  comboMaxTime: number;
  maxCombo: number;
  lastTrickLabel: string | null;
  stuntCount: number;
  lastStuntBonus: number;
  weatherState: WeatherState;
  blizzardIntensity: number;
  flurryIntensity: number;
  fogPatchIntensity: number;
  dynamicWeatherLabel: string | null;
  windIntensity: number;
  snowCrunchIntensity: number;
  djMusicTier: 0 | 1 | 2;
  djBassDropCount: number;
  djBpm: number;
  musicEnabled: boolean;
  cameraShake: number;
  icePatchCount: number;
  shiftingIceCount: number;
  boostPickupCount: number;
  magnetPickupCount: number;
  ploughPickupCount: number;
  slopeTreeCount: number;
  snowballCount: number;
  rampCount: number;
  woodenSkiJumpCount: number;
  halfpipeCount: number;
  activeBannerCount: number;
  celebrationCount: number;
  bouncyRecoveries: number;
  onHalfpipe: boolean;
  iceBridgeCount: number;
  fallenPineCount: number;
  animalCount: number;
  crashCause: CrashCause | null;
  lastSfx: string | null;
  isNewBest: boolean;
  muted: boolean;
  effectiveMuted: boolean;
  systemAudioEnabled: boolean;
  paused: boolean;
  graphicsQuality: GraphicsQuality;
  player: PlayerSnapshot;
}

export interface GameHandle {
  state: GameStateSnapshot;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startRun(level?: number): void;
  startEndlessRun(): void;
  startBossChase(): void;
  startAvalancheEscape(): void;
  startTrickAttack(): void;
  startGhostRace(): void;
  restart(): void;
  selectLevel(level: number): void;
  nextLevel(): void;
  clearGhostTest?: () => void;
  setGhostGlowTest?: (id: GhostGlowId) => boolean;
  triggerNearMissTest?: () => void;
  spawnGoldenGiftTest?: () => void;
  spawnSlopeTreeTest?: () => void;
  spawnBoostPickupTest?: () => void;
  spawnIcePatchTest?: () => void;
  spawnShiftingIceTest?: () => void;
  spawnTreeNearMissTest?: () => void;
  spawnRampTest?: () => void;
  spawnMegaRampTest?: () => void;
  spawnWoodenSkiJumpTest?: () => void;
  spawnHalfpipeTest?: () => void;
  spawnIceBridgeTest?: () => void;
  spawnFallenPineTest?: () => void;
  spawnAnimalTest?: (kind?: 'deer' | 'fox') => void;
  spawnMagnetPickupTest?: () => void;
  spawnPloughPickupTest?: () => void;
  triggerAirFlipTest?: (kind?: 'backflip' | 'frontflip' | 'spin' | 'grab') => void;
  triggerComboMilestoneTest?: (targetMultiplier?: number) => void;
  triggerSketchyLandingTest?: (flipDegrees?: number) => void;
  triggerBlizzardTest?: () => void;
  clearBlizzardTest?: () => void;
  triggerFlurryTest?: () => void;
  triggerFogPatchTest?: () => void;
  reachFinishTest?: () => void;
  setAvalancheGapTest?: (gap: number) => void;
  openGarageTest?: () => void;
  closeGarageTest?: () => void;
  openSponsorsTest?: () => void;
  closeSponsorsTest?: () => void;
  equipHelmetTest?: (id: HelmetId) => boolean;
  equipApparelTest?: (id: ApparelId) => boolean;
  equipSledPaintTest?: (id: SledPaintId) => boolean;
  setBossRecordsTest?: (clears: number, bestBossScore: number) => void;
  toggleMusicTest?: () => boolean;
  toggleGraphicsQualityTest?: () => GraphicsQuality;
  completeDailyChallengeTest?: (index?: number) => void;
}

export interface PersistedRecords {
  schemaVersion: number;
  bestScore: number;
  bestDistance: number;
  bestEndlessScore: number;
  bestTrickAttackScore: number;
  bestGhostTime: number | null;
  bestGifts: number;
  totalCloseCalls: number;
  highestUnlockedLevel: number;
  completedLevels: number[];
  bossChaseClears: number;
  bestBossScore: number;
  avalancheEscapeClears: number;
  bestAvalancheEscapeScore: number;
  equippedHelmet: HelmetId;
  equippedApparel: ApparelId;
  equippedSledPaint: SledPaintId;
  equippedGhostGlow: GhostGlowId;
  unlockedSponsorGear: string[];
  adUnlockedGear: string[];
  dailyChallengeDate: string;
  dailyChallengeProgress: Record<string, number>;
  dailyChallengesCompleted: string[];
  muted: boolean;
  musicEnabled: boolean;
  graphicsQuality: GraphicsQuality;
}

export const DEFAULT_RECORDS: PersistedRecords = {
  schemaVersion: 8,
  bestScore: 0,
  bestDistance: 0,
  bestEndlessScore: 0,
  bestTrickAttackScore: 0,
  bestGhostTime: null,
  bestGifts: 0,
  totalCloseCalls: 0,
  highestUnlockedLevel: 1,
  completedLevels: [],
  bossChaseClears: 0,
  bestBossScore: 0,
  avalancheEscapeClears: 0,
  bestAvalancheEscapeScore: 0,
  equippedHelmet: 'classic_beanie',
  equippedApparel: 'classic_parka',
  equippedSledPaint: 'classic_wood',
  equippedGhostGlow: 'cyan',
  unlockedSponsorGear: [],
  adUnlockedGear: [],
  dailyChallengeDate: '',
  dailyChallengeProgress: {},
  dailyChallengesCompleted: [],
  muted: false,
  musicEnabled: true,
  graphicsQuality: 'ultra',
};

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get<T>(key: string, fallback?: T): Promise<T>;
        set(key: string, value: unknown): Promise<void>;
        delete?: (key: string) => Promise<void>;
        onAutoSave?: (
          getter: () => Record<string, unknown>,
          opts?: { intervalMs?: number },
        ) => () => void;
      };
    };
  }
}
