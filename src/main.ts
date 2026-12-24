import { FrostySled3D } from './game3d';
import { GameHandle } from './types';
import { ytPlayables } from './ytPlayables';

async function waitForFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('400 48px "LilitaOne"'),
        document.fonts.load('400 16px "VarelaRound"'),
        document.fonts.ready,
      ]),
      new Promise<void>((resolve) => setTimeout(resolve, 900)),
    ]);
  } catch {
    // Proceed even if font loading fails.
  }
}

async function boot(): Promise<void> {
  void waitForFonts();

  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Missing #game-canvas element');
  }

  const engine = new FrostySled3D(canvas);

  const handle: GameHandle = {
    get state() {
      return engine.getStateSnapshot();
    },
    sim(seconds: number) {
      const steps = Math.max(1, Math.round(seconds * 60));
      const dt = seconds / steps;
      for (let i = 0; i < steps; i++) {
        engine.stepSimulation(dt);
      }
    },
    pause() {
      engine.setPaused(true);
    },
    resume() {
      engine.setPaused(false);
    },
    startRun(level?: number) {
      engine.startRun(level);
    },
    startEndlessRun() {
      engine.startEndlessRun();
    },
    startBossChase() {
      engine.startBossChase();
    },
    startAvalancheEscape() {
      engine.startAvalancheEscape();
    },
    startTrickAttack() {
      engine.startTrickAttack();
    },
    startGhostRace() {
      engine.startGhostRace();
    },
    restart() {
      engine.restartCurrentMode();
    },
    selectLevel(level: number) {
      engine.selectLevel(level);
    },
    nextLevel() {
      engine.nextLevel();
    },
    clearGhostTest() {
      engine.clearGhostTest();
    },
    setGhostGlowTest(id) {
      return engine.equipGhostGlow(id);
    },
    triggerNearMissTest() {
      engine.triggerNearMiss('snowball');
    },
    spawnGoldenGiftTest() {
      engine.spawnGoldenGiftAhead();
    },
    spawnSlopeTreeTest() {
      engine.spawnSlopeTreeAhead();
    },
    spawnBoostPickupTest() {
      engine.spawnBoostPickupAhead();
    },
    spawnIcePatchTest() {
      engine.spawnIcePatchAhead();
    },
    spawnShiftingIceTest() {
      engine.spawnShiftingIceAhead();
    },
    spawnTreeNearMissTest() {
      engine.spawnTreeNearMissAhead();
    },
    spawnRampTest() {
      engine.spawnRampAhead();
    },
    spawnMegaRampTest() {
      engine.spawnMegaRampAhead();
    },
    spawnWoodenSkiJumpTest() {
      engine.spawnWoodenSkiJumpAhead();
    },
    spawnHalfpipeTest() {
      engine.spawnHalfpipeAhead();
    },
    spawnIceBridgeTest() {
      engine.spawnIceBridgeAhead();
    },
    spawnFallenPineTest() {
      engine.spawnFallenPineAhead();
    },
    spawnAnimalTest(kind?: 'deer' | 'fox') {
      engine.spawnAnimalAhead(kind);
    },
    spawnMagnetPickupTest() {
      engine.spawnMagnetPickupAhead();
    },
    spawnPloughPickupTest() {
      engine.spawnPloughPickupAhead();
    },
    triggerAirFlipTest(kind?: 'backflip' | 'frontflip' | 'spin' | 'grab') {
      engine.triggerAirFlipTest(kind);
    },
    triggerComboMilestoneTest(targetMultiplier?: number) {
      engine.triggerComboMilestoneTest(targetMultiplier);
    },
    triggerSketchyLandingTest(flipDegrees?: number) {
      engine.triggerSketchyLandingTest(flipDegrees);
    },
    triggerBlizzardTest() {
      engine.triggerBlizzardNow();
    },
    clearBlizzardTest() {
      engine.clearBlizzardNow();
    },
    triggerFlurryTest() {
      engine.triggerFlurryNow();
    },
    triggerFogPatchTest() {
      engine.triggerFogPatchNow();
    },
    reachFinishTest() {
      engine.reachFinishTest();
    },
    setAvalancheGapTest(gap: number) {
      engine.setAvalancheGapTest(gap);
    },
    openGarageTest() {
      engine.openGarage();
    },
    closeGarageTest() {
      engine.closeGarage();
    },
    openSponsorsTest() {
      engine.openSponsors();
    },
    closeSponsorsTest() {
      engine.closeSponsors();
    },
    equipHelmetTest(id) {
      return engine.equipHelmet(id);
    },
    equipApparelTest(id) {
      return engine.equipApparel(id);
    },
    equipSledPaintTest(id) {
      return engine.equipSledPaint(id);
    },
    setBossRecordsTest(clears: number, bestBossScore: number) {
      engine.setBossRecordsTest(clears, bestBossScore);
    },
    toggleMusicTest() {
      return engine.toggleMusic();
    },
    toggleGraphicsQualityTest() {
      return engine.toggleGraphicsQuality();
    },
    completeDailyChallengeTest(index = 0) {
      engine.completeDailyChallengeTest(index);
    },
  };

  window.game = handle;
  await engine.init();
}

void boot().catch((err) => {
  ytPlayables.logError();
  console.error('Failed to boot Frosty Sled Dash 3D:', err);
});
