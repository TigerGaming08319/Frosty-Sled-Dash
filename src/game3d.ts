import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { WinterAudio } from './audio';
import { WinterEffects } from './effects';
import {
  GHOST_RACE_COURSE_ID,
  LevelConfig,
  TOTAL_LEVELS,
  TRICK_ATTACK_DURATION,
  ZONE_THEMES,
  ZoneTheme,
  createSeededRng,
  getAvalancheEscapeConfig,
  getBossChaseConfig,
  getEndlessRunConfig,
  getGhostRaceConfig,
  getLevelConfig,
  getTrickAttackConfig,
  isMajorCheckpointLevel,
} from './levels';
import {
  GhostRunData,
  GhostSample,
  clearGhostRun,
  findGhostTimeAtDistance,
  formatGhostTime,
  loadGhostRun,
  sampleGhostAtTime,
  saveGhostRun,
} from './ghost';
import { flushCloudSaveNow, loadRecords, pulseHaptic, registerAutoSave, saveRecords } from './platform';
import { REWARD_IDS, ytPlayables } from './ytPlayables';
import {
  ApparelId,
  GhostGlowId,
  HelmetId,
  SledPaintId,
  UnlockedGearNotice,
  getApparelConfig,
  getGhostGlowConfig,
  getNewlyUnlockedGear,
  getSledPaintConfig,
  isApparelUnlocked,
  isHelmetUnlocked,
  isSledPaintUnlocked,
} from './customization';
import {
  SponsorChallengeDef,
  getDailyChallenges,
  getLocalDateKey,
} from './challenges';
import {
  CrashCause,
  DEFAULT_RECORDS,
  GameStateSnapshot,
  GiftVariant,
  GraphicsQuality,
  PersistedRecords,
  ScreenState,
  WeatherState,
} from './types';
import { GarageTabId, WinterUI } from './ui';

interface SnowballEntity {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  nearMissed: boolean;
  clearedAirborne: boolean;
}

interface TreeEntity {
  group: THREE.Object3D;
  x: number;
  z: number;
  radius: number;
  scale: number;
  swayPhase: number;
  nearMissed: boolean;
  clearedAirborne: boolean;
}

interface GiftEntity {
  group: THREE.Object3D;
  x: number;
  baseY: number;
  z: number;
  variant: GiftVariant;
  spinPhase: number;
}

interface TurboEntity {
  group: THREE.Object3D;
  x: number;
  z: number;
  spinPhase: number;
}

interface IcePatchEntity {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  halfW: number;
  halfL: number;
  clearedAirborne: boolean;
  shifting: boolean;
  originX: number;
  shiftAmp: number;
  shiftSpeed: number;
  shiftPhase: number;
}

interface ForestAnimalEntity {
  kind: 'deer' | 'fox';
  group: THREE.Object3D;
  frontLegsPivot: THREE.Object3D | null;
  backLegsPivot: THREE.Object3D | null;
  tailPivot: THREE.Object3D | null;
  x: number;
  y: number;
  z: number;
  dirX: number;
  speed: number;
  leapPhase: number;
  leapHeight: number;
  radius: number;
  telegraphTriggered: boolean;
  telegraphTimer: number;
  crossing: boolean;
  nearMissed: boolean;
  clearedAirborne: boolean;
  scattered: boolean;
  scatterVx: number;
  scatterVy: number;
}

interface PowerupPickupEntity {
  kind: 'magnet' | 'plough';
  group: THREE.Object3D;
  x: number;
  z: number;
  spinPhase: number;
}

interface RampEntity {
  group: THREE.Group;
  x: number;
  z: number;
  halfW: number;
  halfL: number;
  height: number;
  launched: boolean;
  isMega: boolean;
  isWoodenSkiJump: boolean;
  stuntZoneMultiplier: number;
}

interface HalfpipeEntity {
  group: THREE.Group;
  x: number;
  z: number;
  halfL: number;
  flatHalfW: number;
  wallSpan: number;
  wallHeight: number;
  endTaper: number;
  lastLaunchSide: number;
  launchCooldown: number;
}

interface AerialBannerEntity {
  group: THREE.Group;
  clothMesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  swayPhase: number;
  swaySpeed: number;
  texture: THREE.CanvasTexture;
  material: THREE.MeshStandardMaterial;
}

interface ScheduledFirework {
  delay: number;
  offsetX: number;
  y: number;
  aheadZ: number;
  paletteIndex: number;
}

interface IceBridgeSlab {
  mesh: THREE.Group;
  localZ: number;
  collapsed: boolean;
  vy: number;
  rx: number;
  rz: number;
}

interface IceBridgeEntity {
  group: THREE.Group;
  slabs: IceBridgeSlab[];
  x: number;
  z: number;
  halfW: number;
  halfL: number;
  cracking: boolean;
  crossedBonusGiven: boolean;
  clearedAirborne: boolean;
  crackBurstTimer: number;
}

interface FallenPineEntity {
  group: THREE.Group;
  x: number;
  z: number;
  halfLen: number;
  radius: number;
  yaw: number;
  nearMissed: boolean;
  clearedAirborne: boolean;
}

interface SceneryProp {
  obj: THREE.Object3D;
  side: number;
  offsetX: number;
  z: number;
  isBoulder: boolean;
  swayPhase: number;
}

interface EscapeCheckpointEntity {
  group: THREE.Group;
  z: number;
  index: number;
  cleared: boolean;
  ringMesh: THREE.Mesh;
}

const SLOPED_GROUND_LENGTH = 260;
const SCENERY_SPAN = 220;
const SNOW_REPEAT_X = 16;
const SNOW_REPEAT_Y = 52;
const JUMP_GRAVITY = 26.0;
const COMBO_WINDOW = 5.5;
const MAX_COMBO_MULTIPLIER = 8;
const MAX_TRICK_ATTACK_COMBO_MULTIPLIER = 30;

export class FrostySled3D {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly timer = new THREE.Timer();

  private readonly audio = new WinterAudio();
  private readonly effects: WinterEffects;
  private readonly ui: WinterUI;

  // Lighting & Atmosphere
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private fog!: THREE.FogExp2;
  private skyMat!: THREE.ShaderMaterial;
  private skyDome!: THREE.Mesh;
  private sunbeamGroup!: THREE.Group;
  private sunbeamMat!: THREE.ShaderMaterial;
  private baseSunbeamIntensity = 0.22;

  // Dynamic Blizzard Weather Colors
  private baseFogColor = new THREE.Color(0xc5e4f8);
  private blizzardFogColor = new THREE.Color(0xc4daf0);
  private baseSkyTop = new THREE.Color(0x1e66c7);
  private baseSkyHorizon = new THREE.Color(0xbce2fa);
  private blizzardSkyTop = new THREE.Color(0x637d99);
  private blizzardSkyHorizon = new THREE.Color(0xcbdff2);

  // Terrain & Environment
  private terrainMesh!: THREE.Mesh;
  private terrainMat!: THREE.MeshPhysicalMaterial;
  private snowSparkleTime = { value: 0 };
  private snowSparkleSunDir = { value: new THREE.Vector3(0.45, 0.55, -0.5).normalize() };
  private mountainFogUniform = { value: new THREE.Color(0xc5e4f8) };
  private mountainSunDirUniform = { value: new THREE.Vector3(0.45, 0.55, -0.5).normalize() };
  private mountainSunColorUniform = { value: new THREE.Color(0xfff1cc) };
  private rimSunDirUniform = { value: new THREE.Vector3(0.45, 0.55, -0.5).normalize() };
  private rimColorUniform = { value: new THREE.Color(0xc4f0ff) };
  private graphicsQuality: GraphicsQuality = 'ultra';
  private snowTex!: THREE.Texture;
  private snowNorm!: THREE.Texture;
  private snowRough!: THREE.Texture;
  private iceTex!: THREE.Texture;
  private iceNorm!: THREE.Texture;
  private iceRough!: THREE.Texture;
  private snowballTex!: THREE.Texture;
  private snowballNorm!: THREE.Texture;
  private snowballRough!: THREE.Texture;
  private alpineRockTex!: THREE.Texture;
  private alpineRockNorm!: THREE.Texture;
  private alpineRockRough!: THREE.Texture;
  private sledWoodTex!: THREE.Texture;
  private sledWoodNorm!: THREE.Texture;
  private sledWoodRough!: THREE.Texture;
  private brushedMetalNorm!: THREE.Texture;
  private brushedMetalRough!: THREE.Texture;
  private pineBarkNorm!: THREE.Texture;
  private pineBarkRough!: THREE.Texture;
  private pineNeedlesNorm!: THREE.Texture;
  private pineNeedlesRough!: THREE.Texture;
  private mountainGroup!: THREE.Group;

  // Loaded GLB templates
  private sledTemplate: THREE.Object3D | null = null;
  private pineTemplate: THREE.Object3D | null = null;
  private giftTemplate: THREE.Object3D | null = null;
  private turboTemplate: THREE.Object3D | null = null;
  private finishTemplate: THREE.Object3D | null = null;
  private boulderTemplate: THREE.Object3D | null = null;
  private helicopterTemplate: THREE.Object3D | null = null;
  private deerTemplate: THREE.Object3D | null = null;
  private foxTemplate: THREE.Object3D | null = null;
  private magnetTemplate: THREE.Object3D | null = null;
  private ploughPickupTemplate: THREE.Object3D | null = null;
  private sledPloughTemplate: THREE.Object3D | null = null;
  private woodenSkiJumpTemplate: THREE.Object3D | null = null;

  // Shared geometries & materials for dynamic objects
  private snowballGeo!: THREE.BufferGeometry;
  private snowballMat!: THREE.MeshStandardMaterial;
  private icePatchGeo!: THREE.BufferGeometry;
  private icePatchMat!: THREE.MeshPhysicalMaterial;
  private shiftingIcePatchMat!: THREE.MeshPhysicalMaterial;
  private rampWedgeGeo!: THREE.BufferGeometry;
  private rampMat!: THREE.MeshStandardMaterial;
  private rampRailGeo!: THREE.BufferGeometry;
  private rampRailMat!: THREE.MeshStandardMaterial;
  private rampMegaRailMat!: THREE.MeshStandardMaterial;
  private rampStripeGeo!: THREE.BufferGeometry;
  private rampStripeMat!: THREE.MeshStandardMaterial;

  // Shared geometries & materials for Trick Attack Halfpipes & Celebratory Aerial Banners
  private halfpipeGeo!: THREE.BufferGeometry;
  private halfpipeCopingGeo!: THREE.BufferGeometry;
  private halfpipeCopingMat!: THREE.MeshStandardMaterial;
  private halfpipeStripeGeo!: THREE.BufferGeometry;
  private halfpipeStripeMat!: THREE.MeshStandardMaterial;
  private halfpipePennantPoleGeo!: THREE.BufferGeometry;
  private halfpipePennantFlagGeo!: THREE.BufferGeometry;
  private halfpipePennantMatA!: THREE.MeshStandardMaterial;
  private halfpipePennantMatB!: THREE.MeshStandardMaterial;
  private bannerClothGeo!: THREE.BufferGeometry;
  private bannerPoleGeo!: THREE.BufferGeometry;
  private bannerPoleMat!: THREE.MeshStandardMaterial;
  private bannerChuteGeo!: THREE.BufferGeometry;
  private bannerChuteMats: THREE.MeshStandardMaterial[] = [];
  private bannerCordGeo!: THREE.BufferGeometry;
  private bannerCordMat!: THREE.MeshStandardMaterial;

  // Shared geometries & materials for Collapsing Ice Bridges & Fallen Pines
  private chasmBedGeo!: THREE.BufferGeometry;
  private chasmBedMat!: THREE.MeshStandardMaterial;
  private chasmRimGeo!: THREE.BufferGeometry;
  private chasmRimMat!: THREE.MeshStandardMaterial;
  private bridgeSlabGeo!: THREE.BufferGeometry;
  private bridgeSlabMat!: THREE.MeshPhysicalMaterial;
  private bridgeCrackGeo!: THREE.BufferGeometry;
  private bridgeCrackMat!: THREE.MeshStandardMaterial;
  private bridgePylonGeo!: THREE.BufferGeometry;
  private bridgePylonMat!: THREE.MeshStandardMaterial;
  private fallenTrunkGeo!: THREE.BufferGeometry;
  private fallenBarkMat!: THREE.MeshStandardMaterial;
  private fallenWoodCoreGeo!: THREE.BufferGeometry;
  private fallenWoodCoreMat!: THREE.MeshStandardMaterial;
  private fallenSnowCapGeo!: THREE.BufferGeometry;
  private fallenSnowMat!: THREE.MeshStandardMaterial;
  private fallenBoughGeo!: THREE.BufferGeometry;
  private fallenPineMat!: THREE.MeshStandardMaterial;

  // Player Sled Rig & Customisation
  private playerRoot = new THREE.Group();
  private playerVisual = new THREE.Group();
  private riderBodyNode: THREE.Object3D | null = null;
  private torsoPivotNode: THREE.Object3D | null = null;
  private headPivotNode: THREE.Object3D | null = null;
  private scarfTail1Node: THREE.Object3D | null = null;
  private scarfTail2Node: THREE.Object3D | null = null;
  private landingCompress = 0;
  private carveInertia = 0;
  private contactShadowMat!: THREE.ShaderMaterial;
  private contactShadowMesh!: THREE.Mesh;
  private sledDeckMeshes: THREE.Mesh[] = [];
  private sledCenterSlatMesh: THREE.Mesh | null = null;
  private sledTrimMeshes: THREE.Mesh[] = [];
  private sledRunnerMeshes: THREE.Mesh[] = [];
  private parkaMainMeshes: THREE.Mesh[] = [];
  private parkaAccentMeshes: THREE.Mesh[] = [];
  private scarfMeshes: THREE.Mesh[] = [];
  private beanieNodes: THREE.Object3D[] = [];
  private customHelmetAnchor: THREE.Group | null = null;
  private customHelmetGroups: Partial<Record<HelmetId, THREE.Group>> = {};
  private activeHelmet: HelmetId = 'classic_beanie';
  private activeApparel: ApparelId = 'classic_parka';
  private activePaint: SledPaintId = 'classic_wood';
  private sponsorsOpen = false;
  private lastChallengeSaveAt = 0;
  private turboAuraMesh!: THREE.Mesh;
  private magnetAuraMesh!: THREE.Mesh;
  private ploughAuraMesh!: THREE.Mesh;
  private sledPloughNode: THREE.Object3D | null = null;
  private finishArchObj: THREE.Object3D | null = null;

  // Holographic Ghost Sled Rig (Personal Best Replay)
  private ghostRoot = new THREE.Group();
  private ghostVisual = new THREE.Group();
  private ghostHoloMat: THREE.MeshPhysicalMaterial | null = null;
  private ghostTrimMat: THREE.MeshBasicMaterial | null = null;
  private ghostAuraRingMat: THREE.MeshBasicMaterial | null = null;
  private ghostBeaconMat: THREE.MeshBasicMaterial | null = null;
  private ghostAuraRing: THREE.Mesh | null = null;
  private ghostBeaconMesh: THREE.Mesh | null = null;
  private activeGhostGlow: GhostGlowId = 'cyan';
  private garageGhostPreview = false;

  // Rescue Helicopter Rig (Boss Chase Finale Extraction)
  private helicopterGroup = new THREE.Group();
  private helicopterBody = new THREE.Group();
  private heliMainRotor: THREE.Object3D | null = null;
  private heliTailRotor: THREE.Object3D | null = null;
  private heliBeaconMats: THREE.MeshStandardMaterial[] = [];
  private heliSearchCone: THREE.Mesh | null = null;
  private heliRopeGroup = new THREE.Group();
  private heliRopeCable: THREE.Mesh | null = null;
  private heliRopeHarness: THREE.Group | null = null;

  // Active gameplay entities
  private snowballs: SnowballEntity[] = [];
  private slopeTrees: TreeEntity[] = [];
  private gifts: GiftEntity[] = [];
  private turboPickups: TurboEntity[] = [];
  private powerupPickups: PowerupPickupEntity[] = [];
  private icePatches: IcePatchEntity[] = [];
  private ramps: RampEntity[] = [];
  private halfpipes: HalfpipeEntity[] = [];
  private aerialBanners: AerialBannerEntity[] = [];
  private scheduledFireworks: ScheduledFirework[] = [];
  private iceBridges: IceBridgeEntity[] = [];
  private fallenPines: FallenPineEntity[] = [];
  private forestAnimals: ForestAnimalEntity[] = [];
  private borderProps: SceneryProp[] = [];
  private escapeCheckpoints: EscapeCheckpointEntity[] = [];

  // Giant Avalanche Boss Rig (Boss Chase)
  private avalancheGroup = new THREE.Group();
  private avalancheCore!: THREE.Group;
  private avalancheLobes: Array<{ mesh: THREE.Mesh; baseY: number; phase: number; speed: number }> = [];
  private avalancheFrontPuffs: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];

  // Massive Collapsing Snow Wall Rig (Avalanche Escape Bonus Mode)
  private avalancheWallGroup = new THREE.Group();
  private avalancheWallRollers: Array<{ mesh: THREE.Mesh; baseY: number; phase: number; speed: number }> = [];
  private avalancheWallCrests: Array<{ mesh: THREE.Mesh; baseY: number; baseZ: number; phase: number }> = [];
  private avalancheWallSkirt: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];

  // Game & Progression State
  private records: PersistedRecords = { ...DEFAULT_RECORDS, completedLevels: [] };
  private screen: ScreenState = 'title';
  private paused = false;
  private garageOpen = false;
  private garageCamBlend = 0;
  private newlyUnlockedGear: UnlockedGearNotice[] = [];
  private currentLevel = 1;
  private levelConfig: LevelConfig = getLevelConfig(1);
  private rng: () => number = createSeededRng(1);
  private endlessMode = false;
  private endlessNextMilestone = 250;
  private endlessZoneIndex = 0;
  private bossMode = false;
  private avalancheEscapeMode = false;
  private avalancheEscapeCheckpointsCleared = 0;
  private readonly avalancheEscapeTotalCheckpoints = 3;
  private avalancheEscapeCheckpointTimer = 11.0;
  private readonly avalancheEscapeCheckpointMaxTime = 14.0;
  private avalancheEscapeWallSurging = false;
  private avalancheWallGap = 22;
  private avalancheWallDanger = 0;
  private avalancheWallScale = 1.0;
  private trickAttackMode = false;
  private ghostRaceMode = false;
  private bestGhostRun: GhostRunData | null = null;
  private recordingGhostSamples: GhostSample[] = [];
  private ghostRecordAccum = 0;
  private ghostRunElapsed = 0;
  private ghostSplitSeconds: number | null = null;
  private ghostCurX = 0;
  private ghostCurY = 0;
  private ghostCurDist = 0;
  private ghostNewPersonalBest = false;
  private ghostIsBenchmarkRun = false;
  private trickAttackTimeRemaining = TRICK_ATTACK_DURATION;
  private trickAttackLastCountdownSec = 11;
  private trickAttackStunts = 0;
  private trickAttackBestChain = 1.0;
  private avalancheActive = false;
  private avalancheGap = 25;
  private avalancheDanger = 0;
  private avalancheScale = 0.72;
  private avalancheSpeedBonus = 0;
  private bossFinalSprintCalled = false;
  private bossCamBlend = 0;

  // Rescue Helicopter Extraction Cinematic State
  private rescueHeliActive = false;
  private rescueActive = false;
  private rescueTimer = 0;
  private readonly rescueDuration = 3.55;
  private rescueArchZ = 0;
  private rescueArchHit = false;
  private rescueStartX = 0;
  private rescueAvalancheZ = 0;
  private rescueCalloutShown = false;

  private playerX = 0;
  private playerY = 0;
  private playerVx = 0;
  private playerVy = 0;
  private playerZ = 0; // decreases as sled moves downhill along -Z
  private playerBank = 0;
  private playerYaw = 0;
  private playerPitch = -0.06;
  private isAirborne = false;
  private onRampSurface = false;
  private onHalfpipe = false;
  private halfpipeBankAngle = 0;
  private playerAlive = true;

  private score = 0;
  private runGifts = 0;
  private runGoldenGifts = 0;
  private runCloseCalls = 0;
  private runJumps = 0;
  private smashedCount = 0;
  private distance = 0;
  private currentSpeed = 24;
  private timeScale = 1.0;
  private slowMoRemaining = 0;
  private boostRemaining = 0;
  private magnetRemaining = 0;
  private ploughRemaining = 0;
  private magnetSparkTimer = 0;
  private iceSlipRemaining = 0;
  private wobbleRemaining = 0;
  private bounceRecoveryTimer = 0;
  private readonly bounceRecoveryDuration = 0.68;
  private bouncyRecoveries = 0;
  private crashCause: CrashCause | null = null;
  private isNewBest = false;

  // Combo Trick Multiplier State
  private comboCount = 0;
  private comboMultiplier = 1;
  private comboTimer = 0;
  private maxCombo = 1;
  private lastTrickLabel: string | null = null;
  private lastComboMilestoneReached = 0;
  private celebrationCount = 0;

  // Airborne Stunt & Flip Trick Tracker
  private jumpAirtime = 0;
  private jumpPeakHeight = 0;
  private jumpClearedSnowballs = 0;
  private jumpClearedTrees = 0;
  private jumpClearedIce = 0;
  private jumpClearedFallenPines = 0;
  private jumpClearedBridges = 0;
  private jumpClearedAnimals = 0;
  private jumpAerialGifts = 0;
  private airFlipAngle = 0;
  private airFlipVel = 0;
  private airSpinAngle = 0;
  private airSpinVel = 0;
  private airRollAngle = 0;
  private airFlipAccum = 0;
  private airSpinAccum = 0;
  private airBackflips = 0;
  private airFrontflips = 0;
  private airSpins = 0;
  private airGrabHold = 0;
  private airGrabAwarded = false;
  private airSuperGrabAwarded = false;
  private airChainMultiplier = 1.0;
  private airPendingPoints = 0;
  private airWhooshAccum = 0;
  private airTrickSummary: string | null = null;
  private inStuntZone = false;
  private stuntZoneMultiplier = 1;
  private totalFlipsLanded = 0;
  private stuntCount = 0;
  private lastStuntBonus = 0;

  // Dynamic Blizzard & Higher-Level Micro-Weather State (Flurries + Rolling Fog Patches)
  private weatherState: WeatherState = 'clear';
  private weatherPhaseTimer = 0;
  private weatherCycleCount = 0;
  private blizzardIntensity = 0;
  private flurryIntensity = 0;
  private flurryActive = false;
  private flurryTimer = 6.0;
  private fogPatchIntensity = 0;
  private fogPatchActive = false;
  private fogPatchTimer = 9.0;
  private dynamicWeatherLabel: string | null = null;
  private readonly fogPatchColor = new THREE.Color(0xc8deee);

  // Spawner cursor ahead of player (in positive distance meters)
  private nextRowDistance = 42;
  private lastRampLandingClearUntilDist = -999;
  private lastWoodenSkiJumpDist = -999;
  private lastHalfpipeDistance = -999;
  private lastBridgeDistance = -999;
  private lastFallenPineDistance = -999;
  private lastAnimalDistance = -999;
  private lastPowerupDistance = -999;
  private corridorCenterX = 0;
  private finishSpawned = false;

  // Camera juice & dynamic impulse punch
  private cameraShake = 0;
  private cameraShakePhase = 0;
  private camPunchY = 0;
  private camPunchZ = 0;
  private camFovKick = 0;
  private stuntZoneCamBlend = 0;
  private stuntZoneCamSide = 1;
  private camBaseX = 0;
  private camBaseY = 5.4;
  private currentFov = 62;
  private elapsedClock = 0;

  // Input state
  private keys = new Set<string>();
  private pointerActive = false;
  private pointerStartX = 0;
  private pointerStartY = 0;
  private pointerSteer = 0;
  private pointerPitch = 0;
  private lastCarveDir = 0;

  private rafId = 0;
  private unsubscribeAutoSave: () => void = () => {};
  private ytUnsubs: Array<() => void> = [];
  private ready = false;
  private destroyed = false;
  private systemPaused = false;
  private pausedBySystem = false;
  private adInProgress = false;
  private adReviveUsedThisRun = false;
  private reviveInvulnTimer = 0;
  private completedRuns = 0;
  private lastInterstitialMs = 0;
  private firstFrameSignaled = false;
  private gameReadySignaled = false;

  constructor(canvas: HTMLCanvasElement) {
    ytPlayables.installHealthHooks();
    this.canvas = canvas;
    this.audio.setSystemAudioEnabled(ytPlayables.isAudioEnabled());

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    const dpr = this.computeTargetDpr();
    this.renderer.setPixelRatio(dpr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xd5ecfa, 0.0046);
    this.scene.fog = this.fog;

    const width = window.innerWidth || 1280;
    const height = window.innerHeight || 720;
    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.2, 560);
    this.camera.position.set(0, 5.4, 9.2);
    this.camera.lookAt(0, 1.4, -14);

    // Multisampled HalfFloat render target preserves razor-sharp MSAA anti-aliasing through EffectComposer
    const rt = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * dpr)),
      Math.max(1, Math.floor(height * dpr)),
      {
        type: THREE.HalfFloatType,
        samples: this.renderer.capabilities.isWebGL2 ? 4 : 0,
      },
    );
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.setPixelRatio(dpr);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    // Crisp selective bloom above sunlit snow radiance: golden gifts, sunbeams & crystal glints shimmer cleanly
    const bloomScale = this.graphicsQuality === 'ultra' ? 0.75 : 0.5;
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(
        Math.max(1, Math.floor(width * bloomScale)),
        Math.max(1, Math.floor(height * bloomScale)),
      ),
      0.24,
      0.36,
      1.32,
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.effects = new WinterEffects(this.scene);

    this.ui = new WinterUI({
      onStart: (lv) => {
        if (!this.ready || this.systemPaused || this.adInProgress) return;
        this.startRun(lv ?? this.currentLevel);
      },
      onStartEndless: () => {
        if (!this.ready || this.systemPaused || this.adInProgress) return;
        this.startEndlessRun();
      },
      onStartBossChase: () => {
        if (!this.ready || this.systemPaused || this.adInProgress) return;
        this.startBossChase();
      },
      onStartAvalancheEscape: () => {
        if (!this.ready || this.systemPaused || this.adInProgress) return;
        this.startAvalancheEscape();
      },
      onStartTrickAttack: () => {
        if (!this.ready || this.systemPaused || this.adInProgress) return;
        this.startTrickAttack();
      },
      onStartGhostRace: () => {
        if (!this.ready || this.systemPaused || this.adInProgress) return;
        this.startGhostRace();
      },
      onRestart: () => {
        if (!this.ready || this.systemPaused || this.adInProgress) return;
        void this.handleUiRestartWithInterstitial();
      },
      onPauseRestart: () => {
        if (!this.ready || this.systemPaused || this.adInProgress) return;
        this.restartCurrentMode();
      },
      onNextLevel: () => {
        if (!this.ready || this.systemPaused || this.adInProgress) return;
        void this.handleUiNextLevelWithInterstitial();
      },
      onSelectLevel: (lv) => {
        if (!this.ready || this.systemPaused || this.adInProgress) return;
        this.selectLevel(lv);
      },
      onToggleMute: () => this.toggleMute(),
      onToggleMusic: () => this.toggleMusic(),
      onTogglePause: () => this.togglePause(),
      onOpenGarage: () => {
        if (!this.ready || this.systemPaused || this.adInProgress) return;
        this.openGarage();
      },
      onCloseGarage: () => this.closeGarage(),
      onGarageTabChange: (tab) => this.handleGarageTabChange(tab),
      onOpenSponsors: () => {
        if (!this.ready || this.systemPaused || this.adInProgress) return;
        this.openSponsors();
      },
      onCloseSponsors: () => this.closeSponsors(),
      onEquipHelmet: (id) => this.equipHelmet(id),
      onEquipApparel: (id) => this.equipApparel(id),
      onEquipSledPaint: (id) => this.equipSledPaint(id),
      onEquipGhostGlow: (id) => this.equipGhostGlow(id),
      onPreviewGear: (h, a, p) => this.applyCustomization(h, a, p),
      onUnlockAllLevels: () => this.unlockAllLevels(),
      onToggleGraphicsQuality: () => {
        this.toggleGraphicsQuality();
      },
      onRewardedRevive: () => {
        void this.handleRewardedRevive();
      },
      onRewardedGearUnlock: () => {
        void this.handleRewardedGearUnlock();
      },
    });

    this.setupLightingAndSky();
    this.setupTexturesAndMaterials();
    this.setupTerrainAndMountains();
    this.setupPlayerRoot();
    this.setupAvalancheBoss();
    this.setupAvalancheWall();
    this.bindEvents();
    this.handleResize();
  }

  private computeTargetDpr(): number {
    const isMobile = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const nativeDpr = window.devicePixelRatio || 1;
    if (this.graphicsQuality === 'ultra') {
      return Math.min(nativeDpr, isMobile ? 2.25 : 3.0);
    }
    return Math.min(nativeDpr, isMobile ? 1.5 : 1.75);
  }

  private applyGraphicsQualitySettings(): void {
    const isUltra = this.graphicsQuality === 'ultra';
    this.bloomPass.strength = isUltra ? 0.24 : 0.18;
    this.bloomPass.radius = isUltra ? 0.36 : 0.32;
    this.bloomPass.threshold = isUltra ? 1.32 : 1.38;
    if (this.sunLight) {
      this.sunLight.shadow.radius = isUltra ? 1.35 : 1.65;
    }
    this.scene.environmentIntensity = isUltra ? 0.72 : 0.62;
    this.handleResize();
  }

  public setGraphicsQuality(quality: GraphicsQuality, persist = true): void {
    this.graphicsQuality = quality;
    this.records.graphicsQuality = quality;
    this.applyGraphicsQualitySettings();
    if (persist) {
      void saveRecords(this.records);
    }
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  public toggleGraphicsQuality(): GraphicsQuality {
    this.audio.unlock();
    this.audio.playSfx('click');
    const next: GraphicsQuality = this.graphicsQuality === 'ultra' ? 'high' : 'ultra';
    this.setGraphicsQuality(next, true);
    return next;
  }

  public async init(): Promise<void> {
    this.ytUnsubs.push(
      ytPlayables.onAudioEnabledChange((isAudioEnabled) => {
        this.audio.setSystemAudioEnabled(isAudioEnabled);
        this.ui.sync(this.getStateSnapshot(), this.records);
      }),
      ytPlayables.onPause(() => {
        this.handleSystemPause();
      }),
      ytPlayables.onResume(() => {
        this.handleSystemResume();
      }),
    );

    this.applyZoneTheme(this.levelConfig.zone);
    this.timer.reset();
    this.loop(performance.now());

    const [loadedRecords] = await Promise.all([
      loadRecords(),
      ytPlayables.getLanguage(),
      this.loadModels(),
    ]);
    const loadedGhost = await loadGhostRun(GHOST_RACE_COURSE_ID);
    this.records = loadedRecords;
    this.graphicsQuality = this.records.graphicsQuality ?? 'ultra';
    this.applyGraphicsQualitySettings();
    this.bestGhostRun = loadedGhost;
    if (loadedGhost) {
      this.records.bestGhostTime = loadedGhost.finishTime;
    }
    this.currentLevel = Math.max(1, Math.min(TOTAL_LEVELS, this.records.highestUnlockedLevel));
    this.levelConfig = getLevelConfig(this.currentLevel);

    this.audio.init(this.records.muted, this.records.musicEnabled);
    this.audio.setSystemAudioEnabled(ytPlayables.isAudioEnabled());
    this.unsubscribeAutoSave = registerAutoSave(() => this.records);

    if (this.records.bestScore > 0) {
      void ytPlayables.sendScore(this.records.bestScore);
    }

    this.attachSledModel();
    this.attachGhostSledModel();
    this.applyGhostGlow(this.records.equippedGhostGlow);
    this.applyCustomization(
      this.records.equippedHelmet,
      this.records.equippedApparel,
      this.records.equippedSledPaint,
    );
    this.attachHelicopterModel();
    this.populateBorderScenery();
    this.applyZoneTheme(this.levelConfig.zone);

    // Pre-warm WebGL2 shader programs (including hidden/pooled VFX & EffectComposer passes) so gameplay never hitches
    const savedVis: Array<{ obj: THREE.Object3D; visible: boolean; frustumCulled: boolean }> = [];
    const liveLights = new Set<THREE.Light>();
    this.scene.traverseVisible((obj) => {
      if (obj instanceof THREE.Light) liveLights.add(obj);
    });
    const prevTarget = this.renderer.getRenderTarget();
    try {
      this.scene.traverse((obj) => {
        if (obj instanceof THREE.Light) {
          if (obj.visible && !liveLights.has(obj)) {
            savedVis.push({ obj, visible: obj.visible, frustumCulled: obj.frustumCulled });
            obj.visible = false;
          }
          return;
        }
        if (obj instanceof THREE.Camera) return;
        if (!obj.visible || obj.frustumCulled) {
          savedVis.push({ obj, visible: obj.visible, frustumCulled: obj.frustumCulled });
          obj.visible = true;
          obj.frustumCulled = false;
        }
      });
      this.renderer.setRenderTarget(this.composer.readBuffer);
      await this.renderer.compileAsync(this.scene, this.camera);
      this.renderer.setRenderTarget(prevTarget);
      this.composer.render();
    } catch {
      ytPlayables.logWarning();
      this.renderer.setRenderTarget(prevTarget);
    } finally {
      for (const entry of savedVis) {
        entry.obj.visible = entry.visible;
        entry.obj.frustumCulled = entry.frustumCulled;
      }
    }

    this.ready = true;
    this.ui.sync(this.getStateSnapshot(), this.records);
    this.composer.render();
    if (!this.firstFrameSignaled) {
      this.firstFrameSignaled = true;
      ytPlayables.notifyFirstFrameReady();
    }
    if (!this.gameReadySignaled) {
      this.gameReadySignaled = true;
      ytPlayables.notifyGameReady();
    }
    this.audio.preloadAll();
  }

  private setupLightingAndSky(): void {
    this.hemiLight = new THREE.HemisphereLight(0xbde0ff, 0x6f8fb0, 1.18);
    this.scene.add(this.hemiLight);

    const isMobile = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const shadowRes = isMobile ? 2048 : 4096;

    this.sunLight = new THREE.DirectionalLight(0xfff5e0, 2.85);
    this.sunLight.position.set(36, 48, -28);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 128;
    // Tight shadow frustum locked closely around the sledder for razor-sharp shadows on the snow
    this.sunLight.shadow.camera.left = -16;
    this.sunLight.shadow.camera.right = 16;
    this.sunLight.shadow.camera.top = 20;
    this.sunLight.shadow.camera.bottom = -14;
    this.sunLight.shadow.bias = -0.00016;
    this.sunLight.shadow.normalBias = 0.012;
    this.sunLight.shadow.radius = 1.35;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Opposite-side cool alpine rim light separates realistic rider, parka & sled crisply from snow
    this.rimLight = new THREE.DirectionalLight(0xc2f0ff, 1.12);
    this.rimLight.position.set(-28, 22, 24);
    this.rimLight.castShadow = false;
    this.scene.add(this.rimLight);
    this.scene.add(this.rimLight.target);

    // Bake crisp 1024x512 procedural alpine panorama PMREM environment for reflective goggles, steel runners, gold gifts & ice
    const envCanvas = document.createElement('canvas');
    envCanvas.width = 1024;
    envCanvas.height = 512;
    const ectx = envCanvas.getContext('2d');
    if (ectx) {
      const grad = ectx.createLinearGradient(0, 0, 0, 512);
      grad.addColorStop(0.0, '#092c6b');
      grad.addColorStop(0.26, '#287cd4');
      grad.addColorStop(0.45, '#b8e3ff');
      grad.addColorStop(0.495, '#eef8ff');
      grad.addColorStop(0.515, '#ffffff');
      grad.addColorStop(0.72, '#bdd8ef');
      grad.addColorStop(1.0, '#5a7ca2');
      ectx.fillStyle = grad;
      ectx.fillRect(0, 0, 1024, 512);

      // Crisp distant alpine peak silhouettes along the horizon for authentic reflections on mirrored goggles & chrome
      ectx.fillStyle = '#557699';
      ectx.beginPath();
      ectx.moveTo(0, 260);
      for (let x = 0; x <= 1024; x += 16) {
        const peak =
          Math.abs(Math.sin(x * 0.014)) * 34 +
          Math.abs(Math.cos(x * 0.031 + 1.2)) * 22 +
          Math.sin(x * 0.07) * 8;
        ectx.lineTo(x, 256 - peak);
      }
      ectx.lineTo(1024, 268);
      ectx.closePath();
      ectx.fill();

      // Sunlit snowcaps on horizon peaks
      ectx.fillStyle = 'rgba(244, 251, 255, 0.85)';
      ectx.beginPath();
      ectx.moveTo(0, 254);
      for (let x = 0; x <= 1024; x += 16) {
        const peak =
          Math.abs(Math.sin(x * 0.014)) * 34 +
          Math.abs(Math.cos(x * 0.031 + 1.2)) * 22 +
          Math.sin(x * 0.07) * 8;
        ectx.lineTo(x, 256 - peak);
      }
      ectx.lineTo(1024, 246);
      ectx.closePath();
      ectx.fill();

      // High-intensity warm alpine sun disc & atmospheric corona for crisp specular glints
      const sunGrad = ectx.createRadialGradient(680, 148, 6, 680, 148, 125);
      sunGrad.addColorStop(0.0, 'rgba(255, 255, 245, 1.0)');
      sunGrad.addColorStop(0.18, 'rgba(255, 248, 220, 0.94)');
      sunGrad.addColorStop(0.45, 'rgba(255, 236, 188, 0.45)');
      sunGrad.addColorStop(1.0, 'rgba(255, 236, 188, 0.0)');
      ectx.fillStyle = sunGrad;
      ectx.fillRect(540, 15, 280, 265);
    }
    const envTex = new THREE.CanvasTexture(envCanvas);
    envTex.mapping = THREE.EquirectangularReflectionMapping;
    envTex.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = pmrem.fromEquirectangular(envTex);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.74;
    envTex.dispose();
    pmrem.dispose();

    // Custom winter sky dome shader with richer Rayleigh zenith contrast, HDR sun & atmospheric cirrus
    const skyGeo = new THREE.SphereGeometry(420, 40, 28);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x0b43a8) },
        uHorizonColor: { value: new THREE.Color(0x9ed6fa) },
        uSunDir: { value: new THREE.Vector3(0.45, 0.55, -0.5).normalize() },
        uSunColor: { value: new THREE.Color(0xfff1cc) },
        uAurora: { value: 0.0 },
        uTime: { value: 0.0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uAurora;
        uniform float uTime;
        varying vec3 vWorldDir;

        float cloudWave(vec2 uv) {
          float n = sin(uv.x * 2.1 + sin(uv.y * 1.7)) * 0.5
                  + cos(uv.y * 3.4 - uv.x * 1.3) * 0.3
                  + sin((uv.x + uv.y) * 5.2) * 0.2;
          return n * 0.5 + 0.5;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y * 1.24 + 0.04, 0.0, 1.0);
          // Richer deep-alpine zenith contrast with luminous horizon scatter
          vec3 deepZenith = uTopColor * vec3(0.84, 0.88, 1.04);
          vec3 col = mix(uHorizonColor, deepZenith, pow(h, 0.54));

          // Layered alpine horizon scattering band
          float horizonBand = exp(-abs(dir.y) * 9.5);
          col = mix(col, uHorizonColor * 1.16, horizonBand * 0.52);

          // Crisp HDR sun disk, warm Mie corona & radial crepuscular sun shafts (triggers subtle selective bloom)
          vec3 sDir = normalize(uSunDir);
          float sunAmt = max(dot(dir, sDir), 0.0);
          float rayAngle = atan(dir.y - sDir.y, dir.x - sDir.x);
          float crepuscular = (0.55 + 0.45 * sin(rayAngle * 7.0 + uTime * 0.25) * cos(rayAngle * 4.0 - uTime * 0.18));
          col += uSunColor * pow(sunAmt, 3.2) * (0.24 + 0.18 * crepuscular);
          col += uSunColor * pow(sunAmt, 26.0) * 0.62;
          col += uSunColor * smoothstep(0.9945, 0.9992, sunAmt) * 1.55;

          // Subtle high-altitude drifting alpine cirrus clouds catching sunlit silver-gold edges
          if (dir.y > 0.04) {
            vec2 cUv = dir.xz / (dir.y + 0.32) * 1.55 + vec2(uTime * 0.012, -uTime * 0.006);
            float c1 = cloudWave(cUv);
            float c2 = cloudWave(cUv * 2.25 + vec2(3.7, -1.9));
            float c3 = cloudWave(cUv * 4.4 - vec2(1.4, 2.8));
            float cloudMask = smoothstep(0.54, 0.85, c1 * 0.55 + c2 * 0.30 + c3 * 0.15)
                            * smoothstep(0.04, 0.22, dir.y)
                            * (1.0 - smoothstep(0.60, 0.92, dir.y));
            vec3 cloudCol = mix(uHorizonColor * 1.10, uSunColor * 1.24, 0.38 + pow(sunAmt, 2.6) * 0.58);
            col = mix(col, cloudCol, cloudMask * (0.42 - uAurora * 0.24));
          }

          // Optional shimmering aurora curtain in twilight levels
          if (uAurora > 0.01 && dir.y > 0.06) {
            float wave = sin(dir.x * 5.0 + uTime * 0.55) * 0.5 + sin(dir.x * 11.0 - uTime * 0.9) * 0.25;
            float band = exp(-pow((dir.y - 0.34 - wave * 0.07) * 8.5, 2.0));
            float shimmer = 0.65 + 0.35 * sin(dir.x * 16.0 + uTime * 1.4);
            vec3 auroraCol = mix(vec3(0.14, 1.10, 0.72), vec3(0.28, 0.78, 1.18), clamp(dir.y * 1.8, 0.0, 1.0));
            col += auroraCol * band * shimmer * uAurora * 0.85;
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyDome);

    // Volumetric-style alpine sunbeam shafts streaming across the valley per biome (HDR tinted for crisp bloom glow)
    this.sunbeamGroup = new THREE.Group();
    this.sunbeamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(0xfff2c2) },
        uIntensity: { value: 0.24 },
        uTime: { value: 0.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uIntensity;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          // Soft horizontal beam core + smooth top-to-bottom volumetric dissipation
          float horiz = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265);
          horiz = pow(horiz, 2.2);
          float vert = smoothstep(0.0, 0.30, vUv.y) * (1.0 - smoothstep(0.66, 1.0, vUv.y));
          float shimmer = 0.84 + 0.16 * sin(vUv.x * 9.0 + uTime * 0.55) * cos(vUv.y * 4.5 - uTime * 0.35);
          float alpha = horiz * vert * shimmer * uIntensity;
          if (alpha <= 0.002) discard;
          gl_FragColor = vec4(uColor * 1.32, alpha);
        }
      `,
    });

    const beamSpecs: Array<[number, number, number, number, number, number]> = [
      [-18, 28, -86, 18, 72, -0.34],
      [-5, 31, -108, 22, 78, -0.30],
      [9, 29, -94, 17, 70, -0.36],
      [22, 32, -118, 24, 82, -0.32],
      [-28, 30, -124, 20, 76, -0.35],
    ];
    for (const [bx, by, bz, bw, bh, tiltZ] of beamSpecs) {
      const bGeo = new THREE.PlaneGeometry(bw, bh);
      const beam = new THREE.Mesh(bGeo, this.sunbeamMat);
      beam.position.set(bx, by, bz);
      beam.rotation.z = tiltZ;
      beam.rotation.y = 0.08;
      beam.frustumCulled = false;
      this.sunbeamGroup.add(beam);
    }
    this.scene.add(this.sunbeamGroup);
  }

  private applyAlpineRimShader(
    mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
    cacheKey: string,
    rimStrength = 0.26,
    rimPower = 2.8,
    sssStrength = 0.14,
  ): void {
    mat.customProgramCacheKey = () => cacheKey;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uRimSunDir = this.rimSunDirUniform;
      shader.uniforms.uRimColor = this.rimColorUniform;
      shader.uniforms.uRimStrength = { value: rimStrength };
      shader.uniforms.uRimPower = { value: rimPower };
      shader.uniforms.uSssStrength = { value: sssStrength };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vRimWorldPos;
          varying vec3 vRimWorldNormal;`,
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vRimWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vRimWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uRimSunDir;
          uniform vec3 uRimColor;
          uniform float uRimStrength;
          uniform float uRimPower;
          uniform float uSssStrength;
          varying vec3 vRimWorldPos;
          varying vec3 vRimWorldNormal;`,
        )
        .replace(
          '#include <dithering_fragment>',
          `{
            vec3 rN = normalize(vRimWorldNormal);
            vec3 rV = normalize(cameraPosition - vRimWorldPos);
            vec3 rSun = normalize(uRimSunDir);
            float ndv = max(dot(rN, rV), 0.0);
            float fresnel = pow(max(1.0 - ndv, 1e-4), uRimPower);
            // Backlight + top-sky grazing rim so characters, snowballs & obstacles pop cleanly
            float sunWrap = max(dot(rN, rSun) * 0.5 + 0.5, 0.0);
            float backScatter = pow(max(dot(-rV, rSun), 0.0), 2.5);
            float skyLift = clamp(rN.y * 0.5 + 0.5, 0.0, 1.0);
            gl_FragColor.rgb += uRimColor * fresnel * (0.42 + 0.58 * skyLift) * uRimStrength;
            gl_FragColor.rgb += mix(vec3(0.76, 0.92, 1.05), vec3(1.06, 0.98, 0.88), backScatter)
                              * sunWrap * fresnel * uSssStrength;
          }
          #include <dithering_fragment>`,
        );
    };
  }

  private setupTexturesAndMaterials(): void {
    const loader = new THREE.TextureLoader();
    const maxAniso = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());

    const loadTiled = (url: string, isColor: boolean, repeatX: number, repeatY: number): THREE.Texture => {
      const tex = loader.load(url);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      tex.anisotropy = maxAniso;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      if (isColor) {
        tex.colorSpace = THREE.SRGBColorSpace;
      }
      return tex;
    };

    this.snowTex = loadTiled('assets/textures/snow_terrain.webp', true, SNOW_REPEAT_X, SNOW_REPEAT_Y);
    this.snowNorm = loadTiled('assets/textures/snow_terrain_normal.webp', false, SNOW_REPEAT_X, SNOW_REPEAT_Y);
    this.snowRough = loadTiled('assets/textures/snow_terrain_roughness.webp', false, SNOW_REPEAT_X, SNOW_REPEAT_Y);

    this.iceTex = loadTiled('assets/textures/ice_surface.webp', true, 2, 3);
    this.iceNorm = loadTiled('assets/textures/ice_surface_normal.webp', false, 2, 3);
    this.iceRough = loadTiled('assets/textures/ice_surface_roughness.webp', false, 2, 3);

    this.snowballTex = loadTiled('assets/textures/snowball_albedo.webp', true, 2, 2);
    this.snowballNorm = loadTiled('assets/textures/snowball_normal.webp', false, 2, 2);
    this.snowballRough = loadTiled('assets/textures/snowball_roughness.webp', false, 2, 2);

    this.alpineRockTex = loadTiled('assets/textures/alpine_rock.webp', true, 18, 9);
    this.alpineRockNorm = loadTiled('assets/textures/alpine_rock_normal.webp', false, 18, 9);
    this.alpineRockRough = loadTiled('assets/textures/alpine_rock_roughness.webp', false, 18, 9);

    this.sledWoodTex = loadTiled('assets/textures/sled_wood.webp', true, 1.5, 2.5);
    this.sledWoodNorm = loadTiled('assets/textures/sled_wood_normal.webp', false, 1.5, 2.5);
    this.sledWoodRough = loadTiled('assets/textures/sled_wood_roughness.webp', false, 1.5, 2.5);

    this.brushedMetalNorm = loadTiled('assets/textures/brushed_metal_normal.webp', false, 2, 4);
    this.brushedMetalRough = loadTiled('assets/textures/brushed_metal_roughness.webp', false, 2, 4);

    this.pineBarkNorm = loadTiled('assets/textures/pine_bark_normal.webp', false, 2, 4);
    this.pineBarkRough = loadTiled('assets/textures/pine_bark_roughness.webp', false, 2, 4);

    this.pineNeedlesNorm = loadTiled('assets/textures/pine_needles_normal.webp', false, 3, 3);
    this.pineNeedlesRough = loadTiled('assets/textures/pine_needles_roughness.webp', false, 3, 3);

    // Sculpted bumpy snowball geometry (organic compacted sphere)
    const sbGeo = new THREE.IcosahedronGeometry(1.0, 4);
    const pos = sbGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const lump =
        1.0 +
        0.055 * Math.sin(vx * 5.2 + vy * 3.7) +
        0.04 * Math.cos(vz * 6.1 - vy * 4.3) +
        0.02 * Math.sin((vx + vz) * 11.0);
      pos.setXYZ(i, vx * lump, vy * lump, vz * lump);
    }
    sbGeo.computeVertexNormals();
    this.snowballGeo = sbGeo;

    this.snowballMat = new THREE.MeshPhysicalMaterial({
      map: this.snowballTex,
      normalMap: this.snowballNorm,
      normalScale: new THREE.Vector2(1.48, 1.48),
      roughnessMap: this.snowballRough,
      roughness: 0.68,
      metalness: 0.02,
      clearcoat: 0.22,
      clearcoatRoughness: 0.34,
      sheen: 0.38,
      sheenRoughness: 0.52,
      sheenColor: new THREE.Color(0xc8eeff),
      color: 0xffffff,
    });
    this.applyAlpineRimShader(this.snowballMat, 'alpine-rim-snowball-v1', 0.34, 2.5, 0.22);

    // Glossy 3D ice patch slab (beveled rounded oval)
    const shape = new THREE.Shape();
    shape.absellipse(0, 0, 1.0, 1.0, 0, Math.PI * 2, false, 0);
    const iceGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.08,
      bevelSegments: 3,
      curveSegments: 28,
    });
    iceGeo.rotateX(-Math.PI / 2);
    this.icePatchGeo = iceGeo;

    this.icePatchMat = new THREE.MeshPhysicalMaterial({
      map: this.iceTex,
      normalMap: this.iceNorm,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: this.iceRough,
      color: 0xb2f2ff,
      roughness: 0.05,
      metalness: 0.04,
      ior: 1.31,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      sheen: 0.45,
      sheenRoughness: 0.25,
      sheenColor: new THREE.Color(0xa5f3fc),
      reflectivity: 1.0,
      envMapIntensity: 1.95,
      transparent: true,
      opacity: 0.91,
    });
    this.applyAlpineRimShader(this.icePatchMat, 'alpine-rim-ice-v1', 0.28, 2.4, 0.14);

    this.shiftingIcePatchMat = new THREE.MeshPhysicalMaterial({
      map: this.iceTex,
      normalMap: this.iceNorm,
      normalScale: new THREE.Vector2(1.12, 1.12),
      roughnessMap: this.iceRough,
      color: 0x7ce8ff,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.42,
      roughness: 0.04,
      metalness: 0.08,
      ior: 1.33,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      sheen: 0.5,
      sheenRoughness: 0.22,
      sheenColor: new THREE.Color(0x67e8f9),
      reflectivity: 1.0,
      envMapIntensity: 2.1,
      transparent: true,
      opacity: 0.93,
    });
    this.applyAlpineRimShader(this.shiftingIcePatchMat, 'alpine-rim-ice-v1', 0.32, 2.4, 0.16);

    // Sculpted 3D snow kicker ramp geometry (smooth curved ski-jump profile)
    const rampL = 5.6;
    const rampH = 1.42;
    const rampW = 3.4;
    const rampShape = new THREE.Shape();
    rampShape.moveTo(0, 0);
    const steps = 18;
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      rampShape.lineTo(u * rampL, rampH * Math.pow(u, 1.45));
    }
    rampShape.lineTo(rampL, 0);
    rampShape.closePath();

    const wedgeGeo = new THREE.ExtrudeGeometry(rampShape, {
      depth: rampW,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 3,
      curveSegments: 10,
    });
    wedgeGeo.translate(-rampL * 0.5, 0, -rampW * 0.5);
    wedgeGeo.rotateY(Math.PI / 2);
    wedgeGeo.computeVertexNormals();
    this.rampWedgeGeo = wedgeGeo;

    this.rampMat = new THREE.MeshPhysicalMaterial({
      map: this.snowTex,
      normalMap: this.snowNorm,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: this.snowRough,
      color: 0xeef8ff,
      roughness: 0.40,
      metalness: 0.04,
      clearcoat: 0.24,
      clearcoatRoughness: 0.26,
    });

    this.rampRailGeo = new THREE.BoxGeometry(0.22, 0.28, rampL * 0.94);
    this.rampRailMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      normalMap: this.brushedMetalNorm,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: this.brushedMetalRough,
      roughness: 0.22,
      metalness: 0.48,
      emissive: 0x0284c7,
      emissiveIntensity: 0.62,
    });

    this.rampMegaRailMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      normalMap: this.brushedMetalNorm,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: this.brushedMetalRough,
      roughness: 0.18,
      metalness: 0.62,
      emissive: 0xd946ef,
      emissiveIntensity: 0.92,
    });

    this.rampStripeGeo = new THREE.BoxGeometry(rampW * 0.72, 0.06, 0.38);
    this.rampStripeMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      roughness: 0.22,
      metalness: 0.35,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.88,
    });

    // Sculpted 3D U-shaped Snow Halfpipe geometry (flat central trough + smooth concave quarter-pipe walls + sloped snow decks + entry/exit tapers)
    const hpLen = 26.0;
    const hpHalfL = hpLen * 0.5;
    const hpFlatHalfW = 2.5;
    const hpWallSpan = 4.3;
    const hpOuterHalfW = hpFlatHalfW + hpWallSpan; // 6.8m
    const hpDeckW = 1.5; // solid snow outer shoulders so walls look sculpted into the mountain
    const hpWallH = 3.65;
    const hpEndTaper = 3.2;
    const hpSegX = 36;
    const hpSegZ = 24;
    const hpTotalW = (hpOuterHalfW + hpDeckW) * 2;
    const hpGeo = new THREE.PlaneGeometry(hpTotalW, hpLen, hpSegX, hpSegZ);
    hpGeo.rotateX(-Math.PI / 2);
    const hpPos = hpGeo.attributes.position;
    for (let i = 0; i < hpPos.count; i++) {
      const vx = hpPos.getX(i);
      const vz = hpPos.getZ(i);
      const absX = Math.abs(vx);
      const distFromEnd = hpHalfL - Math.abs(vz);
      const endFactor = THREE.MathUtils.smoothstep(distFromEnd, 0, hpEndTaper);
      let y = 0.02;
      if (absX > hpFlatHalfW && absX <= hpOuterHalfW) {
        const u = (absX - hpFlatHalfW) / hpWallSpan;
        y = 0.02 + hpWallH * Math.pow(u, 1.85) * endFactor;
      } else if (absX > hpOuterHalfW) {
        // Outer snow shoulder tapers cleanly down into the slope snowbank
        const d = (absX - hpOuterHalfW) / hpDeckW;
        y = 0.02 + hpWallH * (1 - d * d) * endFactor;
      }
      hpPos.setY(i, y);
    }
    hpGeo.computeVertexNormals();
    this.halfpipeGeo = hpGeo;

    // Bright festival coping rail running along both upper halfpipe lips
    this.halfpipeCopingGeo = new THREE.CylinderGeometry(0.14, 0.14, hpLen - hpEndTaper * 1.6, 12);
    this.halfpipeCopingGeo.rotateX(Math.PI / 2);
    this.halfpipeCopingMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      normalMap: this.brushedMetalNorm,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap: this.brushedMetalRough,
      roughness: 0.2,
      metalness: 0.65,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.95,
    });

    // Painted blue/gold park transition stripe along the lower halfpipe curve
    this.halfpipeStripeGeo = new THREE.BoxGeometry(0.28, 0.08, hpLen - hpEndTaper * 1.4);
    this.halfpipeStripeMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.26,
      metalness: 0.3,
      emissive: 0xd946ef,
      emissiveIntensity: 0.72,
    });

    this.halfpipePennantPoleGeo = new THREE.CylinderGeometry(0.055, 0.065, 2.2, 8);
    this.halfpipePennantFlagGeo = new THREE.ConeGeometry(0.42, 1.15, 3);
    this.halfpipePennantFlagGeo.rotateZ(-Math.PI / 2);
    this.halfpipePennantMatA = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      roughness: 0.45,
      emissive: 0xe11d48,
      emissiveIntensity: 0.55,
    });
    this.halfpipePennantMatB = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.38,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.62,
    });

    // Celebratory 10x Combo Aerial Parachute Banner shared geometries & materials
    this.bannerClothGeo = new THREE.PlaneGeometry(7.8, 2.35, 10, 2);
    this.bannerPoleGeo = new THREE.CylinderGeometry(0.06, 0.06, 8.2, 8);
    this.bannerPoleGeo.rotateZ(Math.PI / 2);
    this.bannerPoleMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.24,
      metalness: 0.78,
      emissive: 0xd97706,
      emissiveIntensity: 0.42,
    });
    this.bannerChuteGeo = new THREE.SphereGeometry(
      2.35,
      18,
      10,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.52,
    );
    this.bannerChuteMats = [
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        roughness: 0.42,
        emissive: 0xe11d48,
        emissiveIntensity: 0.45,
        side: THREE.DoubleSide,
      }),
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        roughness: 0.42,
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
        side: THREE.DoubleSide,
      }),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        roughness: 0.38,
        emissive: 0xd97706,
        emissiveIntensity: 0.45,
        side: THREE.DoubleSide,
      }),
    ];
    this.bannerCordGeo = new THREE.CylinderGeometry(0.025, 0.025, 3.6, 6);
    this.bannerCordMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.6,
    });

    // Shared geometries & materials for Collapsing Ice Bridges
    this.chasmBedGeo = new THREE.PlaneGeometry(1.0, 1.0);
    this.chasmBedGeo.rotateX(-Math.PI / 2);
    this.chasmBedMat = new THREE.MeshStandardMaterial({
      color: 0x071a33,
      roughness: 0.85,
      metalness: 0.1,
      emissive: 0x041226,
      emissiveIntensity: 0.45,
    });

    this.chasmRimGeo = new THREE.BoxGeometry(1.0, 0.34, 0.65);
    this.chasmRimMat = new THREE.MeshStandardMaterial({
      map: this.snowTex,
      normalMap: this.snowNorm,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: this.snowRough,
      color: 0xd9f1ff,
      roughness: 0.45,
      metalness: 0.08,
    });

    this.bridgeSlabGeo = new THREE.BoxGeometry(1.0, 0.24, 1.0);
    this.bridgeSlabMat = new THREE.MeshPhysicalMaterial({
      map: this.iceTex,
      normalMap: this.iceNorm,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: this.iceRough,
      color: 0x99f1ff,
      roughness: 0.08,
      metalness: 0.06,
      ior: 1.31,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.65,
      emissive: 0x0284c7,
      emissiveIntensity: 0.32,
      transparent: true,
      opacity: 0.88,
    });

    this.bridgeCrackGeo = new THREE.BoxGeometry(1.0, 0.05, 0.12);
    this.bridgeCrackMat = new THREE.MeshStandardMaterial({
      color: 0xe0faff,
      roughness: 0.18,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.15,
    });

    this.bridgePylonGeo = new THREE.CylinderGeometry(0.14, 0.22, 1.85, 8);
    this.bridgePylonMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.18,
      metalness: 0.32,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.05,
    });

    // Shared geometries & materials for Fallen Pine Obstacles
    this.fallenTrunkGeo = new THREE.CylinderGeometry(0.42, 0.56, 1.0, 16);
    this.fallenTrunkGeo.rotateZ(Math.PI / 2);
    this.fallenBarkMat = new THREE.MeshStandardMaterial({
      map: this.sledWoodTex,
      normalMap: this.pineBarkNorm,
      normalScale: new THREE.Vector2(1.55, 1.55),
      roughnessMap: this.pineBarkRough,
      color: 0x6b452a,
      roughness: 0.92,
      metalness: 0.02,
      emissive: 0x1c0f08,
      emissiveIntensity: 0.12,
    });

    this.fallenWoodCoreGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.08, 14);
    this.fallenWoodCoreGeo.rotateZ(Math.PI / 2);
    this.fallenWoodCoreMat = new THREE.MeshStandardMaterial({
      map: this.sledWoodTex,
      normalMap: this.sledWoodNorm,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.sledWoodRough,
      color: 0xe2bc8e,
      roughness: 0.72,
      metalness: 0.02,
      emissive: 0x452b12,
      emissiveIntensity: 0.18,
    });

    this.fallenSnowCapGeo = new THREE.BoxGeometry(0.92, 0.24, 0.64);
    this.fallenSnowMat = new THREE.MeshStandardMaterial({
      map: this.snowTex,
      normalMap: this.snowNorm,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: this.snowRough,
      color: 0xf4faff,
      roughness: 0.54,
      metalness: 0.03,
    });

    this.fallenBoughGeo = new THREE.ConeGeometry(0.76, 1.9, 9);
    this.fallenBoughGeo.rotateZ(-Math.PI / 2);
    this.fallenPineMat = new THREE.MeshStandardMaterial({
      color: 0x195232,
      normalMap: this.pineNeedlesNorm,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: this.pineNeedlesRough,
      roughness: 0.72,
      metalness: 0.02,
      emissive: 0x081e12,
      emissiveIntensity: 0.14,
    });
  }

  private setupTerrainAndMountains(): void {
    // High-resolution sculpted snow slope with smooth wind-carved side banks and subtle drift contours
    const geo = new THREE.PlaneGeometry(116, SLOPED_GROUND_LENGTH, 72, 76);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const absX = Math.abs(x);
      let y = 0;
      if (absX > 11.2) {
        const bank = (absX - 11.2) * 0.35;
        const ripple =
          Math.sin(z * 0.085 + x * 0.22) * 0.58 +
          Math.cos(z * 0.19 - x * 0.34) * 0.22;
        y = Math.min(12.2, bank * bank * 0.092 + bank * 0.66 + ripple);
      } else {
        // Subtle wind-carved powder undulations across the groomed ski run
        y = Math.sin(x * 0.42) * 0.035 + Math.cos(z * 0.16 + x * 0.28) * 0.018;
      }
      pos.setY(i, y);
    }
    geo.computeVertexNormals();

    this.terrainMat = new THREE.MeshPhysicalMaterial({
      map: this.snowTex,
      normalMap: this.snowNorm,
      normalScale: new THREE.Vector2(1.58, 1.58),
      roughnessMap: this.snowRough,
      roughness: 0.50,
      metalness: 0.03,
      clearcoat: 0.28,
      clearcoatRoughness: 0.24,
      sheen: 0.42,
      sheenRoughness: 0.52,
      sheenColor: new THREE.Color(0xd2f0ff),
      color: 0xffffff,
    });
    this.terrainMat.customProgramCacheKey = () => 'snow-crystalline-glint-v5';
    this.terrainMat.onBeforeCompile = (shader) => {
      shader.uniforms.uSparkleTime = this.snowSparkleTime;
      shader.uniforms.uSparkleSunDir = this.snowSparkleSunDir;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vSnowWorldPos;
          varying vec3 vSnowWorldNormal;`,
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vSnowWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vSnowWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uSparkleTime;
          uniform vec3 uSparkleSunDir;
          varying vec3 vSnowWorldPos;
          varying vec3 vSnowWorldNormal;

          vec2 snowHash2(vec2 p) {
            vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
            p3 += dot(p3, p3.yzx + 33.33);
            return fract((p3.xx + p3.yz) * p3.zy);
          }

          // Pure pinpoint circular micro-facet ice-crystal sparkle (no blocky squares or crossbars)
          vec3 crystalGlintLayer(vec2 worldXZ, float scale, vec3 viewDirW, vec3 sunDirW, float timeSec) {
            vec2 g = worldXZ * scale;
            vec2 id = floor(g);
            vec2 f = fract(g);
            vec2 rnd = snowHash2(id);
            vec2 rnd2 = snowHash2(id + 53.7);
            // Keep crystal center well inside cell interior so Gaussian pinpoint never clips
            vec2 center = 0.24 + 0.52 * rnd;
            vec2 delta = f - center;
            float distSq = dot(delta, delta);
            float pinpoint = exp(-distSq * 170.0);

            // Micro-facet normal per crystal for crisp view-dependent sun flash
            vec3 facetN = normalize(vec3((rnd2.x - 0.5) * 1.42, 1.0, (rnd2.y - 0.5) * 1.42));
            vec3 halfV = normalize(viewDirW + sunDirW);
            float spec = pow(max(dot(facetN, halfV), 0.0), 58.0);
            float twinkle = 0.48 + 0.52 * sin(timeSec * 5.8 + rnd.x * 62.83 + rnd2.y * 19.0);
            float sparsity = step(0.48, rnd2.x);
            float intensity = pinpoint * smoothstep(0.22, 0.86, spec * twinkle) * sparsity;

            // Subtle diamond-ice prismatic tint variation (cool glacier cyan to warm sunlit sparkle)
            vec3 prismTint = mix(vec3(0.86, 1.12, 1.35), vec3(1.28, 1.18, 0.98), rnd.y);
            return prismTint * intensity;
          }`,
        )
        .replace(
          '#include <dithering_fragment>',
          `{
            vec3 toCam = cameraPosition - vSnowWorldPos;
            float camDist = length(toCam);
            vec3 viewDirW = toCam / max(camDist, 0.001);
            vec3 sunDirW = normalize(uSparkleSunDir);
            vec3 snowN = normalize(vSnowWorldNormal);

            // Directional raking sastrugi wind-carved snow ridge relief + ultra-fine powder micro-grain
            float s1 = sin(vSnowWorldPos.x * 0.78 + sin(vSnowWorldPos.z * 0.16) * 1.65)
                     * cos(vSnowWorldPos.z * 0.24 - vSnowWorldPos.x * 0.36);
            float s2 = sin(vSnowWorldPos.x * 1.85 - vSnowWorldPos.z * 0.52) * 0.45;
            float microGrain = sin(vSnowWorldPos.x * 8.4 + vSnowWorldPos.z * 6.2)
                             * cos(vSnowWorldPos.z * 9.6 - vSnowWorldPos.x * 7.1) * 0.16;
            float driftWave = s1 * 0.68 + s2 * 0.24 + microGrain;
            float driftFade = 1.0 - smoothstep(22.0, 104.0, camDist);
            vec3 ridgeTint = mix(vec3(0.90, 0.95, 1.05), vec3(1.04, 1.02, 0.99), driftWave * 0.5 + 0.5);
            gl_FragColor.rgb *= mix(vec3(1.0), ridgeTint, 0.66 * driftFade);

            // Subsurface-style alpine snow sheen: cool turquoise Fresnel + warm sunlit forward-scatter
            float fresnel = pow(max(1.0 - max(dot(snowN, viewDirW), 0.0), 1e-4), 2.8);
            float forwardScatter = pow(max(dot(-viewDirW, sunDirW), 0.0), 3.0);
            gl_FragColor.rgb += vec3(0.11, 0.26, 0.44) * fresnel * 0.19 * driftFade;
            gl_FragColor.rgb += vec3(0.24, 0.20, 0.14) * forwardScatter * fresnel * 0.22 * driftFade;

            // Shadow-aware sunlit gating so crystals only sparkle in direct sun, never inside shadows
            float litLuma = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
            float sunLitMask = smoothstep(0.46, 0.80, litLuma);

            // Triple-frequency micro-crystalline diamond-dust glints (HDR-boosted for crisp selective bloom)
            float nearFade = 1.0 - smoothstep(14.0, 58.0, camDist);
            vec3 ultraFine = crystalGlintLayer(vSnowWorldPos.xz, 28.0, viewDirW, sunDirW, uSparkleTime * 1.22);
            vec3 fineGlint = crystalGlintLayer(vSnowWorldPos.xz + vec2(7.3, 13.1), 16.5, viewDirW, sunDirW, uSparkleTime * 0.96);
            vec3 midGlint = crystalGlintLayer(vSnowWorldPos.xz + vec2(19.7, 5.4), 10.6, viewDirW, sunDirW, uSparkleTime * 0.78);
            vec3 totalGlint = (ultraFine * 1.18 + fineGlint * 0.90 + midGlint * 0.52) * nearFade * sunLitMask;
            gl_FragColor.rgb += totalGlint * 1.38;
          }
          #include <dithering_fragment>`,
        );
    };

    this.terrainMesh = new THREE.Mesh(geo, this.terrainMat);
    this.terrainMesh.receiveShadow = true;
    this.scene.add(this.terrainMesh);

    // High-resolution photorealistic alpine mountain range with 6-octave ridged fBM crags & layered aerial haze
    this.mountainGroup = new THREE.Group();

    const mountainMat = new THREE.MeshStandardMaterial({
      map: this.alpineRockTex,
      normalMap: this.alpineRockNorm,
      normalScale: new THREE.Vector2(1.85, 1.85),
      roughnessMap: this.alpineRockRough,
      roughness: 0.84,
      metalness: 0.05,
      vertexColors: true,
      flatShading: false,
    });
    mountainMat.customProgramCacheKey = () => 'alpine-mountain-pbr-v3';
    mountainMat.onBeforeCompile = (shader) => {
      shader.uniforms.uMountainFog = this.mountainFogUniform;
      shader.uniforms.uMtnSunDir = this.mountainSunDirUniform;
      shader.uniforms.uMtnSunColor = this.mountainSunColorUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vMtnWorldNormal;
          varying vec3 vMtnWorldPos;`,
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vMtnWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vMtnWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uMountainFog;
          uniform vec3 uMtnSunDir;
          uniform vec3 uMtnSunColor;
          varying vec3 vMtnWorldNormal;
          varying vec3 vMtnWorldPos;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // Blend dark striated alpine granite on steep crags with crisp sunlit snow on ledges & sharp arêtes
          float mSlope = clamp(vMtnWorldNormal.y, 0.0, 1.0);
          float mAlt = clamp((vMtnWorldPos.y + 4.0) / 76.0, 0.0, 1.0);
          float mStrata = sin(vMtnWorldPos.y * 0.54 + vMtnWorldPos.x * 0.11) * 0.10
                        + cos(vMtnWorldPos.z * 0.16 - vMtnWorldPos.y * 0.32) * 0.07;
          float snowMask = smoothstep(0.48, 0.70, mSlope + mAlt * 0.24 + mStrata);
          // Deep weathered alpine slate granite cliff faces contrasting crisply against sunlit summit snow
          vec3 graniteTint = vec3(0.20, 0.27, 0.40);
          vec3 alpineSnow = vec3(0.98, 1.00, 1.05);
          diffuseColor.rgb = mix(diffuseColor.rgb * graniteTint, alpineSnow, snowMask);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float rSlope = clamp(vMtnWorldNormal.y, 0.0, 1.0);
          float rAlt = clamp((vMtnWorldPos.y + 4.0) / 76.0, 0.0, 1.0);
          float rSnow = smoothstep(0.48, 0.70, rSlope + rAlt * 0.24);
          roughnessFactor = mix(roughnessFactor, 0.42, rSnow);`,
        )
        .replace(
          '#include <dithering_fragment>',
          `{
            vec3 mN = normalize(vMtnWorldNormal);
            vec3 mToCam = cameraPosition - vMtnWorldPos;
            float mDist = length(mToCam);
            vec3 mV = mToCam / max(mDist, 0.001);
            vec3 mSun = normalize(uMtnSunDir);

            // Crisp sunlit arête rim / alpine alpenglow separating sharp peaks cleanly from the sky
            float sunFacing = max(dot(mN, mSun), 0.0);
            float ridgeRim = pow(max(1.0 - max(dot(mN, mV), 0.0), 1e-4), 2.4) * (0.28 + 0.72 * sunFacing);
            float summitMask = smoothstep(10.0, 56.0, vMtnWorldPos.y);
            gl_FragColor.rgb += uMtnSunColor * ridgeRim * (0.20 + 0.26 * summitMask);

            // Multi-layer atmospheric depth: dense low-valley mist + mid-range blue-shift + distant peak aerial haze
            float valleyMist = (1.0 - smoothstep(-2.0, 22.0, vMtnWorldPos.y)) * smoothstep(55.0, 180.0, mDist);
            float midHaze = smoothstep(105.0, 260.0, mDist) * (1.0 - summitMask * 0.46);
            float farHaze = smoothstep(230.0, 380.0, mDist) * (1.0 - summitMask * 0.25);
            vec3 mistTint = mix(uMountainFog * 1.06, uMountainFog * vec3(0.84, 0.93, 1.10), 0.5);
            vec3 farTint = mix(uMountainFog * vec3(0.82, 0.91, 1.12), uMtnSunColor * 0.82, 0.16);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, mistTint, clamp(valleyMist * 0.44 + midHaze * 0.38, 0.0, 0.62));
            gl_FragColor.rgb = mix(gl_FragColor.rgb, farTint, clamp(farHaze * 0.48, 0.0, 0.52));
          }
          #include <dithering_fragment>`,
        );
    };

    // Deterministic 2D value noise + 6-octave ridged fBM for razor-sharp alpine peaks, arêtes & couloirs
    const hash2D = (ix: number, iz: number, seed: number): number => {
      const n = Math.sin(ix * 127.1 + iz * 311.7 + seed * 74.7) * 43758.5453123;
      return n - Math.floor(n);
    };
    const valueNoise2D = (x: number, z: number, seed: number): number => {
      const ix = Math.floor(x);
      const iz = Math.floor(z);
      const fx = x - ix;
      const fz = z - iz;
      const ux = fx * fx * (3 - 2 * fx);
      const uz = fz * fz * (3 - 2 * fz);
      const a = hash2D(ix, iz, seed);
      const b = hash2D(ix + 1, iz, seed);
      const c = hash2D(ix, iz + 1, seed);
      const d = hash2D(ix + 1, iz + 1, seed);
      return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
    };
    const ridgedFbm = (x: number, z: number, seed: number): number => {
      let sum = 0;
      let amp = 0.54;
      let freq = 1.0;
      let weight = 1.0;
      for (let oct = 0; oct < 6; oct++) {
        const n = valueNoise2D(x * freq, z * freq, seed + oct * 19.3);
        let r = 1.0 - Math.abs(n * 2.0 - 1.0);
        r = Math.pow(r, 2.15) * weight;
        weight = Math.max(0.26, Math.min(1.0, r * 1.72));
        sum += r * amp;
        freq *= 2.06;
        amp *= 0.45;
      }
      return sum;
    };

    const buildMountainMassif = (
      width: number,
      depth: number,
      maxHeight: number,
      seedOffset: number,
      segX: number,
      segZ: number,
    ): THREE.Mesh => {
      const mGeo = new THREE.PlaneGeometry(width, depth, segX, segZ);
      mGeo.rotateX(-Math.PI / 2);
      const mPos = mGeo.attributes.position;
      const colors = new Float32Array(mPos.count * 3);

      for (let i = 0; i < mPos.count; i++) {
        const vx = mPos.getX(i);
        const vz = mPos.getZ(i);
        const nx = vx / (width * 0.5);
        const nz = vz / (depth * 0.5);
        const envX = Math.max(0, 1 - Math.pow(Math.abs(nx), 2.15));
        const envZ = Math.max(0, 1 - Math.pow(Math.abs(nz), 1.9));
        const envelope = envX * envZ;

        // Sharp monumental alpine massifs with crisp sculpted crags & couloirs
        const fbm = ridgedFbm(vx * 0.014, vz * 0.016, seedOffset);
        const ridgeProfile = Math.pow(Math.max(0, fbm), 1.12);
        const macroMassif =
          0.30 * (0.55 + 0.45 * Math.cos(vx * 0.022 + seedOffset)) *
          (0.65 + 0.35 * Math.cos(vz * 0.028));
        const h = Math.max(0, envelope * (ridgeProfile * 0.92 + macroMassif) * maxHeight);
        mPos.setY(i, h - 4.5);

        // Rich ambient occlusion baked into vertex colors (valleys deeper cool-blue, summits crisp)
        const ao = 0.68 + 0.32 * Math.min(1, h / Math.max(1, maxHeight * 0.62));
        colors[i * 3] = ao;
        colors[i * 3 + 1] = ao;
        colors[i * 3 + 2] = Math.min(1.0, ao * 1.05);
      }
      mGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      mGeo.computeVertexNormals();
      return new THREE.Mesh(mGeo, mountainMat);
    };

    // Ultra-distant towering alpine cathedral spires (Layer 3 atmospheric depth backdrop)
    const farCathedralRange = buildMountainMassif(540, 140, 108, 22.7, 136, 44);
    farCathedralRange.position.set(0, 2, -315);
    this.mountainGroup.add(farCathedralRange);

    // Towering main alpine horizon range (Layer 2 crisp sculpted ridges)
    const backRange = buildMountainMassif(440, 155, 80, 1.4, 176, 72);
    backRange.position.set(0, 0, -230);
    this.mountainGroup.add(backRange);

    // Flanking monumental glacial peaks left & right
    const leftRange = buildMountainMassif(205, 120, 58, 4.1, 96, 54);
    leftRange.position.set(-132, 0, -155);
    leftRange.rotation.y = 0.52;
    this.mountainGroup.add(leftRange);

    const rightRange = buildMountainMassif(205, 120, 60, 7.3, 96, 54);
    rightRange.position.set(132, 0, -155);
    rightRange.rotation.y = -0.52;
    this.mountainGroup.add(rightRange);

    // Mid-distance snow-dusted rocky foothills framing the ski valley (Layer 1)
    const leftFoothill = buildMountainMassif(135, 86, 30, 11.2, 64, 36);
    leftFoothill.position.set(-76, -1.5, -108);
    leftFoothill.rotation.y = 0.78;
    this.mountainGroup.add(leftFoothill);

    const rightFoothill = buildMountainMassif(135, 86, 32, 15.8, 64, 36);
    rightFoothill.position.set(76, -1.5, -108);
    rightFoothill.rotation.y = -0.78;
    this.mountainGroup.add(rightFoothill);

    this.scene.add(this.mountainGroup);
  }

  private setupPlayerRoot(): void {
    this.playerRoot.add(this.playerVisual);

    // Grounded contact-shadow decal under the sled (fades smoothly during ramp jumps)
    const shadowGeo = new THREE.PlaneGeometry(1.75, 2.85);
    shadowGeo.rotateX(-Math.PI / 2);
    this.contactShadowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      uniforms: { uOpacity: { value: 0.46 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float d = length((vUv - 0.5) * 2.0);
          float alpha = (1.0 - smoothstep(0.18, 1.0, d)) * uOpacity;
          gl_FragColor = vec4(0.04, 0.08, 0.16, alpha);
        }
      `,
    });
    this.contactShadowMesh = new THREE.Mesh(shadowGeo, this.contactShadowMat);
    this.contactShadowMesh.position.set(0, 0.025, 0);
    this.scene.add(this.contactShadowMesh);

    // Translucent cyan-gold energy aura for Turbo Boost invincibility
    const auraGeo = new THREE.SphereGeometry(1.55, 18, 14);
    auraGeo.scale(0.85, 0.78, 1.38);
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0x3bf2ff,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      wireframe: false,
    });
    this.turboAuraMesh = new THREE.Mesh(auraGeo, auraMat);
    this.turboAuraMesh.position.set(0, 0.9, 0);
    this.turboAuraMesh.visible = false;
    this.playerRoot.add(this.turboAuraMesh);

    // Pulsing magenta-violet magnetic field ring for Magnetic Gift Puller
    const magGeo = new THREE.TorusGeometry(1.75, 0.065, 10, 32);
    magGeo.rotateX(Math.PI / 2);
    const magMat = new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.magnetAuraMesh = new THREE.Mesh(magGeo, magMat);
    this.magnetAuraMesh.position.set(0, 0.55, 0);
    this.magnetAuraMesh.visible = false;
    this.playerRoot.add(this.magnetAuraMesh);

    // Sturdy golden-cyan energy dome for Invincible Snow Plough Shield
    const ploughGeo = new THREE.SphereGeometry(1.72, 18, 14);
    ploughGeo.scale(0.95, 0.82, 1.48);
    const ploughMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ploughAuraMesh = new THREE.Mesh(ploughGeo, ploughMat);
    this.ploughAuraMesh.position.set(0, 0.88, -0.2);
    this.ploughAuraMesh.visible = false;
    this.playerRoot.add(this.ploughAuraMesh);

    this.scene.add(this.playerRoot);
  }

  private setupAvalancheBoss(): void {
    this.avalancheGroup.visible = false;

    // Sculpted jagged glacier-snow material for the colossal rolling boulder
    const bossCoreMat = new THREE.MeshStandardMaterial({
      map: this.snowballTex,
      normalMap: this.snowballNorm,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: this.snowballRough,
      roughness: 0.72,
      metalness: 0.06,
      color: 0xdceeff,
      emissive: 0x0b1f3a,
      emissiveIntensity: 0.16,
    });

    const bossWaveMat = new THREE.MeshStandardMaterial({
      map: this.snowballTex,
      normalMap: this.snowballNorm,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: this.snowballRough,
      roughness: 0.82,
      metalness: 0.03,
      color: 0xeef7ff,
      emissive: 0x102a4c,
      emissiveIntensity: 0.12,
    });

    const bossIceMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      roughness: 0.18,
      metalness: 0.25,
      emissive: 0x0284c7,
      emissiveIntensity: 0.42,
    });

    const bossRockMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.9,
      metalness: 0.05,
    });

    // Central colossal rolling snowball (sunken slightly so it churns violently along the slope without blocking the sled)
    this.avalancheCore = new THREE.Group();
    this.avalancheCore.position.set(0, 1.35, 0);

    const coreMesh = new THREE.Mesh(this.snowballGeo, bossCoreMat);
    coreMesh.scale.set(3.25, 2.25, 2.85);
    coreMesh.castShadow = true;
    coreMesh.receiveShadow = true;
    this.avalancheCore.add(coreMesh);

    // Embedded jagged ice crystals & alpine rocks protruding from the rolling snowball so rotation reads dramatically
    const spikeGeo = new THREE.ConeGeometry(0.45, 1.4, 5);
    const rockGeo = new THREE.DodecahedronGeometry(0.62, 0);
    for (let i = 0; i < 14; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 14);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const dir = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta),
      );
      const isIce = i % 2 === 0;
      const chunk = new THREE.Mesh(isIce ? spikeGeo : rockGeo, isIce ? bossIceMat : bossRockMat);
      chunk.position.set(dir.x * 3.0, dir.y * 2.55, dir.z * 2.75);
      chunk.lookAt(dir.clone().multiplyScalar(6));
      chunk.rotateX(Math.PI / 2);
      chunk.scale.setScalar(0.85 + (i % 3) * 0.24);
      chunk.castShadow = true;
      this.avalancheCore.add(chunk);
    }

    this.avalancheGroup.add(this.avalancheCore);

    // Towering flanking avalanche snow-wave crests framing both sides of the slope
    const lobeSpecs: Array<[number, number, number, number, number]> = [
      [-3.8, 2.35, 0.75, 2.55, 1.0],
      [3.8, 2.35, 0.75, 2.55, 1.05],
      [-6.8, 3.6, 1.15, 3.15, 0.88],
      [6.8, 3.6, 1.15, 3.15, 0.92],
      [-9.8, 4.9, 1.45, 3.65, 0.78],
      [9.8, 4.9, 1.45, 3.65, 0.82],
    ];
    for (let i = 0; i < lobeSpecs.length; i++) {
      const [lx, ly, lz, scale, speed] = lobeSpecs[i];
      const lobe = new THREE.Mesh(this.snowballGeo, bossWaveMat);
      lobe.position.set(lx, ly, lz);
      lobe.scale.set(scale * 1.08, scale * 1.16, scale);
      lobe.castShadow = true;
      lobe.receiveShadow = true;
      this.avalancheGroup.add(lobe);
      this.avalancheLobes.push({
        mesh: lobe,
        baseY: ly,
        phase: i * 1.15,
        speed,
      });
    }

    // Churning foaming snow puffs along the leading edge of the avalanche
    for (let i = 0; i < 7; i++) {
      const t = (i / 6) * 2 - 1;
      const puff = new THREE.Mesh(this.snowballGeo, bossWaveMat);
      const px = t * 8.2;
      const py = 0.75 + Math.abs(t) * 0.6;
      const pz = -2.35 + Math.abs(t) * 0.85;
      puff.position.set(px, py, pz);
      puff.scale.set(1.45, 1.05, 1.25);
      this.avalancheGroup.add(puff);
      this.avalancheFrontPuffs.push({
        mesh: puff,
        baseY: py,
        phase: i * 0.95,
      });
    }

    this.scene.add(this.avalancheGroup);
  }

  /** Build a wide, towering, collapsing wall of snow distinct from Boss Chase's single giant snowball */
  private setupAvalancheWall(): void {
    this.avalancheWallGroup.visible = false;

    const wallBodyMat = new THREE.MeshStandardMaterial({
      map: this.snowballTex,
      normalMap: this.snowballNorm,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: this.snowballRough,
      roughness: 0.78,
      metalness: 0.04,
      color: 0xe6f4ff,
      emissive: 0x0c2442,
      emissiveIntensity: 0.14,
    });

    const wallCrestMat = new THREE.MeshStandardMaterial({
      map: this.snowballTex,
      normalMap: this.snowballNorm,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.snowballRough,
      roughness: 0.65,
      metalness: 0.06,
      color: 0xf6fbff,
      emissive: 0x163a5f,
      emissiveIntensity: 0.18,
    });

    const wallSkirtMat = new THREE.MeshStandardMaterial({
      color: 0xf0f9ff,
      roughness: 0.9,
      metalness: 0.0,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });

    const wallGlacierMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      roughness: 0.22,
      metalness: 0.24,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
    });

    // 1. Wide continuous snow-wall wave base spanning the entire slope (-13m to +13m)
    //    Kept low across the center sightline so the sled & slope stay 100% unobstructed, while towering on both flanks
    const wallBaseGeo = new THREE.CylinderGeometry(1.55, 2.25, 26.5, 14, 1);
    wallBaseGeo.rotateZ(Math.PI / 2);
    const wallBaseMesh = new THREE.Mesh(wallBaseGeo, wallBodyMat);
    wallBaseMesh.position.set(0, 0.95, 1.4);
    wallBaseMesh.scale.set(1.0, 0.95, 1.15);
    wallBaseMesh.castShadow = true;
    wallBaseMesh.receiveShadow = true;
    this.avalancheWallGroup.add(wallBaseMesh);

    // 2. Full-width churning horizontal snow rollers tumbling forward across the slope (U-profile: low center, high flanks)
    const rollerCount = 9;
    for (let i = 0; i < rollerCount; i++) {
      const t = (i / (rollerCount - 1)) * 2 - 1; // -1..1
      const absT = Math.abs(t);
      const rx = t * 11.4;
      const ry = 0.85 + Math.pow(absT, 1.45) * 3.1 + (i % 2) * 0.22;
      const rz = -0.35 + absT * 1.1;
      const sx = 2.35 + (i % 2) * 0.3;
      const sy = 1.25 + Math.pow(absT, 1.3) * 1.9;
      const sz = 1.95;
      const roller = new THREE.Mesh(this.snowballGeo, wallBodyMat);
      roller.position.set(rx, ry, rz);
      roller.scale.set(sx, sy, sz);
      roller.castShadow = true;
      roller.receiveShadow = true;
      this.avalancheWallGroup.add(roller);
      this.avalancheWallRollers.push({
        mesh: roller,
        baseY: ry,
        phase: i * 0.78,
        speed: 0.85 + (i % 3) * 0.16,
      });
    }

    // 3. Towering overhanging avalanche wave crests & glacial ice slabs framing both sides + curling crest lip
    const crestSpecs: Array<[number, number, number, number, boolean]> = [
      [-12.2, 5.2, -0.4, 2.5, false],
      [-9.6, 4.4, -0.8, 2.3, true],
      [-7.2, 3.6, -1.1, 2.05, false],
      [-4.9, 2.75, -1.25, 1.75, true],
      [4.9, 2.75, -1.25, 1.75, true],
      [7.2, 3.6, -1.1, 2.05, false],
      [9.6, 4.4, -0.8, 2.3, true],
      [12.2, 5.2, -0.4, 2.5, false],
    ];
    const slabGeo = new THREE.DodecahedronGeometry(0.9, 0);
    for (let i = 0; i < crestSpecs.length; i++) {
      const [cx, cy, cz, sc, isIceSlab] = crestSpecs[i];
      const crest = new THREE.Mesh(
        isIceSlab ? slabGeo : this.snowballGeo,
        isIceSlab ? wallGlacierMat : wallCrestMat,
      );
      crest.position.set(cx, cy, cz);
      crest.scale.set(sc * (isIceSlab ? 0.85 : 1.05), sc * 0.92, sc * 0.95);
      crest.castShadow = true;
      this.avalancheWallGroup.add(crest);
      this.avalancheWallCrests.push({
        mesh: crest,
        baseY: cy,
        baseZ: cz,
        phase: i * 0.92,
      });
    }

    // 4. Wide billowing front powder cloud skirt boiling along the leading floor edge
    const skirtCount = 11;
    for (let i = 0; i < skirtCount; i++) {
      const t = (i / (skirtCount - 1)) * 2 - 1;
      const px = t * 11.6;
      const py = 0.65 + Math.abs(t) * 0.75 + (i % 2) * 0.22;
      const pz = -2.35 + Math.abs(t) * 0.75;
      const puff = new THREE.Mesh(this.snowballGeo, wallSkirtMat);
      puff.position.set(px, py, pz);
      puff.scale.set(1.85, 0.95 + Math.abs(t) * 0.45, 1.45);
      this.avalancheWallGroup.add(puff);
      this.avalancheWallSkirt.push({
        mesh: puff,
        baseY: py,
        phase: i * 0.65,
      });
    }

    this.scene.add(this.avalancheWallGroup);
  }

  private async loadModels(): Promise<void> {
    const loader = new GLTFLoader();
    const loadOne = (url: string): Promise<THREE.Object3D | null> =>
      new Promise((resolve) => {
        loader.load(
          url,
          (gltf) => {
            gltf.scene.traverse((child) => {
              if ((child as THREE.Mesh).isMesh) {
                const m = child as THREE.Mesh;
                m.castShadow = true;
                m.receiveShadow = true;
              }
            });
            resolve(gltf.scene);
          },
          undefined,
          () => {
            ytPlayables.logWarning();
            resolve(null);
          },
        );
      });

    const [
      sled,
      pine,
      gift,
      turbo,
      finish,
      boulder,
      helicopter,
      deer,
      fox,
      magnet,
      ploughPickup,
      sledPlough,
      woodenSkiJump,
    ] = await Promise.all([
      loadOne('assets/models/sled_rider.glb'),
      loadOne('assets/models/pine_tree.glb'),
      loadOne('assets/models/gift_box.glb'),
      loadOne('assets/models/turbo_pickup.glb'),
      loadOne('assets/models/finish_arch.glb'),
      loadOne('assets/models/rock_boulder.glb'),
      loadOne('assets/models/rescue_helicopter.glb'),
      loadOne('assets/models/alpine_deer.glb'),
      loadOne('assets/models/snow_fox.glb'),
      loadOne('assets/models/magnet_pickup.glb'),
      loadOne('assets/models/plough_pickup.glb'),
      loadOne('assets/models/sled_plough.glb'),
      loadOne('assets/models/wooden_ski_jump.glb'),
    ]);

    this.sledTemplate = sled;
    this.pineTemplate = pine;
    this.giftTemplate = gift;
    this.turboTemplate = turbo;
    this.finishTemplate = finish;
    this.boulderTemplate = boulder;
    this.helicopterTemplate = helicopter;
    this.deerTemplate = deer;
    this.foxTemplate = fox;
    this.magnetTemplate = magnet;
    this.ploughPickupTemplate = ploughPickup;
    this.sledPloughTemplate = sledPlough;
    this.woodenSkiJumpTemplate = woodenSkiJump;

    // Enhance loaded GLB templates with max anisotropic filtering, micro-normal PBR maps & crisp alpine rim lighting
    const maxAniso = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
    const applyMaxAniso = (mat: THREE.MeshStandardMaterial): void => {
      const maps = [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.emissiveMap];
      for (const t of maps) {
        if (t) {
          t.anisotropy = maxAniso;
          t.minFilter = THREE.LinearMipmapLinearFilter;
          t.magFilter = THREE.LinearFilter;
          t.needsUpdate = true;
        }
      }
    };

    const enhanceTemplateMaterials = (root: THREE.Object3D | null): void => {
      if (!root) return;
      root.traverse((child) => {
        if (!(child as THREE.Mesh).isMesh) return;
        const m = child as THREE.Mesh;
        const mat = m.material as THREE.MeshStandardMaterial;
        if (!mat || !mat.isMeshStandardMaterial) return;
        applyMaxAniso(mat);
        const name = mat.name || '';
        if (name === 'AlpineRock') {
          mat.map = this.alpineRockTex;
          mat.normalMap = this.alpineRockNorm;
          mat.normalScale = new THREE.Vector2(1.95, 1.95);
          mat.roughnessMap = this.alpineRockRough;
          mat.roughness = 0.92;
          mat.metalness = 0.03;
          mat.envMapIntensity = 0.55;
          this.applyAlpineRimShader(mat, 'alpine-rim-rock-v1', 0.24, 2.7, 0.10);
          mat.needsUpdate = true;
        } else if (name === 'PineBark') {
          mat.normalMap = this.pineBarkNorm;
          mat.normalScale = new THREE.Vector2(1.75, 1.75);
          mat.roughnessMap = this.pineBarkRough;
          mat.roughness = 0.90;
          mat.envMapIntensity = 0.62;
          this.applyAlpineRimShader(mat, 'alpine-rim-bark-v1', 0.22, 2.8, 0.08);
          mat.needsUpdate = true;
        } else if (
          name === 'PineNeedles' ||
          name === 'PineNeedlesDeep' ||
          name === 'PineNeedlesHi'
        ) {
          mat.normalMap = this.pineNeedlesNorm;
          mat.normalScale = new THREE.Vector2(1.48, 1.48);
          mat.roughnessMap = this.pineNeedlesRough;
          mat.envMapIntensity = 1.05;
          this.applyAlpineRimShader(mat, 'alpine-rim-pine-v1', 0.28, 2.5, 0.14);
          mat.needsUpdate = true;
        } else if (
          name === 'ArchTimber' ||
          name === 'WeatheredCedarA' ||
          name === 'WeatheredCedarB' ||
          name === 'TimberTrestle'
        ) {
          mat.normalMap = this.sledWoodNorm;
          mat.normalScale = new THREE.Vector2(1.38, 1.38);
          mat.roughnessMap = this.sledWoodRough;
          mat.envMapIntensity = 1.15;
          mat.needsUpdate = true;
        } else if (
          name === 'TreeSnow' ||
          name === 'RockSnow' ||
          name === 'RoofSnow' ||
          name === 'FrostSnowDust'
        ) {
          mat.normalMap = this.snowNorm;
          mat.normalScale = new THREE.Vector2(0.92, 0.92);
          mat.roughnessMap = this.snowRough;
          mat.envMapIntensity = 1.22;
          this.applyAlpineRimShader(mat, 'alpine-rim-treesnow-v1', 0.26, 2.6, 0.18);
          mat.needsUpdate = true;
        } else if (name === 'HeliSteel' || name === 'ZipperMetal' || name === 'SteelBracket') {
          mat.normalMap = this.brushedMetalNorm;
          mat.normalScale = new THREE.Vector2(0.72, 0.72);
          mat.roughnessMap = this.brushedMetalRough;
          mat.envMapIntensity = 1.95;
          mat.needsUpdate = true;
        } else if (name === 'Goggles' || name === 'HeliGlass') {
          mat.envMapIntensity = 2.4;
          mat.needsUpdate = true;
        } else if (name === 'TurboRing' || name === 'ArchGold') {
          mat.normalMap = this.brushedMetalNorm;
          mat.normalScale = new THREE.Vector2(0.45, 0.45);
          mat.roughnessMap = this.brushedMetalRough;
          mat.envMapIntensity = 2.05;
          mat.needsUpdate = true;
        } else if (name === 'WinterCoat' || name === 'SnowPants' || name === 'Boots') {
          mat.envMapIntensity = 1.28;
          this.applyAlpineRimShader(mat, 'alpine-rim-rider-v1', 0.34, 2.4, 0.12);
          mat.needsUpdate = true;
        }
      });
    };

    enhanceTemplateMaterials(this.sledTemplate);
    enhanceTemplateMaterials(this.pineTemplate);
    enhanceTemplateMaterials(this.boulderTemplate);
    enhanceTemplateMaterials(this.finishTemplate);
    enhanceTemplateMaterials(this.turboTemplate);
    enhanceTemplateMaterials(this.helicopterTemplate);
    enhanceTemplateMaterials(this.giftTemplate);
    enhanceTemplateMaterials(this.deerTemplate);
    enhanceTemplateMaterials(this.foxTemplate);
    enhanceTemplateMaterials(this.magnetTemplate);
    enhanceTemplateMaterials(this.ploughPickupTemplate);
    enhanceTemplateMaterials(this.sledPloughTemplate);
    enhanceTemplateMaterials(this.woodenSkiJumpTemplate);
  }

  private attachHelicopterModel(): void {
    this.helicopterGroup.clear();
    this.helicopterBody.clear();
    this.heliBeaconMats = [];
    this.heliMainRotor = null;
    this.heliTailRotor = null;

    const heliScale = 1.38;
    if (this.helicopterTemplate) {
      const model = this.helicopterTemplate.clone(true);
      model.scale.setScalar(heliScale);
      model.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          if (child.name === 'BeaconTop' || child.name === 'BeaconBelly') {
            const clonedMat = (m.material as THREE.MeshStandardMaterial).clone();
            m.material = clonedMat;
            this.heliBeaconMats.push(clonedMat);
          }
        }
      });
      this.heliMainRotor = model.getObjectByName('MainRotor') ?? null;
      this.heliTailRotor = model.getObjectByName('TailRotor') ?? null;
      this.helicopterBody.add(model);
    } else {
      const fallback = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 2.0, 5.2),
        new THREE.MeshStandardMaterial({ color: 0xe11d48 }),
      );
      fallback.position.y = 1.5;
      this.helicopterBody.add(fallback);
    }

    // Volumetric warm searchlight cone projecting from the nose down toward the finish line
    const coneLen = 14.5;
    const coneGeo = new THREE.ConeGeometry(3.2, coneLen, 18, 1, true);
    coneGeo.translate(0, -coneLen * 0.5, 0);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfff4c2,
      transparent: true,
      opacity: 0.17,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.heliSearchCone = new THREE.Mesh(coneGeo, coneMat);
    this.heliSearchCone.position.set(0, 0.84 * heliScale, 2.02 * heliScale);
    this.heliSearchCone.rotation.x = 0.28;
    this.helicopterBody.add(this.heliSearchCone);

    this.helicopterGroup.add(this.helicopterBody);

    // Dangling rescue winch cable & high-vis golden rescue harness ring
    this.heliRopeGroup.clear();
    this.heliRopeGroup.position.set(0, 0.54 * heliScale, 0.1 * heliScale);

    const cableGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.0, 8);
    cableGeo.translate(0, -0.5, 0);
    const cableMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.35,
      metalness: 0.82,
    });
    this.heliRopeCable = new THREE.Mesh(cableGeo, cableMat);
    this.heliRopeCable.scale.set(1, 7.2, 1);
    this.heliRopeGroup.add(this.heliRopeCable);

    this.heliRopeHarness = new THREE.Group();
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.22,
      metalness: 0.45,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
    });
    const strapMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.42,
      emissive: 0xea580c,
      emissiveIntensity: 0.45,
    });
    const hookRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.085, 10, 18), ringMat);
    hookRing.rotation.x = Math.PI / 2;
    this.heliRopeHarness.add(hookRing);

    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.28), strapMat);
    clasp.position.y = 0.22;
    this.heliRopeHarness.add(clasp);

    this.heliRopeHarness.position.set(0, -7.2, 0);
    this.heliRopeGroup.add(this.heliRopeHarness);

    this.helicopterGroup.add(this.heliRopeGroup);
    this.helicopterGroup.visible = false;
    this.scene.add(this.helicopterGroup);
  }

  private attachSledModel(): void {
    this.playerVisual.clear();
    this.sledDeckMeshes = [];
    this.sledCenterSlatMesh = null;
    this.sledTrimMeshes = [];
    this.sledRunnerMeshes = [];
    this.parkaMainMeshes = [];
    this.parkaAccentMeshes = [];
    this.scarfMeshes = [];
    this.beanieNodes = [];
    this.customHelmetAnchor = null;
    this.customHelmetGroups = {};

    if (this.sledTemplate) {
      const model = this.sledTemplate.clone(true);
      // In sled_rider.glb, FrontBumper is at +Z, so rotate 180 deg around Y to face downhill (-Z)
      model.rotation.y = Math.PI;
      model.scale.setScalar(1.08);

      // Clone materials on customisable sled & apparel parts & gather node references
      model.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          if (child.name.startsWith('DeckSlat_')) {
            const mat = (m.material as THREE.MeshStandardMaterial).clone();
            mat.normalMap = this.sledWoodNorm;
            mat.normalScale = new THREE.Vector2(0.92, 0.92);
            mat.roughnessMap = this.sledWoodRough;
            mat.envMapIntensity = 1.48;
            this.applyAlpineRimShader(mat, 'alpine-rim-sled-v1', 0.24, 2.6, 0.08);
            mat.needsUpdate = true;
            m.material = mat;
            this.sledDeckMeshes.push(m);
            if (child.name === 'DeckSlat_2') {
              this.sledCenterSlatMesh = m;
            }
          } else if (
            child.name.startsWith('Crossbar_') ||
            child.name === 'FrontBumper' ||
            child.name === 'SledBackrest'
          ) {
            const mat = (m.material as THREE.MeshStandardMaterial).clone();
            mat.normalMap = this.sledWoodNorm;
            mat.normalScale = new THREE.Vector2(0.84, 0.84);
            mat.roughnessMap = this.sledWoodRough;
            mat.envMapIntensity = 1.38;
            this.applyAlpineRimShader(mat, 'alpine-rim-sled-v1', 0.24, 2.6, 0.08);
            mat.needsUpdate = true;
            m.material = mat;
            this.sledTrimMeshes.push(m);
          } else if (
            child.name.startsWith('Runner') ||
            child.name.startsWith('Strut_')
          ) {
            const mat = (m.material as THREE.MeshStandardMaterial).clone();
            mat.normalMap = this.brushedMetalNorm;
            mat.normalScale = new THREE.Vector2(0.72, 0.72);
            mat.roughnessMap = this.brushedMetalRough;
            mat.envMapIntensity = 2.1;
            mat.needsUpdate = true;
            m.material = mat;
            this.sledRunnerMeshes.push(m);
          } else if (
            child.name === 'Torso' ||
            child.name === 'TorsoLower' ||
            child.name.startsWith('ParkaBaffle_') ||
            child.name.startsWith('UpperArm_') ||
            child.name.startsWith('Forearm_') ||
            child.name.startsWith('Shoulder_')
          ) {
            const mat = (m.material as THREE.MeshStandardMaterial).clone();
            mat.envMapIntensity = 1.32;
            this.applyAlpineRimShader(mat, 'alpine-rim-rider-v1', 0.34, 2.4, 0.12);
            mat.needsUpdate = true;
            m.material = mat;
            this.parkaMainMeshes.push(m);
          } else if (child.name === 'ParkaHem' || child.name === 'ParkaZipper') {
            const mat = (m.material as THREE.MeshStandardMaterial).clone();
            mat.envMapIntensity = 1.38;
            this.applyAlpineRimShader(mat, 'alpine-rim-rider-v1', 0.30, 2.5, 0.10);
            mat.needsUpdate = true;
            m.material = mat;
            this.parkaAccentMeshes.push(m);
          } else if (
            child.name === 'ScarfNeck' ||
            child.name === 'ScarfSeg1' ||
            child.name === 'ScarfSeg2'
          ) {
            const mat = (m.material as THREE.MeshStandardMaterial).clone();
            this.applyAlpineRimShader(mat, 'alpine-rim-rider-v1', 0.32, 2.4, 0.14);
            mat.needsUpdate = true;
            m.material = mat;
            this.scarfMeshes.push(m);
          } else if (
            child.name === 'Beanie' ||
            child.name === 'BeanieCuff' ||
            child.name === 'PomPom' ||
            child.name.startsWith('HelmetEarPad_')
          ) {
            this.beanieNodes.push(child);
          }
        }
      });

      this.playerVisual.add(model);
      this.riderBodyNode = model.getObjectByName('RiderBody') ?? null;
      this.torsoPivotNode = model.getObjectByName('TorsoPivot') ?? null;
      this.headPivotNode = model.getObjectByName('HeadPivot') ?? null;
      this.scarfTail1Node = model.getObjectByName('ScarfTail1') ?? null;
      this.scarfTail2Node = model.getObjectByName('ScarfTail2') ?? null;

      const helmetParent = this.headPivotNode ?? this.riderBodyNode;
      if (helmetParent) {
        const headNode = helmetParent.getObjectByName('Head');
        const anchor = new THREE.Group();
        anchor.name = 'CustomHelmetAnchor';
        if (headNode) {
          anchor.position.copy(headNode.position);
        } else {
          anchor.position.set(0, 0.16, 0.01);
        }
        // Snug fit onto the realistic human-proportioned head
        if (this.headPivotNode) {
          anchor.scale.setScalar(0.84);
        }
        helmetParent.add(anchor);
        this.customHelmetAnchor = anchor;
        this.buildCustomHelmets(anchor);
      }
    } else {
      // Fallback sled mesh if GLB somehow unavailable
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1.0, 0.5, 2.2),
        new THREE.MeshStandardMaterial({ color: 0xc93b2b }),
      );
      box.position.y = 0.25;
      this.playerVisual.add(box);
      this.sledDeckMeshes.push(box);
    }

    // Attach visible 3D front-mounted Snow Plough Shield (toggled when Snow Plough power-up is active)
    this.sledPloughNode = null;
    if (this.sledPloughTemplate) {
      const plough = this.sledPloughTemplate.clone(true);
      plough.scale.setScalar(1.06);
      plough.position.set(0, 0.08, -1.38);
      plough.visible = false;
      this.playerVisual.add(plough);
      this.sledPloughNode = plough;
    }
  }

  private attachGhostSledModel(): void {
    this.ghostRoot.clear();
    this.ghostVisual.clear();
    this.ghostRoot.add(this.ghostVisual);

    const glowCfg = getGhostGlowConfig(this.activeGhostGlow);

    // Translucent luminous holographic material for the personal best Ghost Sled (high contrast against snow)
    this.ghostHoloMat = new THREE.MeshPhysicalMaterial({
      color: glowCfg.bodyHex,
      emissive: glowCfg.emissiveHex,
      emissiveIntensity: 1.5,
      roughness: 0.14,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });

    this.ghostTrimMat = new THREE.MeshBasicMaterial({
      color: glowCfg.trimHex,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    if (this.sledTemplate) {
      const ghostModel = this.sledTemplate.clone(true);
      ghostModel.rotation.y = Math.PI;
      ghostModel.scale.setScalar(1.08);
      ghostModel.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          m.castShadow = false;
          m.receiveShadow = false;
          if (child.name.startsWith('Runner') || child.name === 'FrontBumper') {
            m.material = this.ghostTrimMat!;
          } else {
            m.material = this.ghostHoloMat!;
          }
        }
      });
      this.ghostVisual.add(ghostModel);
    } else {
      const fallback = new THREE.Mesh(
        new THREE.BoxGeometry(1.0, 0.5, 2.2),
        this.ghostHoloMat,
      );
      fallback.position.y = 0.25;
      this.ghostVisual.add(fallback);
    }

    // Glowing holographic base aura ring beneath the Ghost Sled
    const ringGeo = new THREE.TorusGeometry(1.42, 0.08, 10, 32);
    ringGeo.rotateX(Math.PI / 2);
    this.ghostAuraRingMat = new THREE.MeshBasicMaterial({
      color: glowCfg.ringHex,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ghostAuraRing = new THREE.Mesh(ringGeo, this.ghostAuraRingMat);
    this.ghostAuraRing.position.set(0, 0.22, 0);
    this.ghostRoot.add(this.ghostAuraRing);

    // Floating holographic beacon diamond above the Ghost Rider so players can track it far ahead
    const beaconGeo = new THREE.OctahedronGeometry(0.32, 0);
    beaconGeo.scale(0.85, 1.35, 0.85);
    this.ghostBeaconMat = new THREE.MeshBasicMaterial({
      color: glowCfg.beaconHex,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ghostBeaconMesh = new THREE.Mesh(beaconGeo, this.ghostBeaconMat);
    this.ghostBeaconMesh.position.set(0, 2.68, 0);
    this.ghostRoot.add(this.ghostBeaconMesh);

    this.ghostRoot.visible = false;
    if (!this.ghostRoot.parent) {
      this.scene.add(this.ghostRoot);
    }
  }

  private applyGhostGlow(id: GhostGlowId): void {
    this.activeGhostGlow = id;
    const cfg = getGhostGlowConfig(id);
    if (this.ghostHoloMat) {
      this.ghostHoloMat.color.setHex(cfg.bodyHex);
      this.ghostHoloMat.emissive.setHex(cfg.emissiveHex);
    }
    if (this.ghostTrimMat) {
      this.ghostTrimMat.color.setHex(cfg.trimHex);
    }
    if (this.ghostAuraRingMat) {
      this.ghostAuraRingMat.color.setHex(cfg.ringHex);
    }
    if (this.ghostBeaconMat) {
      this.ghostBeaconMat.color.setHex(cfg.beaconHex);
    }
  }

  private buildCustomHelmets(anchor: THREE.Group): void {
    // Note: Inside RiderBody, +Y is UP and +Z is FORWARD (toward goggles/sled front)

    // 1. Aero Racing Helmet
    const aero = new THREE.Group();
    const aeroShellMat = new THREE.MeshPhysicalMaterial({
      color: 0xe11d48,
      roughness: 0.16,
      metalness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const aeroStripeMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.22,
      metalness: 0.15,
    });
    const aeroVisorMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.08,
      metalness: 0.85,
      clearcoat: 1.0,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.22,
    });

    const aeroShell = new THREE.Mesh(new THREE.SphereGeometry(0.285, 20, 16), aeroShellMat);
    aeroShell.scale.set(1.04, 1.02, 1.24);
    aeroShell.position.set(0, 0.05, -0.02);
    aeroShell.castShadow = true;
    aero.add(aeroShell);

    const aeroStripe = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.14, 0.56), aeroStripeMat);
    aeroStripe.position.set(0, 0.26, -0.04);
    aeroStripe.rotation.x = -0.14;
    aero.add(aeroStripe);

    const aeroVisor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.275, 0.265, 0.14, 18, 1, false, -Math.PI * 0.38, Math.PI * 0.76),
      aeroVisorMat,
    );
    aeroVisor.position.set(0, 0.02, 0.06);
    aero.add(aeroVisor);

    const aeroFin = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.24), aeroStripeMat);
    aeroFin.position.set(0, 0.17, -0.34);
    aeroFin.rotation.x = 0.28;
    aeroFin.castShadow = true;
    aero.add(aeroFin);

    aero.visible = false;
    anchor.add(aero);
    this.customHelmetGroups.aero_racer = aero;

    // 2. Viking Horned Helmet
    const viking = new THREE.Group();
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.34,
      metalness: 0.82,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.3,
      metalness: 0.78,
    });
    const hornMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.42,
      metalness: 0.06,
    });

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      ironMat,
    );
    dome.position.set(0, 0.04, 0);
    dome.castShadow = true;
    viking.add(dome);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.288, 0.075, 20), brassMat);
    rim.position.set(0, 0.05, 0);
    viking.add(rim);

    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.06, 0.52), brassMat);
    ridge.position.set(0, 0.30, 0);
    viking.add(ridge);

    for (const side of [-1, 1]) {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.07, 12), brassMat);
      collar.position.set(side * 0.27, 0.14, 0.02);
      collar.rotation.z = side * -1.2;
      viking.add(collar);

      const hornBase = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.26, 12), hornMat);
      hornBase.position.set(side * 0.39, 0.20, 0.04);
      hornBase.rotation.z = side * -1.05;
      hornBase.rotation.x = 0.15;
      hornBase.castShadow = true;
      viking.add(hornBase);

      const hornTip = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.24, 10), hornMat);
      hornTip.position.set(side * 0.48, 0.35, 0.07);
      hornTip.rotation.z = side * -0.35;
      hornTip.rotation.x = 0.12;
      hornTip.castShadow = true;
      viking.add(hornTip);
    }

    viking.visible = false;
    anchor.add(viking);
    this.customHelmetGroups.viking_horned = viking;

    // 3. Golden Crown Helmet
    const crown = new THREE.Group();
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.18,
      metalness: 0.92,
      emissive: 0xd97706,
      emissiveIntensity: 0.38,
    });
    const velvetMat = new THREE.MeshStandardMaterial({
      color: 0x9f1239,
      roughness: 0.72,
      metalness: 0.05,
    });
    const rubyMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      roughness: 0.12,
      metalness: 0.2,
      emissive: 0xe11d48,
      emissiveIntensity: 0.85,
    });
    const sapphireMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.12,
      metalness: 0.2,
      emissive: 0x0284c7,
      emissiveIntensity: 0.85,
    });

    const velvetCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.265, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
      velvetMat,
    );
    velvetCap.position.set(0, 0.08, 0);
    crown.add(velvetCap);

    const crownBand = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.268, 0.13, 20), goldMat);
    crownBand.position.set(0, 0.13, 0);
    crownBand.castShadow = true;
    crown.add(crownBand);

    const spireCount = 5;
    for (let i = 0; i < spireCount; i++) {
      const ang = (i / spireCount) * Math.PI * 2;
      const sx = Math.sin(ang) * 0.255;
      const sz = Math.cos(ang) * 0.255;
      const isFront = i === 0;
      const spireH = isFront ? 0.24 : 0.18;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.068, spireH, 4), goldMat);
      spire.position.set(sx, 0.19 + spireH * 0.5, sz);
      spire.rotation.y = ang;
      spire.castShadow = true;
      crown.add(spire);

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), goldMat);
      orb.position.set(sx, 0.19 + spireH + 0.02, sz);
      crown.add(orb);

      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(isFront ? 0.042 : 0.032, 0),
        isFront ? rubyMat : sapphireMat,
      );
      gem.position.set(sx * 1.12, 0.13, sz * 1.12);
      crown.add(gem);
    }

    crown.visible = false;
    anchor.add(crown);
    this.customHelmetGroups.golden_crown = crown;

    // 4. FrostPeak Carbon Visor (Sponsor Reward)
    const fpHelmet = new THREE.Group();
    const fpCarbonMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.22,
      metalness: 0.45,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    });
    const fpCyanMat = new THREE.MeshPhysicalMaterial({
      color: 0x22d3ee,
      roughness: 0.08,
      metalness: 0.85,
      clearcoat: 1.0,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.48,
    });
    const fpShell = new THREE.Mesh(new THREE.SphereGeometry(0.285, 20, 16), fpCarbonMat);
    fpShell.scale.set(1.03, 1.0, 1.15);
    fpShell.position.set(0, 0.05, -0.01);
    fpShell.castShadow = true;
    fpHelmet.add(fpShell);

    const fpVisor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.282, 0.272, 0.15, 20, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
      fpCyanMat,
    );
    fpVisor.position.set(0, 0.03, 0.055);
    fpHelmet.add(fpVisor);

    const fpCrest = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.46), fpCyanMat);
    fpCrest.position.set(0, 0.27, -0.03);
    fpHelmet.add(fpCrest);

    fpHelmet.visible = false;
    anchor.add(fpHelmet);
    this.customHelmetGroups.frostpeak_visor = fpHelmet;

    // 5. NordicPulse Prism Lid (Sponsor Reward)
    const npHelmet = new THREE.Group();
    const npPearlMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.14,
      metalness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const npNeonMat = new THREE.MeshStandardMaterial({
      color: 0xe879f9,
      roughness: 0.16,
      metalness: 0.5,
      emissive: 0xd946ef,
      emissiveIntensity: 0.65,
    });
    const npShell = new THREE.Mesh(new THREE.SphereGeometry(0.282, 20, 16), npPearlMat);
    npShell.scale.set(1.02, 1.02, 1.12);
    npShell.position.set(0, 0.05, 0);
    npShell.castShadow = true;
    npHelmet.add(npShell);

    const npHalo = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.026, 10, 28), npNeonMat);
    npHalo.rotation.x = Math.PI * 0.46;
    npHalo.position.set(0, 0.13, 0);
    npHelmet.add(npHalo);

    const npGoggles = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.274, 0.13, 18, 1, false, -Math.PI * 0.36, Math.PI * 0.72),
      npNeonMat,
    );
    npGoggles.position.set(0, 0.03, 0.05);
    npHelmet.add(npGoggles);

    npHelmet.visible = false;
    anchor.add(npHelmet);
    this.customHelmetGroups.nordicpulse_halo = npHelmet;
  }

  public applyCustomization(
    helmetId: HelmetId,
    apparelId: ApparelId,
    paintId: SledPaintId,
  ): void {
    this.activeHelmet = helmetId;
    this.activeApparel = apparelId;
    this.activePaint = paintId;

    // 1. Toggle Classic Beanie vs Custom 3D Helmets
    const showBeanie = helmetId === 'classic_beanie';
    for (const node of this.beanieNodes) {
      node.visible = showBeanie;
    }
    const helmetIds: HelmetId[] = [
      'aero_racer',
      'viking_horned',
      'golden_crown',
      'frostpeak_visor',
      'nordicpulse_halo',
    ];
    for (const id of helmetIds) {
      const grp = this.customHelmetGroups[id];
      if (grp) {
        grp.visible = id === helmetId;
      }
    }

    // 2. Apply Sponsor Apparel (Parka Jacket + Scarf) colors
    const appCfg = getApparelConfig(apparelId);
    const applyApparelMat = (
      mesh: THREE.Mesh,
      hex: number,
      emissiveHex: number,
      emissiveIntensity: number,
    ): void => {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (!mat) return;
      mat.color.setHex(hex);
      mat.emissive.setHex(emissiveHex);
      mat.emissiveIntensity = emissiveIntensity;
    };
    for (const m of this.parkaMainMeshes) {
      applyApparelMat(
        m,
        appCfg.parkaHex,
        appCfg.useDefaultMaterials ? 0x000000 : appCfg.emissiveHex,
        appCfg.useDefaultMaterials ? 0 : appCfg.emissiveIntensity * 0.4,
      );
    }
    for (const m of this.parkaAccentMeshes) {
      applyApparelMat(
        m,
        appCfg.parkaAccentHex,
        appCfg.useDefaultMaterials ? 0x000000 : appCfg.emissiveHex,
        appCfg.useDefaultMaterials ? 0 : appCfg.emissiveIntensity * 0.55,
      );
    }
    for (const m of this.scarfMeshes) {
      applyApparelMat(
        m,
        appCfg.scarfHex,
        appCfg.useDefaultMaterials ? 0x000000 : appCfg.scarfHex,
        appCfg.useDefaultMaterials ? 0 : appCfg.emissiveIntensity,
      );
    }

    // 3. Apply Sled Paint Job to cloned sled materials
    const cfg = getSledPaintConfig(paintId);
    const applyMat = (
      mesh: THREE.Mesh,
      hex: number,
      roughness: number,
      metalness: number,
      emissiveHex: number,
      emissiveIntensity: number,
    ): void => {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (!mat) return;
      const needToggle = mat.vertexColors !== cfg.useVertexColors;
      mat.vertexColors = cfg.useVertexColors;
      mat.color.setHex(hex);
      mat.roughness = roughness;
      mat.metalness = metalness;
      mat.emissive.setHex(emissiveHex);
      mat.emissiveIntensity = emissiveIntensity;
      if (needToggle) {
        mat.needsUpdate = true;
      }
    };

    for (const m of this.sledDeckMeshes) {
      const isCenterStripe = m === this.sledCenterSlatMesh && !cfg.useVertexColors;
      applyMat(
        m,
        isCenterStripe ? cfg.stripeHex : cfg.deckHex,
        isCenterStripe ? Math.max(0.16, cfg.roughness - 0.06) : cfg.roughness,
        isCenterStripe ? Math.min(0.85, cfg.metalness + 0.12) : cfg.metalness,
        isCenterStripe ? cfg.stripeHex : cfg.emissiveHex,
        isCenterStripe ? Math.max(0.22, cfg.emissiveIntensity) : cfg.emissiveIntensity,
      );
    }
    for (const m of this.sledTrimMeshes) {
      applyMat(
        m,
        cfg.trimHex,
        cfg.useVertexColors ? 0.52 : Math.max(0.24, cfg.roughness),
        cfg.useVertexColors ? 0.0 : Math.min(0.75, cfg.metalness + 0.1),
        cfg.useVertexColors ? 0x000000 : cfg.emissiveHex,
        cfg.useVertexColors ? 0 : cfg.emissiveIntensity * 0.45,
      );
    }
    for (const m of this.sledRunnerMeshes) {
      applyMat(
        m,
        cfg.runnerHex,
        cfg.useVertexColors ? 0.22 : 0.16,
        0.88,
        cfg.useVertexColors ? 0x000000 : cfg.runnerHex,
        cfg.useVertexColors ? 0 : cfg.emissiveIntensity * 0.55,
      );
    }
  }

  public openGarage(): void {
    this.audio.unlock();
    this.audio.playSfx('click');
    this.sponsorsOpen = false;
    this.ui.closeSponsorsModal();
    this.garageOpen = true;
    this.garageGhostPreview = this.ui.getGarageTab() === 'ghost';
    this.ui.closeLevelModal();
    this.ui.openGarageModal(this.records);
    this.applyCustomization(
      this.records.equippedHelmet,
      this.records.equippedApparel,
      this.records.equippedSledPaint,
    );
    this.applyGhostGlow(this.records.equippedGhostGlow);
    this.syncGarageRewardButton();
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  public closeGarage(): void {
    if (!this.garageOpen) return;
    this.audio.playSfx('click');
    this.garageOpen = false;
    this.garageGhostPreview = false;
    if (!this.ghostRaceMode) {
      this.ghostRoot.visible = false;
    }
    this.ui.closeGarageModal();
    this.syncGarageRewardButton();
    // Revert any locked preview back to actually equipped gear
    this.applyCustomization(
      this.records.equippedHelmet,
      this.records.equippedApparel,
      this.records.equippedSledPaint,
    );
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  private handleGarageTabChange(tab: GarageTabId): void {
    this.garageGhostPreview = this.garageOpen && tab === 'ghost';
    if (!this.garageGhostPreview && !this.ghostRaceMode) {
      this.ghostRoot.visible = false;
    }
    this.syncGarageRewardButton();
  }

  public equipGhostGlow(id: GhostGlowId): boolean {
    this.records.equippedGhostGlow = id;
    this.applyGhostGlow(id);
    this.audio.playSfx('gift_gold', 1.22);
    void saveRecords(this.records);
    if (this.garageOpen) {
      this.ui.rebuildGarageGrid(this.records);
    }
    this.syncGarageRewardButton();
    this.ui.sync(this.getStateSnapshot(), this.records);
    return true;
  }

  public openSponsors(): void {
    this.audio.unlock();
    this.audio.playSfx('click');
    this.ensureDailyChallengeDateFresh();
    this.garageOpen = false;
    this.ui.closeGarageModal();
    this.ui.closeLevelModal();
    this.sponsorsOpen = true;
    this.ui.openSponsorsModal(this.records);
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  public closeSponsors(): void {
    if (!this.sponsorsOpen) return;
    this.audio.playSfx('click');
    this.sponsorsOpen = false;
    this.ui.closeSponsorsModal();
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  public equipHelmet(id: HelmetId): boolean {
    if (
      !isHelmetUnlocked(
        id,
        this.records.bossChaseClears,
        this.records.bestBossScore,
        this.records.unlockedSponsorGear,
        this.records.adUnlockedGear,
      )
    ) {
      return false;
    }
    this.records.equippedHelmet = id;
    this.applyCustomization(id, this.activeApparel, this.activePaint);
    this.audio.playSfx('gift_gold', 1.08);
    void saveRecords(this.records);
    if (this.garageOpen) {
      this.ui.rebuildGarageGrid(this.records);
    }
    this.syncGarageRewardButton();
    this.ui.sync(this.getStateSnapshot(), this.records);
    return true;
  }

  public equipApparel(id: ApparelId): boolean {
    if (!isApparelUnlocked(id, this.records.unlockedSponsorGear, this.records.adUnlockedGear)) {
      return false;
    }
    this.records.equippedApparel = id;
    this.applyCustomization(this.activeHelmet, id, this.activePaint);
    this.audio.playSfx('gift_gold', 1.12);
    void saveRecords(this.records);
    if (this.garageOpen) {
      this.ui.rebuildGarageGrid(this.records);
    }
    this.syncGarageRewardButton();
    this.ui.sync(this.getStateSnapshot(), this.records);
    return true;
  }

  public equipSledPaint(id: SledPaintId): boolean {
    if (
      !isSledPaintUnlocked(
        id,
        this.records.bossChaseClears,
        this.records.bestBossScore,
        this.records.unlockedSponsorGear,
        this.records.adUnlockedGear,
      )
    ) {
      return false;
    }
    this.records.equippedSledPaint = id;
    this.applyCustomization(this.activeHelmet, this.activeApparel, id);
    this.audio.playSfx('gift_gold', 1.16);
    void saveRecords(this.records);
    if (this.garageOpen) {
      this.ui.rebuildGarageGrid(this.records);
    }
    this.syncGarageRewardButton();
    this.ui.sync(this.getStateSnapshot(), this.records);
    return true;
  }

  private ensureDailyChallengeDateFresh(): void {
    const today = getLocalDateKey();
    if (this.records.dailyChallengeDate !== today) {
      this.records.dailyChallengeDate = today;
      this.records.dailyChallengeProgress = {};
      this.records.dailyChallengesCompleted = [];
    }
  }

  private updateDailyChallenges(event: {
    airtimeDelta?: number;
    singleJumpAirtime?: number;
    flipsDelta?: number;
    spinDegreesDelta?: number;
    stuntsDelta?: number;
    grabsDelta?: number;
    comboPeak?: number;
    runScore?: number;
  }): void {
    this.ensureDailyChallengeDateFresh();
    const daily = getDailyChallenges(this.records.dailyChallengeDate);
    let dirty = false;
    let completedAny = false;

    for (const ch of daily) {
      if (this.records.dailyChallengesCompleted.includes(ch.id)) continue;
      const prev = this.records.dailyChallengeProgress[ch.id] ?? 0;
      let next = prev;

      if (ch.kind === 'airtime_total' && event.airtimeDelta && event.airtimeDelta > 0) {
        next = prev + event.airtimeDelta;
      } else if (
        ch.kind === 'airtime_single' &&
        event.singleJumpAirtime &&
        event.singleJumpAirtime > prev
      ) {
        next = event.singleJumpAirtime;
      } else if (ch.kind === 'flips_total' && event.flipsDelta && event.flipsDelta > 0) {
        next = prev + event.flipsDelta;
      } else if (ch.kind === 'spin_degrees' && event.spinDegreesDelta && event.spinDegreesDelta > 0) {
        next = prev + event.spinDegreesDelta;
      } else if (ch.kind === 'stunts_total' && event.stuntsDelta && event.stuntsDelta > 0) {
        next = prev + event.stuntsDelta;
      } else if (ch.kind === 'grabs_total' && event.grabsDelta && event.grabsDelta > 0) {
        next = prev + event.grabsDelta;
      } else if (ch.kind === 'combo_peak' && event.comboPeak && event.comboPeak > prev) {
        next = event.comboPeak;
      } else if (ch.kind === 'trick_score' && event.runScore && event.runScore > prev) {
        next = event.runScore;
      }

      if (next !== prev) {
        this.records.dailyChallengeProgress[ch.id] = Math.round(next * 100) / 100;
        dirty = true;
        if (next >= ch.target) {
          this.awardSponsorChallenge(ch);
          completedAny = true;
        }
      }
    }

    if (completedAny) {
      void saveRecords(this.records);
      if (this.sponsorsOpen) this.ui.rebuildSponsorsList(this.records);
      if (this.garageOpen) this.ui.rebuildGarageGrid(this.records);
    } else if (dirty) {
      const nowMs = performance.now();
      if (nowMs - this.lastChallengeSaveAt > 4000) {
        this.lastChallengeSaveAt = nowMs;
        void saveRecords(this.records);
      }
    }
  }

  private awardSponsorChallenge(ch: SponsorChallengeDef): void {
    if (!this.records.dailyChallengesCompleted.includes(ch.id)) {
      this.records.dailyChallengesCompleted.push(ch.id);
    }
    this.records.dailyChallengeProgress[ch.id] = ch.target;

    let newlyUnlocked = false;
    if (!this.records.unlockedSponsorGear.includes(ch.rewardGearId)) {
      this.records.unlockedSponsorGear.push(ch.rewardGearId);
      newlyUnlocked = true;
      this.newlyUnlockedGear.push({
        kind: ch.rewardGearKind,
        id: ch.rewardGearId,
        name: ch.rewardGearName,
        icon: ch.rewardGearIcon,
      });
    } else if (this.screen === 'playing') {
      this.score += 1000;
    }

    this.audio.playSponsorCompleteFanfare();
    this.ui.showSponsorToast(ch, newlyUnlocked);
    pulseHaptic([18, 22, 28]);
  }

  public completeDailyChallengeTest(index = 0): void {
    this.ensureDailyChallengeDateFresh();
    const daily = getDailyChallenges(this.records.dailyChallengeDate);
    const ch = daily[Math.max(0, Math.min(daily.length - 1, index))];
    if (!ch) return;
    if (!this.records.dailyChallengesCompleted.includes(ch.id)) {
      this.awardSponsorChallenge(ch);
      void saveRecords(this.records);
    }
    if (this.sponsorsOpen) this.ui.rebuildSponsorsList(this.records);
    if (this.garageOpen) this.ui.rebuildGarageGrid(this.records);
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  public setBossRecordsTest(clears: number, bestBossScore: number): void {
    this.records.bossChaseClears = Math.max(0, Math.floor(clears));
    this.records.bestBossScore = Math.max(0, Math.floor(bestBossScore));
    void saveRecords(this.records);
    if (this.garageOpen) {
      this.ui.rebuildGarageGrid(this.records);
    }
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  private populateBorderScenery(): void {
    for (const p of this.borderProps) {
      this.scene.remove(p.obj);
    }
    this.borderProps = [];

    const count = 48;
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const isBoulder = i % 5 === 0 && this.boulderTemplate;
      const template = isBoulder ? this.boulderTemplate : this.pineTemplate;
      if (!template) continue;
      const obj = template.clone(true);
      const scale = isBoulder ? 1.15 + (i % 3) * 0.45 : 1.05 + (i % 4) * 0.34;
      obj.scale.setScalar(scale);
      obj.rotation.y = (i * 1.73) % (Math.PI * 2);

      const offsetX = 12.6 + ((i * 7.3) % 14.5);
      const z = -i * (SCENERY_SPAN / count) + 25;
      obj.position.set(side * offsetX, isBoulder ? 0.5 : 0.6, z);
      this.scene.add(obj);
      this.borderProps.push({
        obj,
        side,
        offsetX,
        z,
        isBoulder: Boolean(isBoulder),
        swayPhase: i * 1.17,
      });
    }
  }

  private applyZoneTheme(zone: ZoneTheme): void {
    this.baseFogColor.setHex(zone.fogColor);
    this.baseSkyTop.setHex(zone.skyTop);
    this.baseSkyHorizon.setHex(zone.skyHorizon);

    // Pick blizzard fog/sky palette harmonious with daytime vs twilight aurora zones
    const isDarkZone = zone.id === 'aurora';
    this.blizzardFogColor.setHex(isDarkZone ? 0x3b5e82 : 0xc6dcf0);
    this.blizzardSkyTop.setHex(isDarkZone ? 0x1e3854 : 0x627c98);
    this.blizzardSkyHorizon.setHex(isDarkZone ? 0x456b91 : 0xcfe2f5);

    this.fog.color.copy(this.baseFogColor);
    this.fog.density = zone.fogDensity;
    this.mountainFogUniform.value.copy(this.baseFogColor);

    this.hemiLight.color.setHex(zone.hemiSky);
    this.hemiLight.groundColor.setHex(zone.hemiGround);
    this.hemiLight.intensity = zone.hemiIntensity;

    this.sunLight.color.setHex(zone.sunColor);
    this.sunLight.intensity = zone.sunIntensity;

    // Zone-matched opposite-side rim light for crisp silhouette separation across all alpine climates
    if (zone.id === 'aurora') {
      this.rimLight.color.setHex(0x6ee7d8);
      this.rimLight.intensity = 1.24;
    } else if (zone.id === 'sunset' || zone.id === 'golden') {
      this.rimLight.color.setHex(0xffd6a5);
      this.rimLight.intensity = 1.18;
    } else {
      this.rimLight.color.setHex(0xc2f0ff);
      this.rimLight.intensity = 1.12;
    }
    this.rimColorUniform.value.copy(this.rimLight.color);

    this.terrainMat.color.setHex(zone.snowTint);

    this.skyMat.uniforms.uTopColor.value.copy(this.baseSkyTop);
    this.skyMat.uniforms.uHorizonColor.value.copy(this.baseSkyHorizon);
    this.skyMat.uniforms.uSunColor.value.setHex(zone.sunColor);
    this.skyMat.uniforms.uSunDir.value
      .set(zone.sunPos[0], zone.sunPos[1], zone.sunPos[2])
      .normalize();
    this.snowSparkleSunDir.value.copy(this.skyMat.uniforms.uSunDir.value);
    this.mountainSunDirUniform.value.copy(this.skyMat.uniforms.uSunDir.value);
    this.mountainSunColorUniform.value.setHex(zone.sunColor);
    this.rimSunDirUniform.value.copy(this.skyMat.uniforms.uSunDir.value);
    this.skyMat.uniforms.uAurora.value = zone.auroraIntensity;

    // Sync volumetric sunbeam shafts with current biome sun color, side & intensity
    this.baseSunbeamIntensity = zone.sunbeamIntensity;
    if (this.sunbeamMat) {
      this.sunbeamMat.uniforms.uColor.value.setHex(zone.sunbeamColor);
      this.sunbeamMat.uniforms.uIntensity.value = zone.sunbeamIntensity;
    }
    if (this.sunbeamGroup) {
      const sunSign = zone.sunPos[0] >= 0 ? -1 : 1;
      for (const child of this.sunbeamGroup.children) {
        child.rotation.z = sunSign * Math.abs(child.rotation.z);
      }
    }

    this.effects.setSnowfallIntensity(zone.snowfallRate);
    this.effects.setBlizzardIntensity(0);
  }

  private clearEntities(): void {
    for (const s of this.snowballs) this.scene.remove(s.mesh);
    for (const t of this.slopeTrees) this.scene.remove(t.group);
    for (const g of this.gifts) this.scene.remove(g.group);
    for (const b of this.turboPickups) this.scene.remove(b.group);
    for (const pu of this.powerupPickups) this.scene.remove(pu.group);
    for (const p of this.icePatches) this.scene.remove(p.mesh);
    for (const r of this.ramps) this.scene.remove(r.group);
    for (const hp of this.halfpipes) this.scene.remove(hp.group);
    for (const ab of this.aerialBanners) {
      this.scene.remove(ab.group);
      ab.texture.dispose();
      ab.material.dispose();
    }
    for (const ib of this.iceBridges) this.scene.remove(ib.group);
    for (const fp of this.fallenPines) this.scene.remove(fp.group);
    for (const fa of this.forestAnimals) this.scene.remove(fa.group);
    for (const cp of this.escapeCheckpoints) this.scene.remove(cp.group);
    if (this.finishArchObj) {
      this.scene.remove(this.finishArchObj);
      this.finishArchObj = null;
    }

    this.snowballs = [];
    this.slopeTrees = [];
    this.gifts = [];
    this.turboPickups = [];
    this.powerupPickups = [];
    this.icePatches = [];
    this.ramps = [];
    this.halfpipes = [];
    this.aerialBanners = [];
    this.scheduledFireworks = [];
    this.iceBridges = [];
    this.fallenPines = [];
    this.forestAnimals = [];
    this.escapeCheckpoints = [];
    this.effects.clearBursts();
  }

  public startRun(level?: number): void {
    this.endlessMode = false;
    this.bossMode = false;
    this.avalancheEscapeMode = false;
    this.trickAttackMode = false;
    this.ghostRaceMode = false;
    const requested = level ?? this.currentLevel;
    this.currentLevel = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(requested)));
    this.levelConfig = getLevelConfig(this.currentLevel);
    this.beginConfiguredRun(false);
  }

  public startEndlessRun(): void {
    this.endlessMode = true;
    this.bossMode = false;
    this.avalancheEscapeMode = false;
    this.trickAttackMode = false;
    this.ghostRaceMode = false;
    this.endlessNextMilestone = 250;
    this.endlessZoneIndex = 0;
    this.levelConfig = getEndlessRunConfig();
    this.beginConfiguredRun(false);
  }

  public startBossChase(): void {
    this.endlessMode = false;
    this.bossMode = true;
    this.avalancheEscapeMode = false;
    this.trickAttackMode = false;
    this.ghostRaceMode = false;
    this.levelConfig = getBossChaseConfig();
    this.beginConfiguredRun(true);
  }

  public startAvalancheEscape(): void {
    this.endlessMode = false;
    this.bossMode = false;
    this.avalancheEscapeMode = true;
    this.trickAttackMode = false;
    this.ghostRaceMode = false;
    this.avalancheEscapeCheckpointsCleared = 0;
    this.avalancheEscapeCheckpointTimer = 11.0;
    this.avalancheEscapeWallSurging = false;
    this.avalancheWallGap = 22;
    this.avalancheWallDanger = THREE.MathUtils.clamp(1 - this.avalancheWallGap / 26, 0, 1);
    this.avalancheWallScale = 1.0;
    this.levelConfig = getAvalancheEscapeConfig();
    this.beginConfiguredRun(false);
    this.spawnEscapeCheckpoints();
    this.avalancheWallGroup.visible = true;
    this.bossCamBlend = 0.85;
    this.syncAvalancheWallVisual(0.016, 0);
    this.addCameraShake(0.72);
    this.audio.playSfx('avalanche_roar');
    this.ui.showTrickPopup('AVALANCHE ESCAPE!', 'HIT CHECKPOINTS TO SURGE AHEAD!', 'mega');
    pulseHaptic([35, 25, 50]);
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  public startTrickAttack(): void {
    this.endlessMode = false;
    this.bossMode = false;
    this.avalancheEscapeMode = false;
    this.trickAttackMode = true;
    this.ghostRaceMode = false;
    this.trickAttackTimeRemaining = TRICK_ATTACK_DURATION;
    this.trickAttackLastCountdownSec = 11;
    this.trickAttackStunts = 0;
    this.trickAttackBestChain = 1.0;
    this.levelConfig = getTrickAttackConfig();
    this.beginConfiguredRun(false);
    this.ui.showTrickPopup('TRICK ATTACK!', '90s · HALFPIPES, FLIPS & 10X FIREWORKS!', 'big');
  }

  public startGhostRace(): void {
    this.endlessMode = false;
    this.bossMode = false;
    this.avalancheEscapeMode = false;
    this.trickAttackMode = false;
    this.ghostRaceMode = true;
    this.levelConfig = getGhostRaceConfig();
    this.beginConfiguredRun(false);
    this.applyGhostGlow(this.records.equippedGhostGlow);

    this.ghostRunElapsed = 0;
    this.ghostRecordAccum = 0;
    this.recordingGhostSamples = [];
    this.ghostNewPersonalBest = false;
    this.ghostIsBenchmarkRun = this.bestGhostRun === null;
    this.ghostSplitSeconds = this.bestGhostRun ? 0 : null;
    this.recordGhostSample(true);

    if (this.bestGhostRun) {
      this.ghostRoot.visible = true;
      this.updateGhostPlayback(0.016);
      this.ui.showTrickPopup(
        'GHOST RACE!',
        `BEAT YOUR PB · ${formatGhostTime(this.bestGhostRun.finishTime)}!`,
        'big',
      );
    } else {
      this.ghostRoot.visible = false;
      this.ui.showTrickPopup(
        'BENCHMARK RUN!',
        'SET YOUR FIRST PERSONAL BEST GHOST!',
        'big',
      );
    }
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  public clearGhostTest(): void {
    this.bestGhostRun = null;
    this.records.bestGhostTime = null;
    this.ghostRoot.visible = false;
    this.ghostSplitSeconds = null;
    void clearGhostRun();
    void saveRecords(this.records);
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  private recordGhostSample(force = false): void {
    if (!this.ghostRaceMode) return;
    if (!force && this.ghostRecordAccum < 0.05) return;
    this.ghostRecordAccum = 0;

    const trickState = this.isAirborne
      ? this.airBackflips + this.airFrontflips + this.airSpins > 0 ||
        this.airGrabAwarded ||
        Math.abs(this.airFlipAngle) > 0.35 ||
        Math.abs(this.airSpinAngle) > 0.35
        ? 2
        : 1
      : 0;

    this.recordingGhostSamples.push({
      t: Math.round(this.ghostRunElapsed * 1000) / 1000,
      d: Math.round(this.distance * 100) / 100,
      x: Math.round(this.playerX * 100) / 100,
      y: Math.round(this.playerY * 100) / 100,
      rx: Math.round(this.playerVisual.rotation.x * 1000) / 1000,
      ry: Math.round(this.playerVisual.rotation.y * 1000) / 1000,
      rz: Math.round(this.playerVisual.rotation.z * 1000) / 1000,
      tr: trickState,
    });
  }

  private updateGhostPlayback(dt: number): void {
    if (!this.ghostRaceMode || !this.bestGhostRun) {
      if (!this.garageGhostPreview) {
        this.ghostRoot.visible = false;
      }
      return;
    }

    const gs = sampleGhostAtTime(this.bestGhostRun, this.ghostRunElapsed);
    this.ghostCurX = gs.x;
    this.ghostCurY = gs.y;
    this.ghostCurDist = gs.d;

    this.ghostRoot.visible = true;
    this.ghostRoot.position.set(gs.x, 0.04 + gs.y, -gs.d);
    this.ghostVisual.rotation.order = gs.tr >= 1 ? 'YXZ' : 'XYZ';
    this.ghostVisual.rotation.set(gs.rx, gs.ry, gs.rz);

    // Pulse the custom holographic aura, beacon & luminous particle trail
    const isTrick = gs.tr >= 2;
    const isAir = gs.tr >= 1;
    if (this.ghostHoloMat) {
      const shimmer = 0.52 + Math.sin(this.elapsedClock * 8.5) * 0.07;
      this.ghostHoloMat.opacity = isTrick ? shimmer + 0.14 : shimmer;
      this.ghostHoloMat.emissiveIntensity = isTrick ? 2.1 : isAir ? 1.75 : 1.5;
    }
    if (this.ghostAuraRing) {
      const rPulse = 1.0 + Math.sin(this.elapsedClock * 10) * 0.08 + (isAir ? 0.14 : 0);
      this.ghostAuraRing.scale.set(rPulse, 1, rPulse);
      this.ghostAuraRing.rotation.z += dt * (isTrick ? 5.2 : 2.2);
    }
    if (this.ghostBeaconMesh) {
      this.ghostBeaconMesh.position.y = 2.68 + Math.sin(this.elapsedClock * 6.5) * 0.18;
      this.ghostBeaconMesh.rotation.y += dt * (isTrick ? 6.0 : 2.8);
    }

    // Emit glowing custom-colored particle trail behind the Ghost Sled
    const glowCfg = getGhostGlowConfig(this.activeGhostGlow);
    this.effects.emitGhostTrail(
      gs.x,
      0.04 + gs.y,
      -gs.d,
      glowCfg.trailPrimaryHex,
      glowCfg.trailSecondaryHex,
      isAir,
      isTrick,
      dt,
    );

    // Live Split / Gap: positive = player is ahead of ghost, negative = behind ghost
    const ghostTimeAtPlayerDist = findGhostTimeAtDistance(this.bestGhostRun, this.distance);
    this.ghostSplitSeconds = ghostTimeAtPlayerDist - this.ghostRunElapsed;
  }

  public restartCurrentMode(): void {
    if (this.ghostRaceMode) {
      this.startGhostRace();
    } else if (this.avalancheEscapeMode) {
      this.startAvalancheEscape();
    } else if (this.trickAttackMode) {
      this.startTrickAttack();
    } else if (this.endlessMode) {
      this.startEndlessRun();
    } else if (this.bossMode) {
      this.startBossChase();
    } else {
      this.startRun(this.currentLevel);
    }
  }

  private beginConfiguredRun(startAvalancheImmediately: boolean): void {
    this.audio.unlock();
    this.audio.playSfx('click');

    this.rng = createSeededRng(this.levelConfig.seed);

    this.clearEntities();
    this.applyZoneTheme(this.levelConfig.zone);

    this.screen = 'playing';
    this.paused = false;
    this.pausedBySystem = false;
    this.adReviveUsedThisRun = false;
    this.reviveInvulnTimer = 0;
    this.ui.setGameOverRewardState(false);
    this.ui.setGameOverAdNotice('');
    this.garageOpen = false;
    this.garageGhostPreview = false;
    this.sponsorsOpen = false;
    this.ui.closeSponsorsModal();
    this.garageCamBlend = 0;
    this.newlyUnlockedGear = [];
    this.applyCustomization(
      this.records.equippedHelmet,
      this.records.equippedApparel,
      this.records.equippedSledPaint,
    );
    this.applyGhostGlow(this.records.equippedGhostGlow);
    this.playerX = 0;
    this.playerY = 0;
    this.playerVx = 0;
    this.playerVy = 0;
    this.playerZ = 0;
    this.playerBank = 0;
    this.playerYaw = 0;
    this.playerPitch = -0.06;
    this.landingCompress = 0;
    this.isAirborne = false;
    this.onRampSurface = false;
    this.onHalfpipe = false;
    this.halfpipeBankAngle = 0;
    this.playerAlive = true;

    this.score = 0;
    this.runGifts = 0;
    this.runGoldenGifts = 0;
    this.runCloseCalls = 0;
    this.runJumps = 0;
    this.smashedCount = 0;
    this.distance = 0;
    this.currentSpeed = this.levelConfig.baseSpeed;
    this.timeScale = 1.0;
    this.slowMoRemaining = 0;
    this.boostRemaining = 0;
    this.magnetRemaining = 0;
    this.ploughRemaining = 0;
    this.magnetSparkTimer = 0;
    this.iceSlipRemaining = 0;
    this.wobbleRemaining = 0;
    this.bounceRecoveryTimer = 0;
    this.bouncyRecoveries = 0;
    this.crashCause = null;
    this.isNewBest = false;
    this.ghostRoot.visible = false;
    this.ghostRunElapsed = 0;
    this.ghostRecordAccum = 0;
    this.recordingGhostSamples = [];
    this.ghostSplitSeconds = null;
    this.ghostCurX = 0;
    this.ghostCurY = 0;
    this.ghostCurDist = 0;
    this.ghostNewPersonalBest = false;
    this.ghostIsBenchmarkRun = false;
    this.cameraShake = 0;
    this.cameraShakePhase = 0;
    this.camPunchY = 0;
    this.camPunchZ = 0;
    this.camFovKick = 0;
    this.camBaseX = 0;
    this.camBaseY = 5.4;
    this.pointerActive = false;
    this.pointerSteer = 0;
    this.pointerPitch = 0;
    this.audio.resetLastPlayedSfx();

    this.turboAuraMesh.visible = false;
    this.magnetAuraMesh.visible = false;
    this.ploughAuraMesh.visible = false;
    if (this.sledPloughNode) this.sledPloughNode.visible = false;

    this.comboCount = 0;
    this.comboMultiplier = 1;
    this.comboTimer = 0;
    this.maxCombo = 1;
    this.lastTrickLabel = null;
    this.lastComboMilestoneReached = 0;
    this.celebrationCount = 0;

    this.jumpAirtime = 0;
    this.jumpPeakHeight = 0;
    this.jumpClearedSnowballs = 0;
    this.jumpClearedTrees = 0;
    this.jumpClearedIce = 0;
    this.jumpClearedFallenPines = 0;
    this.jumpClearedBridges = 0;
    this.jumpClearedAnimals = 0;
    this.jumpAerialGifts = 0;
    this.airFlipAngle = 0;
    this.airFlipVel = 0;
    this.airSpinAngle = 0;
    this.airSpinVel = 0;
    this.airRollAngle = 0;
    this.airFlipAccum = 0;
    this.airSpinAccum = 0;
    this.airBackflips = 0;
    this.airFrontflips = 0;
    this.airSpins = 0;
    this.airGrabHold = 0;
    this.airGrabAwarded = false;
    this.airSuperGrabAwarded = false;
    this.airChainMultiplier = 1.0;
    this.airPendingPoints = 0;
    this.airWhooshAccum = 0;
    this.airTrickSummary = null;
    this.inStuntZone = false;
    this.stuntZoneMultiplier = 1;
    this.stuntZoneCamBlend = 0;
    this.totalFlipsLanded = 0;
    this.stuntCount = 0;
    this.lastStuntBonus = 0;

    this.weatherState = 'clear';
    this.weatherPhaseTimer = this.levelConfig.blizzardFirstDelay;
    this.weatherCycleCount = 0;
    this.blizzardIntensity = 0;
    this.flurryIntensity = 0;
    this.flurryActive = false;
    this.flurryTimer = 4.5 + this.rng() * 3.5;
    this.fogPatchIntensity = 0;
    this.fogPatchActive = false;
    this.fogPatchTimer = 7.5 + this.rng() * 4.5;
    this.dynamicWeatherLabel = null;
    this.effects.setDynamicWeather(0, 0);

    this.avalancheActive = false;
    this.avalancheGap = 25;
    this.avalancheDanger = 0;
    this.avalancheScale = 0.72;
    this.avalancheSpeedBonus = 0;
    this.bossFinalSprintCalled = false;
    this.bossCamBlend = startAvalancheImmediately ? 0.65 : 0;
    this.avalancheGroup.visible = false;
    this.avalancheWallGroup.visible = false;

    this.rescueHeliActive = false;
    this.rescueActive = false;
    this.rescueTimer = 0;
    this.rescueArchZ = 0;
    this.rescueArchHit = false;
    this.rescueStartX = 0;
    this.rescueAvalancheZ = 0;
    this.rescueCalloutShown = false;
    this.helicopterGroup.visible = false;
    this.audio.updateHelicopterAudio(0, 0);

    this.nextRowDistance = this.trickAttackMode ? 28 : 38;
    this.lastRampLandingClearUntilDist = -999;
    this.lastWoodenSkiJumpDist = -999;
    this.lastHalfpipeDistance = -999;
    this.lastBridgeDistance = -999;
    this.lastFallenPineDistance = -999;
    this.lastAnimalDistance = -999;
    this.lastPowerupDistance = -999;
    this.corridorCenterX = 0;
    this.finishSpawned = false;

    // Reset border props cleanly around z=0
    const count = this.borderProps.length;
    for (let i = 0; i < count; i++) {
      const p = this.borderProps[i];
      p.z = -i * (SCENERY_SPAN / count) + 25;
      p.obj.position.z = p.z;
    }

    // Pre-populate initial rows ahead so the slope is immediately rich & alive
    this.spawnAheadRows();
    if (startAvalancheImmediately) {
      this.triggerAvalancheStart();
    }
    this.syncPlayerAndCamera(0.016);
    this.ui.closeLevelModal();
    this.ui.closeGarageModal();
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  public selectLevel(level: number): void {
    const clamped = Math.max(1, Math.min(this.records.highestUnlockedLevel, Math.floor(level)));
    this.startRun(clamped);
  }

  public unlockAllLevels(): void {
    this.audio.unlock();
    this.audio.playSfx('gift_gold', 1.12);
    this.records.highestUnlockedLevel = TOTAL_LEVELS;
    void saveRecords(this.records);
    this.ui.rebuildLevelGrid(this.records, this.currentLevel);
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  public nextLevel(): void {
    if (this.ghostRaceMode) {
      this.startGhostRace();
      return;
    }
    if (this.avalancheEscapeMode) {
      this.startAvalancheEscape();
      return;
    }
    if (this.trickAttackMode) {
      this.startTrickAttack();
      return;
    }
    if (this.endlessMode) {
      this.startEndlessRun();
      return;
    }
    if (this.bossMode) {
      this.startBossChase();
      return;
    }
    const next = this.currentLevel >= TOTAL_LEVELS ? 1 : this.currentLevel + 1;
    this.startRun(next);
  }

  public setPaused(p: boolean): void {
    if (this.screen !== 'playing') return;
    this.paused = p || this.systemPaused || this.adInProgress;
    this.audio.updateSledAudio(!this.paused, 0, 1, false, false, 0, false, 38);
    this.audio.updateDjMusic(!this.paused, this.comboMultiplier, this.timeScale, this.trickAttackMode);
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  public togglePause(): void {
    if (this.screen !== 'playing' || this.systemPaused || this.adInProgress) return;
    this.audio.playSfx('click');
    this.setPaused(!this.paused);
  }

  private handleSystemPause(): void {
    this.systemPaused = true;
    if (this.screen === 'playing' && !this.paused) {
      this.paused = true;
      this.pausedBySystem = true;
    }
    this.audio.setSystemPaused(true);
    this.audio.updateSledAudio(false, 0, 1, false, false, 0, false, 38);
    this.audio.updateDjMusic(false, this.comboMultiplier, this.timeScale, this.trickAttackMode);
    this.ui.sync(this.getStateSnapshot(), this.records);
    // Flush save immediately as YouTube may evict the game shortly after onPause
    void flushCloudSaveNow(this.records);
  }

  private handleSystemResume(): void {
    this.systemPaused = false;
    if (this.pausedBySystem && !this.adInProgress) {
      this.paused = false;
    }
    this.pausedBySystem = false;
    this.audio.setSystemPaused(false);
    this.timer.reset();
    if (this.screen === 'playing' && !this.paused && !this.adInProgress) {
      this.audio.updateDjMusic(true, this.comboMultiplier, this.timeScale, this.trickAttackMode);
    }
    this.ui.sync(this.getStateSnapshot(), this.records);
    void ytPlayables.getLanguage().then(() => {
      this.ui.sync(this.getStateSnapshot(), this.records);
    });
  }

  private async requestInterstitialSafely(): Promise<void> {
    if (this.adInProgress) return;
    this.adInProgress = true;
    const wasPlaying = this.screen === 'playing';
    const prevPaused = this.paused;
    if (wasPlaying) {
      this.paused = true;
    }
    this.audio.setAdPlaying(true);
    this.ui.sync(this.getStateSnapshot(), this.records);
    try {
      const ok = await ytPlayables.requestInterstitialAd();
      if (ok) {
        this.lastInterstitialMs = Date.now();
      }
    } finally {
      this.adInProgress = false;
      if (wasPlaying) {
        this.paused = prevPaused || this.systemPaused;
      }
      this.audio.setAdPlaying(false);
      this.timer.reset();
      this.ui.sync(this.getStateSnapshot(), this.records);
    }
  }

  private async maybeShowInterstitialBeforeRun(): Promise<void> {
    if (this.adInProgress) return;
    if (this.completedRuns >= 1 && Date.now() - this.lastInterstitialMs >= 45000) {
      await this.requestInterstitialSafely();
    }
  }

  private async handleUiNextLevelWithInterstitial(): Promise<void> {
    if (this.adInProgress) return;
    await this.maybeShowInterstitialBeforeRun();
    this.nextLevel();
  }

  private async handleUiRestartWithInterstitial(): Promise<void> {
    if (this.adInProgress) return;
    await this.maybeShowInterstitialBeforeRun();
    this.restartCurrentMode();
  }

  private syncGameOverRewardButton(): void {
    const canRevive =
      this.screen === 'gameover' &&
      !this.adReviveUsedThisRun &&
      (!this.trickAttackMode || this.trickAttackTimeRemaining > 0);
    this.ui.setGameOverRewardState(canRevive, '📺 SECOND WIND (AD)', this.adInProgress);
  }

  private syncGarageRewardButton(): void {
    if (!this.garageOpen) {
      this.ui.setGarageRewardState(false);
      return;
    }
    const locked = this.ui.getPreviewedLockedGear(this.records);
    if (!locked) {
      this.ui.setGarageRewardState(false);
      return;
    }
    this.ui.setGarageRewardState(true, `📺 UNLOCK ${locked.name.toUpperCase()} (AD)`, this.adInProgress);
  }

  private async handleRewardedRevive(): Promise<void> {
    if (this.adInProgress || this.adReviveUsedThisRun || this.screen !== 'gameover') return;
    this.adInProgress = true;
    this.ui.setGameOverRewardState(true, 'LOADING AD...', true);
    this.ui.setGameOverAdNotice('');
    this.audio.setAdPlaying(true);
    this.ui.sync(this.getStateSnapshot(), this.records);

    let earned = false;
    try {
      earned = await ytPlayables.requestRewardedAd(REWARD_IDS.SECOND_WIND);
    } catch {
      earned = false;
    } finally {
      this.adInProgress = false;
      this.audio.setAdPlaying(false);
      this.timer.reset();
    }

    if (!earned) {
      this.syncGameOverRewardButton();
      this.ui.setGameOverAdNotice(
        ytPlayables.isInPlayablesEnv()
          ? 'Ad closed early — watch the full ad for a Second Wind.'
          : 'Rewarded ads are available when playing on YouTube Playables.',
      );
      this.ui.sync(this.getStateSnapshot(), this.records);
      return;
    }

    this.adReviveUsedThisRun = true;
    this.reviveInvulnTimer = 3.0;
    this.crashCause = null;
    this.playerAlive = true;
    this.screen = 'playing';
    this.paused = this.systemPaused;
    this.pausedBySystem = false;
    this.wobbleRemaining = 0;
    this.iceSlipRemaining = 0;
    this.timeScale = 1.0;
    this.slowMoRemaining = 0;
    this.playerX = Math.max(
      -(this.levelConfig.slopeHalfWidth - 1.5),
      Math.min(this.levelConfig.slopeHalfWidth - 1.5, this.playerX),
    );
    this.playerVx = 0;
    this.playerY = 0.75;
    this.playerVy = 4.2;
    this.isAirborne = true;
    this.airFlipAngle = 0;
    this.airFlipVel = 0;
    this.airSpinAngle = 0;
    this.airSpinVel = 0;
    this.airRollAngle = 0;
    this.resetPerJumpTrackers();
    this.currentSpeed = Math.max(this.levelConfig.baseSpeed, this.currentSpeed * 0.85);
    this.cameraShake = 0.25;

    if (this.avalancheActive) {
      this.avalancheGap = Math.max(this.avalancheGap, 18);
      this.avalancheDanger = THREE.MathUtils.clamp(1 - this.avalancheGap / 25, 0, 1);
      this.syncAvalancheVisual(0.016, Math.min(1, this.distance / Math.max(1, this.levelConfig.targetDistance)));
    }
    if (this.avalancheEscapeMode) {
      this.avalancheWallGap = Math.max(this.avalancheWallGap, 18);
      this.avalancheWallDanger = THREE.MathUtils.clamp(1 - this.avalancheWallGap / 26, 0, 1);
      this.avalancheEscapeCheckpointTimer = Math.max(this.avalancheEscapeCheckpointTimer, 6.0);
      this.avalancheEscapeWallSurging = false;
      this.syncAvalancheWallVisual(0.016, Math.min(1, this.distance / Math.max(1, this.levelConfig.targetDistance)));
    }

    this.ui.setGameOverRewardState(false);
    this.ui.setGameOverAdNotice('');
    this.audio.unlock();
    this.audio.playSfx('gift_gold', 1.15);
    this.effects.emitTurboPickupBurst(this.playerX, this.playerY + 0.5, this.playerZ);
    this.ui.showCallout('✦ SECOND WIND! KEEP CARVING!', 'gold');
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  private async handleRewardedGearUnlock(): Promise<void> {
    if (this.adInProgress || !this.garageOpen) return;
    const locked = this.ui.getPreviewedLockedGear(this.records);
    if (!locked) return;

    this.adInProgress = true;
    this.ui.setGarageRewardState(true, 'LOADING AD...', true);
    this.ui.setGarageAdNotice('');
    this.audio.setAdPlaying(true);

    let earned = false;
    try {
      earned = await ytPlayables.requestRewardedAd(REWARD_IDS.UNLOCK_GEAR);
    } catch {
      earned = false;
    } finally {
      this.adInProgress = false;
      this.audio.setAdPlaying(false);
      this.timer.reset();
    }

    if (!earned) {
      this.syncGarageRewardButton();
      this.ui.setGarageAdNotice(
        ytPlayables.isInPlayablesEnv()
          ? 'Ad closed early — watch the full ad to unlock this gear.'
          : 'Rewarded ads are available when playing on YouTube Playables.',
      );
      return;
    }

    if (!this.records.adUnlockedGear.includes(locked.id)) {
      this.records.adUnlockedGear.push(locked.id);
    }
    if (locked.kind === 'helmet') {
      this.records.equippedHelmet = locked.id as HelmetId;
    } else if (locked.kind === 'apparel') {
      this.records.equippedApparel = locked.id as ApparelId;
    } else {
      this.records.equippedSledPaint = locked.id as SledPaintId;
    }
    this.applyCustomization(
      this.records.equippedHelmet,
      this.records.equippedApparel,
      this.records.equippedSledPaint,
    );
    this.audio.unlock();
    this.audio.playSponsorCompleteFanfare();
    void saveRecords(this.records);
    this.ui.rebuildGarageGrid(this.records);
    this.syncGarageRewardButton();
    this.ui.setGarageAdNotice(`★ Unlocked & equipped ${locked.name}!`);
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  public toggleMute(): void {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    this.records.muted = muted;
    void saveRecords(this.records);
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  public toggleMusic(): boolean {
    this.audio.unlock();
    const enabled = this.audio.toggleMusic();
    this.records.musicEnabled = enabled;
    if (this.screen === 'playing' && !this.paused) {
      this.audio.updateDjMusic(true, this.comboMultiplier, this.timeScale, this.trickAttackMode);
    }
    void saveRecords(this.records);
    this.ui.sync(this.getStateSnapshot(), this.records);
    return enabled;
  }

  private syncEndlessDifficulty(dist: number): void {
    const cfg = this.levelConfig;
    const tier = 1 - Math.exp(-dist / 1200); // Smoothly approaches 1.0 over long runs
    cfg.slopeHalfWidth = 9.8 - tier * 1.8;
    cfg.obstacleRowSpacing = 18.0 - tier * 7.2;
    cfg.snowballChance = Math.min(0.88, 0.42 + tier * 0.44);
    cfg.snowballCrossSpeed = 2.6 + tier * 6.0;
    cfg.treeClusterChance = Math.min(0.84, 0.34 + tier * 0.48);
    cfg.icePatchChance = Math.min(0.54, 0.22 + tier * 0.30);
    cfg.goldenGiftChance = Math.min(0.28, 0.16 + tier * 0.12);
    cfg.rampChance = Math.min(0.48, 0.36 + tier * 0.12);
    cfg.level = 1 + Math.min(54, Math.floor(tier * 54));
  }

  private spawnAheadRows(): void {
    const cfg = this.levelConfig;
    const lookAheadDist = this.distance + 135;

    if (this.endlessMode || this.trickAttackMode) {
      while (this.nextRowDistance <= lookAheadDist) {
        if (this.endlessMode) {
          this.syncEndlessDifficulty(this.nextRowDistance);
        }
        const rowZ = -this.nextRowDistance;
        this.spawnSlopeRow(rowZ);
        this.nextRowDistance += cfg.obstacleRowSpacing * (0.88 + this.rng() * 0.24);
      }
      return;
    }

    while (this.nextRowDistance <= lookAheadDist && this.nextRowDistance < cfg.targetDistance - 24) {
      const rowZ = -this.nextRowDistance;
      this.spawnSlopeRow(rowZ);
      this.nextRowDistance += cfg.obstacleRowSpacing * (0.88 + this.rng() * 0.24);
    }

    if (!this.finishSpawned && this.distance + 165 >= cfg.targetDistance) {
      this.spawnFinishArch(-cfg.targetDistance);
    }
  }

  private spawnSlopeRow(z: number): void {
    const cfg = this.levelConfig;
    const halfW = cfg.slopeHalfWidth;
    const rowDist = -z;

    // Smoothly meander the guaranteed safe slalom corridor
    const maxShift = Math.min(3.4, halfW * 0.55);
    this.corridorCenterX += (this.rng() - 0.5) * 2 * maxShift;
    this.corridorCenterX = Math.max(
      -(halfW - 2.2),
      Math.min(halfW - 2.2, this.corridorCenterX),
    );
    const safeClearance = Math.max(2.35, 3.2 - (cfg.level / TOTAL_LEVELS) * 0.75);

    const isSafeFromCorridor = (x: number): boolean => Math.abs(x - this.corridorCenterX) > safeClearance;

    // Dedicated Trick Attack stunt slope: 3D Halfpipes + frequent snow ramps + Mega Kickers, open landing zones, aerial gift arcs
    if (this.trickAttackMode) {
      const inLandingZone = rowDist < this.lastRampLandingClearUntilDist;
      const canSpawnHalfpipe =
        !inLandingZone &&
        rowDist >= 52 &&
        rowDist - this.lastHalfpipeDistance >= 88 &&
        (this.lastHalfpipeDistance < 0 || this.rng() < 0.42);

      if (canSpawnHalfpipe) {
        const hpCenterX = Math.max(-2.0, Math.min(2.0, this.corridorCenterX * 0.35));
        const hpCenterZ = z - 12.0;
        this.spawnHalfpipe(hpCenterX, hpCenterZ);
        this.lastHalfpipeDistance = rowDist;
        // Keep the entire 26m halfpipe + 18m exit landing corridor clear of obstacles
        this.lastRampLandingClearUntilDist = rowDist + 44;

        // Elevated aerial gift arcs above both halfpipe lips + golden center crown
        this.spawnGift(hpCenterX - 5.4, hpCenterZ + 3.0, 'gold', 5.4);
        this.spawnGift(hpCenterX - 3.0, hpCenterZ - 4.0, 'teal', 6.2);
        this.spawnGift(hpCenterX + 5.4, hpCenterZ - 1.5, 'gold', 5.4);
        this.spawnGift(hpCenterX + 3.0, hpCenterZ - 8.5, 'gold', 6.2);
        this.spawnGift(hpCenterX, hpCenterZ - 6.0, 'gold', 5.8);
        return;
      }

      const shouldSpawnRamp = !inLandingZone && (rowDist <= 44 || this.rng() < cfg.rampChance);
      if (shouldSpawnRamp) {
        const canSpawnWooden =
          rowDist >= 55 && rowDist - this.lastWoodenSkiJumpDist >= 72 && this.rng() < 0.44;
        const isMega = !canSpawnWooden && rowDist > 45 && this.rng() < 0.52;
        const rx = Math.max(
          -(halfW - (canSpawnWooden ? 3.4 : 2.8)),
          Math.min(halfW - (canSpawnWooden ? 3.4 : 2.8), this.corridorCenterX + (this.rng() - 0.5) * 2.4),
        );
        if (canSpawnWooden) {
          this.spawnWoodenSkiJump(rx, z - 3.0);
          this.lastWoodenSkiJumpDist = rowDist;
          this.lastRampLandingClearUntilDist = rowDist + 36;
          // High-flying stunt-zone golden gift arc soaring above the wooden takeoff lip
          this.spawnGift(rx, z - 12.5, 'gold', 5.8);
          this.spawnGift(rx, z - 20.0, 'gold', 7.2);
          this.spawnGift(rx, z - 27.5, 'gold', 6.1);
        } else {
          this.spawnSnowRamp(rx, z - 2.0, isMega);
          this.lastRampLandingClearUntilDist = rowDist + (isMega ? 25 : 19);

          // Generous elevated aerial gift arc matching the kicker trajectory
          const arcPeakY = isMega ? 4.4 : 3.0;
          const arcSpan = isMega ? 18.5 : 13.5;
          this.spawnGift(rx, z - arcSpan * 0.52, this.rng() < 0.45 ? 'gold' : 'teal', arcPeakY * 0.85);
          this.spawnGift(rx, z - arcSpan * 0.88, this.rng() < 0.55 ? 'gold' : 'red', arcPeakY);
          if (isMega) {
            this.spawnGift(rx, z - arcSpan * 1.24, 'gold', arcPeakY * 0.78);
          }

          // Occasionally place a second flanking standard ramp on the opposite side for line variety
          if (this.rng() < 0.36) {
            const altX = rx >= 0 ? -Math.min(halfW - 2.6, Math.abs(rx) + 4.4) : Math.min(halfW - 2.6, Math.abs(rx) + 4.4);
            if (Math.abs(altX - rx) > 4.2) {
              this.spawnSnowRamp(altX, z - 2.2, false);
              this.spawnGift(altX, z - 10.5, 'teal', 2.85);
            }
          }
        }
      } else {
        // Between ramps: inviting gift slalom & occasional turbo pickup, keeping landing zones clear of obstructions
        if (this.rng() < cfg.giftChance) {
          const gx = Math.max(-(halfW - 1.8), Math.min(halfW - 1.8, this.corridorCenterX + (this.rng() - 0.5) * 3.0));
          const variant: GiftVariant = this.rng() < cfg.goldenGiftChance ? 'gold' : this.rng() < 0.5 ? 'red' : 'teal';
          this.spawnGift(gx, z - 1.5, variant);
        }
        if (this.rng() < cfg.turboChance) {
          const bx = Math.max(-(halfW - 2.2), Math.min(halfW - 2.2, this.corridorCenterX + (this.rng() - 0.5) * 3.5));
          this.spawnTurboPickup(bx, z - 5.5);
        }
        // Only spawn light edge hazards well clear of ramp landing corridors
        if (!inLandingZone && this.rng() < cfg.treeClusterChance) {
          const edgeX = this.corridorCenterX >= 0 ? -(halfW - 1.5) : halfW - 1.5;
          this.spawnSlopeTree(edgeX, z);
        }
        if (!inLandingZone && this.rng() < cfg.snowballChance) {
          const rollFromLeft = this.rng() < 0.5;
          const startX = rollFromLeft ? -(halfW - 1.8) : halfW - 1.8;
          const vx = (rollFromLeft ? 1 : -1) * (cfg.snowballCrossSpeed * (0.6 + this.rng() * 0.5));
          this.spawnSnowball(startX, z - 2.0, vx, 0.92);
        }
      }
      return;
    }

    // Boss Chase mode & Level 55 final stretch: Collapsing Ice Bridges & Fallen Pine Obstacles
    const isBossStretch =
      this.bossMode || (cfg.level === TOTAL_LEVELS && rowDist >= cfg.targetDistance * 0.35);

    if (
      isBossStretch &&
      rowDist >= 56 &&
      rowDist < cfg.targetDistance - 48 &&
      rowDist - this.lastBridgeDistance >= 70 &&
      this.rng() < 0.42
    ) {
      const bx = Math.max(-(halfW - 3.6), Math.min(halfW - 3.6, this.corridorCenterX));
      this.spawnIceBridge(bx, z - 3.5);
      this.lastBridgeDistance = rowDist;
      this.corridorCenterX = bx;
      // Place inviting gifts guiding the player across the collapsing ice span
      this.spawnGift(bx, z - 1.5, 'teal', 0.42);
      this.spawnGift(bx, z - 5.5, this.rng() < 0.35 ? 'gold' : 'red', 0.42);
      // Reserve extra clean space after the chasm so landing/exiting is fair & readable
      this.nextRowDistance += 6.5;
      return;
    }

    let spawnedFallenPine = false;
    let spawnedRampX: number | null = null;

    const allowFallenPine =
      (isBossStretch &&
        rowDist >= 44 &&
        rowDist < cfg.targetDistance - 34 &&
        rowDist - this.lastFallenPineDistance >= 32 &&
        this.rng() < 0.46) ||
      (this.endlessMode &&
        rowDist >= 52 &&
        rowDist - this.lastFallenPineDistance >= 38 &&
        this.rng() < 0.42);

    if (allowFallenPine) {
      spawnedFallenPine = true;
      this.lastFallenPineDistance = rowDist;

      if (this.rng() < 0.5) {
        // Vaultable fallen pine across the corridor with a snow ramp directly ahead for a dramatic LOG VAULT!
        const lx = Math.max(-(halfW - 3.2), Math.min(halfW - 3.2, this.corridorCenterX));
        const halfLen = 2.65 + this.rng() * 0.45;
        this.spawnSnowRamp(lx, z + 4.4);
        this.spawnFallenPine(lx, z - 4.2, halfLen, (this.rng() - 0.5) * 0.14);
        this.spawnGift(lx, z - 4.2, this.rng() < 0.38 ? 'gold' : 'teal', 2.9);
        spawnedRampX = lx;
      } else {
        // Side-blocking fallen pine jutting from one edge while leaving a fair >= 3.4m steerable lane
        const blockLeft = this.corridorCenterX >= 0;
        const halfLen = 2.55 + this.rng() * 0.65;
        const lx = blockLeft
          ? -halfW + halfLen + 0.35
          : halfW - halfLen - 0.35;
        this.spawnFallenPine(lx, z - 1.5, halfLen, (blockLeft ? 1 : -1) * (0.06 + this.rng() * 0.1));
      }
    }

    // 1. Static 3D Pine Tree obstacles on the slope
    if (!spawnedFallenPine && this.rng() < cfg.treeClusterChance) {
      const treeCount = cfg.level >= 18 && this.rng() < 0.42 ? 2 : 1;
      for (let i = 0; i < treeCount; i++) {
        let tx = (this.rng() * 2 - 1) * (halfW - 1.1);
        if (!isSafeFromCorridor(tx)) {
          tx = this.corridorCenterX > 0 ? -halfW + 1.5 + this.rng() * 2.2 : halfW - 1.5 - this.rng() * 2.2;
        }
        this.spawnSlopeTree(tx, z + (this.rng() - 0.5) * 3.5);
      }
    }

    // 2. Rolling 3D Snowballs (escalates to occasional offset double-snowballs in upper biomes Lv 28-55)
    if (this.rng() < cfg.snowballChance) {
      const rollFromLeft = this.rng() < 0.5;
      const startX = (this.rng() * 2 - 1) * (halfW - 1.2);
      const vx = (rollFromLeft ? 1 : -1) * (cfg.snowballCrossSpeed * (0.55 + this.rng() * 0.65));
      const radius = 0.88 + this.rng() * 0.36;
      this.spawnSnowball(startX, z - 2.0, vx, radius);

      if (!this.endlessMode && !this.bossMode && cfg.level >= 28) {
        const pairChance = Math.min(0.45, (cfg.level - 26) / 68);
        if (this.rng() < pairChance) {
          const secondX = -Math.sign(startX || 1) * Math.min(halfW - 1.4, Math.abs(startX) * 0.5 + 2.4);
          const secondVx = -vx * (0.72 + this.rng() * 0.35);
          this.spawnSnowball(secondX, z - 5.2, secondVx, 0.86 + this.rng() * 0.28);
        }
      }
    }

    // 3. Slippery 3D Ice Patches (Shifting lateral ice patches in Endless Run mode!)
    if (!spawnedFallenPine && this.rng() < cfg.icePatchChance) {
      const ix = this.corridorCenterX + (this.rng() - 0.5) * 4.5;
      const clampedIx = Math.max(-(halfW - 2.0), Math.min(halfW - 2.0, ix));
      const shifting = this.endlessMode && rowDist >= 35 && this.rng() < 0.62;
      this.spawnIcePatch(
        clampedIx,
        z - 4.5,
        2.2 + this.rng() * 1.1,
        3.8 + this.rng() * 1.8,
        shifting,
      );
    }

    // 3b. Endless Run: Leaping Forest Animals (Deer & Mountain Foxes bounding from the treeline!)
    if (
      this.endlessMode &&
      !spawnedFallenPine &&
      rowDist >= 62 &&
      rowDist - this.lastAnimalDistance >= 46 &&
      this.rng() < 0.45
    ) {
      this.lastAnimalDistance = rowDist;
      const kind: 'deer' | 'fox' = this.rng() < 0.55 ? 'deer' : 'fox';
      const fromLeft = this.rng() < 0.5;
      this.spawnForestAnimal(kind, z - 5.2, fromLeft);
    }

    // 4. Snow Ramps & Massive Wooden Ski Jump Ramps (placed invitingly near the slalom line with elevated aerial gifts!)
    const inWoodenLanding = rowDist < this.lastRampLandingClearUntilDist;
    const canUpgradeWooden =
      !inWoodenLanding &&
      rowDist >= 62 &&
      rowDist - this.lastWoodenSkiJumpDist >= 88 &&
      (this.lastWoodenSkiJumpDist < 0 || this.rng() < (this.endlessMode ? 0.42 : 0.38));

    if (
      spawnedRampX === null &&
      !spawnedFallenPine &&
      !inWoodenLanding &&
      (this.rng() < cfg.rampChance || (this.lastWoodenSkiJumpDist < 0 && rowDist >= 90 && rowDist <= 145))
    ) {
      if (canUpgradeWooden) {
        const rx = Math.max(
          -(halfW - 3.3),
          Math.min(halfW - 3.3, this.corridorCenterX + (this.rng() - 0.5) * 2.0),
        );
        this.spawnWoodenSkiJump(rx, z - 3.2);
        spawnedRampX = rx;
        this.lastWoodenSkiJumpDist = rowDist;
        this.lastRampLandingClearUntilDist = rowDist + 34;

        // Soaring golden stunt-zone gift arc above the massive wooden takeoff lip
        this.spawnGift(rx, z - 12.5, 'gold', 5.6);
        this.spawnGift(rx, z - 20.0, 'gold', 6.9);
        this.spawnGift(rx, z - 27.0, 'gold', 5.8);
      } else {
        const rx = Math.max(
          -(halfW - 2.2),
          Math.min(halfW - 2.2, this.corridorCenterX + (this.rng() - 0.5) * 2.8),
        );
        this.spawnSnowRamp(rx, z - 2.4);
        spawnedRampX = rx;

        // Spawn 1-2 elevated aerial gifts along the jump trajectory!
        const aerialVariant: GiftVariant = this.rng() < cfg.goldenGiftChance + 0.14 ? 'gold' : 'teal';
        this.spawnGift(rx, z - 9.8, aerialVariant, 2.75);
        if (this.rng() < 0.55) {
          this.spawnGift(rx, z - 15.0, this.rng() < 0.35 ? 'gold' : 'red', 3.1);
        }
        // Occasionally place a vaultable obstacle just past the ramp lip for stunt bonuses
        if (this.rng() < 0.45) {
          if (this.rng() < 0.6) {
            this.spawnSnowball(rx, z - 8.6, (this.rng() - 0.5) * 2.4, 0.96);
          } else {
            this.spawnIcePatch(rx, z - 10.5, 2.2, 3.6, false);
          }
        }
      }
    }

    // 5. Wrapped 3D Gifts (placed invitingly near the slalom line!)
    if (spawnedRampX === null && this.rng() < cfg.giftChance) {
      const isGold = this.rng() < cfg.goldenGiftChance;
      const variant: GiftVariant = isGold ? 'gold' : this.rng() < 0.5 ? 'red' : 'teal';
      const gx = this.corridorCenterX + (this.rng() - 0.5) * 2.4;
      const clampedGx = Math.max(-(halfW - 1.4), Math.min(halfW - 1.4, gx));
      this.spawnGift(clampedGx, z - 1.2, variant);
    }

    // 6. Glowing Turbo Boost Pickup or Endless Power-Ups (Gift Magnet / Snow Plough Shield)
    let spawnedPowerup = false;
    if (
      this.endlessMode &&
      rowDist >= 55 &&
      rowDist - this.lastPowerupDistance >= 52 &&
      this.rng() < 0.44
    ) {
      spawnedPowerup = true;
      this.lastPowerupDistance = rowDist;
      const px = Math.max(
        -(halfW - 1.8),
        Math.min(halfW - 1.8, this.corridorCenterX + (this.rng() - 0.5) * 3.0),
      );
      const kind: 'magnet' | 'plough' = this.rng() < 0.5 ? 'magnet' : 'plough';
      this.spawnPowerupPickup(kind, px, z - 6.2);
    }

    if (!spawnedPowerup && this.rng() < cfg.turboChance) {
      const bx = Math.max(
        -(halfW - 1.6),
        Math.min(halfW - 1.6, this.corridorCenterX + (this.rng() - 0.5) * 3.2),
      );
      this.spawnTurboPickup(bx, z - 6.0);
    }
  }

  private spawnIceBridge(x: number, z: number): void {
    const group = new THREE.Group();
    const slopeFullW = this.levelConfig.slopeHalfWidth * 2 + 4.5;
    const halfW = 3.35;
    const halfL = 5.4;
    const totalLen = halfL * 2;

    // Deep recessed glacial chasm band spanning across the slope
    const chasmBed = new THREE.Mesh(this.chasmBedGeo, this.chasmBedMat);
    chasmBed.scale.set(slopeFullW, 1, totalLen);
    chasmBed.position.set(-x, 0.03, 0);
    chasmBed.receiveShadow = true;
    group.add(chasmBed);

    // Front & back snow-ice crevasse rims framing the chasm drop
    for (const edgeZ of [halfL + 0.25, -(halfL + 0.25)]) {
      const rim = new THREE.Mesh(this.chasmRimGeo, this.chasmRimMat);
      rim.scale.set(slopeFullW, 1, 1);
      rim.position.set(-x, 0.05, edgeZ);
      rim.receiveShadow = true;
      group.add(rim);
    }

    // Glowing cyan ice-beacon pylons flanking the bridge entrance & exit for high readability in fog
    for (const px of [-halfW - 0.35, halfW + 0.35]) {
      for (const pz of [halfL - 0.3, -halfL + 0.3]) {
        const pylon = new THREE.Mesh(this.bridgePylonGeo, this.bridgePylonMat);
        pylon.position.set(px, 0.92, pz);
        pylon.castShadow = true;
        group.add(pylon);
      }
    }

    // 6 articulated translucent ice slabs that crack & collapse downward as the sled crosses
    const slabCount = 6;
    const slabLen = totalLen / slabCount;
    const slabs: IceBridgeSlab[] = [];
    for (let i = 0; i < slabCount; i++) {
      const localZ = halfL - (i + 0.5) * slabLen;
      const slabGroup = new THREE.Group();
      slabGroup.position.set(0, 0.14, localZ);

      const deck = new THREE.Mesh(this.bridgeSlabGeo, this.bridgeSlabMat);
      deck.scale.set(halfW * 2, 1, slabLen * 0.94);
      deck.castShadow = true;
      deck.receiveShadow = true;
      slabGroup.add(deck);

      // Glowing fracture crack accent across each slab
      const crack = new THREE.Mesh(this.bridgeCrackGeo, this.bridgeCrackMat);
      crack.scale.set(halfW * 1.65, 1, 1);
      crack.position.set((i % 2 === 0 ? 1 : -1) * 0.25, 0.13, 0);
      crack.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.16;
      slabGroup.add(crack);

      group.add(slabGroup);
      slabs.push({
        mesh: slabGroup,
        localZ,
        collapsed: false,
        vy: 0,
        rx: 0,
        rz: 0,
      });
    }

    group.position.set(x, 0, z);
    this.scene.add(group);
    this.iceBridges.push({
      group,
      slabs,
      x,
      z,
      halfW,
      halfL,
      cracking: false,
      crossedBonusGiven: false,
      clearedAirborne: false,
      crackBurstTimer: 0,
    });
  }

  private spawnFallenPine(x: number, z: number, halfLen: number, yaw = 0): void {
    const group = new THREE.Group();
    const totalLen = halfLen * 2;

    // Horizontal pine log trunk
    const trunk = new THREE.Mesh(this.fallenTrunkGeo, this.fallenBarkMat);
    trunk.scale.set(totalLen, 1, 1);
    trunk.position.set(0, 0.48, 0);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    group.add(trunk);

    // Bright freshly snapped wood core on both ends so the obstacle silhouette reads clearly
    for (const endSide of [-1, 1]) {
      const cap = new THREE.Mesh(this.fallenWoodCoreGeo, this.fallenWoodCoreMat);
      cap.position.set(endSide * (halfLen + 0.02), 0.48, 0);
      group.add(cap);
    }

    // Sculpted snow drift dusting the top of the fallen trunk
    const snowCap = new THREE.Mesh(this.fallenSnowCapGeo, this.fallenSnowMat);
    snowCap.scale.set(totalLen * 0.94, 1, 1);
    snowCap.position.set(0, 0.92, 0.04);
    snowCap.castShadow = true;
    snowCap.receiveShadow = true;
    group.add(snowCap);

    // Evergreen pine-bough clusters clinging to the crown end of the fallen tree
    const crownSide = x >= 0 ? -1 : 1;
    const boughOffsets: Array<[number, number, number, number]> = [
      [crownSide * (halfLen * 0.62), 0.72, 0.22, 0.95],
      [crownSide * (halfLen * 0.85), 0.66, -0.18, 0.82],
      [crownSide * (halfLen * 0.36), 0.82, -0.24, 0.72],
    ];
    for (const [bx, by, bz, sc] of boughOffsets) {
      const bough = new THREE.Mesh(this.fallenBoughGeo, this.fallenPineMat);
      bough.position.set(bx, by, bz);
      bough.scale.setScalar(sc);
      bough.rotation.y = crownSide > 0 ? 0.25 : Math.PI - 0.25;
      bough.castShadow = true;
      group.add(bough);
    }

    group.position.set(x, 0, z);
    group.rotation.y = yaw;
    this.scene.add(group);
    this.fallenPines.push({
      group,
      x,
      z,
      halfLen,
      radius: 0.62,
      yaw,
      nearMissed: false,
      clearedAirborne: false,
    });
  }

  private spawnSnowball(x: number, z: number, vx: number, radius: number): void {
    const mesh = new THREE.Mesh(this.snowballGeo, this.snowballMat);
    mesh.scale.setScalar(radius);
    mesh.position.set(x, radius, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.snowballs.push({
      mesh,
      x,
      z,
      vx,
      vz: 4.0 + this.levelConfig.level * 0.12, // rolls gently downhill toward player
      radius,
      nearMissed: false,
      clearedAirborne: false,
    });
  }

  private spawnSlopeTree(x: number, z: number): void {
    const group = this.pineTemplate ? this.pineTemplate.clone(true) : new THREE.Group();
    const scale = 0.88 + this.rng() * 0.32;
    group.scale.setScalar(scale);
    group.rotation.y = this.rng() * Math.PI * 2;
    group.position.set(x, 0, z);
    this.scene.add(group);
    this.slopeTrees.push({
      group,
      x,
      z,
      radius: 0.92 * scale,
      scale,
      swayPhase: this.rng() * Math.PI * 2,
      nearMissed: false,
      clearedAirborne: false,
    });
  }

  private spawnGift(x: number, z: number, variant: GiftVariant, baseY = 0.26): void {
    const group = this.giftTemplate ? this.giftTemplate.clone(true) : new THREE.Group();
    const wrapColor = variant === 'gold' ? 0xfacc15 : variant === 'teal' ? 0x0d9488 : 0xdc2626;
    const ribbonColor = variant === 'gold' ? 0xfff7cc : 0xfbbf24;

    group.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        const origMat = m.material as THREE.MeshStandardMaterial;
        const mat = origMat.clone();
        if (origMat.name === 'GiftWrap') {
          mat.color.setHex(wrapColor);
          if (variant === 'gold') {
            mat.metalness = 0.90;
            mat.roughness = 0.12;
            mat.envMapIntensity = 2.15;
            mat.emissive.setHex(0xf59e0b);
            mat.emissiveIntensity = 1.55;
          } else {
            mat.roughness = 0.24;
            mat.metalness = 0.16;
            mat.envMapIntensity = 1.42;
            // Subtle warm/vivid emissive keeps gifts crisp even in blizzard fog
            mat.emissive.setHex(wrapColor);
            mat.emissiveIntensity = 0.28;
          }
        } else {
          mat.color.setHex(ribbonColor);
          mat.metalness = variant === 'gold' ? 0.95 : 0.72;
          mat.roughness = 0.12;
          mat.envMapIntensity = variant === 'gold' ? 2.25 : 1.75;
          mat.emissive.setHex(ribbonColor);
          mat.emissiveIntensity = variant === 'gold' ? 1.85 : 0.42;
        }
        m.material = mat;
      }
    });

    const scale = variant === 'gold' ? 1.18 : 1.02;
    group.scale.setScalar(scale);
    group.position.set(x, baseY, z);
    this.scene.add(group);
    this.gifts.push({
      group,
      x,
      baseY,
      z,
      variant,
      spinPhase: this.rng() * Math.PI * 2,
    });
  }

  private spawnTurboPickup(x: number, z: number): void {
    const group = this.turboTemplate ? this.turboTemplate.clone(true) : new THREE.Group();
    group.scale.setScalar(1.15);
    group.position.set(x, 0.45, z);
    this.scene.add(group);
    this.turboPickups.push({
      group,
      x,
      z,
      spinPhase: this.rng() * Math.PI * 2,
    });
  }

  private spawnPowerupPickup(kind: 'magnet' | 'plough', x: number, z: number): void {
    const template = kind === 'magnet' ? this.magnetTemplate : this.ploughPickupTemplate;
    const group = template ? template.clone(true) : new THREE.Group();
    group.scale.setScalar(kind === 'magnet' ? 1.18 : 1.15);
    group.position.set(x, 0.55, z);
    this.scene.add(group);
    this.powerupPickups.push({
      kind,
      group,
      x,
      z,
      spinPhase: this.rng() * Math.PI * 2,
    });
  }

  private spawnForestAnimal(kind: 'deer' | 'fox', z: number, fromLeft: boolean): void {
    const halfW = this.levelConfig.slopeHalfWidth;
    const dirX = fromLeft ? 1 : -1;
    const startX = fromLeft ? -(halfW + 2.4) : halfW + 2.4;
    const template = kind === 'deer' ? this.deerTemplate : this.foxTemplate;
    const group = template ? template.clone(true) : new THREE.Group();
    const scale = kind === 'deer' ? 1.12 : 1.24;
    group.scale.setScalar(scale);
    // Models face +X in GLB; flip 180 deg around Y when crossing right-to-left
    group.rotation.y = fromLeft ? 0 : Math.PI;
    group.position.set(startX, 0, z);
    this.scene.add(group);

    this.forestAnimals.push({
      kind,
      group,
      frontLegsPivot: group.getObjectByName('FrontLegsPivot') ?? null,
      backLegsPivot: group.getObjectByName('BackLegsPivot') ?? null,
      tailPivot: group.getObjectByName('TailPivot') ?? null,
      x: startX,
      y: 0,
      z,
      dirX,
      speed: kind === 'deer' ? 7.8 + this.rng() * 1.8 : 9.4 + this.rng() * 2.0,
      leapPhase: 0,
      leapHeight: kind === 'deer' ? 1.35 : 0.95,
      radius: kind === 'deer' ? 0.98 : 0.82,
      telegraphTriggered: false,
      telegraphTimer: 0.45,
      crossing: false,
      nearMissed: false,
      clearedAirborne: false,
      scattered: false,
      scatterVx: 0,
      scatterVy: 0,
    });
  }

  private spawnIcePatch(
    x: number,
    z: number,
    halfW: number,
    halfL: number,
    shifting = false,
  ): void {
    const mesh = new THREE.Mesh(
      this.icePatchGeo,
      shifting ? this.shiftingIcePatchMat : this.icePatchMat,
    );
    mesh.scale.set(halfW, 1.0, halfL);
    mesh.position.set(x, 0.02, z);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    const maxAmp = Math.max(1.2, this.levelConfig.slopeHalfWidth - halfW - 0.75);
    this.icePatches.push({
      mesh,
      x,
      z,
      halfW,
      halfL,
      clearedAirborne: false,
      shifting,
      originX: x,
      shiftAmp: shifting ? Math.min(maxAmp, 2.6 + this.rng() * 1.8) : 0,
      shiftSpeed: shifting ? 1.35 + this.rng() * 0.75 : 0,
      shiftPhase: this.rng() * Math.PI * 2,
    });
  }

  private spawnSnowRamp(x: number, z: number, isMega = false): void {
    const group = new THREE.Group();
    const wedge = new THREE.Mesh(this.rampWedgeGeo, this.rampMat);
    wedge.castShadow = true;
    wedge.receiveShadow = true;
    group.add(wedge);

    // Bright cyan-teal side bumper rails (or glowing gold-magenta rails for Mega Kickers)
    const railMat = isMega ? this.rampMegaRailMat : this.rampRailMat;
    for (const side of [-1.68, 1.68]) {
      const rail = new THREE.Mesh(this.rampRailGeo, railMat);
      rail.position.set(side, 0.62, -0.15);
      rail.rotation.x = 0.25;
      rail.castShadow = true;
      group.add(rail);
    }

    // Glowing gold launch chevrons along the ramp surface for clear visibility in fog
    const stripePositions: Array<[number, number, number]> = [
      [1.4, 0.24, 0.16],
      [0.0, 0.56, 0.26],
      [-1.4, 1.02, 0.34],
    ];
    for (const [sz, sy, pitch] of stripePositions) {
      const stripe = new THREE.Mesh(this.rampStripeGeo, this.rampStripeMat);
      stripe.position.set(0, sy, sz);
      stripe.rotation.x = pitch;
      group.add(stripe);
    }

    if (isMega) {
      group.scale.set(1.26, 1.38, 1.24);
    }
    group.position.set(x, 0, z);
    this.scene.add(group);
    this.ramps.push({
      group,
      x,
      z,
      halfW: isMega ? 2.2 : 1.75,
      halfL: isMega ? 3.45 : 2.8,
      height: isMega ? 1.96 : 1.42,
      launched: false,
      isMega,
      isWoodenSkiJump: false,
      stuntZoneMultiplier: 1,
    });
  }

  private spawnWoodenSkiJump(x: number, z: number): void {
    const group = new THREE.Group();
    if (this.woodenSkiJumpTemplate) {
      const model = this.woodenSkiJumpTemplate.clone(true);
      group.add(model);
    } else {
      // Fallback wooden wedge if GLB is still loading
      const fallbackMat = new THREE.MeshStandardMaterial({
        map: this.sledWoodTex,
        normalMap: this.sledWoodNorm,
        roughnessMap: this.sledWoodRough,
        color: 0x8b5a2b,
        roughness: 0.78,
      });
      const wedge = new THREE.Mesh(this.rampWedgeGeo, fallbackMat);
      wedge.scale.set(1.55, 2.0, 1.6);
      wedge.castShadow = true;
      wedge.receiveShadow = true;
      group.add(wedge);
    }

    group.position.set(x, 0, z);
    this.scene.add(group);
    this.ramps.push({
      group,
      x,
      z,
      halfW: 2.75,
      halfL: 4.5,
      height: 2.85,
      launched: false,
      isMega: true,
      isWoodenSkiJump: true,
      stuntZoneMultiplier: 3,
    });
  }

  private spawnHalfpipe(x: number, z: number): void {
    const group = new THREE.Group();
    const halfL = 13.0;
    const flatHalfW = 2.5;
    const wallSpan = 4.3;
    const wallHeight = 3.65;
    const endTaper = 3.2;
    const outerHalfW = flatHalfW + wallSpan;

    // Sculpted snow U-channel mesh
    const body = new THREE.Mesh(this.halfpipeGeo, this.rampMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Bright cyan-glowing coping rails along both upper lips + transition park stripes
    for (const side of [-1, 1]) {
      const coping = new THREE.Mesh(this.halfpipeCopingGeo, this.halfpipeCopingMat);
      coping.position.set(side * outerHalfW, wallHeight + 0.08, 0);
      coping.castShadow = true;
      group.add(coping);

      // Transition guide stripe along the lower curve so the carving line reads clearly
      const stripeU = 0.42;
      const stripeX = side * (flatHalfW + wallSpan * stripeU);
      const stripeY = 0.06 + wallHeight * Math.pow(stripeU, 1.85);
      const stripe = new THREE.Mesh(this.halfpipeStripeGeo, this.halfpipeStripeMat);
      stripe.position.set(stripeX, stripeY, 0);
      stripe.rotation.z = side * 0.48;
      group.add(stripe);

      // Festive alpine park pennants along both coping rims
      for (const pz of [halfL - endTaper - 0.4, 0, -(halfL - endTaper - 0.4)]) {
        const pole = new THREE.Mesh(this.halfpipePennantPoleGeo, this.bannerPoleMat);
        pole.position.set(side * (outerHalfW + 0.35), wallHeight + 1.05, pz);
        group.add(pole);

        const flagMat = pz === 0 ? this.halfpipePennantMatB : this.halfpipePennantMatA;
        const flag = new THREE.Mesh(this.halfpipePennantFlagGeo, flagMat);
        flag.position.set(side * (outerHalfW + 0.35) + side * 0.52, wallHeight + 1.88, pz);
        if (side < 0) flag.rotation.y = Math.PI;
        group.add(flag);
      }
    }

    group.position.set(x, 0, z);
    this.scene.add(group);
    this.halfpipes.push({
      group,
      x,
      z,
      halfL,
      flatHalfW,
      wallSpan,
      wallHeight,
      endTaper,
      lastLaunchSide: 0,
      launchCooldown: 0,
    });
  }

  private buildBannerTexture(
    headline: string,
    subline: string,
    bgTop: string,
    bgBottom: string,
    borderHex: string,
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Vibrant winter festival pennant gradient backdrop
      const grad = ctx.createLinearGradient(0, 0, 512, 160);
      grad.addColorStop(0, bgTop);
      grad.addColorStop(1, bgBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 160);

      // Diagonal festive shimmer stripes
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      for (let i = -2; i < 10; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 68, 0);
        ctx.lineTo(i * 68 + 26, 0);
        ctx.lineTo(i * 68 - 22, 160);
        ctx.lineTo(i * 68 - 48, 160);
        ctx.closePath();
        ctx.fill();
      }

      // Crisp double gold border frame
      ctx.strokeStyle = borderHex;
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, 496, 144);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 3;
      ctx.strokeRect(18, 18, 476, 124);

      // Decorative winter star emblems on left & right
      ctx.fillStyle = borderHex;
      ctx.font = 'bold 34px "LilitaOne", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 48, 80);
      ctx.fillText('★', 464, 80);

      // Bold headline text
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 54px "LilitaOne", sans-serif';
      ctx.fillText(headline, 256, 66);

      // Crisp subline ribbon text
      ctx.shadowBlur = 4;
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 26px "VarelaRound", sans-serif';
      ctx.fillText(subline, 256, 118);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private spawnAerialBanner(
    x: number,
    y: number,
    z: number,
    headline: string,
    subline: string,
    driftVx: number,
    themeIdx: number,
  ): void {
    const themes: Array<[string, string, string]> = [
      ['#db2777', '#7e22ce', '#fde047'],
      ['#0284c7', '#1d4ed8', '#fef08a'],
      ['#ea580c', '#be123c', '#fde047'],
    ];
    const [bgTop, bgBottom, borderHex] = themes[themeIdx % themes.length];
    const texture = this.buildBannerTexture(headline, subline, bgTop, bgBottom, borderHex);
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      emissiveMap: texture,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.42,
      roughness: 0.36,
      metalness: 0.06,
      side: THREE.DoubleSide,
    });

    const group = new THREE.Group();

    // Banner cloth & golden top/bottom spreader bars
    const clothMesh = new THREE.Mesh(this.bannerClothGeo, material);
    clothMesh.castShadow = false;
    group.add(clothMesh);

    const topPole = new THREE.Mesh(this.bannerPoleGeo, this.bannerPoleMat);
    topPole.position.set(0, 1.2, 0);
    group.add(topPole);

    const botPole = new THREE.Mesh(this.bannerPoleGeo, this.bannerPoleMat);
    botPole.position.set(0, -1.2, 0);
    group.add(botPole);

    // Festive parachute canopy suspended above the banner
    const chuteMat = this.bannerChuteMats[themeIdx % this.bannerChuteMats.length];
    const chute = new THREE.Mesh(this.bannerChuteGeo, chuteMat);
    chute.position.set(0, 3.9, 0);
    chute.scale.set(1.35, 0.88, 1.05);
    group.add(chute);

    // 4 parachute suspension cords connecting the canopy rim to the banner top spreader bar
    const cordAnchors: Array<[number, number, number]> = [
      [-2.35, 2.75, 0.25],
      [2.35, 2.75, 0.25],
      [-2.35, 2.75, -0.25],
      [2.35, 2.75, -0.25],
    ];
    for (const [cx, cy, cz] of cordAnchors) {
      const cord = new THREE.Mesh(this.bannerCordGeo, this.bannerCordMat);
      cord.position.set(cx * 0.72, cy, cz);
      cord.rotation.z = cx < 0 ? -0.34 : 0.34;
      cord.rotation.x = cz < 0 ? 0.12 : -0.12;
      group.add(cord);
    }

    group.position.set(x, y, z);
    this.scene.add(group);
    this.aerialBanners.push({
      group,
      clothMesh,
      x,
      y,
      z,
      vx: driftVx,
      vy: -(0.78 + (themeIdx % 2) * 0.22),
      vz: -(this.currentSpeed * 0.42),
      swayPhase: themeIdx * 1.9,
      swaySpeed: 2.1 + (themeIdx % 3) * 0.35,
      texture,
      material,
    });
  }

  private triggerComboMilestoneCelebration(milestone: number): void {
    this.lastComboMilestoneReached = milestone;
    this.celebrationCount += 1;

    // 1. Schedule a staggered 5-shell festive winter fireworks salvo across the sky ahead of the sled!
    const salvo: Array<{ delay: number; offsetX: number; y: number; aheadZ: number; paletteIndex: number }> = [
      { delay: 0.0, offsetX: -7.5, y: 12.5, aheadZ: 34, paletteIndex: 0 },
      { delay: 0.16, offsetX: 7.5, y: 14.0, aheadZ: 38, paletteIndex: 1 },
      { delay: 0.42, offsetX: 0.0, y: 16.0, aheadZ: 44, paletteIndex: 2 },
      { delay: 0.72, offsetX: -9.0, y: 13.5, aheadZ: 40, paletteIndex: 3 },
      { delay: 1.02, offsetX: 8.5, y: 15.2, aheadZ: 46, paletteIndex: 0 },
    ];
    for (const fw of salvo) {
      this.scheduledFireworks.push({ ...fw });
    }

    // 2. Drop 2 celebratory parachute festival banners gliding across the sky/slope ahead!
    const bannerHeadlines: Array<[string, string]> = [
      [`${milestone}X COMBO!`, 'FROSTY FEST CELEBRATION'],
      [milestone >= 20 ? 'AIR LEGEND!' : 'AIR MASTER!', 'ALPINE STUNT FESTIVAL'],
    ];
    this.spawnAerialBanner(
      this.playerX - 3.2,
      11.8,
      this.playerZ - 34,
      bannerHeadlines[0][0],
      bannerHeadlines[0][1],
      1.6,
      (this.celebrationCount + 0) % 3,
    );
    this.spawnAerialBanner(
      this.playerX + 4.4,
      14.2,
      this.playerZ - 54,
      bannerHeadlines[1][0],
      bannerHeadlines[1][1],
      -1.4,
      (this.celebrationCount + 1) % 3,
    );

    // 3. Festive fanfare audio, camera punch & crisp HUD celebration toast
    this.audio.playComboMilestoneFanfare(milestone);
    this.addCameraShake(0.62);
    this.camFovKick = Math.max(this.camFovKick, 6.8);
    this.ui.showTrickPopup(
      `🎆 ${milestone}X COMBO FESTIVAL!`,
      'FROSTY FEST FIREWORKS & BANNER DROP!',
      'mega',
    );
    this.ui.showCallout(`🎉 ${milestone}X AIR MASTER!`, 'gold');
    pulseHaptic([22, 24, 28, 24, 34]);
  }

  private updateCelebrationEvents(dt: number): void {
    // 1. Fire scheduled fireworks shells ahead of the sled
    for (let i = this.scheduledFireworks.length - 1; i >= 0; i--) {
      const fw = this.scheduledFireworks[i];
      fw.delay -= dt;
      if (fw.delay <= 0) {
        const fx = this.playerX * 0.4 + fw.offsetX;
        const fz = this.playerZ - fw.aheadZ;
        this.effects.emitFireworkBurst(fx, fw.y, fz, fw.paletteIndex);
        this.audio.playFireworkBurst(0.92 + (fw.paletteIndex % 4) * 0.1);
        this.scheduledFireworks.splice(i, 1);
      }
    }

    // 2. Animate drifting parachute-dropped aerial festival banners
    for (let i = this.aerialBanners.length - 1; i >= 0; i--) {
      const ab = this.aerialBanners[i];
      ab.swayPhase += dt * ab.swaySpeed;
      ab.x += ab.vx * dt;
      ab.y = Math.max(4.6, ab.y + ab.vy * dt);
      ab.z += ab.vz * dt;

      ab.group.position.set(
        ab.x + Math.sin(ab.swayPhase) * 0.65,
        ab.y + Math.cos(ab.swayPhase * 1.4) * 0.22,
        ab.z,
      );
      ab.group.rotation.z = Math.sin(ab.swayPhase) * 0.085;
      ab.group.rotation.y = Math.cos(ab.swayPhase * 0.7) * 0.1;

      if (ab.z > this.playerZ + 18 || ab.z < this.playerZ - 140) {
        this.scene.remove(ab.group);
        ab.texture.dispose();
        ab.material.dispose();
        this.aerialBanners.splice(i, 1);
      }
    }
  }

  private spawnFinishArch(z: number): void {
    this.finishSpawned = true;
    if (this.finishTemplate) {
      const arch = this.finishTemplate.clone(true);
      const widthScale = Math.max(1.1, (this.levelConfig.slopeHalfWidth * 2) / 11.2);
      arch.scale.set(widthScale, 1.15, 1.15);
      arch.position.set(0, 0, z);

      // Luminous golden celebration beacon pillars flanking the finish arch for crisp visibility down the slope
      const beamGeo = new THREE.CylinderGeometry(0.18, 0.55, 22, 12, 1, true);
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      for (const side of [-5.2, 5.2]) {
        const pillar = new THREE.Mesh(beamGeo, beamMat);
        pillar.position.set(side, 11.2, 0);
        arch.add(pillar);
      }

      this.scene.add(arch);
      this.finishArchObj = arch;
    }

    if (this.bossMode || this.avalancheActive) {
      this.rescueHeliActive = true;
      this.rescueArchZ = z;
      this.helicopterGroup.visible = true;
      this.helicopterGroup.position.set(14, 24, z - 26);
      this.helicopterBody.rotation.set(0.08, 0.52, 0.14);
      this.heliRopeGroup.rotation.set(0, 0, 0);
      this.heliRopeCable?.scale.set(1, 7.2, 1);
      this.heliRopeHarness?.position.set(0, -7.2, 0);
    }
  }

  private readSteerInput(): number {
    let steer = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) steer -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) steer += 1;

    // Hardware gamepad support
    try {
      const pads = navigator.getGamepads?.();
      if (pads) {
        for (const pad of pads) {
          if (!pad) continue;
          const axisX = pad.axes[0] ?? 0;
          if (Math.abs(axisX) > 0.16) {
            steer += axisX;
          }
          if (pad.buttons[14]?.pressed) steer -= 1;
          if (pad.buttons[15]?.pressed) steer += 1;
          break;
        }
      }
    } catch {
      // Ignore gamepad access errors in restricted environments.
    }

    if (this.pointerActive) {
      steer += this.pointerSteer;
    }

    return Math.max(-1, Math.min(1, steer));
  }

  private readPitchInput(): number {
    let pitch = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) pitch += 1; // Backflip
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) pitch -= 1; // Frontflip
    try {
      const pads = navigator.getGamepads?.();
      if (pads) {
        for (const pad of pads) {
          if (!pad) continue;
          const axisY = pad.axes[1] ?? 0;
          if (Math.abs(axisY) > 0.22) pitch -= axisY;
          if (pad.buttons[12]?.pressed) pitch += 1;
          if (pad.buttons[13]?.pressed) pitch -= 1;
          break;
        }
      }
    } catch {
      // Ignore gamepad access errors.
    }
    if (this.pointerActive && Math.abs(this.pointerPitch) > 0.15) {
      pitch += this.pointerPitch;
    }
    return Math.max(-1, Math.min(1, pitch));
  }

  private isGrabPressed(): boolean {
    if (
      this.keys.has('Space') ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight')
    ) {
      return true;
    }
    try {
      const pads = navigator.getGamepads?.();
      if (pads) {
        for (const pad of pads) {
          if (!pad) continue;
          if (pad.buttons[0]?.pressed || pad.buttons[2]?.pressed) return true;
          break;
        }
      }
    } catch {
      // Ignore gamepad access errors.
    }
    return false;
  }

  public stepSimulation(rawDt: number): void {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.elapsedClock += dt;
    this.skyMat.uniforms.uTime.value = this.elapsedClock;
    this.snowSparkleTime.value = this.elapsedClock;

    // Title screen gentle scenic auto-glide
    if (this.screen === 'title') {
      const titleSpeed = 16;
      this.playerZ -= titleSpeed * dt;
      this.playerX = Math.sin(this.elapsedClock * 0.65) * 2.8;
      this.playerBank = -Math.cos(this.elapsedClock * 0.65) * 0.24;
      this.playerYaw = Math.cos(this.elapsedClock * 0.65) * 0.14;
      this.recycleEnvironment();
      this.animateSledRig(dt, Math.cos(this.elapsedClock * 0.65) * 0.62);
      this.effects.updateRunnerTracks(this.playerX, this.playerZ, true, false);
      this.effects.emitCarveSpray(this.playerX, 0, this.playerZ, this.playerBank * 2.2, titleSpeed, false, false, dt);
      this.effects.update(dt, this.playerX, this.playerZ, titleSpeed, false);
      this.syncPlayerAndCamera(dt);
      return;
    }

    if (this.screen !== 'playing' || this.paused) {
      if (this.helicopterGroup.visible) {
        this.spinHelicopterRotors(dt, 1.0);
      }
      this.effects.update(dt * 0.4, this.playerX, this.playerZ, 4, false);
      if (this.screen !== 'levelcomplete' || !this.rescueHeliActive) {
        this.syncPlayerAndCamera(dt);
      }
      return;
    }

    // Boss Chase Rescue Helicopter Extraction Cinematic
    if (this.rescueActive) {
      this.updateRescueExtraction(dt);
      return;
    }

    // Near-miss slow motion decay
    if (this.slowMoRemaining > 0) {
      this.slowMoRemaining = Math.max(0, this.slowMoRemaining - dt);
      const targetScale = this.slowMoRemaining > 0.12 ? 0.30 : 1.0;
      this.timeScale += (targetScale - this.timeScale) * Math.min(1, dt * 14);
    } else {
      this.timeScale += (1.0 - this.timeScale) * Math.min(1, dt * 10);
    }

    const simDt = dt * this.timeScale;

    // Power-up timers (Turbo Boost, Gift Magnet, Snow Plough Shield)
    if (this.boostRemaining > 0) {
      this.boostRemaining = Math.max(0, this.boostRemaining - dt);
    }
    const boosted = this.boostRemaining > 0;

    if (this.magnetRemaining > 0) {
      this.magnetRemaining = Math.max(0, this.magnetRemaining - dt);
    }
    const magnetActive = this.magnetRemaining > 0;

    if (this.ploughRemaining > 0) {
      this.ploughRemaining = Math.max(0, this.ploughRemaining - dt);
    }
    if (this.reviveInvulnTimer > 0) {
      this.reviveInvulnTimer = Math.max(0, this.reviveInvulnTimer - dt);
    }
    const ploughActive = this.ploughRemaining > 0;
    const invincible = boosted || ploughActive || this.reviveInvulnTimer > 0;

    // Landing wobble & springy bouncy recovery timers
    if (this.wobbleRemaining > 0) {
      this.wobbleRemaining = Math.max(0, this.wobbleRemaining - dt);
    }
    if (this.bounceRecoveryTimer > 0) {
      this.bounceRecoveryTimer = Math.max(0, this.bounceRecoveryTimer - dt);
    }

    // Ice slip timer
    if (this.iceSlipRemaining > 0) {
      this.iceSlipRemaining = Math.max(0, this.iceSlipRemaining - dt);
    }
    const onIce = this.iceSlipRemaining > 0;

    // Trick Attack 90-second countdown timer (lets mid-air buzzer-beater stunts land before ending!)
    if (this.trickAttackMode) {
      this.trickAttackTimeRemaining = Math.max(0, this.trickAttackTimeRemaining - dt);
      const ceilSec = Math.ceil(this.trickAttackTimeRemaining);
      if (ceilSec <= 10 && ceilSec > 0 && ceilSec < this.trickAttackLastCountdownSec) {
        this.trickAttackLastCountdownSec = ceilSec;
        if (ceilSec === 10) {
          this.ui.showCallout('⏱ 10 SECONDS LEFT!', 'gold');
        } else if (ceilSec <= 5) {
          this.audio.playSfx('click', 1.15 + (5 - ceilSec) * 0.08);
        }
      }
      if (this.trickAttackTimeRemaining <= 0 && !this.isAirborne) {
        this.completeTrickAttack();
        return;
      }
    }

    // Compute downhill speed scaling smoothly across the level or indefinitely in Endless / Trick Attack
    const cfg = this.levelConfig;
    const progress = this.trickAttackMode
      ? Math.min(1, 1 - this.trickAttackTimeRemaining / TRICK_ATTACK_DURATION)
      : this.endlessMode
        ? 1 - Math.exp(-this.distance / 950)
        : Math.min(1, this.distance / cfg.targetDistance);
    const iceSpeedFactor = onIce && !invincible && !this.isAirborne && this.avalancheActive ? 0.84 : 1.0;
    const wobbleSpeedFactor = this.wobbleRemaining > 0 && !invincible ? 0.84 : 1.0;
    const surgeBonus = this.avalancheSpeedBonus > 0 ? 4.5 : 0;
    if (this.avalancheSpeedBonus > 0) {
      this.avalancheSpeedBonus = Math.max(0, this.avalancheSpeedBonus - dt);
    }
    const targetSpeed =
      (cfg.baseSpeed + (cfg.maxSpeed - cfg.baseSpeed) * progress + surgeBonus) *
      (boosted ? 1.52 : ploughActive ? 1.14 : iceSpeedFactor) *
      wobbleSpeedFactor;
    this.currentSpeed += (targetSpeed - this.currentSpeed) * Math.min(1, simDt * 5.0);

    // Steering physics (slippery ice reduces grip & damping; airborne retains crisp responsive air control)
    const steer = this.readSteerInput();
    const maxLatSpeed = boosted ? 17.5 : 14.5;
    const accel = this.isAirborne ? 30.0 : onIce ? 21.0 : 54.0;
    const damping = this.isAirborne ? 2.6 : onIce ? 1.35 : 8.2;

    if (Math.abs(steer) > 0.05) {
      this.playerVx += steer * accel * simDt;
      const dir = Math.sign(steer);
      if (!this.isAirborne && dir !== this.lastCarveDir && Math.abs(steer) > 0.45) {
        this.lastCarveDir = dir;
        this.audio.playSfx(onIce ? 'ice_scrape' : 'carve', 0.94 + Math.random() * 0.14);
      }
    } else {
      this.playerVx *= Math.exp(-damping * simDt);
      this.lastCarveDir = 0;
    }
    this.playerVx = Math.max(-maxLatSpeed, Math.min(maxLatSpeed, this.playerVx));

    // Advance sled position
    this.playerX += this.playerVx * simDt;
    const maxBound = cfg.slopeHalfWidth - 0.85;
    let wallRubbing = false;
    if (this.playerX < -maxBound) {
      this.playerX = -maxBound;
      this.playerVx = Math.max(0, this.playerVx * -0.25);
      wallRubbing = true;
    } else if (this.playerX > maxBound) {
      this.playerX = maxBound;
      this.playerVx = Math.min(0, this.playerVx * -0.25);
      wallRubbing = true;
    }
    if (wallRubbing && this.avalancheActive && !boosted) {
      this.avalancheGap = Math.max(0, this.avalancheGap - 2.4 * simDt);
    }

    const forwardStep = this.currentSpeed * simDt;
    this.playerZ -= forwardStep;
    this.distance += forwardStep;
    this.score += Math.round(forwardStep * (boosted ? 3.2 : ploughActive ? 2.2 : 1.5));

    // Endless Run: celebrate 250m milestones & transition alpine biome every 500m
    if (this.endlessMode && this.distance >= this.endlessNextMilestone) {
      const milestone = this.endlessNextMilestone;
      this.endlessNextMilestone += 250;
      const bonus = 250 * this.comboMultiplier;
      this.score += bonus;
      this.audio.playSfx('combo', 1.15);
      this.effects.emitComboTrickBurst(this.playerX, this.playerY, this.playerZ, 3);
      this.ui.showCallout(`🏔 ${milestone}m MILESTONE! +${ytPlayables.formatNumber(bonus)}`, 'gold');

      const nextZoneIdx = Math.floor(milestone / 500) % ZONE_THEMES.length;
      if (nextZoneIdx !== this.endlessZoneIndex) {
        this.endlessZoneIndex = nextZoneIdx;
        const nextZone = ZONE_THEMES[nextZoneIdx];
        this.levelConfig.zone = nextZone;
        this.levelConfig.zoneIndex = nextZoneIdx;
        this.applyZoneTheme(nextZone);
        this.ui.showCallout(`❄ ENTERING ${nextZone.name.toUpperCase()}`, 'cyan');
      }
    }

    // Combo trick timer decay
    if (this.comboTimer > 0) {
      const decayRate = this.timeScale < 0.9 ? 0.55 : this.trickAttackMode ? 0.82 : 1.0;
      this.comboTimer = Math.max(0, this.comboTimer - dt * decayRate);
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
        this.comboMultiplier = 1;
        this.lastTrickLabel = null;
        this.lastComboMilestoneReached = 0;
      }
    }

    // Dynamic Blizzard & Higher-Level Micro-Weather update (kept clear in Trick Attack, Ghost Race & Avalanche Escape)
    if (!this.trickAttackMode && !this.ghostRaceMode && !this.avalancheEscapeMode) {
      this.updateWeather(dt);
    }

    // Spawn upcoming rows, recycle environment & tick active 10x fireworks/banners
    this.spawnAheadRows();
    this.recycleEnvironment();
    this.updateCelebrationEvents(dt);

    // Snow ramps, Trick Attack halfpipes, vertical jump arc & mid-air stunt flip/spin physics
    this.onRampSurface = false;
    this.onHalfpipe = false;
    this.halfpipeBankAngle = 0;
    this.updateRamps();
    this.updateHalfpipes(simDt);

    // Smooth sled bank & yaw carving (+ landing wobble & curved halfpipe wall banking)
    const wobbleOsc =
      this.wobbleRemaining > 0
        ? Math.sin(this.elapsedClock * 32) * 0.34 * Math.min(1, this.wobbleRemaining / 0.65)
        : 0;
    const targetBank = -this.playerVx * 0.034 + wobbleOsc + this.halfpipeBankAngle;
    const targetYaw = -this.playerVx * 0.023 + wobbleOsc * 0.65;
    this.playerBank += (targetBank - this.playerBank) * Math.min(1, dt * 11.5);
    this.playerYaw += (targetYaw - this.playerYaw) * Math.min(1, dt * 11.5);

    if (this.isAirborne) {
      this.jumpAirtime += simDt;
      this.updateAirborneTricks(simDt, steer);
      this.playerVy -= JUMP_GRAVITY * simDt;
      this.playerY += this.playerVy * simDt;
      if (this.playerY > this.jumpPeakHeight) {
        this.jumpPeakHeight = this.playerY;
      }
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.playerVy = 0;
        this.isAirborne = false;
        this.landingCompress = 1.0;
        this.completeAirborneStunt(invincible);
        if (this.screen !== 'playing') {
          return;
        }
        if (this.trickAttackMode && this.trickAttackTimeRemaining <= 0) {
          this.completeTrickAttack();
          return;
        }
      }
    } else if (!this.onRampSurface && !this.onHalfpipe && this.playerY > 0) {
      this.playerY = Math.max(0, this.playerY - 12.0 * simDt);
    }

    // Update entities & check collisions
    this.updateIcePatches(simDt);
    this.updateIceBridges(dt, simDt, invincible);
    if (this.screen !== 'playing') {
      return;
    }
    this.updateGifts(simDt, magnetActive);
    this.updateTurboPickups(simDt);
    this.updatePowerupPickups(simDt);
    this.updateSnowballs(simDt, invincible, ploughActive);
    if (this.screen === 'playing') {
      this.updateSlopeTrees(simDt, invincible, ploughActive);
    }
    if (this.screen === 'playing') {
      this.updateFallenPines(invincible, ploughActive);
    }
    if (this.screen === 'playing') {
      this.updateForestAnimals(dt, simDt, invincible, ploughActive);
    }

    // Update Avalanche Escape Bonus Mode (Checkpoints & Massive Collapsing Snow Wall)
    if (this.screen === 'playing' && this.avalancheEscapeMode) {
      this.updateEscapeCheckpoints(simDt);
      this.updateAvalancheWall(dt, simDt, boosted, onIce, progress);
    }

    // Update Giant Avalanche Boss Chase (on Boss Chase mode or Level 55 final stretch)
    if (
      this.screen === 'playing' &&
      !this.endlessMode &&
      !this.trickAttackMode &&
      !this.ghostRaceMode &&
      !this.avalancheEscapeMode
    ) {
      this.updateAvalanche(dt, simDt, boosted, onIce, progress);
    }
    if (this.screen !== 'playing') {
      return;
    }

    // Ghost Sled Racing: advance stopwatch, record run telemetry & animate personal best Ghost Sled
    if (this.ghostRaceMode) {
      this.ghostRunElapsed += dt;
      this.ghostRecordAccum += dt;
    }

    // Update Rescue Helicopter descent over the finish arch when approaching the end of Boss Chase
    if (this.rescueHeliActive) {
      this.updateHelicopterApproach(dt);
    }

    // Check Finish Arch / Escape Gate victory! (Skipped in Endless Run & Trick Attack modes)
    if (!this.endlessMode && !this.trickAttackMode && this.distance >= cfg.targetDistance) {
      if (this.avalancheEscapeMode) {
        this.completeLevel();
      } else if (this.bossMode || this.avalancheActive) {
        this.startRescueExtraction();
      } else {
        this.completeLevel();
      }
      return;
    }

    // Animations, power-up 3D attachments, particles & audio
    this.animateSledRig(simDt, steer);
    this.turboAuraMesh.visible = boosted;
    if (boosted) {
      const pulse = 1.0 + Math.sin(this.elapsedClock * 16) * 0.08;
      this.turboAuraMesh.scale.set(0.85 * pulse, 0.78 * pulse, 1.38 * pulse);
      this.turboAuraMesh.rotation.z += simDt * 3.2;
    }

    this.magnetAuraMesh.visible = magnetActive;
    if (magnetActive) {
      const mpulse = 1.0 + Math.sin(this.elapsedClock * 11) * 0.1;
      this.magnetAuraMesh.scale.set(mpulse, 1.0, mpulse);
      this.magnetAuraMesh.rotation.y += simDt * 2.8;
    }

    this.ploughAuraMesh.visible = ploughActive || this.reviveInvulnTimer > 0;
    if (this.sledPloughNode) {
      this.sledPloughNode.visible = ploughActive;
    }
    if (ploughActive || this.reviveInvulnTimer > 0) {
      const ppulse = 1.0 + Math.sin(this.elapsedClock * 14) * 0.06;
      this.ploughAuraMesh.scale.set(0.95 * ppulse, 0.82 * ppulse, 1.48 * ppulse);
      if (!this.isAirborne) {
        this.effects.emitPloughWake(this.playerX, this.playerY, this.playerZ, this.currentSpeed, simDt);
      }
    }

    this.effects.updateRunnerTracks(this.playerX, this.playerZ, !this.isAirborne && this.playerY <= 0.15, onIce);
    if (!this.isAirborne) {
      this.effects.emitCarveSpray(
        this.playerX,
        this.playerY,
        this.playerZ,
        this.playerVx / maxLatSpeed,
        this.currentSpeed,
        onIce,
        boosted,
        simDt,
      );
    }
    this.effects.update(simDt, this.playerX, this.playerZ, this.currentSpeed, boosted);

    const speedRatio = Math.min(1, (this.currentSpeed - 20) / 36);
    const effectiveWeatherAudio = Math.max(this.blizzardIntensity, this.flurryIntensity * 0.78);
    const anyAvalancheActive = this.avalancheActive || this.avalancheEscapeMode;
    const effectiveAvalancheGap = this.avalancheEscapeMode ? this.avalancheWallGap : this.avalancheGap;
    const carveIntensity = Math.min(
      1,
      (Math.abs(this.playerVx) / Math.max(1, maxLatSpeed)) * 0.72 + Math.abs(steer) * 0.45,
    );
    this.audio.updateSledAudio(
      true,
      speedRatio,
      this.timeScale,
      boosted,
      this.isAirborne,
      effectiveWeatherAudio,
      anyAvalancheActive,
      effectiveAvalancheGap,
      carveIntensity,
      onIce,
    );
    const droppedBass = this.audio.updateDjMusic(
      true,
      this.comboMultiplier,
      this.timeScale,
      this.trickAttackMode,
    );
    if (droppedBass && this.records.musicEnabled && !this.records.muted) {
      this.ui.showCallout('🎧 BASS DROP! · SYNTH OVERDRIVE!', 'gold');
      this.camFovKick = Math.max(this.camFovKick, 4.5);
    }

    // Live Daily Sponsor Challenge tracking for air-time & run score
    if (this.isAirborne && simDt > 0) {
      this.updateDailyChallenges({
        airtimeDelta: simDt,
        singleJumpAirtime: this.jumpAirtime,
      });
    }
    if (this.score > 0) {
      this.updateDailyChallenges({ runScore: this.score });
    }

    this.syncPlayerAndCamera(dt);
    if (this.ghostRaceMode) {
      this.recordGhostSample(false);
      this.updateGhostPlayback(dt);
    }
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  private animateSledRig(dt: number, steer: number): void {
    const t = this.elapsedClock;
    const boosted = this.boostRemaining > 0;
    const speedNorm = THREE.MathUtils.clamp((this.currentSpeed - 20) / 34, 0, 1);

    // Smooth spring-damped carving inertia for expressive alpine rider weight-transfer
    const latNorm = THREE.MathUtils.clamp(this.playerVx / 14.0, -1.2, 1.2);
    const desiredInertia = steer * 0.65 + latNorm * 0.45;
    this.carveInertia += (desiredInertia - this.carveInertia) * Math.min(1, dt * 9.5);

    // Damped spring decay for landing compression squat
    this.landingCompress *= Math.exp(-dt * 9.5);
    if (this.landingCompress < 0.005) this.landingCompress = 0;

    if (this.torsoPivotNode) {
      // Expressive alpine athlete posture:
      // 1. Lean torso deeply into sustained carves & twist shoulders decisively into turns
      const targetLeanZ = this.carveInertia * 0.40;
      const targetTwistY = -this.carveInertia * 0.25;
      // 2. Aerodynamic forward tuck scales smoothly with downhill speed + Turbo Boost + landing squat dip
      const speedTuck = speedNorm * 0.24 + (boosted ? 0.22 : 0);
      const airPosture = this.isAirborne
        ? THREE.MathUtils.clamp(-this.playerVy * 0.024, -0.28, 0.20)
        : 0;
      const compressDip = this.landingCompress * 0.30;
      const microBob = this.isAirborne ? 0 : Math.sin(t * (10.5 + speedNorm * 5.5)) * (0.024 + speedNorm * 0.016);
      const targetPitchX = speedTuck + airPosture + compressDip + microBob;

      const k = Math.min(1, dt * 13.5);
      this.torsoPivotNode.rotation.z += (targetLeanZ - this.torsoPivotNode.rotation.z) * k;
      this.torsoPivotNode.rotation.y += (targetTwistY - this.torsoPivotNode.rotation.y) * k;
      this.torsoPivotNode.rotation.x += (targetPitchX - this.torsoPivotNode.rotation.x) * k;

      // Vertical aerodynamic crouch during high-speed runs & landing absorption
      const baseTorsoY = 0.22;
      const targetTorsoY =
        baseTorsoY - this.landingCompress * 0.072 - speedNorm * 0.026 - (boosted ? 0.030 : 0);
      this.torsoPivotNode.position.y += (targetTorsoY - this.torsoPivotNode.position.y) * Math.min(1, dt * 14.5);
    } else if (this.riderBodyNode) {
      const targetLeanZ = -this.carveInertia * 0.32;
      this.riderBodyNode.rotation.z += (targetLeanZ - this.riderBodyNode.rotation.z) * Math.min(1, dt * 10.5);
      const airLeanX = this.isAirborne ? THREE.MathUtils.clamp(-this.playerVy * 0.018, -0.2, 0.18) : 0;
      this.riderBodyNode.rotation.x = Math.sin(t * 9.5) * 0.032 + airLeanX;
    }

    if (this.headPivotNode) {
      // Head looks ahead into the carve, counter-levels horizon, and bobs subtly over snow ripples
      const targetHeadYaw = -this.carveInertia * 0.34;
      const targetHeadRoll = -this.carveInertia * 0.15;
      const speedTuckComp = -(speedNorm * 0.17 + (boosted ? 0.18 : 0));
      const airLook = this.isAirborne ? THREE.MathUtils.clamp(this.playerVy * 0.016, -0.16, 0.18) : 0;
      const headBob = this.isAirborne ? 0 : Math.cos(t * (11.0 + speedNorm * 5.0)) * 0.025;
      const targetHeadPitch = speedTuckComp + airLook - this.landingCompress * 0.14 + headBob;

      const hk = Math.min(1, dt * 15);
      this.headPivotNode.rotation.y += (targetHeadYaw - this.headPivotNode.rotation.y) * hk;
      this.headPivotNode.rotation.z += (targetHeadRoll - this.headPivotNode.rotation.z) * hk;
      this.headPivotNode.rotation.x += (targetHeadPitch - this.headPivotNode.rotation.x) * hk;
    }

    // Two-stage wave-propagating scarf whip driven by downhill speed, carving G-force, jump velocity & blizzard
    const windFlutter = 1.05 + speedNorm * 0.72 + this.blizzardIntensity * 0.90 + (boosted ? 0.62 : 0);
    const airWhip = this.isAirborne ? THREE.MathUtils.clamp(-this.playerVy * 0.028, -0.35, 0.38) : 0;
    if (this.scarfTail1Node) {
      this.scarfTail1Node.rotation.y =
        Math.sin(t * 14.5 * windFlutter) * 0.34 +
        this.carveInertia * 0.44 -
        this.blizzardIntensity * 0.36;
      this.scarfTail1Node.rotation.x =
        Math.cos(t * 11.5 * windFlutter) * 0.20 + speedNorm * 0.22 + airWhip;
    }
    if (this.scarfTail2Node) {
      this.scarfTail2Node.rotation.y =
        Math.sin(t * 18.0 * windFlutter - 1.05) * 0.48 +
        this.carveInertia * 0.34 -
        this.blizzardIntensity * 0.48;
      this.scarfTail2Node.rotation.x =
        Math.sin(t * 13.5 * windFlutter - 0.8) * 0.26 + speedNorm * 0.18 + airWhip * 1.15;
    }
  }

  private updateWeather(dt: number): void {
    const cfg = this.levelConfig;
    this.weatherPhaseTimer -= dt;

    if (this.weatherPhaseTimer <= 0) {
      if (this.weatherState === 'clear') {
        this.weatherState = 'incoming';
        this.weatherPhaseTimer = 2.4;
        this.ui.showCallout('🌨 BLIZZARD ROLLING IN!', 'ice');
      } else if (this.weatherState === 'incoming') {
        this.weatherState = 'blizzard';
        this.weatherPhaseTimer = cfg.blizzardDuration;
        this.weatherCycleCount += 1;
      } else if (this.weatherState === 'blizzard') {
        this.weatherState = 'clearing';
        this.weatherPhaseTimer = 2.8;
      } else {
        this.weatherState = 'clear';
        this.weatherPhaseTimer = cfg.blizzardCooldown;
      }
    }

    const targetIntensity =
      this.weatherState === 'blizzard'
        ? 1.0
        : this.weatherState === 'incoming'
          ? 0.42
          : 0.0;

    this.blizzardIntensity += (targetIntensity - this.blizzardIntensity) * Math.min(1, dt * 1.15);
    if (this.blizzardIntensity < 0.004 && targetIntensity === 0) {
      this.blizzardIntensity = 0;
    }

    // Dynamic Higher-Level Weather: Sudden Snow Flurries & Rolling Fog Patches (Level 15+ or Endless 600m+)
    const highLevelActive =
      (!this.endlessMode && !this.bossMode && cfg.level >= 15) ||
      (this.endlessMode && this.distance >= 600);
    const highLevelFactor = highLevelActive
      ? this.endlessMode
        ? THREE.MathUtils.clamp((this.distance - 500) / 1400, 0.35, 1.0)
        : THREE.MathUtils.clamp(0.35 + ((cfg.level - 15) / (TOTAL_LEVELS - 15)) * 0.65, 0.35, 1.0)
      : 0;

    if (highLevelActive) {
      // Sudden Snow Flurry cycle (punchier, dynamic gusts that drift in & out)
      this.flurryTimer -= dt;
      if (this.flurryTimer <= 0) {
        this.flurryActive = !this.flurryActive;
        if (this.flurryActive) {
          this.flurryTimer = 4.2 + this.rng() * (2.6 + highLevelFactor * 2.4);
          if (this.blizzardIntensity < 0.3) {
            this.ui.showCallout('❄️ SUDDEN SNOW FLURRY!', 'ice');
          }
        } else {
          this.flurryTimer = Math.max(4.5, 11.0 - highLevelFactor * 4.8) + this.rng() * 3.5;
        }
      }

      // Rolling Fog Patch cycle (drifting alpine mist banks that smoothly shift visibility)
      this.fogPatchTimer -= dt;
      if (this.fogPatchTimer <= 0) {
        this.fogPatchActive = !this.fogPatchActive;
        if (this.fogPatchActive) {
          this.fogPatchTimer = 5.0 + this.rng() * (2.8 + highLevelFactor * 2.6);
          if (this.blizzardIntensity < 0.3) {
            this.ui.showCallout('🌫 ROLLING FOG PATCH!', 'ice');
          }
        } else {
          this.fogPatchTimer = Math.max(5.5, 12.5 - highLevelFactor * 5.0) + this.rng() * 4.0;
        }
      }
    } else if (!this.flurryActive && !this.fogPatchActive) {
      // Keep calm on early levels unless explicitly triggered
    }

    const flurryScale = highLevelActive ? highLevelFactor : 1.0;
    const fogScale = highLevelActive ? highLevelFactor : 1.0;
    const targetFlurry = this.flurryActive ? 0.55 + 0.45 * flurryScale : 0.0;
    const targetFogPatch = this.fogPatchActive ? 0.52 + 0.48 * fogScale : 0.0;

    // Smooth exponential transitions so visibility & flurry particles shift organically without pops
    this.flurryIntensity +=
      (targetFlurry - this.flurryIntensity) * Math.min(1, dt * (this.flurryActive ? 1.4 : 0.85));
    if (this.flurryIntensity < 0.004 && targetFlurry === 0) this.flurryIntensity = 0;

    this.fogPatchIntensity +=
      (targetFogPatch - this.fogPatchIntensity) * Math.min(1, dt * (this.fogPatchActive ? 0.85 : 0.6));
    if (this.fogPatchIntensity < 0.004 && targetFogPatch === 0) this.fogPatchIntensity = 0;

    if (this.fogPatchIntensity > 0.25 && this.flurryIntensity > 0.25) {
      this.dynamicWeatherLabel = '🌨 SNOW FLURRY & FOG BANK';
    } else if (this.fogPatchIntensity > 0.25) {
      this.dynamicWeatherLabel = '🌫 ROLLING FOG PATCH';
    } else if (this.flurryIntensity > 0.25) {
      this.dynamicWeatherLabel = '❄️ SUDDEN SNOW FLURRY';
    } else {
      this.dynamicWeatherLabel = null;
    }

    const b = this.blizzardIntensity;
    const f = this.flurryIntensity;
    const m = this.fogPatchIntensity;
    const zone = cfg.zone;

    // Smoothly blend atmospheric fog density across blizzard, rolling fog patches, and flurries (fair visibility ~42m+)
    const stormFogDensity = Math.max(
      THREE.MathUtils.lerp(zone.fogDensity, 0.021, b),
      zone.fogDensity + m * 0.0145 + f * 0.0045,
    );
    this.fog.density = Math.min(0.024, stormFogDensity);
    const mistBlend = Math.min(0.9, Math.max(b * 0.85, m * 0.72 + f * 0.22));
    this.fog.color
      .copy(this.baseFogColor)
      .lerp(m > b ? this.fogPatchColor : this.blizzardFogColor, mistBlend);

    const lightDim = Math.min(0.92, Math.max(b, m * 0.65 + f * 0.35));
    this.sunLight.intensity = THREE.MathUtils.lerp(zone.sunIntensity, zone.sunIntensity * 0.56, lightDim);
    this.hemiLight.intensity = THREE.MathUtils.lerp(
      zone.hemiIntensity,
      Math.max(1.38, zone.hemiIntensity * 1.08),
      lightDim,
    );

    this.skyMat.uniforms.uTopColor.value
      .copy(this.baseSkyTop)
      .lerp(this.blizzardSkyTop, mistBlend * 0.9);
    this.skyMat.uniforms.uHorizonColor.value
      .copy(this.baseSkyHorizon)
      .lerp(this.blizzardSkyHorizon, mistBlend * 0.9);

    if (this.sunbeamMat) {
      this.sunbeamMat.uniforms.uIntensity.value =
        this.baseSunbeamIntensity * Math.max(0.12, 1.0 - lightDim * 0.88);
    }

    this.effects.setBlizzardIntensity(b);
    this.effects.setDynamicWeather(f, m, this.fog.color.getHex());
  }

  private addCameraShake(amount: number): void {
    this.cameraShake = Math.min(1.0, Math.max(this.cameraShake, amount));
  }

  private registerTrick(
    label: string,
    basePoints: number,
    variant: 'gold' | 'cyan',
    comboStep = 1,
    suppressCallout = false,
  ): number {
    const maxMult = this.trickAttackMode ? MAX_TRICK_ATTACK_COMBO_MULTIPLIER : MAX_COMBO_MULTIPLIER;
    this.comboCount += comboStep;
    this.comboMultiplier = Math.min(maxMult, this.comboCount + 1);
    this.maxCombo = Math.max(this.maxCombo, this.comboMultiplier);
    this.comboTimer = COMBO_WINDOW;
    this.lastTrickLabel = label;

    const pts = basePoints * this.comboMultiplier;
    this.score += pts;

    // Track combo peak & score for Daily Sponsor Challenges and trigger DJ bass drop immediately on 6x+
    this.updateDailyChallenges({
      comboPeak: this.comboMultiplier,
      runScore: this.score,
    });
    const droppedOnTrick = this.audio.updateDjMusic(
      true,
      this.comboMultiplier,
      this.timeScale,
      this.trickAttackMode,
    );
    if (droppedOnTrick && this.records.musicEnabled && !this.records.muted) {
      this.ui.showCallout('🎧 BASS DROP! · SYNTH OVERDRIVE!', 'gold');
      this.camFovKick = Math.max(this.camFovKick, 4.5);
    }

    // Celebratory 10x / 20x / 30x Stunt Combo Fireworks & Aerial Banner Drops in Trick Attack!
    if (this.trickAttackMode && this.comboMultiplier >= 10) {
      const milestone = Math.floor(this.comboMultiplier / 10) * 10;
      if (milestone > this.lastComboMilestoneReached) {
        this.triggerComboMilestoneCelebration(milestone);
      }
    }

    // High combo trick milestone feedback: punchy camera shake, FOV kick + vivid 3D sparkle burst
    if (this.comboMultiplier >= 3) {
      const milestoneShake = Math.min(0.86, 0.54 + (this.comboMultiplier - 3) * 0.065);
      this.addCameraShake(milestoneShake);
      this.camFovKick = Math.max(this.camFovKick, Math.min(8.0, 3.6 + (this.comboMultiplier - 3) * 0.9));
      this.effects.emitComboTrickBurst(
        this.playerX,
        this.playerY,
        this.playerZ,
        this.comboMultiplier,
      );
    } else if (this.comboMultiplier === 2) {
      this.addCameraShake(0.34);
      this.camFovKick = Math.max(this.camFovKick, 2.0);
      this.effects.emitComboTrickBurst(
        this.playerX,
        this.playerY,
        this.playerZ,
        2,
      );
    }

    if (this.comboCount >= 2) {
      const pitch = Math.min(1.68, 0.94 + (this.comboMultiplier - 2) * 0.11);
      this.audio.playSfx('combo', pitch);
      if (!suppressCallout) {
        this.ui.showCallout(
          `${label} · COMBO x${this.comboMultiplier}! +${ytPlayables.formatNumber(pts)}`,
          'gold',
        );
      }
    } else if (!suppressCallout) {
      this.ui.showCallout(`${label} +${ytPlayables.formatNumber(pts)}`, variant);
    }
    return pts;
  }

  private computeAirChainStats(): { totalTricks: number; chainMult: number; basePts: number; varietyCount: number } {
    const totalFlips = this.airBackflips + this.airFrontflips;
    const grabTricks = (this.airGrabAwarded ? 1 : 0) + (this.airSuperGrabAwarded ? 1 : 0);
    const totalTricks = totalFlips + this.airSpins + grabTricks;
    const varietyCount =
      (totalFlips > 0 ? 1 : 0) + (this.airSpins > 0 ? 1 : 0) + (grabTricks > 0 ? 1 : 0);

    let chainMult = 1.0;
    if (totalTricks >= 2) {
      const step = this.trickAttackMode ? 0.75 : 0.5;
      const cap = this.trickAttackMode ? 6.0 : 4.0;
      chainMult = Math.min(cap, 1.0 + (totalTricks - 1) * step);
    }
    if (varietyCount >= 2) {
      chainMult += varietyCount === 3 ? 1.0 : 0.5;
    }
    chainMult = Math.round(chainMult * 10) / 10;

    const basePts =
      totalFlips * 320 +
      this.airSpins * 260 +
      (this.airGrabAwarded ? 200 : 0) +
      (this.airSuperGrabAwarded ? 260 : 0);
    return { totalTricks, chainMult, basePts, varietyCount };
  }

  private updateAirborneTricks(dt: number, steer: number): void {
    const pitchIn = this.readPitchInput();
    const grabHeld = this.isGrabPressed();
    const TWO_PI = Math.PI * 2;

    // 1. Snappy Backflip (+X) / Frontflip (-X) angular velocity with instant kick & fast direction reversal
    const flipAccel = 56.0;
    const maxFlipSpeed = 11.8; // ~1.88 full 360° flips per second (crisp, responsive & rewarding)
    if (Math.abs(pitchIn) > 0.14) {
      const wantSign = Math.sign(pitchIn);
      if (Math.abs(this.airFlipVel) < 2.2) {
        this.airFlipVel = wantSign * 4.4;
        this.audio.playAirWhoosh(0.85, this.airBackflips + this.airFrontflips);
      } else if (Math.sign(this.airFlipVel) !== wantSign) {
        // Fast reversal braking when switching flip direction mid-air
        this.airFlipVel += pitchIn * flipAccel * 1.45 * dt;
      } else {
        this.airFlipVel += pitchIn * flipAccel * dt;
      }
      this.airFlipVel = Math.max(-maxFlipSpeed, Math.min(maxFlipSpeed, this.airFlipVel));
    } else {
      // Responsive auto-level assist toward nearest upright multiple of 2*PI when player releases flip input
      const nearestUpright = Math.round(this.airFlipAngle / TWO_PI) * TWO_PI;
      const diff = nearestUpright - this.airFlipAngle;
      if (Math.abs(diff) < 1.55) {
        this.airFlipAngle += diff * Math.min(1, dt * 10.5);
        this.airFlipVel *= Math.exp(-dt * 11.5);
      } else {
        this.airFlipVel *= Math.exp(-dt * 3.6);
      }
    }

    const dFlip = this.airFlipVel * dt;
    this.airFlipAngle += dFlip;
    this.airFlipAccum += dFlip;

    const FLIP_THRESHOLD = Math.PI * 1.75; // generous ~315° threshold for snappy 360° flip recognition
    if (this.airFlipAccum >= FLIP_THRESHOLD) {
      this.airFlipAccum -= TWO_PI;
      this.airBackflips += 1;
      this.onMidAirTrickCompleted(
        this.airBackflips > 1 ? `BACKFLIP x${this.airBackflips}!` : 'BACKFLIP!',
        0xfef08a,
      );
    } else if (this.airFlipAccum <= -FLIP_THRESHOLD) {
      this.airFlipAccum += TWO_PI;
      this.airFrontflips += 1;
      this.onMidAirTrickCompleted(
        this.airFrontflips > 1 ? `FRONTFLIP x${this.airFrontflips}!` : 'FRONTFLIP!',
        0x38bdf8,
      );
    }

    // 2. Snappy 360° Spin / Barrel Roll while steering A/D or Left/Right mid-air
    const spinAccel = 50.0;
    const maxSpinSpeed = 11.4;
    if (Math.abs(steer) > 0.16) {
      const wantSign = -Math.sign(steer);
      if (Math.abs(this.airSpinVel) < 2.0) {
        this.airSpinVel = wantSign * 4.0;
        this.audio.playAirWhoosh(0.8, this.airSpins);
      } else if (Math.sign(this.airSpinVel) !== wantSign) {
        this.airSpinVel += -steer * spinAccel * 1.45 * dt;
      } else {
        this.airSpinVel += -steer * spinAccel * dt;
      }
      this.airSpinVel = Math.max(-maxSpinSpeed, Math.min(maxSpinSpeed, this.airSpinVel));
    } else {
      const nearestSpin = Math.round(this.airSpinAngle / TWO_PI) * TWO_PI;
      const diff = nearestSpin - this.airSpinAngle;
      this.airSpinAngle += diff * Math.min(1, dt * 10.0);
      this.airSpinVel *= Math.exp(-dt * 8.5);
    }

    const dSpin = this.airSpinVel * dt;
    this.airSpinAngle += dSpin;
    this.airSpinAccum += Math.abs(dSpin);

    // Rhythmic air whoosh SFX as the sled whips through rotations
    this.airWhooshAccum += Math.abs(dFlip) + Math.abs(dSpin);
    if (this.airWhooshAccum >= Math.PI * 0.92) {
      this.airWhooshAccum -= Math.PI * 0.92;
      const speedNorm = Math.min(1.3, (Math.abs(this.airFlipVel) + Math.abs(this.airSpinVel)) / 10.5);
      this.audio.playAirWhoosh(speedNorm, this.airBackflips + this.airFrontflips + this.airSpins);
    }

    // Stylish barrel-roll cant linked to spin velocity or Indy Grab
    const targetRoll = grabHeld ? 0.56 : THREE.MathUtils.clamp(this.airSpinVel * 0.085, -0.58, 0.58);
    this.airRollAngle += (targetRoll - this.airRollAngle) * Math.min(1, dt * 13.5);

    if (this.airSpinAccum >= FLIP_THRESHOLD) {
      this.airSpinAccum -= TWO_PI;
      this.airSpins += 1;
      const deg = this.airSpins * 360;
      this.onMidAirTrickCompleted(`${deg}° SPIN!`, 0x67e8f9);
    }

    // 3. Crisp Indy Grab + Super Grab trick (Space / Shift held in mid-air)
    if (grabHeld) {
      this.airGrabHold += dt;
      if (!this.airGrabAwarded && this.airGrabHold >= 0.16) {
        this.airGrabAwarded = true;
        this.audio.playGrabLock(false);
        this.onMidAirTrickCompleted('INDY GRAB!', 0xe879f9, true);
      } else if (!this.airSuperGrabAwarded && this.airGrabHold >= 0.55) {
        this.airSuperGrabAwarded = true;
        this.audio.playGrabLock(true);
        this.onMidAirTrickCompleted('SUPER GRAB!', 0xf472b6, true);
      }
    }

    // 4. Ground-proximity landing forgiveness: smoothly snap pitch/yaw/roll into level posture near the snow
    if (this.playerVy < 0 && this.playerY < 3.5) {
      const nearestUpright = Math.round(this.airFlipAngle / TWO_PI) * TWO_PI;
      const flipDiff = nearestUpright - this.airFlipAngle;
      const absFlipDiff = Math.abs(flipDiff);
      const proximity = THREE.MathUtils.clamp(1 - this.playerY / 3.5, 0, 1);

      if (absFlipDiff < 1.85 && (Math.abs(pitchIn) <= 0.16 || absFlipDiff < 1.32)) {
        const snapStrength = (11.5 + proximity * 20.0) * dt;
        this.airFlipAngle += flipDiff * Math.min(1, snapStrength);
        this.airFlipVel *= Math.exp(-dt * (9.0 + proximity * 15.0));
      }

      const nearestSpin = Math.round(this.airSpinAngle / TWO_PI) * TWO_PI;
      const spinDiff = nearestSpin - this.airSpinAngle;
      if (Math.abs(spinDiff) < 1.75 && (Math.abs(steer) <= 0.18 || proximity > 0.35)) {
        this.airSpinAngle += spinDiff * Math.min(1, (9.5 + proximity * 16.5) * dt);
        this.airSpinVel *= Math.exp(-dt * (8.0 + proximity * 13.0));
      }

      if (!grabHeld || proximity > 0.45) {
        this.airRollAngle *= Math.exp(-dt * (11.0 + proximity * 15.0));
      }
    }

    this.refreshAirTrickSummary();
  }

  private onMidAirTrickCompleted(label: string, sparkleColor: number, suppressFlipAudio = false): void {
    const { totalTricks } = this.computeAirChainStats();
    if (!suppressFlipAudio) {
      this.audio.playSfx('flip_complete', Math.min(1.52, 1.0 + (totalTricks - 1) * 0.12));
    }
    this.effects.emitFlipSparkle(this.playerX, this.playerY, this.playerZ, sparkleColor);
    this.addCameraShake(0.28);
    this.camFovKick = Math.max(this.camFovKick, 3.4);
    this.ui.showCallout(`★ ${label}`, 'gold');
    pulseHaptic(16);
  }

  private refreshAirTrickSummary(): void {
    const parts: string[] = [];
    if (this.airBackflips > 0) {
      parts.push(
        this.airBackflips === 2
          ? 'DOUBLE BACKFLIP'
          : this.airBackflips > 2
            ? `BACKFLIP x${this.airBackflips}`
            : 'BACKFLIP',
      );
    }
    if (this.airFrontflips > 0) {
      parts.push(
        this.airFrontflips === 2
          ? 'DOUBLE FRONTFLIP'
          : this.airFrontflips > 2
            ? `FRONTFLIP x${this.airFrontflips}`
            : 'FRONTFLIP',
      );
    }
    if (this.airSpins > 0) {
      parts.push(`${this.airSpins * 360}° SPIN`);
    }
    if (this.airSuperGrabAwarded) {
      parts.push('SUPER GRAB');
    } else if (this.airGrabAwarded) {
      parts.push('INDY GRAB');
    }
    this.airTrickSummary = parts.length > 0 ? parts.join(' + ') : null;

    const stats = this.computeAirChainStats();
    this.airChainMultiplier = stats.chainMult;
    const zoneBonus = this.inStuntZone ? this.stuntZoneMultiplier : 1;
    this.airPendingPoints =
      stats.totalTricks > 0
        ? Math.round(stats.basePts * stats.chainMult * zoneBonus * this.comboMultiplier)
        : this.inStuntZone
          ? Math.round(280 * 2 * this.comboMultiplier)
          : 0;
  }

  private resetPerJumpTrackers(): void {
    this.jumpAirtime = 0;
    this.jumpPeakHeight = 0;
    this.jumpClearedSnowballs = 0;
    this.jumpClearedTrees = 0;
    this.jumpClearedIce = 0;
    this.jumpClearedFallenPines = 0;
    this.jumpClearedBridges = 0;
    this.jumpClearedAnimals = 0;
    this.jumpAerialGifts = 0;
    this.airFlipAngle = 0;
    this.airFlipVel = 0;
    this.airSpinAngle = 0;
    this.airSpinVel = 0;
    this.airRollAngle = 0;
    this.airFlipAccum = 0;
    this.airSpinAccum = 0;
    this.airBackflips = 0;
    this.airFrontflips = 0;
    this.airSpins = 0;
    this.airGrabHold = 0;
    this.airGrabAwarded = false;
    this.airSuperGrabAwarded = false;
    this.airChainMultiplier = 1.0;
    this.airPendingPoints = 0;
    this.airWhooshAccum = 0;
    this.airTrickSummary = null;
    this.inStuntZone = false;
    this.stuntZoneMultiplier = 1;
  }

  private completeAirborneStunt(invincible = false): void {
    // Evaluate flip landing orientation: residual pitch distance from upright (0..PI)
    const TWO_PI = Math.PI * 2;
    const rawMod = ((this.airFlipAngle % TWO_PI) + TWO_PI) % TWO_PI;
    const flipRem = Math.min(rawMod, TWO_PI - rawMod);

    // Only severely upside-down / completely inverted landings (> ~162 deg off upright) cause a full wipeout/bail
    if (flipRem > 2.82 && !invincible) {
      if (this.trickAttackMode) {
        // In Trick Attack mode, severe bailing drops the active chain & combo with a wobble rather than ending the 90s run
        this.wobbleRemaining = 0.95;
        this.comboCount = 0;
        this.comboMultiplier = 1;
        this.comboTimer = 0;
        this.lastTrickLabel = null;
        this.lastComboMilestoneReached = 0;
        this.audio.playSfx('bail_wobble');
        this.addCameraShake(0.72);
        this.camPunchY = -0.45;
        this.effects.emitLandingBurst(this.playerX, this.playerZ, 1.35, false, 1);
        this.ui.showTrickPopup('STUNT BAIL!', 'COMBO LOST · RECOVERING!', 'standard');
        pulseHaptic([30, 20, 30]);
        this.resetPerJumpTrackers();
        return;
      }
      this.resetPerJumpTrackers();
      this.triggerCrash('bail');
      return;
    }

    // Widened forgiving recovery band (~81..162 deg off upright, or shielded bail):
    // Springy bouncy suspension recovery with slight speed & combo shave instead of an abrupt wipeout!
    if (flipRem > 1.42) {
      this.bouncyRecoveries += 1;
      this.bounceRecoveryTimer = this.bounceRecoveryDuration;
      this.wobbleRemaining = 0.56;
      this.landingCompress = 1.0;

      // Slight speed shave on sketchy touchdown (keeps downhill momentum fun and recoverable)
      this.currentSpeed = Math.max(this.levelConfig.baseSpeed * 0.84, this.currentSpeed * 0.88);

      // Gentle combo shave (~30% reduction) instead of wiping out the streak
      if (this.comboCount > 0) {
        this.comboCount = Math.max(1, Math.floor(this.comboCount * 0.7));
        this.comboMultiplier = Math.max(1, this.comboCount + 1);
        this.comboTimer = Math.max(this.comboTimer, COMBO_WINDOW * 0.82);
        this.lastComboMilestoneReached = Math.floor(this.comboMultiplier / 10) * 10;
      }

      // Award 50% partial stunt points if player completed any mid-air tricks before the sketchy touchdown
      const { totalTricks, chainMult, basePts } = this.computeAirChainStats();
      const totalFlips = this.airBackflips + this.airFrontflips;
      const grabCount = (this.airGrabAwarded ? 1 : 0) + (this.airSuperGrabAwarded ? 1 : 0);
      let partialPts = 0;
      if (totalTricks > 0) {
        partialPts = Math.round(basePts * chainMult * 0.5 * this.comboMultiplier);
        this.score += partialPts;
        this.stuntCount += 1;
        this.lastStuntBonus = partialPts;
        if (this.trickAttackMode) {
          this.trickAttackStunts += totalTricks;
        }
        this.updateDailyChallenges({
          flipsDelta: totalFlips,
          spinDegreesDelta: this.airSpins * 360,
          grabsDelta: grabCount,
          stuntsDelta: 1,
          singleJumpAirtime: this.jumpAirtime,
          runScore: this.score,
        });
      }

      this.audio.playBouncySave();
      this.audio.playSfx('land', 0.84);
      this.addCameraShake(0.46);
      this.camPunchY = -0.34;
      this.effects.emitBouncySaveBurst(this.playerX, 0, this.playerZ);
      const isCloserToUpright = flipRem <= 2.10;
      const title = isCloserToUpright ? 'BOUNCY RECOVERY!' : 'SKETCHY LANDING!';
      const subtitle =
        partialPts > 0
          ? `SUSPENSION SAVE · +${ytPlayables.formatNumber(partialPts)} · COMBO x${this.comboMultiplier}`
          : this.comboMultiplier > 1
            ? `SUSPENSION SAVE · COMBO x${this.comboMultiplier}`
            : 'SUSPENSION SAVE · KEEP CARVING!';
      this.ui.showTrickPopup(title, subtitle, 'standard');
      pulseHaptic([18, 14, 22]);
      this.resetPerJumpTrackers();
      return;
    }

    // Clean upright landing! Compute full stunt + single-jump chain multiplier + clean-landing bonus
    const clearedTotal =
      this.jumpClearedSnowballs +
      this.jumpClearedTrees +
      this.jumpClearedIce +
      this.jumpClearedFallenPines +
      this.jumpClearedBridges +
      this.jumpClearedAnimals;
    const totalFlips = this.airBackflips + this.airFrontflips;
    const grabCount = (this.airGrabAwarded ? 1 : 0) + (this.airSuperGrabAwarded ? 1 : 0);
    const { totalTricks, chainMult, basePts: stuntBonusPts, varietyCount } = this.computeAirChainStats();
    const isPerfectClean = flipRem <= 0.72;
    const cleanLandingBonus =
      totalTricks > 0 && isPerfectClean
        ? Math.round((this.trickAttackMode ? 180 : 100) * chainMult)
        : 0;
    const peak = this.jumpPeakHeight;
    const airtime = this.jumpAirtime;

    if (totalFlips > 0) {
      this.totalFlipsLanded += totalFlips;
    }
    if (this.trickAttackMode && totalTricks > 0) {
      this.trickAttackStunts += totalTricks;
      this.trickAttackBestChain = Math.max(this.trickAttackBestChain, chainMult);
    }

    // Update Daily Sponsor Challenges for landed flips, spins, grabs, stunts, and single-jump airtime
    this.updateDailyChallenges({
      flipsDelta: totalFlips,
      spinDegreesDelta: this.airSpins * 360,
      grabsDelta: grabCount,
      stuntsDelta: totalTricks > 0 || peak >= 1.5 || airtime >= 0.75 ? 1 : 0,
      singleJumpAirtime: airtime,
    });

    let trickName = 'AIRBORNE!';
    let basePoints = 160;
    let comboStep = 1;
    let tier: 'standard' | 'big' | 'mega' = 'standard';
    let detailTag = '';

    if (totalTricks >= 2 || (totalTricks >= 1 && clearedTotal >= 1)) {
      trickName = this.airTrickSummary ? `${this.airTrickSummary}!` : 'MEGA STUNT!';
      basePoints =
        Math.round((220 + stuntBonusPts) * chainMult) +
        cleanLandingBonus +
        clearedTotal * 120 +
        this.jumpAerialGifts * 85;
      comboStep = Math.min(4, 1 + totalTricks);
      tier = 'mega';
      const chainLabel = `x${chainMult.toFixed(1).replace(/\.0$/, '')} CHAIN`;
      detailTag =
        varietyCount >= 2
          ? `VARIETY ${chainLabel}${isPerfectClean ? ' · CLEAN!' : ''}`
          : clearedTotal > 0
            ? `${chainLabel} + ${clearedTotal} CLEARED`
            : `${chainLabel}${isPerfectClean ? ' · CLEAN LANDING!' : ''}`;
    } else if (totalFlips > 0) {
      trickName =
        this.airBackflips > 0
          ? this.airBackflips === 2
            ? 'DOUBLE BACKFLIP!'
            : this.airBackflips > 2
              ? `BACKFLIP x${this.airBackflips}!`
              : 'BACKFLIP!'
          : this.airFrontflips === 2
            ? 'DOUBLE FRONTFLIP!'
            : this.airFrontflips > 2
              ? `FRONTFLIP x${this.airFrontflips}!`
              : 'FRONTFLIP!';
      basePoints = Math.round((200 + stuntBonusPts) * chainMult) + cleanLandingBonus + this.jumpAerialGifts * 75;
      comboStep = Math.min(3, 1 + totalFlips);
      tier = totalFlips >= 2 ? 'mega' : 'big';
      detailTag = isPerfectClean ? 'CLEAN FLIP BONUS!' : 'STUNT LANDED';
    } else if (this.airSpins > 0) {
      trickName = `${this.airSpins * 360}° SPIN!`;
      basePoints = Math.round((190 + stuntBonusPts) * chainMult) + cleanLandingBonus + this.jumpAerialGifts * 75;
      comboStep = Math.min(3, 1 + this.airSpins);
      tier = this.airSpins >= 2 ? 'mega' : 'big';
      detailTag = isPerfectClean ? 'CLEAN SPIN BONUS!' : 'SPIN LANDED';
    } else if (this.airGrabAwarded) {
      trickName = this.airSuperGrabAwarded ? 'SUPER GRAB!' : 'INDY GRAB!';
      basePoints = Math.round((220 + stuntBonusPts) * chainMult) + cleanLandingBonus + this.jumpAerialGifts * 65;
      comboStep = 2;
      tier = this.airSuperGrabAwarded ? 'mega' : 'big';
      detailTag = isPerfectClean ? 'CLEAN GRAB BONUS!' : 'STYLISH GRAB';
    } else if (
      clearedTotal >= 2 ||
      (clearedTotal >= 1 && (peak >= 3.8 || this.jumpAerialGifts >= 1))
    ) {
      trickName =
        this.jumpClearedBridges > 0
          ? 'CHASM LEGEND!'
          : this.jumpClearedAnimals > 0
            ? 'WILDLIFE VAULT!'
            : this.jumpClearedFallenPines > 0
              ? 'TIMBER VAULT!'
              : this.jumpClearedTrees > 0 && this.jumpClearedSnowballs > 0
                ? 'ALPINE LEGEND!'
                : 'MEGA STUNT!';
      basePoints = 340 + clearedTotal * 110 + this.jumpAerialGifts * 80;
      comboStep = 2;
      tier = 'mega';
      detailTag =
        clearedTotal >= 2 ? `${clearedTotal} OBSTACLES CLEARED` : 'AERIAL COMBO';
    } else if (this.jumpClearedAnimals > 0) {
      trickName = 'WILDLIFE VAULT!';
      basePoints = 310 + this.jumpAerialGifts * 60;
      tier = 'big';
      detailTag = 'ANIMAL CLEARED';
    } else if (this.jumpClearedBridges > 0) {
      trickName = 'CHASM JUMP!';
      basePoints = 300 + this.jumpAerialGifts * 60;
      tier = 'big';
      detailTag = 'ICE BRIDGE CLEARED';
    } else if (this.jumpClearedFallenPines > 0) {
      trickName = 'LOG VAULT!';
      basePoints = 280 + this.jumpAerialGifts * 60;
      tier = 'big';
      detailTag = 'FALLEN PINE CLEARED';
    } else if (this.jumpClearedTrees > 0) {
      trickName = 'TREE HOP!';
      basePoints = 260 + this.jumpAerialGifts * 60;
      tier = 'big';
      detailTag = 'PINE CLEARED';
    } else if (this.jumpClearedSnowballs > 0) {
      trickName = 'SNOWBALL VAULT!';
      basePoints = 240 + this.jumpAerialGifts * 60;
      tier = 'big';
      detailTag = 'VAULT BONUS';
    } else if (this.jumpClearedIce > 0) {
      trickName = 'ICE SKIMMER!';
      basePoints = 220 + this.jumpAerialGifts * 60;
      tier = 'big';
      detailTag = 'ICE CLEARED';
    } else if (peak >= 3.45 || airtime >= 0.88) {
      trickName = 'BIG AIR!';
      basePoints = 200 + Math.round(peak * 24);
      tier = 'big';
      detailTag = `${airtime.toFixed(1)}s AIR`;
    } else {
      detailTag = 'CLEAN LANDING';
    }

    // Apply Massive Wooden Ski Jump Stunt Zone bonus multiplier (3x on landed tricks, 2x on pure big-air flight)
    const landedInStuntZone = this.inStuntZone;
    const appliedZoneMult = landedInStuntZone
      ? totalTricks > 0
        ? this.stuntZoneMultiplier
        : 2
      : 1;
    if (landedInStuntZone) {
      basePoints = Math.round(basePoints * appliedZoneMult);
      comboStep = Math.min(5, comboStep + (totalTricks > 0 ? 2 : 1));
      tier = 'mega';
      if (totalTricks === 0 && clearedTotal === 0) {
        trickName = 'SKI JUMP BIG AIR!';
      }
      detailTag = `🪵 STUNT ZONE x${appliedZoneMult} · ${detailTag}`;
    }

    this.stuntCount += 1;
    const pts = this.registerTrick(
      trickName,
      basePoints,
      tier === 'standard' ? 'cyan' : 'gold',
      comboStep,
      true,
    );
    this.lastStuntBonus = pts;

    const subtitle = `${detailTag} · x${this.comboMultiplier} · +${ytPlayables.formatNumber(pts)}`;
    this.ui.showTrickPopup(trickName, subtitle, tier);

    // Scaled landing audio + crisp snow crunch + celebratory clean-landing chime & alpine crowd cheer!
    this.audio.playSfx('land', tier === 'mega' ? 0.88 : 0.96 + Math.random() * 0.08);
    this.audio.playSnowCrunchLand(
      tier === 'mega' ? 1.35 : tier === 'big' ? 1.05 : 0.78,
      landedInStuntZone,
    );
    if (totalTricks >= 1 || tier === 'mega') {
      this.audio.playStuntLandingCheer(Math.max(1, totalTricks), isPerfectClean, tier === 'mega');
    }
    const burstScale = landedInStuntZone ? 1.85 : tier === 'mega' ? 1.65 : tier === 'big' ? 1.32 : 1.04;
    this.effects.emitLandingBurst(
      this.playerX,
      this.playerZ,
      burstScale,
      tier !== 'standard' || totalTricks > 0 || landedInStuntZone,
      this.comboMultiplier,
    );
    const comboShakeBoost = Math.max(0, this.comboMultiplier - 2) * 0.04;
    const landShake = Math.min(
      0.88,
      (tier === 'mega' ? 0.74 : tier === 'big' ? 0.54 : 0.34) + comboShakeBoost,
    );
    this.addCameraShake(landShake);
    this.camPunchY = tier === 'mega' ? -0.52 : tier === 'big' ? -0.36 : -0.18;
    this.camFovKick = Math.max(this.camFovKick, tier === 'mega' ? 6.4 : tier === 'big' ? 3.8 : 1.6);
    pulseHaptic(tier === 'mega' ? [18, 22, 26] : tier === 'big' ? 20 : 14);

    if (this.avalancheActive) {
      const pushback = tier === 'mega' ? 4.6 : tier === 'big' ? 3.2 : 1.8;
      this.avalancheGap = Math.min(32, this.avalancheGap + pushback);
      this.avalancheSpeedBonus = Math.max(this.avalancheSpeedBonus, tier === 'mega' ? 2.0 : 1.2);
    } else if (this.avalancheEscapeMode) {
      const pushback = landedInStuntZone ? 4.2 : tier === 'mega' ? 3.4 : tier === 'big' ? 2.2 : 1.2;
      this.avalancheWallGap = Math.min(32, this.avalancheWallGap + pushback);
      this.avalancheSpeedBonus = Math.max(this.avalancheSpeedBonus, tier === 'mega' ? 1.8 : 1.0);
    }

    this.resetPerJumpTrackers();
  }

  private updateRamps(): void {
    for (let i = this.ramps.length - 1; i >= 0; i--) {
      const r = this.ramps[i];
      if (r.z > this.playerZ + 18) {
        this.scene.remove(r.group);
        this.ramps.splice(i, 1);
        continue;
      }

      const dx = Math.abs(this.playerX - r.x);
      if (
        dx < r.halfW + 0.48 &&
        this.playerZ <= r.z + r.halfL + 0.35 &&
        this.playerZ >= r.z - r.halfL - 0.45
      ) {
        const u = Math.max(0, Math.min(1, (r.z + r.halfL - this.playerZ) / (r.halfL * 2)));
        const surfY = r.height * Math.pow(u, r.isWoodenSkiJump ? 1.52 : 1.45);

        if (!this.isAirborne && this.playerY <= surfY + 0.65) {
          this.playerY = Math.max(this.playerY, surfY);
          this.onRampSurface = true;

          const launchThreshold = r.isWoodenSkiJump ? 0.78 : 0.68;
          if (u >= launchThreshold && !r.launched) {
            r.launched = true;
            this.isAirborne = true;
            this.onRampSurface = false;
            // Generous launch arc (~1.3s standard, ~1.7s Mega Kicker, ~2.15s+ Massive Wooden Ski Jump Stunt Zone!)
            this.playerVy = r.isWoodenSkiJump
              ? 23.2 + Math.min(4.2, Math.max(0, this.currentSpeed - 24) * 0.15)
              : r.isMega
                ? 18.4 + Math.min(3.4, Math.max(0, this.currentSpeed - 24) * 0.14)
                : 15.0 + Math.min(3.6, Math.max(0, this.currentSpeed - 23) * 0.13);
            this.runJumps += 1;

            // Initialize per-jump stunt & flip tracking
            this.resetPerJumpTrackers();
            this.jumpPeakHeight = this.playerY;
            if (r.isWoodenSkiJump) {
              this.inStuntZone = true;
              this.stuntZoneMultiplier = r.stuntZoneMultiplier;
              this.stuntZoneCamSide = this.runJumps % 2 === 0 ? 1 : -1;
              this.avalancheSpeedBonus = Math.max(this.avalancheSpeedBonus, 1.8);
            }
            if (this.comboTimer > 0) {
              this.comboTimer = COMBO_WINDOW;
            }
            if (this.avalancheActive) {
              this.avalancheGap = Math.min(32, this.avalancheGap + (r.isWoodenSkiJump ? 4.2 : 2.8));
              this.avalancheSpeedBonus = Math.max(this.avalancheSpeedBonus, r.isWoodenSkiJump ? 2.0 : 1.3);
            } else if (this.avalancheEscapeMode) {
              this.avalancheWallGap = Math.min(32, this.avalancheWallGap + (r.isWoodenSkiJump ? 3.6 : 2.0));
              this.avalancheSpeedBonus = Math.max(this.avalancheSpeedBonus, r.isWoodenSkiJump ? 1.8 : 1.1);
            }

            const boosted = this.boostRemaining > 0;
            const launchShake =
              r.isWoodenSkiJump
                ? 0.90
                : boosted || r.isMega
                  ? 0.80
                  : Math.min(0.76, 0.60 + Math.max(0, this.comboMultiplier - 1) * 0.04);
            this.addCameraShake(launchShake);
            this.camPunchY = Math.max(this.camPunchY, r.isWoodenSkiJump ? 0.72 : r.isMega ? 0.58 : boosted ? 0.52 : 0.40);
            this.camPunchZ = Math.max(this.camPunchZ, r.isWoodenSkiJump ? 0.95 : r.isMega ? 0.72 : boosted ? 0.65 : 0.48);
            this.camFovKick = Math.max(this.camFovKick, r.isWoodenSkiJump ? 10.5 : r.isMega ? 8.2 : boosted ? 7.5 : 5.5);
            if (r.isWoodenSkiJump) {
              this.audio.playWoodenLaunch();
            } else {
              this.audio.playSfx('jump', r.isMega ? 1.12 : 0.96 + Math.random() * 0.08);
            }
            this.effects.emitJumpBurst(
              this.playerX,
              this.playerY,
              this.playerZ,
              boosted || r.isMega || r.isWoodenSkiJump,
              r.isWoodenSkiJump ? Math.max(4, this.comboMultiplier) : this.comboMultiplier,
            );
            this.ui.showCallout(
              r.isWoodenSkiJump
                ? `🪵 WOODEN SKI JUMP! · ${r.stuntZoneMultiplier}x STUNT ZONE!`
                : r.isMega
                  ? '🚀 MEGA KICKER!'
                  : 'AIRBORNE!',
              r.isWoodenSkiJump || r.isMega ? 'gold' : 'cyan',
            );
            pulseHaptic(r.isWoodenSkiJump ? [24, 18, 32] : r.isMega ? [20, 16, 24] : 18);
          }
        }
      }
    }
  }

  private updateHalfpipes(dt: number): void {
    for (let i = this.halfpipes.length - 1; i >= 0; i--) {
      const hp = this.halfpipes[i];
      if (hp.z > this.playerZ + hp.halfL + 18) {
        this.scene.remove(hp.group);
        this.halfpipes.splice(i, 1);
        continue;
      }

      if (hp.launchCooldown > 0) {
        hp.launchCooldown = Math.max(0, hp.launchCooldown - dt);
      }

      const relZ = this.playerZ - hp.z;
      if (Math.abs(relZ) > hp.halfL) continue;

      const relX = this.playerX - hp.x;
      const absX = Math.abs(relX);
      const outerHalfW = hp.flatHalfW + hp.wallSpan;
      if (absX > outerHalfW + 0.9) continue;

      const distFromEnd = hp.halfL - Math.abs(relZ);
      const endFactor = THREE.MathUtils.smoothstep(distFromEnd, 0, hp.endTaper);
      const side = relX >= 0 ? 1 : -1;

      if (absX > hp.flatHalfW) {
        const u = Math.min(1, (absX - hp.flatHalfW) / hp.wallSpan);
        const surfY = hp.wallHeight * Math.pow(u, 1.85) * endFactor;

        if (!this.isAirborne && this.playerY <= surfY + 0.85) {
          this.playerY = surfY;
          this.onHalfpipe = true;
          // Smoothly bank sled to hug the curved halfpipe wall
          const slopeDeriv =
            (hp.wallHeight * 1.85 * Math.pow(Math.max(0.01, u), 0.85) * endFactor) / hp.wallSpan;
          this.halfpipeBankAngle = side * Math.min(0.92, Math.atan(slopeDeriv));

          // Launch into massive halfpipe big air when carving up near the upper lip!
          const movingOutward = side * this.playerVx > 1.2;
          const canLaunch =
            endFactor > 0.65 &&
            (hp.launchCooldown <= 0 || hp.lastLaunchSide !== side) &&
            (u >= 0.72 || (u >= 0.54 && movingOutward));

          if (canLaunch) {
            hp.lastLaunchSide = side;
            hp.launchCooldown = 0.65;
            this.isAirborne = true;
            this.onHalfpipe = false;
            this.halfpipeBankAngle = 0;

            // Massive vertical launch (~2.0s+ hangtime) + graceful inward arc over the halfpipe center
            this.playerVy =
              21.6 + Math.min(4.2, Math.max(0, this.currentSpeed - 24) * 0.14);
            this.playerVx = -side * (5.2 + Math.min(2.6, u * 2.4));
            this.runJumps += 1;

            this.resetPerJumpTrackers();
            this.jumpPeakHeight = this.playerY;
            if (this.comboTimer > 0) {
              this.comboTimer = COMBO_WINDOW;
            }

            this.addCameraShake(0.84);
            this.camPunchY = Math.max(this.camPunchY, 0.64);
            this.camPunchZ = Math.max(this.camPunchZ, 0.78);
            this.camFovKick = Math.max(this.camFovKick, 9.2);
            this.audio.playSfx('jump', 1.18);
            this.effects.emitJumpBurst(
              this.playerX,
              this.playerY,
              this.playerZ,
              true,
              Math.max(3, this.comboMultiplier),
            );
            this.ui.showCallout('🏔 HALFPIPE BIG AIR!', 'gold');
            pulseHaptic([22, 16, 28]);
          }
        }
      }
    }
  }

  private updateIcePatches(dt: number): void {
    const halfSlope = this.levelConfig.slopeHalfWidth;
    for (let i = this.icePatches.length - 1; i >= 0; i--) {
      const p = this.icePatches[i];
      if (p.z > this.playerZ + 18) {
        this.scene.remove(p.mesh);
        this.icePatches.splice(i, 1);
        continue;
      }

      // Shifting Ice Patches in Endless Run glide smoothly across the slope
      if (p.shifting) {
        p.shiftPhase += dt * p.shiftSpeed;
        const maxBound = Math.max(0.5, halfSlope - p.halfW - 0.35);
        p.x = Math.max(-maxBound, Math.min(maxBound, p.originX + Math.sin(p.shiftPhase) * p.shiftAmp));
        p.mesh.position.x = p.x;
      }

      const dx = Math.abs(this.playerX - p.x);
      const dz = Math.abs(this.playerZ - p.z);

      // Airborne sleds safely sail right over slippery ice patches and earn stunt credit
      if (this.isAirborne || this.playerY > 0.35) {
        if (this.isAirborne && !p.clearedAirborne && dx < p.halfW + 0.85 && dz < p.halfL + 0.9) {
          p.clearedAirborne = true;
          this.jumpClearedIce += 1;
          this.effects.emitAerialClearSparkle(this.playerX, this.playerY, this.playerZ);
        }
        continue;
      }

      if (dx < p.halfW + 0.45 && dz < p.halfL + 0.8) {
        const wasOnIce = this.iceSlipRemaining > 0.25;
        this.iceSlipRemaining = Math.max(this.iceSlipRemaining, 1.55);
        if (!wasOnIce) {
          this.audio.playSfx('ice_scrape');
          this.ui.showCallout(p.shifting ? 'SHIFTING ICE!' : 'SLIPPERY ICE!', 'ice');
          pulseHaptic(12);
        }
      }
    }
  }

  private updateIceBridges(dt: number, simDt: number, boosted: boolean): void {
    for (let i = this.iceBridges.length - 1; i >= 0; i--) {
      const b = this.iceBridges[i];
      if (b.z > this.playerZ + 24) {
        this.scene.remove(b.group);
        this.iceBridges.splice(i, 1);
        continue;
      }

      const distAhead = this.playerZ - (b.z + b.halfL);
      const inSpanZ =
        this.playerZ <= b.z + b.halfL + 0.45 && this.playerZ >= b.z - b.halfL - 0.45;
      const dx = Math.abs(this.playerX - b.x);
      const onDeckX = dx <= b.halfW + 0.65;

      // Begin creaking & emitting warning ice shards as the sled approaches within 16m
      if (!b.cracking && distAhead < 16 && distAhead > -b.halfL * 2) {
        b.cracking = true;
        this.audio.playIceBridgeCrack(0.8);
      }

      if (b.cracking) {
        b.crackBurstTimer -= dt;
        if (b.crackBurstTimer <= 0 && !b.crossedBonusGiven) {
          b.crackBurstTimer = 0.24;
          this.effects.emitIceBridgeCollapse(
            b.x,
            0.14,
            b.z + (Math.random() - 0.5) * b.halfL * 1.4,
            b.halfW * 1.8,
            0.45,
          );
        }
      }

      // Check sled crossing over the collapsing ice bridge / chasm
      if (inSpanZ) {
        if (this.isAirborne || this.playerY > 0.35) {
          if (this.isAirborne && !b.clearedAirborne) {
            b.clearedAirborne = true;
            this.jumpClearedBridges += 1;
            this.effects.emitAerialClearSparkle(this.playerX, this.playerY, this.playerZ);
          }
        } else if (!onDeckX && !boosted) {
          // Veered off the narrow ice span into the glacial chasm
          this.effects.emitIceBridgeCollapse(this.playerX, 0.1, this.playerZ, 2.5, 1.3);
          this.triggerCrash('chasm');
          return;
        }
      }

      // Collapse individual ice slabs sequentially as the sled crosses or passes them
      for (let sIdx = 0; sIdx < b.slabs.length; sIdx++) {
        const slab = b.slabs[sIdx];
        const slabWorldZ = b.z + slab.localZ;

        if (!slab.collapsed) {
          // Tremble slightly while cracking
          if (b.cracking) {
            slab.mesh.position.y =
              0.14 + Math.sin(this.elapsedClock * 44 + sIdx * 1.7) * 0.035;
          }
          // Trigger collapse right behind the sled's runners as it crosses (or when avalanche hits it)
          const sledPassedSlab = this.playerZ < slabWorldZ - 0.55;
          if (sledPassedSlab) {
            slab.collapsed = true;
            slab.vy = -(2.4 + Math.random() * 1.8);
            slab.rx = (Math.random() - 0.5) * 4.2;
            slab.rz = (Math.random() - 0.5) * 4.6;
            this.effects.emitIceBridgeCollapse(
              b.x,
              0.16,
              slabWorldZ,
              b.halfW * 1.9,
              0.85,
            );
            this.audio.playIceBridgeCrack(1.1);
            this.addCameraShake(0.28);
            pulseHaptic(10);
          }
        } else {
          // Animate collapsing slab tumbling down into the glacial chasm
          slab.vy -= 18.0 * simDt;
          slab.mesh.position.y += slab.vy * simDt;
          slab.mesh.rotation.x += slab.rx * simDt;
          slab.mesh.rotation.z += slab.rz * simDt;
        }
      }

      // Award Bridge Escape bonus once cleanly past the far edge of the bridge
      if (!b.crossedBonusGiven && this.playerZ < b.z - b.halfL - 0.5) {
        b.crossedBonusGiven = true;
        if (!this.isAirborne) {
          if (this.avalancheActive) {
            this.avalancheGap = Math.min(38, this.avalancheGap + 1.8);
          }
          this.registerTrick('ICE BRIDGE ESCAPE!', 180, 'cyan');
        }
      }
    }
  }

  private updateFallenPines(invincible: boolean, ploughActive = false): void {
    for (let i = this.fallenPines.length - 1; i >= 0; i--) {
      const fp = this.fallenPines[i];
      if (fp.z > this.playerZ + 18) {
        this.scene.remove(fp.group);
        this.fallenPines.splice(i, 1);
        continue;
      }

      // Transform player offset into the fallen pine's local frame (accounting for subtle yaw)
      const relX = this.playerX - fp.x;
      const relZ = this.playerZ - fp.z;
      const cosY = Math.cos(-fp.yaw);
      const sinY = Math.sin(-fp.yaw);
      const localX = relX * cosY - relZ * sinY;
      const localZ = relX * sinY + relZ * cosY;

      // Airborne sleds cleanly vault over the horizontal fallen pine trunk for LOG VAULT stunt credit
      if (this.playerY > 1.02) {
        if (
          this.isAirborne &&
          !fp.clearedAirborne &&
          Math.abs(localX) < fp.halfLen + 0.85 &&
          Math.abs(localZ) < fp.radius + 1.6
        ) {
          fp.clearedAirborne = true;
          this.jumpClearedFallenPines += 1;
          this.effects.emitAerialClearSparkle(this.playerX, this.playerY, this.playerZ);
        }
        continue;
      }

      const hitX = fp.halfLen + 0.44;
      const hitZ = fp.radius + 0.56;

      if (Math.abs(localX) < hitX && Math.abs(localZ) < hitZ) {
        if (invincible) {
          this.smashedCount += 1;
          const pts = (ploughActive ? 200 : 160) * this.comboMultiplier;
          this.score += pts;
          this.addCameraShake(0.58);
          this.audio.playSfx('smash', 0.85 + Math.random() * 0.14);
          this.effects.emitSmashShatter(this.playerX, 0.55, fp.z, 'tree');
          this.ui.showCallout(
            `${ploughActive ? '🛡 PLOUGH SMASH!' : 'TIMBER SMASH!'} +${ytPlayables.formatNumber(pts)}`,
            ploughActive ? 'gold' : 'cyan',
          );
          pulseHaptic(26);
          this.scene.remove(fp.group);
          this.fallenPines.splice(i, 1);
          continue;
        } else {
          this.triggerCrash('fallen_pine');
          return;
        }
      } else if (
        !invincible &&
        !fp.nearMissed &&
        Math.abs(localX) < hitX + 1.35 &&
        Math.abs(localZ) < hitZ + 1.15 &&
        fp.z > this.playerZ - 1.0
      ) {
        fp.nearMissed = true;
        this.triggerNearMiss('tree');
      }
    }
  }

  private updateGifts(dt: number, magnetActive = false): void {
    if (magnetActive) {
      this.magnetSparkTimer += dt;
    }
    const emitSpark = magnetActive && this.magnetSparkTimer >= 0.055;
    if (emitSpark) {
      this.magnetSparkTimer = 0;
    }

    for (let i = this.gifts.length - 1; i >= 0; i--) {
      const g = this.gifts[i];
      if (g.z > this.playerZ + 16) {
        this.scene.remove(g.group);
        this.gifts.splice(i, 1);
        continue;
      }
      g.spinPhase += dt * 2.4;
      g.group.rotation.y = g.spinPhase;

      // Magnetic Gift Puller: smoothly pull nearby regular & golden gifts toward the sled!
      if (magnetActive) {
        const mdx = this.playerX - g.x;
        const mdy = this.playerY + 0.65 - g.baseY;
        const mdz = this.playerZ - g.z;
        const mDist = Math.hypot(mdx, mdy, mdz);
        if (mDist < 15.5 && mDist > 0.15) {
          const pullStrength = THREE.MathUtils.clamp(1.0 - mDist / 16.5, 0.25, 1.0);
          const pullSpeed = 24.0 + pullStrength * 34.0;
          const step = Math.min(mDist, pullSpeed * dt);
          g.x += (mdx / mDist) * step;
          g.baseY += (mdy / mDist) * step;
          g.z += (mdz / mDist) * step;
          g.group.position.x = g.x;
          g.group.position.z = g.z;
          if (emitSpark) {
            this.effects.emitMagnetPullSpark(
              g.x,
              g.baseY,
              g.z,
              this.playerX,
              this.playerY + 0.65,
              this.playerZ,
            );
          }
        }
      }

      const curY = g.baseY + Math.sin(g.spinPhase * 1.4) * 0.14;
      g.group.position.y = curY;

      const dx = this.playerX - g.x;
      const dz = this.playerZ - g.z;
      const dy = Math.abs(this.playerY + 0.65 - curY);
      const collectRadius = magnetActive ? 2.45 : 1.95;
      if (dx * dx + dz * dz < collectRadius * collectRadius && dy < 2.45) {
        const isGold = g.variant === 'gold';
        const basePts = isGold ? 300 : 100;
        const mult = this.comboMultiplier;
        const pts = basePts * mult;
        this.score += pts;
        this.runGifts += 1;
        if (isGold) this.runGoldenGifts += 1;
        if (this.isAirborne) {
          this.jumpAerialGifts += 1;
        }
        if (this.comboTimer > 0) {
          this.comboTimer = Math.min(COMBO_WINDOW, this.comboTimer + 0.65);
        }
        if (this.avalancheActive) {
          this.avalancheGap = Math.min(38, this.avalancheGap + (isGold ? 1.4 : 0.45));
        }

        this.audio.playSfx(
          isGold ? 'gift_gold' : 'gift',
          mult > 1 ? Math.min(1.4, 1.0 + (mult - 1) * 0.06) : 1.0,
        );
        this.effects.emitGiftBurst(g.x, curY, g.z, isGold);
        const multTag = mult > 1 ? ` x${mult}` : '';
        this.ui.showCallout(
          isGold
            ? `GOLDEN GIFT${multTag}! +${ytPlayables.formatNumber(pts)}`
            : `GIFT${multTag} +${ytPlayables.formatNumber(pts)}`,
          isGold || mult > 1 ? 'gold' : 'crimson',
        );
        pulseHaptic(isGold ? [18, 30, 22] : 14);

        this.scene.remove(g.group);
        this.gifts.splice(i, 1);
      }
    }
  }

  private updateTurboPickups(dt: number): void {
    for (let i = this.turboPickups.length - 1; i >= 0; i--) {
      const b = this.turboPickups[i];
      if (b.z > this.playerZ + 16) {
        this.scene.remove(b.group);
        this.turboPickups.splice(i, 1);
        continue;
      }
      b.spinPhase += dt * 3.4;
      b.group.rotation.y = b.spinPhase;
      b.group.position.y = 0.48 + Math.sin(b.spinPhase * 1.5) * 0.18;

      const dx = this.playerX - b.x;
      const dz = this.playerZ - b.z;
      if (dx * dx + dz * dz < 1.95 * 1.95 && this.playerY < 2.2) {
        this.boostRemaining = 5.0;
        this.score += 150 * this.comboMultiplier;
        this.cameraShake = Math.max(this.cameraShake, 0.35);
        this.audio.playSfx('boost_start');
        this.effects.emitTurboPickupBurst(b.x, 0.4, b.z);
        this.ui.showCallout('⚡ TURBO BOOST!', 'cyan');
        pulseHaptic([20, 25, 30]);

        this.scene.remove(b.group);
        this.turboPickups.splice(i, 1);
      }
    }
  }

  private updatePowerupPickups(dt: number): void {
    for (let i = this.powerupPickups.length - 1; i >= 0; i--) {
      const pu = this.powerupPickups[i];
      if (pu.z > this.playerZ + 16) {
        this.scene.remove(pu.group);
        this.powerupPickups.splice(i, 1);
        continue;
      }
      pu.spinPhase += dt * 3.0;
      pu.group.rotation.y = pu.spinPhase;
      pu.group.position.y = 0.52 + Math.sin(pu.spinPhase * 1.6) * 0.20;

      const dx = this.playerX - pu.x;
      const dz = this.playerZ - pu.z;
      if (dx * dx + dz * dz < 2.1 * 2.1 && this.playerY < 2.4) {
        const bonus = 200 * this.comboMultiplier;
        this.score += bonus;
        this.addCameraShake(0.38);

        if (pu.kind === 'magnet') {
          this.magnetRemaining = 8.0;
          this.audio.playSfx('magnet_pickup');
          this.effects.emitMagnetPickupBurst(pu.x, 0.5, pu.z);
          this.ui.showCallout('🧲 GIFT MAGNET! 8s', 'gold');
          pulseHaptic([18, 22, 24]);
        } else {
          this.ploughRemaining = 7.5;
          this.audio.playSfx('plough_pickup');
          this.effects.emitPloughPickupBurst(pu.x, 0.5, pu.z);
          this.ui.showCallout('🛡 SNOW PLOUGH SHIELD!', 'gold');
          pulseHaptic([22, 20, 32]);
        }

        this.scene.remove(pu.group);
        this.powerupPickups.splice(i, 1);
      }
    }
  }

  private updateSnowballs(dt: number, invincible: boolean, ploughActive = false): void {
    const bound = this.levelConfig.slopeHalfWidth - 0.6;
    for (let i = this.snowballs.length - 1; i >= 0; i--) {
      const s = this.snowballs[i];
      if (s.z > this.playerZ + 18) {
        this.scene.remove(s.mesh);
        this.snowballs.splice(i, 1);
        continue;
      }

      s.x += s.vx * dt;
      s.z += s.vz * dt;
      if (s.x < -bound) {
        s.x = -bound;
        s.vx = Math.abs(s.vx);
      } else if (s.x > bound) {
        s.x = bound;
        s.vx = -Math.abs(s.vx);
      }

      s.mesh.position.set(s.x, s.radius, s.z);
      // Realistic rolling rotation matching travel velocity
      s.mesh.rotation.x += (s.vz * dt) / s.radius;
      s.mesh.rotation.z -= (s.vx * dt) / s.radius;

      const dx = this.playerX - s.x;
      const dz = this.playerZ - s.z;
      const dist = Math.hypot(dx, dz);

      // Airborne sleds safely sail over snowballs below and earn vault stunt credit
      if (this.playerY > s.radius * 1.15) {
        if (
          this.isAirborne &&
          !s.clearedAirborne &&
          Math.abs(dx) < s.radius + 1.65 &&
          Math.abs(dz) < s.radius + 1.85
        ) {
          s.clearedAirborne = true;
          this.jumpClearedSnowballs += 1;
          this.effects.emitAerialClearSparkle(this.playerX, this.playerY, this.playerZ);
        }
        continue;
      }

      const hitDist = s.radius + 0.62;
      const nearDist = s.radius + 1.85;

      if (dist < hitDist) {
        if (invincible) {
          this.smashedCount += 1;
          const pts = (ploughActive ? 160 : 120) * this.comboMultiplier;
          this.score += pts;
          this.addCameraShake(0.48);
          this.audio.playSfx('smash', 0.95 + Math.random() * 0.14);
          this.effects.emitSmashShatter(s.x, s.radius * 0.6, s.z, 'snowball');
          this.ui.showCallout(
            `${ploughActive ? '🛡 PLOUGH SMASH!' : 'SMASH!'} +${ytPlayables.formatNumber(pts)}`,
            ploughActive ? 'gold' : 'cyan',
          );
          pulseHaptic(22);
          this.scene.remove(s.mesh);
          this.snowballs.splice(i, 1);
          continue;
        } else if (this.avalancheEscapeMode) {
          this.handleAvalancheEscapeStumble('snowball', s.x, s.radius * 0.6, s.z);
          this.scene.remove(s.mesh);
          this.snowballs.splice(i, 1);
          continue;
        } else {
          this.triggerCrash('snowball');
          return;
        }
      } else if (!invincible && !s.nearMissed && dist < nearDist && s.z > this.playerZ - 1.2) {
        s.nearMissed = true;
        this.triggerNearMiss('snowball');
      }
    }
  }

  private updateSlopeTrees(dt: number, invincible: boolean, ploughActive = false): void {
    const t = this.elapsedClock;
    for (let i = this.slopeTrees.length - 1; i >= 0; i--) {
      const tr = this.slopeTrees[i];
      if (tr.z > this.playerZ + 18) {
        this.scene.remove(tr.group);
        this.slopeTrees.splice(i, 1);
        continue;
      }

      // Gentle alpine breeze sway (intensifies during blizzard)
      const swayAmp = 0.035 + this.blizzardIntensity * 0.08;
      tr.group.rotation.z = Math.sin(t * (2.1 + this.blizzardIntensity * 2.4) + tr.swayPhase) * swayAmp;

      const dx = this.playerX - tr.x;
      const dz = this.playerZ - tr.z;
      const dist = Math.hypot(dx, dz);

      // Airborne sleds safely clear pine trees below and earn Tree Hop stunt credit
      if (this.playerY > 1.25) {
        if (
          this.isAirborne &&
          !tr.clearedAirborne &&
          Math.abs(dx) < tr.radius + 1.65 &&
          Math.abs(dz) < tr.radius + 1.85
        ) {
          tr.clearedAirborne = true;
          this.jumpClearedTrees += 1;
          this.effects.emitAerialClearSparkle(this.playerX, this.playerY, this.playerZ);
        }
        continue;
      }

      const hitDist = tr.radius + 0.56;
      const nearDist = tr.radius + 1.75;

      if (dist < hitDist) {
        if (invincible) {
          this.smashedCount += 1;
          const pts = (ploughActive ? 180 : 140) * this.comboMultiplier;
          this.score += pts;
          this.addCameraShake(0.54);
          this.audio.playSfx('smash', 0.88 + Math.random() * 0.14);
          this.effects.emitSmashShatter(tr.x, 0.5, tr.z, 'tree');
          this.ui.showCallout(
            `${ploughActive ? '🛡 PLOUGH SMASH!' : 'TIMBER SMASH!'} +${ytPlayables.formatNumber(pts)}`,
            ploughActive ? 'gold' : 'cyan',
          );
          pulseHaptic(26);
          this.scene.remove(tr.group);
          this.slopeTrees.splice(i, 1);
          continue;
        } else if (this.avalancheEscapeMode) {
          this.handleAvalancheEscapeStumble('tree', tr.x, 0.5, tr.z);
          this.scene.remove(tr.group);
          this.slopeTrees.splice(i, 1);
          continue;
        } else {
          this.triggerCrash('tree');
          return;
        }
      } else if (!invincible && !tr.nearMissed && dist < nearDist && tr.z > this.playerZ - 1.2) {
        tr.nearMissed = true;
        this.triggerNearMiss('tree');
      }
    }
  }

  private updateForestAnimals(
    dt: number,
    simDt: number,
    invincible: boolean,
    ploughActive = false,
  ): void {
    const halfW = this.levelConfig.slopeHalfWidth;
    for (let i = this.forestAnimals.length - 1; i >= 0; i--) {
      const a = this.forestAnimals[i];
      if (a.z > this.playerZ + 18 || Math.abs(a.x) > halfW + 14) {
        this.scene.remove(a.group);
        this.forestAnimals.splice(i, 1);
        continue;
      }

      // If safely scattered aside by shield/turbo, animate quick bound off-slope
      if (a.scattered) {
        a.x += a.scatterVx * simDt;
        a.y = Math.max(0, a.y + a.scatterVy * simDt);
        a.scatterVy -= 14.0 * simDt;
        a.group.position.set(a.x, a.y, a.z);
        a.group.rotation.y += simDt * 4.0 * a.dirX;
        continue;
      }

      const distAhead = this.playerZ - a.z;

      // Telegraph at the treeline edge before bounding across the slope
      if (!a.telegraphTriggered && distAhead < 58 && distAhead > -4) {
        a.telegraphTriggered = true;
        this.audio.playSfx('animal_warn', a.kind === 'fox' ? 1.18 : 0.94);
        this.effects.emitAnimalKickup(a.x, a.z, a.dirX);
        this.ui.showCallout(
          a.kind === 'deer' ? '🦌 ALPINE DEER CROSSING!' : '🦊 MOUNTAIN FOX LEAPING!',
          'ice',
        );
      }

      if (a.telegraphTriggered && !a.crossing) {
        a.telegraphTimer -= dt;
        // Subtle anticipatory crouch at the snowbank before leaping
        a.group.position.set(a.x, Math.sin(this.elapsedClock * 26) * 0.06, a.z);
        if (a.telegraphTimer <= 0) {
          a.crossing = true;
          this.effects.emitAnimalKickup(a.x, a.z, a.dirX);
        }
      }

      if (a.crossing) {
        a.x += a.dirX * a.speed * simDt;
        const boundFreq = a.kind === 'deer' ? 5.6 : 7.4;
        a.leapPhase += simDt * boundFreq;
        const s = Math.sin(a.leapPhase);
        a.y = Math.abs(s) * a.leapHeight;
        a.group.position.set(a.x, a.y, a.z);

        // Articulated bounding leap animation (legs extend forward/back, torso pitches along arc)
        const pitch = Math.cos(a.leapPhase) * 0.24 * (s >= 0 ? 1 : -1);
        a.group.rotation.z = pitch * a.dirX;
        if (a.frontLegsPivot) {
          a.frontLegsPivot.rotation.z = Math.sin(a.leapPhase) * 0.72;
        }
        if (a.backLegsPivot) {
          a.backLegsPivot.rotation.z = -Math.sin(a.leapPhase) * 0.72;
        }
        if (a.tailPivot) {
          a.tailPivot.rotation.z = Math.cos(a.leapPhase * 1.2) * 0.35;
        }
      }

      const dx = this.playerX - a.x;
      const dz = this.playerZ - a.z;
      const dist = Math.hypot(dx, dz);

      // Airborne sleds cleanly vault over leaping animals for WILDLIFE VAULT stunt credit!
      if (this.playerY > a.y + 1.15) {
        if (
          this.isAirborne &&
          !a.clearedAirborne &&
          Math.abs(dx) < a.radius + 1.8 &&
          Math.abs(dz) < a.radius + 1.9
        ) {
          a.clearedAirborne = true;
          this.jumpClearedAnimals += 1;
          this.effects.emitAerialClearSparkle(this.playerX, this.playerY, this.playerZ);
        }
        continue;
      }

      const hitDist = a.radius + 0.62;
      const nearDist = a.radius + 1.95;

      if (dist < hitDist && Math.abs(this.playerY - a.y) < 1.55) {
        if (invincible) {
          a.scattered = true;
          a.scatterVx = (a.x >= this.playerX ? 1 : -1) * 14.0;
          a.scatterVy = 7.5;
          const pts = 180 * this.comboMultiplier;
          this.score += pts;
          this.addCameraShake(0.35);
          this.audio.playSfx('animal_warn', 1.3);
          this.effects.emitAnimalKickup(a.x, a.z, a.dirX);
          this.ui.showCallout(
            `${ploughActive ? '🛡 CLEAR PATH!' : '⚡ CLEAR PATH!'} +${ytPlayables.formatNumber(pts)}`,
            'gold',
          );
          pulseHaptic(18);
        } else {
          this.triggerCrash('animal');
          return;
        }
      } else if (!invincible && !a.nearMissed && dist < nearDist && a.z > this.playerZ - 1.2) {
        a.nearMissed = true;
        this.triggerNearMiss('snowball');
      }
    }
  }

  private triggerAvalancheStart(): void {
    if (this.avalancheActive) return;
    this.avalancheActive = true;
    this.avalancheGap = 25;
    this.avalancheDanger = THREE.MathUtils.clamp(1 - this.avalancheGap / 25, 0, 1);
    this.avalancheScale = 0.72;
    this.bossFinalSprintCalled = false;
    this.avalancheGroup.visible = true;
    this.syncAvalancheVisual(0.016, 0);
    this.addCameraShake(0.68);
    this.audio.playSfx('avalanche_roar');
    this.ui.showTrickPopup('GIANT AVALANCHE!', 'HIT RAMPS & TURBO TO OUTRUN IT!', 'mega');
    pulseHaptic([30, 25, 45]);
  }

  private updateAvalanche(
    dt: number,
    simDt: number,
    boosted: boolean,
    onIce: boolean,
    progress: number,
  ): void {
    // On Level 55 normal campaign, unleash the Giant Avalanche on the final stretch (35%+)
    if (!this.avalancheActive && !this.bossMode && this.currentLevel === TOTAL_LEVELS && progress >= 0.35) {
      this.triggerAvalancheStart();
    }

    if (!this.avalancheActive) return;

    // Fine-tuned Boss Chase pursuit curve:
    // 1) Progressive base closing pressure rises smoothly from summit to extraction (1.28 -> 2.40 m/s)
    const basePressure = 1.28 + progress * 1.12;
    // 2) Elastic rubber-band catch-up when player pulls ahead (>18m) so the snowball stays looming & intense
    const rubberBand =
      this.avalancheGap > 18 ? ((this.avalancheGap - 18) / 14) * 2.85 : 0;
    // 3) Final-escape surge (last 32% of run) times the giant snowball right onto the sled's heels
    //    leading into the rescue helicopter extraction while preserving a fair survival window
    const finalStretch = Math.max(0, (progress - 0.68) / 0.32);
    const finalSurge =
      finalStretch > 0 && this.avalancheGap > 7.5
        ? finalStretch * 3.15 * Math.min(1, (this.avalancheGap - 7.5) / 8.5)
        : 0;

    if (!this.bossFinalSprintCalled && progress >= 0.72) {
      this.bossFinalSprintCalled = true;
      this.ui.showCallout('🔥 FINAL SPRINT! CHOPPER INBOUND!', 'gold');
      this.addCameraShake(0.45);
    }

    let closingRate = basePressure + rubberBand + finalSurge;

    // Fair close-range grace cushion (<8.5m) prevents unfair instant-catch spikes when dodging cleanly
    if (this.avalancheGap < 8.5 && !onIce) {
      const cushion = 0.52 + 0.48 * (this.avalancheGap / 8.5);
      closingRate *= cushion;
    }

    let gapDelta = -closingRate;
    if (boosted) {
      gapDelta += 6.8;
    } else if (this.isAirborne) {
      gapDelta += 2.35;
    } else if (onIce) {
      gapDelta -= 2.45;
    }

    // Clamp max closing speed so even ice slips + wall rubs stay intense and recoverable
    gapDelta = Math.max(-3.9, gapDelta);

    this.avalancheGap = Math.max(0, Math.min(32, this.avalancheGap + gapDelta * simDt));
    this.avalancheDanger = THREE.MathUtils.clamp(1 - this.avalancheGap / 25, 0, 1);

    this.syncAvalancheVisual(simDt, progress);

    // Continuous ground-shaking rumble scales up dramatically as the avalanche closes in
    const rumbleShake = 0.08 + this.avalancheDanger * this.avalancheDanger * 0.38;
    this.addCameraShake(rumbleShake);

    // Emit billowing snow & ice plumes from the avalanche's rolling front edge
    const frontZ = this.avalancheGroup.position.z - 2.6 * this.avalancheScale;
    this.effects.emitAvalanchePlume(
      this.avalancheGroup.position.x,
      frontZ,
      Math.min(10.6, (this.levelConfig.slopeHalfWidth + 1.2) * Math.max(0.95, this.avalancheScale)),
      Math.min(1, this.avalancheDanger + progress * 0.22),
      this.currentSpeed,
      dt,
    );

    if (this.avalancheGap <= 0) {
      // Engulfed by the Giant Avalanche!
      this.avalancheGroup.position.set(this.playerX, 0, this.playerZ + 1.2);
      this.triggerCrash('avalanche');
    }
  }

  private syncAvalancheVisual(simDt: number, progress = 0): void {
    if (!this.avalancheActive) return;
    const danger = this.avalancheDanger;
    // Giant snowball visibly grows from compact summit mass (0.72x) to colossal climax (1.38x)
    const targetScale = THREE.MathUtils.clamp(
      0.72 + Math.pow(progress, 0.85) * 0.48 + danger * 0.18,
      0.72,
      1.38,
    );
    this.avalancheScale += (targetScale - this.avalancheScale) * Math.min(1, simDt * 4.5 + 0.15);

    // Keep the towering avalanche visibly looming behind the sled in the lower frustum
    // without blocking the camera's sightline to the sled or upcoming obstacles
    const visualZOffset =
      this.avalancheGap <= 0
        ? 1.4
        : 4.6 + (this.avalancheGap / 32) * 5.6 + (this.avalancheScale - 0.78) * 2.1;

    this.avalancheGroup.position.set(this.playerX * 0.36, 0, this.playerZ + visualZOffset);
    this.avalancheGroup.scale.setScalar(this.avalancheScale);

    this.animateAvalancheRoll(simDt, this.currentSpeed + 14 + progress * 8);
  }

  private animateAvalancheRoll(simDt: number, effectiveSpeed: number): void {
    const rollSpeed = effectiveSpeed * simDt * 0.34;
    this.avalancheCore.rotation.x -= rollSpeed;
    this.avalancheCore.position.y = 1.32 + Math.sin(this.elapsedClock * 11.5) * 0.14;

    for (const lobe of this.avalancheLobes) {
      lobe.mesh.rotation.x -= rollSpeed * lobe.speed;
      lobe.mesh.rotation.z = Math.sin(this.elapsedClock * 3.2 + lobe.phase) * 0.18;
      lobe.mesh.position.y = lobe.baseY + Math.sin(this.elapsedClock * 7.5 + lobe.phase) * 0.24;
    }
    for (const puff of this.avalancheFrontPuffs) {
      puff.mesh.rotation.x -= rollSpeed * 1.45;
      puff.mesh.position.y = puff.baseY + Math.abs(Math.sin(this.elapsedClock * 9.5 + puff.phase)) * 0.28;
    }
  }

  private spawnEscapeCheckpoints(): void {
    const target = this.levelConfig.targetDistance;
    const halfW = this.levelConfig.slopeHalfWidth;
    const postGeo = new THREE.CylinderGeometry(0.24, 0.28, 5.4, 8);
    const barGeo = new THREE.BoxGeometry(halfW * 1.85, 0.55, 0.45);
    const ringGeo = new THREE.TorusGeometry(0.95, 0.14, 8, 20);
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.3,
      metalness: 0.4,
      emissive: 0x0369a1,
      emissiveIntensity: 0.45,
    });
    const barMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      roughness: 0.25,
      metalness: 0.5,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      roughness: 0.2,
      metalness: 0.3,
      emissive: 0x10b981,
      emissiveIntensity: 1.25,
    });

    for (let i = 1; i <= this.avalancheEscapeTotalCheckpoints; i++) {
      const cpDist = Math.round((target * i) / (this.avalancheEscapeTotalCheckpoints + 1));
      const z = -cpDist;
      const group = new THREE.Group();
      group.position.set(0, 0, z);

      const leftPost = new THREE.Mesh(postGeo, postMat);
      leftPost.position.set(-halfW * 0.9, 2.7, 0);
      leftPost.castShadow = true;
      group.add(leftPost);

      const rightPost = new THREE.Mesh(postGeo, postMat);
      rightPost.position.set(halfW * 0.9, 2.7, 0);
      rightPost.castShadow = true;
      group.add(rightPost);

      const topBar = new THREE.Mesh(barGeo, barMat);
      topBar.position.set(0, 5.2, 0);
      group.add(topBar);

      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.set(0, 3.6, 0);
      group.add(ringMesh);

      this.scene.add(group);
      this.escapeCheckpoints.push({
        group,
        z,
        index: i,
        cleared: false,
        ringMesh,
      });
    }
  }

  private updateEscapeCheckpoints(simDt: number): void {
    // Tick Escape Checkpoint Timer while checkpoints remain ahead
    const hasRemainingCheckpoints =
      this.avalancheEscapeCheckpointsCleared < this.avalancheEscapeTotalCheckpoints;
    if (hasRemainingCheckpoints) {
      const prevTimer = this.avalancheEscapeCheckpointTimer;
      this.avalancheEscapeCheckpointTimer = Math.max(0, this.avalancheEscapeCheckpointTimer - simDt);
      if (this.avalancheEscapeCheckpointTimer <= 0 && !this.avalancheEscapeWallSurging) {
        this.avalancheEscapeWallSurging = true;
        this.addCameraShake(0.42);
        this.ui.showCallout('⏱ CHECKPOINT OVERDUE · SNOW WALL SURGING!', 'crimson');
      } else if (prevTimer > 3.5 && this.avalancheEscapeCheckpointTimer <= 3.5) {
        this.audio.playSfx('click', 1.18);
      }
    } else {
      this.avalancheEscapeWallSurging = false;
    }

    for (let i = this.escapeCheckpoints.length - 1; i >= 0; i--) {
      const cp = this.escapeCheckpoints[i];
      cp.ringMesh.rotation.y += simDt * 3.2;
      if (!cp.cleared && this.playerZ <= cp.z) {
        cp.cleared = true;
        this.avalancheEscapeCheckpointsCleared += 1;
        // Clearing an Escape Checkpoint restores timer (+7.5s), calms any surge, grants fair breathing room (+6.5m) & a rewarding speed surge!
        this.avalancheEscapeCheckpointTimer = Math.min(
          this.avalancheEscapeCheckpointMaxTime,
          this.avalancheEscapeCheckpointTimer + 7.5,
        );
        this.avalancheEscapeWallSurging = false;
        this.avalancheWallGap = Math.min(34, this.avalancheWallGap + 6.5);
        this.boostRemaining = Math.max(this.boostRemaining, 1.75);
        this.avalancheSpeedBonus = Math.max(this.avalancheSpeedBonus, 2.2);
        const cpBonus = 650 * this.avalancheEscapeCheckpointsCleared;
        this.score += cpBonus;
        this.camFovKick = Math.max(this.camFovKick, 6.0);
        this.audio.playSfx('boost_start', 1.12);
        this.effects.emitTurboPickupBurst(this.playerX, this.playerY + 0.5, this.playerZ);
        this.ui.showTrickPopup(
          `CHECKPOINT ${cp.index}/${this.avalancheEscapeTotalCheckpoints}!`,
          `SURGE +6.5m · +7.5s · +${ytPlayables.formatNumber(cpBonus)}`,
          'big',
        );
        pulseHaptic([18, 16, 26]);
      }
      if (cp.z > this.playerZ + 28) {
        this.scene.remove(cp.group);
        this.escapeCheckpoints.splice(i, 1);
      }
    }
  }

  private handleAvalancheEscapeStumble(
    kind: 'snowball' | 'tree',
    x: number,
    y: number,
    z: number,
  ): void {
    const progress = Math.min(1, this.distance / Math.max(1, this.levelConfig.targetDistance));
    // Forgiving stumble curve: early bumps don't cause unavoidable wipeouts, and a single hit won't insta-engulf from safe range
    this.wobbleRemaining = Math.max(this.wobbleRemaining, 0.62);
    this.currentSpeed = Math.max(this.levelConfig.baseSpeed * 0.80, this.currentSpeed * 0.88);
    const gapLoss = Math.min(3.6, 2.2 + progress * 1.4);
    const minSafeAfterHit = this.avalancheWallGap > 5.5 ? 3.5 : 0.8;
    this.avalancheWallGap = Math.max(minSafeAfterHit, this.avalancheWallGap - gapLoss);
    this.addCameraShake(0.62);
    this.audio.playSfx('smash', 0.82);
    this.effects.emitSmashShatter(x, y, z, kind);
    this.ui.showCallout('💥 STUMBLE! CARVE CLEAN TO RECOVER!', 'crimson');
    pulseHaptic([28, 18, 36]);
  }

  private updateAvalancheWall(
    dt: number,
    simDt: number,
    boosted: boolean,
    onIce: boolean,
    progress: number,
  ): void {
    if (!this.avalancheEscapeMode) return;

    // Smooth S-curve closing pressure: gentle opening warm-up -> thrilling mid-to-late chase without punishing spikes
    const warmup = THREE.MathUtils.smoothstep(progress, 0, 0.14);
    const basePressure = 0.95 + warmup * 0.45 + Math.pow(progress, 1.15) * 1.05;
    // Soft rubber-banding keeps the snow wall visibly threatening (~10..20m) when far ahead
    const rubberBand =
      this.avalancheWallGap > 18 ? ((this.avalancheWallGap - 18) / 16) * 2.15 : 0;
    const surgePenalty = this.avalancheEscapeWallSurging ? 1.15 : 0;
    let closingRate = basePressure + rubberBand + surgePenalty;

    // Strong close-range grace cushion (<9.5m) when riding cleanly so tight escapes feel heroic & fair
    if (this.avalancheWallGap < 9.5 && !onIce && !this.avalancheEscapeWallSurging) {
      closingRate *= 0.38 + 0.62 * (this.avalancheWallGap / 9.5);
    }

    let gapDelta = -closingRate;
    if (boosted) {
      gapDelta += 6.8;
    } else if (this.isAirborne) {
      gapDelta += this.inStuntZone ? 3.6 : 2.6;
    } else if (onIce) {
      gapDelta -= 2.1;
    }
    gapDelta = Math.max(-3.8, gapDelta);

    this.avalancheWallGap = Math.max(0, Math.min(34, this.avalancheWallGap + gapDelta * simDt));
    this.avalancheWallDanger = THREE.MathUtils.clamp(1 - this.avalancheWallGap / 26, 0, 1);

    this.syncAvalancheWallVisual(simDt, progress);

    // Continuous seismic ground shake as the massive snow wall thunders closer
    const rumbleShake = 0.1 + this.avalancheWallDanger * this.avalancheWallDanger * 0.42;
    this.addCameraShake(rumbleShake);

    // Wide billowing powder plumes across the full slope width
    const frontZ = this.avalancheWallGroup.position.z - 3.1 * this.avalancheWallScale;
    this.effects.emitAvalancheWallPlume(
      this.avalancheWallGroup.position.x,
      frontZ,
      this.levelConfig.slopeHalfWidth + 2.4,
      Math.min(1, this.avalancheWallDanger + progress * 0.2),
      this.currentSpeed,
      dt,
    );

    if (this.avalancheWallGap <= 0) {
      this.avalancheWallGroup.position.set(this.playerX * 0.2, 0, this.playerZ + 1.4);
      this.triggerCrash('avalanche');
    }
  }

  private syncAvalancheWallVisual(simDt: number, progress = 0): void {
    if (!this.avalancheEscapeMode) return;
    const danger = this.avalancheWallDanger;
    const targetScale = THREE.MathUtils.clamp(0.95 + progress * 0.28 + danger * 0.18, 0.95, 1.38);
    this.avalancheWallScale += (targetScale - this.avalancheWallScale) * Math.min(1, simDt * 4.2 + 0.12);

    const visualZOffset =
      this.avalancheWallGap <= 0
        ? 1.4
        : 3.8 + (this.avalancheWallGap / 34) * 4.4 + (this.avalancheWallScale - 0.95) * 1.4;

    this.avalancheWallGroup.position.set(this.playerX * 0.18, 0, this.playerZ + visualZOffset);
    this.avalancheWallGroup.scale.setScalar(this.avalancheWallScale);

    // Animate wide churning rollers, overhanging collapsing crests & boiling front powder skirt
    const rollSpeed = (this.currentSpeed + 16 + progress * 8) * simDt * 0.36;
    const t = this.elapsedClock;
    for (const r of this.avalancheWallRollers) {
      r.mesh.rotation.x -= rollSpeed * r.speed;
      r.mesh.position.y = r.baseY + Math.sin(t * 7.5 + r.phase) * 0.28;
    }
    for (const c of this.avalancheWallCrests) {
      c.mesh.rotation.x -= rollSpeed * 1.15;
      c.mesh.rotation.z = Math.sin(t * 3.4 + c.phase) * 0.24;
      c.mesh.position.y = c.baseY + Math.sin(t * 6.2 + c.phase) * 0.36;
      c.mesh.position.z = c.baseZ - Math.abs(Math.sin(t * 4.5 + c.phase)) * 0.55;
    }
    for (const s of this.avalancheWallSkirt) {
      s.mesh.rotation.x -= rollSpeed * 1.55;
      s.mesh.position.y = s.baseY + Math.abs(Math.sin(t * 10.2 + s.phase)) * 0.34;
    }
  }

  private spinHelicopterRotors(dt: number, throttle = 1.0): void {
    if (this.heliMainRotor) {
      this.heliMainRotor.rotation.y += dt * (26.0 + throttle * 8.0);
    }
    if (this.heliTailRotor) {
      this.heliTailRotor.rotation.x += dt * (40.0 + throttle * 12.0);
    }
    // Pulse alpine rescue strobe beacons
    const pulse = 1.2 + Math.pow(Math.max(0, Math.sin(this.elapsedClock * 14.0)), 3) * 3.6;
    for (const mat of this.heliBeaconMats) {
      mat.emissiveIntensity = pulse;
    }
  }

  private updateHelicopterApproach(dt: number): void {
    if (!this.rescueHeliActive || !this.helicopterGroup.visible) return;
    const distToFinish = Math.max(0, this.playerZ - this.rescueArchZ);
    // Helicopter swoops in from ahead-right and descends to hover directly over the finish arch
    const approachT = THREE.MathUtils.clamp(1 - (distToFinish - 16) / 145, 0, 1);
    const eased = approachT * approachT * (3 - 2 * approachT);

    const hoverBob = Math.sin(this.elapsedClock * 3.4) * 0.32;
    const hx = THREE.MathUtils.lerp(15.0, this.playerX * 0.22, eased);
    const hy = THREE.MathUtils.lerp(24.0, 8.8, eased) + hoverBob;
    const hz = THREE.MathUtils.lerp(this.rescueArchZ - 26.0, this.rescueArchZ - 2.0, eased);

    this.helicopterGroup.position.set(hx, hy, hz);
    // Heroic 3/4 profile facing slightly across the finish line so rotors & searchlight read cleanly
    this.helicopterBody.rotation.y = THREE.MathUtils.lerp(0.95, 0.42, eased);
    this.helicopterBody.rotation.z = THREE.MathUtils.lerp(0.22, 0.04, eased) + Math.sin(this.elapsedClock * 2.1) * 0.03;
    this.helicopterBody.rotation.x = THREE.MathUtils.lerp(0.14, 0.06, eased);

    // Gentle dangling sway on the rescue harness & rope
    const ropeLen = 7.0;
    this.heliRopeCable?.scale.set(1, ropeLen, 1);
    this.heliRopeHarness?.position.set(0, -ropeLen, 0);
    this.heliRopeGroup.rotation.z = Math.sin(this.elapsedClock * 2.9) * 0.12;
    this.heliRopeGroup.rotation.x = Math.cos(this.elapsedClock * 2.3) * 0.08;

    this.spinHelicopterRotors(dt, 0.75 + eased * 0.25);

    // Swirling snow rotor wash beneath the hovering chopper as it gets low over the finish arch
    if (distToFinish < 88) {
      const washIntensity = THREE.MathUtils.clamp(1 - distToFinish / 88, 0.15, 1.0);
      this.effects.emitRotorWash(hx, 0.05, hz, washIntensity, dt);
    }

    // Fade in synthesized helicopter rotor chop audio as player nears the finish arch
    const heliAudio = THREE.MathUtils.clamp(1 - distToFinish / 120, 0, 0.85);
    this.audio.updateHelicopterAudio(heliAudio, 0.15);

    if (!this.rescueCalloutShown && distToFinish < 96) {
      this.rescueCalloutShown = true;
      this.ui.showCallout('🚁 RESCUE CHOPPER AHEAD!', 'gold');
    }
  }

  private startRescueExtraction(): void {
    if (this.rescueActive) return;
    this.rescueActive = true;
    this.rescueHeliActive = true;
    this.rescueTimer = 0;
    this.rescueArchHit = false;
    this.rescueArchZ = -this.levelConfig.targetDistance;
    this.rescueStartX = this.playerX;
    this.timeScale = 1.0;
    this.slowMoRemaining = 0;
    this.boostRemaining = 0;
    this.iceSlipRemaining = 0;
    this.isAirborne = true;
    this.turboAuraMesh.visible = false;

    this.helicopterGroup.visible = true;
    // Position the giant avalanche right on the player's heels so it slams the finish arch ~0.55s after hook-on!
    const currentAvZ = this.avalancheGroup.visible ? this.avalancheGroup.position.z : this.rescueArchZ + 14;
    this.rescueAvalancheZ = THREE.MathUtils.clamp(
      currentAvZ,
      this.rescueArchZ + 10.5,
      this.rescueArchZ + 17.5,
    );
    this.avalancheGroup.visible = true;

    this.audio.updateSledAudio(false, 0, 1, false, true, this.blizzardIntensity, false, 38);
    this.audio.playRescueHook();
    this.audio.updateHelicopterAudio(1.0, 0.85);
    this.addCameraShake(0.48);
    this.ui.showTrickPopup('CHOPPER EXTRACTION!', 'HOOKED ONTO RESCUE LINE!', 'mega');
    pulseHaptic([24, 22, 36]);
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  private updateRescueExtraction(dt: number): void {
    this.rescueTimer += dt;
    const p = Math.min(1, this.rescueTimer / this.rescueDuration);
    const smooth = (a: number, b: number, x: number): number => {
      const t = THREE.MathUtils.clamp((x - a) / Math.max(0.0001, b - a), 0, 1);
      return t * t * (3 - 2 * t);
    };

    const liftT = smooth(0.04, 1.0, p);
    const climbFwdT = smooth(0.22, 1.0, p);
    const attachT = smooth(0.0, 0.16, p);

    // 1. Rescue Helicopter climbs smoothly up & away while banking heroically
    const hx = THREE.MathUtils.lerp(this.rescueStartX * 0.28, 2.4, smooth(0.0, 0.85, p));
    const hy = 8.8 + liftT * 14.2 + Math.sin(this.elapsedClock * 4.5) * 0.18;
    const hz = this.rescueArchZ - 2.0 - climbFwdT * 18.5;

    this.helicopterGroup.position.set(hx, hy, hz);
    this.helicopterBody.rotation.y = THREE.MathUtils.lerp(0.42, 0.16, climbFwdT);
    this.helicopterBody.rotation.z = -0.18 * smooth(0.20, 0.85, p);
    this.helicopterBody.rotation.x = -0.15 * smooth(0.18, 0.80, p);

    this.spinHelicopterRotors(dt, 1.25);

    // 2. Hoist the sled smoothly on the taut rescue cable with gentle pendulum swing
    const ropeLen = THREE.MathUtils.lerp(7.1, 4.6, smooth(0.0, 0.72, p));
    const winchWorldX = hx;
    const winchWorldY = hy + 0.54 * 1.38;
    const winchWorldZ = hz + 0.1 * 1.38;

    const swayX = Math.sin(this.elapsedClock * 4.4) * (1 - p * 0.35) * 0.55;
    const swayZ = Math.cos(this.elapsedClock * 3.6) * (1 - p * 0.35) * 0.32;

    this.playerX = THREE.MathUtils.lerp(this.rescueStartX, winchWorldX + swayX, attachT);
    this.playerY = Math.max(0.25, winchWorldY - ropeLen);
    this.playerZ = THREE.MathUtils.lerp(this.rescueArchZ, winchWorldZ + swayZ, attachT);
    this.playerBank = swayX * 0.28;
    this.playerYaw = Math.sin(this.elapsedClock * 2.6) * 0.18;
    this.playerPitch = 0.22 + Math.cos(this.elapsedClock * 3.6) * 0.06;

    this.playerRoot.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerVisual.rotation.set(this.playerPitch, this.playerYaw, this.playerBank);
    this.animateSledRig(dt, swayX * 0.6);

    // Align dangling rope cable & golden harness ring directly from winch to the lifted sled
    const dx = this.playerX - winchWorldX;
    const dy = this.playerY + 0.85 - winchWorldY;
    const dz = this.playerZ - winchWorldZ;
    const actualLen = Math.max(1.5, Math.hypot(dx, dy, dz));
    this.heliRopeCable?.scale.set(1, actualLen, 1);
    this.heliRopeHarness?.position.set(0, -actualLen, 0);
    this.heliRopeGroup.rotation.z = Math.atan2(dx, -dy);
    this.heliRopeGroup.rotation.x = Math.atan2(-dz, -dy);

    // Rotor wash snow spray on the ground during early lift-off
    if (p < 0.45) {
      this.effects.emitRotorWash(hx, 0.05, hz, 1.0 - p * 2.0, dt);
    }

    // 3. Giant Rolling Avalanche slams straight into & overtakes the finish arch below!
    this.rescueAvalancheZ -= 29.5 * dt;
    this.avalancheScale = Math.min(1.36, this.avalancheScale + dt * 0.14);
    this.avalancheGroup.position.set(0, 0, this.rescueAvalancheZ);
    this.avalancheGroup.scale.setScalar(this.avalancheScale);
    this.animateAvalancheRoll(dt, 48);

    this.effects.emitAvalanchePlume(
      0,
      this.rescueAvalancheZ - 2.8 * this.avalancheScale,
      Math.min(11.0, (this.levelConfig.slopeHalfWidth + 1.5) * this.avalancheScale),
      1.0,
      36,
      dt,
    );

    if (!this.rescueArchHit && this.rescueAvalancheZ <= this.rescueArchZ + 2.4) {
      this.rescueArchHit = true;
      this.effects.emitAvalancheArchImpact(
        0,
        0.5,
        this.rescueArchZ,
        this.levelConfig.slopeHalfWidth + 1.5,
      );
      this.effects.emitBossVictoryCelebration(this.playerX, this.playerY + 0.6, this.playerZ);
      this.addCameraShake(0.96);
      this.audio.playSfx('avalanche_engulf', 0.92);
      this.ui.showCallout('AVALANCHE SMASHED THE FINISH!', 'gold');
      pulseHaptic([50, 25, 70]);
    }

    // Knock & bury the finish arch as the avalanche rolls over it
    if (this.rescueArchHit && this.finishArchObj) {
      this.finishArchObj.rotation.x += (-0.65 - this.finishArchObj.rotation.x) * Math.min(1, dt * 6.5);
      this.finishArchObj.position.y += (-1.2 - this.finishArchObj.position.y) * Math.min(1, dt * 4.0);
    }

    // 4. Synthesized helicopter rotor chop & climb-out audio
    const audioGain = p < 0.85 ? 1.0 : THREE.MathUtils.lerp(1.0, 0.35, (p - 0.85) / 0.15);
    this.audio.updateHelicopterAudio(audioGain, smooth(0.05, 0.65, p));

    // 5. Heroic wide cinematic extraction camera framing chopper, lifted sled, and avalanche impact below
    const camBlend = smooth(0.0, 0.35, p);
    const aspect = this.camera.aspect || 1;
    const portraitBonus = aspect < 0.85 ? 12 : 0;
    const targetFov = 68 + portraitBonus;
    this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 5);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    const desiredCamX = THREE.MathUtils.lerp(this.camBaseX, -9.2, camBlend);
    const desiredCamY = THREE.MathUtils.lerp(this.camBaseY, 6.2 + liftT * 6.8, camBlend);
    const desiredCamZ = this.rescueArchZ + 14.5 - climbFwdT * 7.5;

    this.camBaseX += (desiredCamX - this.camBaseX) * Math.min(1, dt * 5.5);
    this.camBaseY += (desiredCamY - this.camBaseY) * Math.min(1, dt * 5.5);

    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.45);
    this.cameraShakePhase += dt * 46;
    const trauma = this.cameraShake * this.cameraShake;
    const sx = trauma > 0.0005 ? Math.sin(this.cameraShakePhase * 1.13) * trauma * 0.9 : 0;
    const sy = trauma > 0.0005 ? Math.cos(this.cameraShakePhase * 1.41) * trauma * 0.68 : 0;

    this.camera.position.set(this.camBaseX + sx, this.camBaseY + sy, desiredCamZ);
    this.camera.lookAt(
      hx * 0.55 + sx * 0.3,
      3.8 + liftT * 10.2 + sy * 0.25,
      THREE.MathUtils.lerp(this.rescueArchZ, hz, 0.55),
    );

    this.effects.update(dt, this.playerX, this.playerZ, 18);
    this.ui.sync(this.getStateSnapshot(), this.records);

    // 6. Transition cleanly into the Boss Chase Victory / Escape screen once safely lifted clear
    if (this.rescueTimer >= this.rescueDuration) {
      this.rescueActive = false;
      this.audio.updateHelicopterAudio(0, 0);
      this.completeLevel();
    }
  }

  public triggerNearMiss(source: 'snowball' | 'tree' = 'snowball'): void {
    this.slowMoRemaining = 0.58;
    this.timeScale = 0.30;
    this.runCloseCalls += 1;
    if (this.avalancheActive) {
      this.avalancheGap = Math.min(38, this.avalancheGap + 1.8);
    }
    this.effects.emitNearMissBurst(this.playerX, this.playerY, this.playerZ);
    this.audio.playSfx(source === 'tree' ? 'tree_nearmiss' : 'nearmiss');
    pulseHaptic(16);
    this.registerTrick('NEAR MISS!', 150, 'cyan');
  }

  private triggerCrash(cause: CrashCause): void {
    this.screen = 'gameover';
    this.playerAlive = false;
    this.crashCause = cause;
    this.timeScale = 1.0;
    this.slowMoRemaining = 0;
    this.boostRemaining = 0;
    this.magnetRemaining = 0;
    this.ploughRemaining = 0;
    this.wobbleRemaining = 0;
    this.isAirborne = false;
    this.turboAuraMesh.visible = false;
    this.magnetAuraMesh.visible = false;
    this.ploughAuraMesh.visible = false;
    if (this.sledPloughNode) this.sledPloughNode.visible = false;
    this.comboCount = 0;
    this.comboMultiplier = 1;
    this.comboTimer = 0;
    this.cameraShake = cause === 'avalanche' ? 1.0 : 0.85;

    this.audio.playSfx(cause === 'avalanche' ? 'avalanche_engulf' : 'crash');
    this.audio.updateSledAudio(false, 0, 1, false, false, 0, false, 38);
    this.audio.updateDjMusic(false, 1, 1, false);
    if (cause === 'avalanche') {
      this.effects.emitAvalancheEngulfBurst(this.playerX, this.playerY + 0.4, this.playerZ);
    } else {
      this.effects.emitCrashBurst(this.playerX, this.playerY + 0.4, this.playerZ);
    }
    pulseHaptic(cause === 'avalanche' ? [60, 30, 80, 30, 90] : [40, 30, 60]);

    this.completedRuns += 1;
    this.commitRecords(false);
    this.ui.sync(this.getStateSnapshot(), this.records);
    this.syncGameOverRewardButton();
  }

  private completeLevel(): void {
    this.screen = 'levelcomplete';
    this.completedRuns += 1;
    this.timeScale = 1.0;
    this.slowMoRemaining = 0;

    if (this.ghostRaceMode) {
      this.distance = Math.max(this.distance, this.levelConfig.targetDistance);
      this.recordGhostSample(true);

      const finishTime = Math.max(0.6, Math.round(this.ghostRunElapsed * 1000) / 1000);
      this.ghostRunElapsed = finishTime;
      const prevGhost = this.bestGhostRun;
      const isFirstBenchmark = prevGhost === null;
      const beatGhost = prevGhost !== null && finishTime < prevGhost.finishTime;
      const clearBonus = beatGhost ? 2000 : isFirstBenchmark ? 1200 : 800;
      this.score += clearBonus;

      this.ghostIsBenchmarkRun = isFirstBenchmark;
      this.ghostNewPersonalBest = beatGhost;
      this.ghostSplitSeconds = prevGhost ? prevGhost.finishTime - finishTime : 0;

      if (isFirstBenchmark || beatGhost) {
        const newGhost: GhostRunData = {
          version: 1,
          courseId: GHOST_RACE_COURSE_ID,
          finishTime,
          score: this.score,
          recordedAt: Date.now(),
          samples: [...this.recordingGhostSamples],
        };
        this.bestGhostRun = newGhost;
        this.records.bestGhostTime = finishTime;
        void saveGhostRun(newGhost);
      }

      this.audio.playSfx('level_complete');
      this.audio.updateSledAudio(false, 0, 1, false, false, 0, false, 38);
      this.audio.updateDjMusic(false, 1, 1, false);
      if (beatGhost) {
        this.effects.emitBossVictoryCelebration(this.playerX, 0.5, this.playerZ - 3);
        this.ui.showCallout(`★ NEW PERSONAL BEST! ${formatGhostTime(finishTime)}`, 'gold');
        this.audio.playStuntLandingCheer(3, true, true);
      } else if (isFirstBenchmark) {
        this.effects.emitFinishCelebration(this.playerX, 0.5, this.playerZ - 3);
        this.ui.showCallout(`👻 BENCHMARK SAVED! ${formatGhostTime(finishTime)}`, 'cyan');
      } else {
        this.effects.emitFinishCelebration(this.playerX, 0.5, this.playerZ - 3);
      }
      pulseHaptic([20, 40, 20, 40, 40]);

      this.commitRecords(false, false);
      if (beatGhost || isFirstBenchmark) {
        this.isNewBest = true;
      }
      this.ui.sync(this.getStateSnapshot(), this.records);
      return;
    }

    if (this.avalancheEscapeMode) {
      const leadBonus = Math.round(Math.max(0, this.avalancheWallGap) * 50);
      const escapeBonus = 3500 + leadBonus;
      this.score += escapeBonus;
      this.audio.playSfx('level_complete');
      this.audio.updateSledAudio(false, 0, 1, false, false, 0, false, 38);
      this.audio.updateDjMusic(false, 1, 1, false);
      this.effects.emitAvalancheArchImpact(this.playerX, 0.4, this.playerZ + 4, 12);
      this.effects.emitBossVictoryCelebration(this.playerX, 0.5, this.playerZ - 3);
      this.ui.showCallout(
        `🌊 ESCAPE GATE CLEARED! +${ytPlayables.formatNumber(escapeBonus)}`,
        'gold',
      );
      pulseHaptic([24, 32, 24, 32, 50]);
      this.commitRecords(false, false);
      this.ui.sync(this.getStateSnapshot(), this.records);
      return;
    }

    const isBossVictory = this.bossMode || this.avalancheActive;
    const clearBonus = this.bossMode ? 3000 : 400 + this.currentLevel * 50 + (isBossVictory ? 2500 : 0);
    this.score += clearBonus;

    this.audio.playSfx('level_complete');
    this.audio.updateSledAudio(false, 0, 1, false, false, 0, false, 38);
    this.audio.updateDjMusic(false, 1, 1, false);
    if (isBossVictory) {
      this.effects.emitBossVictoryCelebration(this.playerX, 0.5, this.playerZ - 3);
      this.ui.showCallout(
        `AVALANCHE ESCAPE BONUS! +${ytPlayables.formatNumber(this.bossMode ? 3000 : 2500)}`,
        'gold',
      );
    } else {
      this.effects.emitFinishCelebration(this.playerX, 0.5, this.playerZ - 3);
    }
    pulseHaptic([20, 40, 20, 40, 40]);

    this.commitRecords(!this.bossMode, isBossVictory);
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  private completeTrickAttack(): void {
    this.screen = 'levelcomplete';
    this.completedRuns += 1;
    this.timeScale = 1.0;
    this.slowMoRemaining = 0;
    const stuntClearBonus = this.trickAttackStunts * 150;
    this.score += stuntClearBonus;

    this.audio.playSfx('level_complete');
    this.audio.playStuntLandingCheer(Math.max(2, this.trickAttackStunts), true, true);
    this.audio.updateSledAudio(false, 0, 1, false, false, 0, false, 38);
    this.audio.updateDjMusic(false, 1, 1, false);
    this.effects.emitFinishCelebration(this.playerX, 0.5, this.playerZ - 3);
    pulseHaptic([20, 40, 20, 40, 40]);

    this.commitRecords(false, false);
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  private commitRecords(levelCleared: boolean, bossVictory = false): void {
    const roundedDist = Math.round(this.distance);
    const beatScore = this.score > this.records.bestScore;
    const beatDist = this.endlessMode && roundedDist > this.records.bestDistance;
    const beatTrick = this.trickAttackMode && this.score > this.records.bestTrickAttackScore;
    const beatEscape =
      this.avalancheEscapeMode && this.score > this.records.bestAvalancheEscapeScore;
    this.isNewBest = this.trickAttackMode
      ? beatTrick
      : this.avalancheEscapeMode
        ? beatEscape
        : beatScore || beatDist;
    if (beatScore) {
      this.records.bestScore = this.score;
      void ytPlayables.sendScore(this.records.bestScore);
    }
    if (roundedDist > this.records.bestDistance) {
      this.records.bestDistance = roundedDist;
    }
    if (this.endlessMode && this.score > this.records.bestEndlessScore) {
      this.records.bestEndlessScore = this.score;
    }
    if (this.trickAttackMode && this.score > this.records.bestTrickAttackScore) {
      this.records.bestTrickAttackScore = this.score;
    }
    if (this.avalancheEscapeMode) {
      if (this.screen === 'levelcomplete') {
        this.records.avalancheEscapeClears += 1;
      }
      if (this.score > this.records.bestAvalancheEscapeScore) {
        this.records.bestAvalancheEscapeScore = this.score;
      }
    }
    if (this.runGifts > this.records.bestGifts) {
      this.records.bestGifts = this.runGifts;
    }
    this.records.totalCloseCalls += this.runCloseCalls;

    this.newlyUnlockedGear = [];
    if (bossVictory) {
      const prevClears = this.records.bossChaseClears;
      const prevBestBoss = this.records.bestBossScore;
      this.records.bossChaseClears = prevClears + 1;
      this.records.bestBossScore = Math.max(prevBestBoss, this.score);
      this.newlyUnlockedGear = getNewlyUnlockedGear(
        prevClears,
        prevBestBoss,
        this.records.bossChaseClears,
        this.records.bestBossScore,
        this.records.unlockedSponsorGear,
        this.records.adUnlockedGear,
      );
    }

    if (levelCleared) {
      if (!this.records.completedLevels.includes(this.currentLevel)) {
        this.records.completedLevels.push(this.currentLevel);
        this.records.completedLevels.sort((a, b) => a - b);
      }
      if (this.currentLevel < TOTAL_LEVELS) {
        this.records.highestUnlockedLevel = Math.max(
          this.records.highestUnlockedLevel,
          this.currentLevel + 1,
        );
      }
    }
    void saveRecords(this.records);
  }

  private recycleEnvironment(): void {
    // Keep snow slope centered under the player and scroll texture seamlessly
    this.terrainMesh.position.z = this.playerZ - 65;
    const tileLen = SLOPED_GROUND_LENGTH / SNOW_REPEAT_Y;
    const uvOffsetY = (-this.playerZ / tileLen) % 1;
    this.snowTex.offset.y = uvOffsetY;
    this.snowNorm.offset.y = uvOffsetY;
    this.snowRough.offset.y = uvOffsetY;

    // Keep sky dome, volumetric sunbeams & distant mountain horizon anchored relative to player Z
    this.skyDome.position.set(this.playerX, 0, this.playerZ);
    this.mountainGroup.position.set(0, 0, this.playerZ);
    if (this.sunbeamGroup) {
      this.sunbeamGroup.position.set(this.playerX * 0.4, 0, this.playerZ);
    }
    if (this.sunbeamMat) {
      this.sunbeamMat.uniforms.uTime.value = this.elapsedClock;
    }

    // Keep tight directional shadow frustum & crisp opposite-side rim light locked onto the sled
    const sp = this.levelConfig.zone.sunPos;
    this.sunLight.position.set(this.playerX + sp[0], sp[1], this.playerZ + sp[2]);
    this.sunLight.target.position.set(this.playerX, 0, this.playerZ - 10);
    this.sunLight.target.updateMatrixWorld();

    this.rimLight.position.set(this.playerX - sp[0] * 0.65, 20, this.playerZ + 18);
    this.rimLight.target.position.set(this.playerX, 0.8, this.playerZ);
    this.rimLight.target.updateMatrixWorld();

    // Recycle lush border pine trees & boulders infinitely + subtle alpine wind sway on pines
    const swayAmp = 0.022 + this.blizzardIntensity * 0.052;
    const swayFreq = 1.65 + this.blizzardIntensity * 2.1;
    for (const p of this.borderProps) {
      if (p.z > this.playerZ + 22) {
        p.z -= SCENERY_SPAN;
        p.obj.position.z = p.z;
      }
      if (!p.isBoulder) {
        p.obj.rotation.z = Math.sin(this.elapsedClock * swayFreq + p.swayPhase) * swayAmp;
      }
    }
  }

  private syncPlayerAndCamera(dt: number): void {
    // Springy suspension hop & damped pitch oscillation during bouncy stunt recovery
    let bounceY = 0;
    let bouncePitch = 0;
    if (this.bounceRecoveryTimer > 0 && !this.isAirborne) {
      const progress = 1 - this.bounceRecoveryTimer / this.bounceRecoveryDuration;
      const env = Math.exp(-progress * 3.4);
      bounceY = Math.abs(Math.sin(progress * Math.PI * 2.5)) * 0.68 * env;
      bouncePitch = Math.sin(progress * Math.PI * 3.5) * 0.24 * env;
    }

    // Update player transform with vertical jump height, bouncy hop & smooth mid-air flip/spin rotations
    this.playerRoot.position.set(this.playerX, 0.04 + this.playerY + bounceY, this.playerZ);

    // Subtle tactile landing squash-and-stretch suspension rebound on sled visual
    const comp = this.landingCompress;
    this.playerVisual.scale.set(1 + comp * 0.075, 1 - comp * 0.11, 1 + comp * 0.045);

    // Grounded contact shadow follows sled XZ and fades smoothly with jump altitude
    const visualY = this.playerY + bounceY;
    this.contactShadowMesh.position.set(this.playerX, 0.025, this.playerZ);
    this.contactShadowMesh.rotation.y = this.playerYaw;
    const airFade = THREE.MathUtils.clamp(1 - visualY * 0.24, 0, 1);
    const shadowScale = 1.0 + visualY * 0.14;
    this.contactShadowMesh.scale.setScalar(shadowScale);
    this.contactShadowMat.uniforms.uOpacity.value = 0.46 * airFade;

    const rumble =
      this.screen === 'playing' && !this.isAirborne ? Math.sin(this.elapsedClock * 36) * 0.012 : 0;
    let targetPitch = -0.06 + rumble + bouncePitch;
    if (this.onRampSurface) {
      targetPitch = 0.34;
    } else if (this.onHalfpipe) {
      targetPitch = 0.14;
    } else if (this.isAirborne) {
      targetPitch = THREE.MathUtils.clamp(this.playerVy * 0.036, -0.32, 0.42);
    }
    this.playerPitch += (targetPitch - this.playerPitch) * Math.min(1, dt * 13);

    if (this.isAirborne) {
      this.playerVisual.rotation.order = 'YXZ';
      this.playerVisual.rotation.x = this.playerPitch + this.airFlipAngle;
      this.playerVisual.rotation.y = this.playerYaw + this.airSpinAngle;
      this.playerVisual.rotation.z = this.playerBank + this.airRollAngle;
    } else {
      this.playerVisual.rotation.order = 'XYZ';
      this.playerVisual.rotation.x = this.playerPitch;
      this.playerVisual.rotation.y = this.playerYaw;
      this.playerVisual.rotation.z = this.playerBank;
    }

    // Smoothly blend higher/wider camera framing during Boss Chase or Avalanche Escape
    const targetBossBlend = this.avalancheActive || this.avalancheEscapeMode ? 1.0 : 0.0;
    this.bossCamBlend += (targetBossBlend - this.bossCamBlend) * Math.min(1, dt * 3.5);

    // Smoothly blend dramatic cinematic pan & pull-back while soaring through a Wooden Ski Jump Stunt Zone
    // Ease back toward center during final descent (< 3.8m) so landing alignment stays crystal clear!
    const inHeroicFlight =
      this.isAirborne &&
      this.inStuntZone &&
      !(this.playerVy < 0 && this.playerY < 3.8);
    const targetStuntBlend = inHeroicFlight ? 1.0 : 0.0;
    this.stuntZoneCamBlend +=
      (targetStuntBlend - this.stuntZoneCamBlend) *
      Math.min(1, dt * (inHeroicFlight ? 3.8 : 6.2));

    // Smoothly blend close-up 3D showcase camera when Garage is open
    const targetGarageBlend = this.garageOpen ? 1.0 : 0.0;
    this.garageCamBlend += (targetGarageBlend - this.garageCamBlend) * Math.min(1, dt * 6.5);

    // Live 3D Ghost Sled preview in Sled Garage when the Ghost Glow tab is active
    if (this.garageOpen && this.garageGhostPreview) {
      this.ghostRoot.visible = true;
      this.ghostRoot.position.set(this.playerX, 0.08 + Math.sin(this.elapsedClock * 2.6) * 0.06, this.playerZ);
      this.ghostVisual.rotation.set(-0.04, Math.sin(this.elapsedClock * 0.7) * 0.18, 0);
      if (this.ghostAuraRing) {
        this.ghostAuraRing.rotation.z += dt * 2.4;
      }
      if (this.ghostBeaconMesh) {
        this.ghostBeaconMesh.position.y = 2.68 + Math.sin(this.elapsedClock * 5.2) * 0.14;
        this.ghostBeaconMesh.rotation.y += dt * 2.6;
      }
      const glowCfg = getGhostGlowConfig(this.activeGhostGlow);
      this.effects.emitGhostTrail(
        this.playerX,
        0.1,
        this.playerZ,
        glowCfg.trailPrimaryHex,
        glowCfg.trailSecondaryHex,
        false,
        false,
        dt,
      );
      this.playerRoot.visible = false;
    } else {
      this.playerRoot.visible = true;
    }

    // Damped impulse punch decay for ramp launches, stunt landings & high combos
    const punchDecay = Math.exp(-dt * 8.5);
    this.camPunchY *= punchDecay;
    this.camPunchZ *= punchDecay;
    this.camFovKick *= Math.exp(-dt * 7.0);
    if (Math.abs(this.camPunchY) < 0.002) this.camPunchY = 0;
    if (Math.abs(this.camPunchZ) < 0.002) this.camPunchZ = 0;
    if (Math.abs(this.camFovKick) < 0.02) this.camFovKick = 0;

    // Dynamic FOV (widens on Turbo Boost, Big Air, Wooden Ski Jump Stunt Zone, High Combos & Boss Chase)
    const aspect = this.camera.aspect || 1;
    const portraitBonus = aspect < 0.85 ? 12 : 0;
    let targetFov =
      60 +
      portraitBonus +
      this.bossCamBlend * 6 +
      this.stuntZoneCamBlend * 9.5 +
      this.camFovKick;
    if (this.boostRemaining > 0) targetFov += 13;
    else if (this.slowMoRemaining > 0) targetFov -= 8;
    if (this.isAirborne) targetFov += 5;
    if (this.garageCamBlend > 0.01) {
      targetFov = THREE.MathUtils.lerp(targetFov, aspect < 0.85 ? 54 : 46, this.garageCamBlend);
    }
    this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 9);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Smooth chase camera with subtle lateral & vertical jump follow + dramatic Stunt Zone pan/pull-back + damped trauma shake
    const szb = this.stuntZoneCamBlend;
    const stuntPanX = this.stuntZoneCamSide * (aspect < 0.85 ? 3.2 : 4.8) * szb;
    const camTargetX = this.playerX * 0.62 + stuntPanX;
    const camHeight =
      (aspect < 0.85 ? 6.2 : 5.1) +
      this.playerY * (0.48 + szb * 0.24) +
      this.bossCamBlend * 2.65 +
      szb * 1.9;
    const camDist =
      (aspect < 0.85 ? 10.6 : 8.8) +
      this.bossCamBlend * 4.6 +
      szb * 5.8;

    this.camBaseX += (camTargetX - this.camBaseX) * Math.min(1, dt * 8);
    this.camBaseY += (camHeight - this.camBaseY) * Math.min(1, dt * 10);

    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.65);
    this.cameraShakePhase += dt * 52;
    const trauma = this.cameraShake * this.cameraShake;
    const sx =
      trauma > 0.0005
        ? (Math.sin(this.cameraShakePhase * 1.13) * 0.65 +
            Math.cos(this.cameraShakePhase * 2.37) * 0.35) *
          trauma *
          0.94
        : 0;
    const sy =
      trauma > 0.0005
        ? (Math.cos(this.cameraShakePhase * 1.41) * 0.65 +
            Math.sin(this.cameraShakePhase * 2.83) * 0.35) *
          trauma *
          0.7
        : 0;
    const sRoll =
      trauma > 0.0005
        ? Math.sin(this.cameraShakePhase * 1.79) * trauma * 0.036
        : 0;

    let finalCamX = this.camBaseX + sx;
    let finalCamY = this.camBaseY + this.camPunchY + sy;
    let finalCamZ = this.playerZ + camDist + this.camPunchZ;
    let lookX = THREE.MathUtils.lerp(this.playerX * 0.45, this.playerX * 0.85, szb) + sx * 0.22;
    let lookY =
      1.35 +
      this.playerY * (0.35 + szb * 0.42) +
      sy * 0.18 -
      this.bossCamBlend * 0.2;
    let lookZ = this.playerZ - (16 - this.bossCamBlend * 2.5 - szb * 9.5);

    // Blend into live 3D close-up Garage showcase framing (left-framed on desktop, upper-framed on portrait phone)
    if (this.garageCamBlend > 0.005) {
      const orbitAng = Math.sin(this.elapsedClock * 0.55) * 0.42;
      const gDist = aspect < 0.85 ? 4.35 : 4.25;
      const gCamX = this.playerX + Math.sin(orbitAng - 0.52) * gDist;
      const gCamY = this.playerY + (aspect < 0.85 ? 2.15 : 2.05);
      const gCamZ = this.playerZ - Math.cos(orbitAng - 0.52) * gDist;
      const gLookX = this.playerX + (aspect >= 0.85 ? -1.15 : 0);
      const gLookY = this.playerY + (aspect < 0.85 ? 0.32 : 0.92);
      const gLookZ = this.playerZ;

      const gb = this.garageCamBlend;
      finalCamX = THREE.MathUtils.lerp(finalCamX, gCamX, gb);
      finalCamY = THREE.MathUtils.lerp(finalCamY, gCamY, gb);
      finalCamZ = THREE.MathUtils.lerp(finalCamZ, gCamZ, gb);
      lookX = THREE.MathUtils.lerp(lookX, gLookX, gb);
      lookY = THREE.MathUtils.lerp(lookY, gLookY, gb);
      lookZ = THREE.MathUtils.lerp(lookZ, gLookZ, gb);
    }

    this.camera.position.set(finalCamX, finalCamY, finalCamZ);
    this.camera.lookAt(lookX, lookY, lookZ);
    if (sRoll !== 0 && this.garageCamBlend < 0.2) {
      this.camera.rotation.z += sRoll;
    }
  }

  private loop = (now: number): void => {
    if (this.destroyed) return;
    this.rafId = requestAnimationFrame(this.loop);
    this.timer.update(now);
    const dt = this.timer.getDelta();
    if (this.ready && !this.systemPaused && !this.adInProgress) {
      this.stepSimulation(dt);
    }
    this.composer.render();
    if (!this.firstFrameSignaled) {
      this.firstFrameSignaled = true;
      ytPlayables.notifyFirstFrameReady();
    }
    if (!this.gameReadySignaled && this.ready) {
      this.gameReadySignaled = true;
      ytPlayables.notifyGameReady();
    }
  };

  // --- Test & Deterministic Playtest Helpers ---
  public spawnGoldenGiftAhead(): void {
    this.spawnGift(this.playerX, this.playerZ - 14, 'gold');
  }

  public spawnSlopeTreeAhead(): void {
    this.spawnSlopeTree(this.playerX, this.playerZ - 18);
  }

  public spawnBoostPickupAhead(): void {
    this.spawnTurboPickup(this.playerX, this.playerZ - 14);
  }

  public spawnIcePatchAhead(): void {
    this.spawnIcePatch(this.playerX, this.playerZ - 12, 3.0, 5.0, false);
  }

  public spawnShiftingIceAhead(): void {
    this.spawnIcePatch(this.playerX, this.playerZ - 16, 2.8, 4.6, true);
  }

  public spawnTreeNearMissAhead(): void {
    this.spawnSlopeTree(this.playerX + 1.65, this.playerZ - 14);
  }

  public spawnRampAhead(): void {
    const rz = this.playerZ - 12;
    this.spawnSnowRamp(this.playerX, rz, false);
    this.spawnGift(this.playerX, rz - 8.5, 'gold', 2.8);
    this.spawnSnowball(this.playerX, rz - 7.0, 0, 1.0);
  }

  public spawnMegaRampAhead(): void {
    const rz = this.playerZ - 13;
    this.spawnSnowRamp(this.playerX, rz, true);
    this.spawnGift(this.playerX, rz - 10.0, 'gold', 4.0);
    this.spawnGift(this.playerX, rz - 16.0, 'gold', 4.4);
  }

  public spawnWoodenSkiJumpAhead(): void {
    const rz = this.playerZ - 16;
    this.spawnWoodenSkiJump(this.playerX, rz);
    this.spawnGift(this.playerX, rz - 12.0, 'gold', 5.8);
    this.spawnGift(this.playerX, rz - 19.5, 'gold', 7.2);
    this.spawnGift(this.playerX, rz - 27.0, 'gold', 6.1);
  }

  public spawnHalfpipeAhead(): void {
    const hpZ = this.playerZ - 24;
    this.spawnHalfpipe(0, hpZ);
    this.spawnGift(-5.4, hpZ + 2.0, 'gold', 5.4);
    this.spawnGift(5.4, hpZ - 2.0, 'gold', 5.4);
    this.spawnGift(0, hpZ - 6.0, 'gold', 5.8);
  }

  public spawnIceBridgeAhead(): void {
    const bz = this.playerZ - 16;
    this.spawnIceBridge(this.playerX, bz);
    this.spawnGift(this.playerX, bz, 'teal', 0.42);
  }

  public spawnFallenPineAhead(): void {
    const lz = this.playerZ - 18;
    this.spawnSnowRamp(this.playerX, lz + 8.4);
    this.spawnFallenPine(this.playerX, lz, 2.9, 0.05);
    this.spawnGift(this.playerX, lz, 'gold', 2.85);
  }

  public spawnAnimalAhead(kind: 'deer' | 'fox' = 'deer'): void {
    const az = this.playerZ - 26;
    this.spawnForestAnimal(kind, az, true);
  }

  public spawnMagnetPickupAhead(): void {
    this.spawnPowerupPickup('magnet', this.playerX, this.playerZ - 12);
    this.spawnGift(this.playerX - 5.2, this.playerZ - 24, 'gold');
    this.spawnGift(this.playerX + 5.2, this.playerZ - 28, 'teal');
  }

  public spawnPloughPickupAhead(): void {
    this.spawnPowerupPickup('plough', this.playerX, this.playerZ - 12);
    this.spawnSnowball(this.playerX, this.playerZ - 24, 0, 1.05);
    this.spawnFallenPine(this.playerX, this.playerZ - 32, 2.8, 0.04);
  }

  public triggerAirFlipTest(kind: 'backflip' | 'frontflip' | 'spin' | 'grab' = 'backflip'): void {
    if (this.screen !== 'playing') this.startEndlessRun();
    if (!this.isAirborne) {
      this.isAirborne = true;
      this.playerY = 1.6;
      this.playerVy = 14.8;
      this.resetPerJumpTrackers();
    }
    if (kind === 'backflip') {
      this.keys.add('KeyW');
      this.keys.delete('KeyS');
    } else if (kind === 'frontflip') {
      this.keys.add('KeyS');
      this.keys.delete('KeyW');
    } else if (kind === 'spin') {
      this.keys.add('KeyD');
    } else if (kind === 'grab') {
      this.keys.add('Space');
    }
  }

  public triggerComboMilestoneTest(targetMultiplier = 10): void {
    if (this.screen !== 'playing' || !this.trickAttackMode) {
      this.startTrickAttack();
    }
    const targetCount = Math.max(1, Math.floor(targetMultiplier) - 1);
    const needed = Math.max(1, targetCount - this.comboCount);
    this.registerTrick('MEGA BACKFLIP!', 320, 'gold', needed, false);
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  public triggerSketchyLandingTest(flipDegrees = 110): void {
    if (this.screen !== 'playing') {
      this.startTrickAttack();
    }
    this.isAirborne = true;
    this.playerY = 0.05;
    this.playerVy = -6.0;
    this.resetPerJumpTrackers();
    this.airBackflips = 1;
    this.airFlipAngle = THREE.MathUtils.degToRad(flipDegrees);
    this.playerY = 0;
    this.playerVy = 0;
    this.isAirborne = false;
    this.completeAirborneStunt(false);
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  public triggerBlizzardNow(): void {
    this.weatherState = 'blizzard';
    this.weatherPhaseTimer = 12.0;
    this.blizzardIntensity = 0.92;
    this.updateWeather(0.016);
    this.ui.showCallout('🌨 BLIZZARD ROLLING IN!', 'ice');
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  public clearBlizzardNow(): void {
    this.weatherState = 'clear';
    this.weatherPhaseTimer = 14.0;
    this.blizzardIntensity = 0;
    this.flurryActive = false;
    this.flurryIntensity = 0;
    this.fogPatchActive = false;
    this.fogPatchIntensity = 0;
    this.updateWeather(0.016);
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  public triggerFlurryNow(): void {
    this.flurryActive = true;
    this.flurryTimer = 8.0;
    this.flurryIntensity = 0.85;
    this.updateWeather(0.016);
    this.ui.showCallout('❄️ SUDDEN SNOW FLURRY!', 'ice');
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  public triggerFogPatchNow(): void {
    this.fogPatchActive = true;
    this.fogPatchTimer = 9.0;
    this.fogPatchIntensity = 0.88;
    this.updateWeather(0.016);
    this.ui.showCallout('🌫 ROLLING FOG PATCH!', 'ice');
    this.ui.sync(this.getStateSnapshot(), this.records);
  }

  public reachFinishTest(): void {
    if (this.screen !== 'playing') this.startRun(this.currentLevel);
    const target = this.levelConfig.targetDistance;
    if (this.ghostRaceMode) {
      // Preserve natural elapsed time if already advanced, or simulate realistic mid-run telemetry
      const startDist = this.distance;
      const destDist = target - 14;
      if (destDist > startDist + 10) {
        const avgSpeed = 34;
        const deltaT = (destDist - startDist) / avgSpeed;
        const steps = 16;
        const startT = this.ghostRunElapsed;
        for (let i = 1; i <= steps; i++) {
          const f = i / steps;
          this.recordingGhostSamples.push({
            t: Math.round((startT + deltaT * f) * 1000) / 1000,
            d: Math.round((startDist + (destDist - startDist) * f) * 100) / 100,
            x: Math.round(Math.sin(f * Math.PI * 3) * 2.4 * 100) / 100,
            y: 0,
            rx: -0.06,
            ry: 0,
            rz: 0,
            tr: 0,
          });
        }
        this.ghostRunElapsed = startT + deltaT;
      }
    }
    this.distance = target - 14;
    this.playerZ = -(target - 14);
    this.clearEntities();
    this.spawnFinishArch(-target);
    if (this.bossMode || this.avalancheActive) {
      this.avalancheGap = 11;
      this.avalancheDanger = THREE.MathUtils.clamp(1 - this.avalancheGap / 28, 0, 1);
      this.avalancheScale = 1.18;
      this.syncAvalancheVisual(0.016, 0.96);
      this.updateHelicopterApproach(0.016);
    }
    if (this.avalancheEscapeMode) {
      this.avalancheWallGap = 14;
      this.avalancheWallDanger = THREE.MathUtils.clamp(1 - this.avalancheWallGap / 26, 0, 1);
      this.syncAvalancheWallVisual(0.016, 0.96);
    }
    this.recycleEnvironment();
    this.syncPlayerAndCamera(0.016);
  }

  public setAvalancheGapTest(gap: number): void {
    if (this.avalancheEscapeMode) {
      this.avalancheWallGap = Math.max(0, Math.min(34, gap));
      this.avalancheWallDanger = THREE.MathUtils.clamp(1 - this.avalancheWallGap / 26, 0, 1);
      const progress = Math.max(0, Math.min(1, this.distance / this.levelConfig.targetDistance));
      this.syncAvalancheWallVisual(0.016, progress);
      this.bossCamBlend = 1.0;
      this.syncPlayerAndCamera(0.016);
      if (this.avalancheWallGap <= 0) {
        this.triggerCrash('avalanche');
      } else {
        this.ui.sync(this.getStateSnapshot(), this.records);
      }
      return;
    }
    if (this.screen !== 'playing') {
      this.startBossChase();
    } else if (!this.avalancheActive) {
      this.triggerAvalancheStart();
    }
    this.avalancheGap = Math.max(0, Math.min(36, gap));
    this.avalancheDanger = THREE.MathUtils.clamp(1 - this.avalancheGap / 28, 0, 1);
    const progress = Math.max(0, Math.min(1, this.distance / this.levelConfig.targetDistance));
    this.syncAvalancheVisual(0.016, progress);
    this.bossCamBlend = 1.0;
    const speedRatio = Math.min(1, (this.currentSpeed - 20) / 36);
    this.audio.updateSledAudio(
      true,
      speedRatio,
      this.timeScale,
      this.boostRemaining > 0,
      this.isAirborne,
      this.blizzardIntensity,
      this.avalancheActive,
      this.avalancheGap,
    );
    this.syncPlayerAndCamera(0.016);
    if (this.avalancheGap <= 0) {
      this.triggerCrash('avalanche');
    } else {
      this.ui.sync(this.getStateSnapshot(), this.records);
    }
  }

  public getStateSnapshot(): GameStateSnapshot {
    const cfg = this.levelConfig;
    const roundedDist = Math.round(this.distance);
    return {
      screen: this.screen,
      level: this.currentLevel,
      totalLevels: TOTAL_LEVELS,
      levelName: cfg.name,
      zoneName: cfg.zone.name,
      levelTargetDistance: cfg.targetDistance,
      levelProgress: this.trickAttackMode
        ? Math.max(0, Math.min(1, this.trickAttackTimeRemaining / TRICK_ATTACK_DURATION))
        : this.endlessMode
          ? (this.distance % 250) / 250
          : Math.max(0, Math.min(1, this.distance / cfg.targetDistance)),
      highestUnlockedLevel: this.records.highestUnlockedLevel,
      endlessMode: this.endlessMode,
      bossMode: this.bossMode,
      avalancheEscapeMode: this.avalancheEscapeMode,
      avalancheEscapeCheckpointsCleared: this.avalancheEscapeCheckpointsCleared,
      avalancheEscapeTotalCheckpoints: this.avalancheEscapeTotalCheckpoints,
      avalancheEscapeCheckpointTimer: Math.round(this.avalancheEscapeCheckpointTimer * 10) / 10,
      avalancheEscapeCheckpointMaxTime: this.avalancheEscapeCheckpointMaxTime,
      avalancheEscapeWallSurging: this.avalancheEscapeWallSurging,
      avalancheWallGap: Math.round(this.avalancheWallGap * 10) / 10,
      avalancheWallDanger: Math.round(this.avalancheWallDanger * 100) / 100,
      bestAvalancheEscapeScore: this.avalancheEscapeMode
        ? Math.max(this.records.bestAvalancheEscapeScore, this.score)
        : this.records.bestAvalancheEscapeScore,
      avalancheEscapeClears: this.records.avalancheEscapeClears,
      isMajorCheckpointLevel: isMajorCheckpointLevel(this.currentLevel),
      trickAttackMode: this.trickAttackMode,
      ghostRaceMode: this.ghostRaceMode,
      ghostActive: this.ghostRaceMode && this.bestGhostRun !== null && this.ghostRoot.visible,
      ghostElapsed: Math.round(this.ghostRunElapsed * 100) / 100,
      ghostBestTime: this.bestGhostRun ? this.bestGhostRun.finishTime : this.records.bestGhostTime,
      ghostSplitSeconds:
        this.ghostSplitSeconds !== null ? Math.round(this.ghostSplitSeconds * 100) / 100 : null,
      ghostDistance: Math.round(this.ghostCurDist * 10) / 10,
      ghostX: Math.round(this.ghostCurX * 100) / 100,
      ghostY: Math.round(this.ghostCurY * 100) / 100,
      ghostNewPersonalBest: this.ghostNewPersonalBest,
      ghostIsBenchmarkRun: this.ghostIsBenchmarkRun,
      ghostRecordedSamples: this.recordingGhostSamples.length,
      equippedGhostGlow: this.records.equippedGhostGlow,
      trickAttackTimeRemaining: Math.round(this.trickAttackTimeRemaining * 10) / 10,
      trickAttackDuration: TRICK_ATTACK_DURATION,
      trickAttackStunts: this.trickAttackStunts,
      trickAttackBestChain: this.trickAttackBestChain,
      avalancheActive: this.avalancheActive,
      avalancheGap: Math.round(this.avalancheGap * 10) / 10,
      avalancheDanger: Math.round(this.avalancheDanger * 100) / 100,
      avalancheScale: Math.round(this.avalancheScale * 100) / 100,
      avalancheAudioIntensity: this.audio.getAvalancheAudioIntensity(),
      rescueActive: this.rescueActive,
      rescueProgress: this.rescueActive
        ? Math.round(Math.min(1, this.rescueTimer / this.rescueDuration) * 100) / 100
        : 0,
      helicopterAudioIntensity: this.audio.getHelicopterAudioIntensity(),
      score: this.score,
      bestScore: Math.max(this.records.bestScore, this.score),
      bestDistance: Math.max(this.records.bestDistance, roundedDist),
      bestEndlessScore: this.endlessMode
        ? Math.max(this.records.bestEndlessScore, this.score)
        : this.records.bestEndlessScore,
      bestTrickAttackScore: this.trickAttackMode
        ? Math.max(this.records.bestTrickAttackScore, this.score)
        : this.records.bestTrickAttackScore,
      bossChaseClears: this.records.bossChaseClears,
      bestBossScore: this.records.bestBossScore,
      equippedHelmet: this.records.equippedHelmet,
      equippedApparel: this.records.equippedApparel,
      equippedSledPaint: this.records.equippedSledPaint,
      newlyUnlockedGear: this.newlyUnlockedGear,
      garageOpen: this.garageOpen,
      sponsorsOpen: this.sponsorsOpen,
      dailyChallengesCompletedCount: this.records.dailyChallengesCompleted.length,
      dailyChallengesTotal: 3,
      gifts: this.runGifts,
      goldenGifts: this.runGoldenGifts,
      closeCalls: this.runCloseCalls,
      jumps: this.runJumps,
      lives: this.playerAlive ? 1 : 0,
      distance: roundedDist,
      speed: Math.round(this.currentSpeed * 10) / 10,
      timeScale: Math.round(this.timeScale * 100) / 100,
      slowMoRemaining: Math.round(this.slowMoRemaining * 100) / 100,
      boostRemaining: Math.round(this.boostRemaining * 100) / 100,
      isBoosted: this.boostRemaining > 0,
      magnetRemaining: Math.round(this.magnetRemaining * 100) / 100,
      isMagnetActive: this.magnetRemaining > 0,
      ploughRemaining: Math.round(this.ploughRemaining * 100) / 100,
      isPloughActive: this.ploughRemaining > 0,
      smashedCount: this.smashedCount,
      iceSlipRemaining: Math.round(this.iceSlipRemaining * 100) / 100,
      onIce: this.iceSlipRemaining > 0,
      isAirborne: this.isAirborne,
      inStuntZone: this.inStuntZone,
      stuntZoneMultiplier: this.inStuntZone ? this.stuntZoneMultiplier : 1,
      airFlipDegrees: Math.round(THREE.MathUtils.radToDeg(this.airFlipAngle)),
      airSpinDegrees: Math.round(THREE.MathUtils.radToDeg(this.airSpinAngle)),
      airCompletedTricks:
        this.airBackflips +
        this.airFrontflips +
        this.airSpins +
        (this.airGrabAwarded ? 1 : 0) +
        (this.airSuperGrabAwarded ? 1 : 0),
      airChainMultiplier: this.airChainMultiplier,
      airPendingPoints: this.airPendingPoints,
      airTrickSummary: this.airTrickSummary,
      totalFlipsLanded: this.totalFlipsLanded,
      wobbleRemaining: Math.round(this.wobbleRemaining * 100) / 100,
      comboCount: this.comboCount,
      comboMultiplier: this.comboMultiplier,
      comboTimer: Math.round(this.comboTimer * 100) / 100,
      comboMaxTime: COMBO_WINDOW,
      maxCombo: this.maxCombo,
      lastTrickLabel: this.lastTrickLabel,
      stuntCount: this.stuntCount,
      lastStuntBonus: this.lastStuntBonus,
      weatherState: this.weatherState,
      blizzardIntensity: Math.round(this.blizzardIntensity * 100) / 100,
      flurryIntensity: Math.round(this.flurryIntensity * 100) / 100,
      fogPatchIntensity: Math.round(this.fogPatchIntensity * 100) / 100,
      dynamicWeatherLabel: this.dynamicWeatherLabel,
      windIntensity: this.audio.getWindIntensity(),
      snowCrunchIntensity: this.audio.getSnowCrunchIntensity(),
      djMusicTier: this.audio.getDjMusicTier(),
      djBassDropCount: this.audio.getDjBassDropCount(),
      djBpm: this.audio.getDjBpm(),
      musicEnabled: this.records.musicEnabled,
      cameraShake: Math.round(this.cameraShake * 100) / 100,
      icePatchCount: this.icePatches.length,
      shiftingIceCount: this.icePatches.filter((p) => p.shifting).length,
      boostPickupCount: this.turboPickups.length,
      magnetPickupCount: this.powerupPickups.filter((p) => p.kind === 'magnet').length,
      ploughPickupCount: this.powerupPickups.filter((p) => p.kind === 'plough').length,
      slopeTreeCount: this.slopeTrees.length,
      snowballCount: this.snowballs.length,
      rampCount: this.ramps.length,
      woodenSkiJumpCount: this.ramps.filter((r) => r.isWoodenSkiJump).length,
      halfpipeCount: this.halfpipes.length,
      activeBannerCount: this.aerialBanners.length,
      celebrationCount: this.celebrationCount,
      bouncyRecoveries: this.bouncyRecoveries,
      onHalfpipe: this.onHalfpipe,
      iceBridgeCount: this.iceBridges.length,
      fallenPineCount: this.fallenPines.length,
      animalCount: this.forestAnimals.length,
      crashCause: this.crashCause,
      lastSfx: this.audio.getLastPlayedSfx(),
      isNewBest: this.isNewBest,
      muted: this.audio.isMuted(),
      effectiveMuted: this.audio.isEffectivelyMuted(),
      systemAudioEnabled: this.audio.isSystemAudioEnabled(),
      paused: this.paused,
      graphicsQuality: this.graphicsQuality,
      player: {
        x: Math.round(this.playerX * 100) / 100,
        y: Math.round(this.playerY * 100) / 100,
        z: Math.round(this.playerZ * 100) / 100,
        vx: Math.round(this.playerVx * 100) / 100,
        vy: Math.round(this.playerVy * 100) / 100,
        rotation: Math.round(this.playerBank * 100) / 100,
        alive: this.playerAlive,
        isAirborne: this.isAirborne,
      },
    };
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.keys.add(e.code);
    this.audio.unlock();
    if (this.systemPaused || this.adInProgress) return;

    if (e.code === 'KeyM') {
      this.toggleMute();
      return;
    }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (this.garageOpen) {
        this.closeGarage();
      } else if (this.sponsorsOpen) {
        this.closeSponsors();
      } else if (this.ui.isLevelModalOpen()) {
        this.ui.closeLevelModal();
      } else if (this.screen === 'playing') {
        this.togglePause();
      }
      return;
    }
    if (e.code === 'KeyR' && (this.screen === 'playing' || this.screen === 'gameover')) {
      if (!this.ready) return;
      if (this.screen === 'gameover') {
        void this.handleUiRestartWithInterstitial();
      } else {
        this.restartCurrentMode();
      }
      return;
    }
    if (e.code === 'Space' || e.code === 'Enter') {
      if (!this.ready || this.ui.isLevelModalOpen() || this.garageOpen || this.sponsorsOpen) return;
      if (this.screen === 'title') {
        this.startRun(this.currentLevel);
      } else if (this.screen === 'gameover') {
        void this.handleUiRestartWithInterstitial();
      } else if (this.screen === 'levelcomplete') {
        void this.handleUiNextLevelWithInterstitial();
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (!this.ready || this.systemPaused || this.adInProgress || this.screen !== 'playing' || this.paused) return;
    this.pointerActive = true;
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
    this.pointerSteer = 0;
    this.pointerPitch = 0;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.pointerActive || this.screen !== 'playing' || this.paused) return;
    const dx = e.clientX - this.pointerStartX;
    const dy = e.clientY - this.pointerStartY;
    const normX = Math.max(-1, Math.min(1, dx / Math.max(60, window.innerWidth * 0.14)));
    // Swipe up (dy < 0) = +1 Backflip, swipe down (dy > 0) = -1 Frontflip while airborne
    const normY = Math.max(-1, Math.min(1, -dy / Math.max(42, window.innerHeight * 0.08)));
    this.pointerSteer = normX;
    this.pointerPitch = Math.abs(dy) > 22 ? normY : 0;
  };

  private handlePointerUp = (): void => {
    this.pointerActive = false;
    this.pointerSteer = 0;
    this.pointerPitch = 0;
  };

  private handleResize = (): void => {
    const parent = this.canvas.parentElement;
    const width = parent?.clientWidth || window.innerWidth || 1280;
    const height = parent?.clientHeight || window.innerHeight || 720;
    const dpr = this.computeTargetDpr();
    const bloomScale = this.graphicsQuality === 'ultra' ? 0.75 : 0.5;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(
      Math.max(1, Math.floor(width * bloomScale)),
      Math.max(1, Math.floor(height * bloomScale)),
    );
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    ytPlayables.logWarning();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('resize', this.handleResize);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost);
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    this.unsubscribeAutoSave();
    for (const unsub of this.ytUnsubs) {
      unsub();
    }
    this.ytUnsubs = [];
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('resize', this.handleResize);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.envRenderTarget?.dispose();
    this.effects.dispose();
    this.audio.destroy();
    this.renderer.dispose();
  }
}
