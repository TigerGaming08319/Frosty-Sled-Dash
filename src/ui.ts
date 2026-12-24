import { GameStateSnapshot, PersistedRecords } from './types';
import {
  APPARELS,
  ApparelId,
  GHOST_GLOWS,
  GhostGlowId,
  HELMETS,
  HelmetId,
  SLED_PAINTS,
  SledPaintId,
  isApparelUnlocked,
  isHelmetUnlocked,
  isSledPaintUnlocked,
} from './customization';
import {
  SponsorChallengeDef,
  buildDailyChallengeViews,
  getLocalDateKey,
} from './challenges';
import { TOTAL_LEVELS, ZONE_THEMES, getLevelConfig } from './levels';
import { formatGhostTime, formatSplitDelta } from './ghost';
import { isCoarsePointer } from './platform';
import { ytPlayables } from './ytPlayables';

export type GarageTabId = 'helmets' | 'apparel' | 'paints' | 'ghost';

export interface UiCallbacks {
  onStart: (level?: number) => void;
  onStartEndless: () => void;
  onStartBossChase: () => void;
  onStartAvalancheEscape: () => void;
  onStartTrickAttack: () => void;
  onStartGhostRace: () => void;
  onRestart: () => void;
  onPauseRestart?: () => void;
  onNextLevel: () => void;
  onSelectLevel: (level: number) => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onTogglePause: () => void;
  onOpenGarage: () => void;
  onCloseGarage: () => void;
  onGarageTabChange?: (tab: GarageTabId) => void;
  onOpenSponsors: () => void;
  onCloseSponsors: () => void;
  onEquipHelmet: (id: HelmetId) => boolean;
  onEquipApparel: (id: ApparelId) => boolean;
  onEquipSledPaint: (id: SledPaintId) => boolean;
  onEquipGhostGlow: (id: GhostGlowId) => boolean;
  onPreviewGear: (helmet: HelmetId, apparel: ApparelId, paint: SledPaintId) => void;
  onUnlockAllLevels: () => void;
  onToggleGraphicsQuality: () => void;
  onRewardedRevive?: () => void;
  onRewardedGearUnlock?: () => void;
}

export class WinterUI {
  private readonly callbacks: UiCallbacks;

  private titleOverlay: HTMLElement;
  private levelModal: HTMLElement;
  private garageModal: HTMLElement;
  private sponsorsModal: HTMLElement;
  private hudOverlay: HTMLElement;
  private levelCompleteOverlay: HTMLElement;
  private gameOverOverlay: HTMLElement;
  private pauseOverlay: HTMLElement;

  private titleLevelTag: HTMLElement;
  private titleBestVal: HTMLElement;
  private titleBestDist: HTMLElement;
  private titleBestTrick: HTMLElement;
  private titleBestGhost: HTMLElement;
  private titleControlsHint: HTMLElement;
  private btnStart: HTMLButtonElement;
  private btnTitleSponsors: HTMLButtonElement;
  private btnTitleGraphics: HTMLButtonElement;
  private btnPauseGraphics: HTMLButtonElement;
  private btnLevelsUnlock: HTMLButtonElement;

  private hudLevelLabel: HTMLElement;
  private hudZoneLabel: HTMLElement;
  private hudProgressFill: HTMLElement;
  private hudProgressText: HTMLElement;
  private hudGhostSplit: HTMLElement;
  private hudGhostSplitVal: HTMLElement;
  private hudGhostSplitTag: HTMLElement;
  private hudSpeedVal: HTMLElement;
  private hudScoreVal: HTMLElement;
  private hudGiftsVal: HTMLElement;
  private hudMusicBtn: HTMLButtonElement;
  private hudMuteBtn: HTMLButtonElement;
  private hudTurboBanner: HTMLElement;
  private hudTurboFill: HTMLElement;
  private hudMagnetBanner: HTMLElement;
  private hudMagnetFill: HTMLElement;
  private hudPloughBanner: HTMLElement;
  private hudPloughFill: HTMLElement;
  private hudStuntPrompt: HTMLElement;
  private hudIceBanner: HTMLElement;
  private hudBlizzardBanner: HTMLElement;
  private hudWeatherBanner: HTMLElement;
  private hudComboCard: HTMLElement;
  private hudComboMult: HTMLElement;
  private hudComboTrick: HTMLElement;
  private hudComboFill: HTMLElement;
  private hudDjPill: HTMLElement;
  private hudSponsorToast: HTMLElement;
  private sponsorToastIcon: HTMLElement;
  private sponsorToastTitle: HTMLElement;
  private sponsorToastSub: HTMLElement;
  private sponsorToastTimeoutId: number | null = null;
  private hudAvalancheBar: HTMLElement;
  private hudAvalancheTitle: HTMLElement;
  private hudAvalancheDist: HTMLElement;
  private hudAvalancheFill: HTMLElement;
  private hudAvalancheBall: HTMLElement;
  private calloutHost: HTMLElement;
  private trickHost: HTMLElement;
  private trickTimeoutId: number | null = null;
  private slowMoVignette: HTMLElement;
  private turboVignette: HTMLElement;
  private blizzardVignette: HTMLElement;
  private avalancheVignette: HTMLElement;
  private lastComboCount = 0;

  private levelGridHost: HTMLElement;
  private levelModalSummary: HTMLElement;

  private garageStatsSummary: HTMLElement;
  private garageTabHelmets: HTMLButtonElement;
  private garageTabApparel: HTMLButtonElement;
  private garageTabPaints: HTMLButtonElement;
  private garageTabGhost: HTMLButtonElement;
  private garagePreviewBanner: HTMLElement;
  private garagePreviewText: HTMLElement;
  private garageGridHost: HTMLElement;

  private sponsorsDateSummary: HTMLElement;
  private sponsorsListHost: HTMLElement;

  private lcTitle: HTMLElement;
  private lcSubtitle: HTMLElement;
  private lcNewBestBadge: HTMLElement;
  private lcUnlocks: HTMLElement;
  private lcUnlockChips: HTMLElement;
  private lcGhostGlowStrip: HTMLElement;
  private lcGhostGlowSwatches: HTMLElement;
  private lcEscapeBtn: HTMLButtonElement;
  private lcGarageBtn: HTMLButtonElement;
  private lcStat1Lbl: HTMLElement;
  private lcScore: HTMLElement;
  private lcStat2Lbl: HTMLElement;
  private lcGifts: HTMLElement;
  private lcStat3Lbl: HTMLElement;
  private lcCloseCalls: HTMLElement;
  private lcNextBtn: HTMLButtonElement;

  private goTitle: HTMLElement;
  private goCause: HTMLElement;
  private goScore: HTMLElement;
  private goBest: HTMLElement;
  private goProgressLbl: HTMLElement;
  private goProgress: HTMLElement;
  private goNewBestBadge: HTMLElement;
  private btnGoReward: HTMLButtonElement;
  private goAdNotice: HTMLElement;
  private btnGarageReward: HTMLButtonElement;
  private garageAdNotice: HTMLElement;

  private levelModalOpen = false;
  private garageModalOpen = false;
  private sponsorsModalOpen = false;
  private garageTab: GarageTabId = 'helmets';
  private previewHelmet: HelmetId = 'classic_beanie';
  private previewApparel: ApparelId = 'classic_parka';
  private previewPaint: SledPaintId = 'classic_wood';
  private cachedRecords: PersistedRecords | null = null;
  private lastScreen: string = '';

  constructor(callbacks: UiCallbacks) {
    this.callbacks = callbacks;

    this.titleOverlay = this.byId('overlay-title');
    this.levelModal = this.byId('overlay-levels');
    this.garageModal = this.byId('overlay-garage');
    this.sponsorsModal = this.byId('overlay-sponsors');
    this.hudOverlay = this.byId('hud-layer');
    this.levelCompleteOverlay = this.byId('overlay-levelcomplete');
    this.gameOverOverlay = this.byId('overlay-gameover');
    this.pauseOverlay = this.byId('overlay-pause');

    this.titleLevelTag = this.byId('title-level-tag');
    this.titleBestVal = this.byId('title-best-val');
    this.titleBestDist = this.byId('title-best-dist');
    this.titleBestTrick = this.byId('title-best-trick');
    this.titleBestGhost = this.byId('title-best-ghost');
    this.titleControlsHint = this.byId('title-controls-hint');
    this.btnStart = this.byId('btn-start') as HTMLButtonElement;
    this.btnTitleSponsors = this.byId('btn-title-sponsors') as HTMLButtonElement;
    this.btnTitleGraphics = this.byId('btn-title-graphics') as HTMLButtonElement;
    this.btnPauseGraphics = this.byId('btn-pause-graphics') as HTMLButtonElement;
    this.btnLevelsUnlock = this.byId('btn-levels-unlock') as HTMLButtonElement;

    this.hudLevelLabel = this.byId('hud-level-label');
    this.hudZoneLabel = this.byId('hud-zone-label');
    this.hudProgressFill = this.byId('hud-progress-fill');
    this.hudProgressText = this.byId('hud-progress-text');
    this.hudGhostSplit = this.byId('hud-ghost-split');
    this.hudGhostSplitVal = this.byId('hud-ghost-split-val');
    this.hudGhostSplitTag = this.byId('hud-ghost-split-tag');
    this.hudSpeedVal = this.byId('hud-speed-val');
    this.hudScoreVal = this.byId('hud-score-val');
    this.hudGiftsVal = this.byId('hud-gifts-val');
    this.hudMusicBtn = this.byId('btn-music') as HTMLButtonElement;
    this.hudMuteBtn = this.byId('btn-mute') as HTMLButtonElement;
    this.hudTurboBanner = this.byId('hud-turbo-banner');
    this.hudTurboFill = this.byId('hud-turbo-fill');
    this.hudMagnetBanner = this.byId('hud-magnet-banner');
    this.hudMagnetFill = this.byId('hud-magnet-fill');
    this.hudPloughBanner = this.byId('hud-plough-banner');
    this.hudPloughFill = this.byId('hud-plough-fill');
    this.hudStuntPrompt = this.byId('hud-stunt-prompt');
    this.hudIceBanner = this.byId('hud-ice-banner');
    this.hudBlizzardBanner = this.byId('hud-blizzard-banner');
    this.hudWeatherBanner = this.byId('hud-weather-banner');
    this.hudComboCard = this.byId('hud-combo-card');
    this.hudComboMult = this.byId('hud-combo-mult');
    this.hudComboTrick = this.byId('hud-combo-trick');
    this.hudComboFill = this.byId('hud-combo-fill');
    this.hudDjPill = this.byId('hud-dj-pill');
    this.hudSponsorToast = this.byId('hud-sponsor-toast');
    this.sponsorToastIcon = this.byId('sponsor-toast-icon');
    this.sponsorToastTitle = this.byId('sponsor-toast-title');
    this.sponsorToastSub = this.byId('sponsor-toast-sub');
    this.hudAvalancheBar = this.byId('hud-avalanche-bar');
    this.hudAvalancheTitle = this.byId('hud-avalanche-title');
    this.hudAvalancheDist = this.byId('hud-avalanche-dist');
    this.hudAvalancheFill = this.byId('hud-avalanche-fill');
    this.hudAvalancheBall = this.byId('hud-avalanche-ball');
    this.calloutHost = this.byId('hud-callout-host');
    this.trickHost = this.byId('hud-trick-host');
    this.slowMoVignette = this.byId('fx-slowmo-vignette');
    this.turboVignette = this.byId('fx-turbo-vignette');
    this.blizzardVignette = this.byId('fx-blizzard-vignette');
    this.avalancheVignette = this.byId('fx-avalanche-vignette');

    this.levelGridHost = this.byId('level-grid-host');
    this.levelModalSummary = this.byId('level-modal-summary');

    this.garageStatsSummary = this.byId('garage-stats-summary');
    this.garageTabHelmets = this.byId('tab-helmets') as HTMLButtonElement;
    this.garageTabApparel = this.byId('tab-apparel') as HTMLButtonElement;
    this.garageTabPaints = this.byId('tab-paints') as HTMLButtonElement;
    this.garageTabGhost = this.byId('tab-ghost') as HTMLButtonElement;
    this.garagePreviewBanner = this.byId('garage-preview-banner');
    this.garagePreviewText = this.byId('garage-preview-text');
    this.garageGridHost = this.byId('garage-grid');

    this.sponsorsDateSummary = this.byId('sponsors-date-summary');
    this.sponsorsListHost = this.byId('sponsors-list');

    this.lcTitle = this.byId('lc-title');
    this.lcSubtitle = this.byId('lc-subtitle');
    this.lcNewBestBadge = this.byId('lc-newbest');
    this.lcUnlocks = this.byId('lc-unlocks');
    this.lcUnlockChips = this.byId('lc-unlock-chips');
    this.lcGhostGlowStrip = this.byId('lc-ghost-glow-strip');
    this.lcGhostGlowSwatches = this.byId('lc-ghost-glow-swatches');
    this.lcEscapeBtn = this.byId('btn-lc-escape') as HTMLButtonElement;
    this.lcGarageBtn = this.byId('btn-lc-garage') as HTMLButtonElement;
    this.lcStat1Lbl = this.byId('lc-stat1-lbl');
    this.lcScore = this.byId('lc-score');
    this.lcStat2Lbl = this.byId('lc-stat2-lbl');
    this.lcGifts = this.byId('lc-gifts');
    this.lcStat3Lbl = this.byId('lc-stat3-lbl');
    this.lcCloseCalls = this.byId('lc-closecalls');
    this.lcNextBtn = this.byId('btn-lc-next') as HTMLButtonElement;

    this.goTitle = this.byId('go-title');
    this.goCause = this.byId('go-cause');
    this.goScore = this.byId('go-score');
    this.goBest = this.byId('go-best');
    this.goProgressLbl = this.byId('go-progress-lbl');
    this.goProgress = this.byId('go-progress');
    this.goNewBestBadge = this.byId('go-newbest');
    this.btnGoReward = this.byId('btn-go-reward') as HTMLButtonElement;
    this.goAdNotice = this.byId('go-ad-notice');
    this.btnGarageReward = this.byId('btn-garage-reward') as HTMLButtonElement;
    this.garageAdNotice = this.byId('garage-ad-notice');

    this.bindButtons();
    this.updateControlHint();
  }

  private byId(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing required UI element #${id}`);
    return el;
  }

  private bindButtons(): void {
    this.btnStart.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeLevelModal();
      this.closeGarageModal();
      this.closeSponsorsModal();
      this.callbacks.onStart();
    });

    this.byId('btn-ghost-race').addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeLevelModal();
      this.closeGarageModal();
      this.closeSponsorsModal();
      this.callbacks.onStartGhostRace();
    });

    this.byId('btn-trick-attack').addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeLevelModal();
      this.closeGarageModal();
      this.closeSponsorsModal();
      this.callbacks.onStartTrickAttack();
    });

    this.byId('btn-endless').addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeLevelModal();
      this.closeGarageModal();
      this.closeSponsorsModal();
      this.callbacks.onStartEndless();
    });

    this.byId('btn-boss-chase').addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeLevelModal();
      this.closeGarageModal();
      this.closeSponsorsModal();
      this.callbacks.onStartBossChase();
    });

    this.byId('btn-avalanche-escape').addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeLevelModal();
      this.closeGarageModal();
      this.closeSponsorsModal();
      this.callbacks.onStartAvalancheEscape();
    });

    this.byId('btn-levels-escape').addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeLevelModal();
      this.closeGarageModal();
      this.closeSponsorsModal();
      this.callbacks.onStartAvalancheEscape();
    });

    this.byId('btn-levels-boss').addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeLevelModal();
      this.closeGarageModal();
      this.closeSponsorsModal();
      this.callbacks.onStartBossChase();
    });

    this.lcEscapeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeLevelModal();
      this.closeGarageModal();
      this.closeSponsorsModal();
      this.callbacks.onStartAvalancheEscape();
    });

    this.btnLevelsUnlock.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUnlockAllLevels();
    });

    this.byId('btn-title-levels').addEventListener('click', (e) => {
      e.stopPropagation();
      this.openLevelModal();
    });

    this.btnTitleSponsors.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenSponsors();
    });

    this.byId('btn-title-garage').addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenGarage();
    });

    this.byId('btn-levels-garage').addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeLevelModal();
      this.callbacks.onOpenGarage();
    });

    this.lcGarageBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onOpenGarage();
    });

    this.byId('btn-garage-close').addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onCloseGarage();
    });

    this.byId('btn-garage-done').addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onCloseGarage();
    });

    this.byId('btn-garage-sponsors').addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onCloseGarage();
      this.callbacks.onOpenSponsors();
    });

    this.byId('btn-garage-boss').addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onCloseGarage();
      this.callbacks.onStartBossChase();
    });

    this.byId('btn-sponsors-close').addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onCloseSponsors();
    });

    this.byId('btn-sponsors-done').addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onCloseSponsors();
    });

    this.byId('btn-sponsors-trick').addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onCloseSponsors();
      this.callbacks.onStartTrickAttack();
    });

    this.byId('btn-sponsors-garage').addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onCloseSponsors();
      this.callbacks.onOpenGarage();
    });

    const setGarageTab = (tab: GarageTabId): void => {
      this.garageTab = tab;
      this.garageTabHelmets.classList.toggle('active', tab === 'helmets');
      this.garageTabApparel.classList.toggle('active', tab === 'apparel');
      this.garageTabPaints.classList.toggle('active', tab === 'paints');
      this.garageTabGhost.classList.toggle('active', tab === 'ghost');
      this.callbacks.onGarageTabChange?.(tab);
      if (this.cachedRecords) this.rebuildGarageGrid(this.cachedRecords);
    };

    this.garageTabHelmets.addEventListener('click', (e) => {
      e.stopPropagation();
      setGarageTab('helmets');
    });

    this.garageTabApparel.addEventListener('click', (e) => {
      e.stopPropagation();
      setGarageTab('apparel');
    });

    this.garageTabPaints.addEventListener('click', (e) => {
      e.stopPropagation();
      setGarageTab('paints');
    });

    this.garageTabGhost.addEventListener('click', (e) => {
      e.stopPropagation();
      setGarageTab('ghost');
    });

    this.byId('btn-levels-close').addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeLevelModal();
    });

    this.hudMusicBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onToggleMusic();
    });

    this.hudMuteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onToggleMute();
    });

    this.byId('btn-pause').addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onTogglePause();
    });

    this.byId('btn-resume').addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onTogglePause();
    });

    this.byId('btn-pause-restart').addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.callbacks.onPauseRestart) {
        this.callbacks.onPauseRestart();
      } else {
        this.callbacks.onRestart();
      }
    });

    this.byId('btn-pause-levels').addEventListener('click', (e) => {
      e.stopPropagation();
      this.openLevelModal();
    });

    const handleGraphicsToggle = (e: Event): void => {
      e.stopPropagation();
      this.callbacks.onToggleGraphicsQuality();
    };
    this.btnTitleGraphics.addEventListener('click', handleGraphicsToggle);
    this.btnPauseGraphics.addEventListener('click', handleGraphicsToggle);

    this.lcNextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onNextLevel();
    });

    this.byId('btn-lc-replay').addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onRestart();
    });

    this.byId('btn-lc-levels').addEventListener('click', (e) => {
      e.stopPropagation();
      this.openLevelModal();
    });

    this.byId('btn-go-retry').addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onRestart();
    });

    this.btnGoReward.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onRewardedRevive?.();
    });

    this.btnGarageReward.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onRewardedGearUnlock?.();
    });

    this.byId('btn-go-levels').addEventListener('click', (e) => {
      e.stopPropagation();
      this.openLevelModal();
    });
  }

  public setGameOverRewardState(visible: boolean, label = '📺 SECOND WIND (AD)', disabled = false): void {
    this.btnGoReward.classList.toggle('hidden', !visible);
    this.btnGoReward.textContent = label;
    this.btnGoReward.disabled = disabled;
  }

  public setGameOverAdNotice(message: string): void {
    this.goAdNotice.textContent = message;
  }

  public setGarageRewardState(visible: boolean, label = '📺 UNLOCK GEAR (AD)', disabled = false): void {
    this.btnGarageReward.classList.toggle('hidden', !visible);
    this.btnGarageReward.textContent = label;
    this.btnGarageReward.disabled = disabled;
  }

  public setGarageAdNotice(message: string): void {
    this.garageAdNotice.textContent = message;
  }

  public getPreviewedLockedGear(
    records: PersistedRecords,
  ): { kind: 'helmet' | 'apparel' | 'paint'; id: string; name: string } | null {
    const sponsorGear = records.unlockedSponsorGear;
    const adGear = records.adUnlockedGear;
    if (this.garageTab === 'helmets') {
      const preview = HELMETS.find(
        (h) =>
          h.id === this.previewHelmet &&
          !isHelmetUnlocked(h.id, records.bossChaseClears, records.bestBossScore, sponsorGear, adGear),
      );
      if (preview) return { kind: 'helmet', id: preview.id, name: preview.name };
      const first = HELMETS.find(
        (h) => !isHelmetUnlocked(h.id, records.bossChaseClears, records.bestBossScore, sponsorGear, adGear),
      );
      return first ? { kind: 'helmet', id: first.id, name: first.name } : null;
    }
    if (this.garageTab === 'apparel') {
      const preview = APPARELS.find(
        (a) => a.id === this.previewApparel && !isApparelUnlocked(a.id, sponsorGear, adGear),
      );
      if (preview) return { kind: 'apparel', id: preview.id, name: preview.name };
      const first = APPARELS.find((a) => !isApparelUnlocked(a.id, sponsorGear, adGear));
      return first ? { kind: 'apparel', id: first.id, name: first.name } : null;
    }
    if (this.garageTab === 'paints') {
      const preview = SLED_PAINTS.find(
        (p) =>
          p.id === this.previewPaint &&
          !isSledPaintUnlocked(p.id, records.bossChaseClears, records.bestBossScore, sponsorGear, adGear),
      );
      if (preview) return { kind: 'paint', id: preview.id, name: preview.name };
      const first = SLED_PAINTS.find(
        (p) => !isSledPaintUnlocked(p.id, records.bossChaseClears, records.bestBossScore, sponsorGear, adGear),
      );
      return first ? { kind: 'paint', id: first.id, name: first.name } : null;
    }
    return null;
  }

  private updateControlHint(): void {
    if (isCoarsePointer()) {
      this.titleControlsHint.textContent = 'Drag to Carve · Swipe ↑↓ in Air to Flip · 55 Alpine Slopes';
    } else {
      this.titleControlsHint.textContent = 'A/D Carve · W/S Flip · A/D Spin · Space Grab in Mid-Air';
    }
  }

  public isLevelModalOpen(): boolean {
    return this.levelModalOpen;
  }

  public isGarageModalOpen(): boolean {
    return this.garageModalOpen;
  }

  public isSponsorsModalOpen(): boolean {
    return this.sponsorsModalOpen;
  }

  public openLevelModal(): void {
    this.levelModalOpen = true;
    this.levelModal.classList.add('visible');
  }

  public closeLevelModal(): void {
    this.levelModalOpen = false;
    this.levelModal.classList.remove('visible');
  }

  public openSponsorsModal(records: PersistedRecords): void {
    this.cachedRecords = records;
    this.sponsorsModalOpen = true;
    this.sponsorsModal.classList.add('visible');
    this.rebuildSponsorsList(records);
  }

  public closeSponsorsModal(): void {
    this.sponsorsModalOpen = false;
    this.sponsorsModal.classList.remove('visible');
  }

  public rebuildSponsorsList(records: PersistedRecords): void {
    this.cachedRecords = records;
    const dateKey = records.dailyChallengeDate || getLocalDateKey();
    const views = buildDailyChallengeViews(
      dateKey,
      records.dailyChallengeProgress,
      records.dailyChallengesCompleted,
    );
    const doneCount = views.filter((v) => v.completed).length;
    this.sponsorsDateSummary.textContent = `Daily Contracts · ${dateKey} · ${doneCount}/${views.length} Complete`;
    this.sponsorsListHost.innerHTML = '';

    for (const view of views) {
      const { def, pct, completed, progressText } = view;
      const card = document.createElement('div');
      card.className = `sponsor-card${completed ? ' done' : ''}`;
      card.innerHTML = `
        <div class="sponsor-card-top">
          <span class="sponsor-brand-pill" style="color:${def.sponsor.accentHex}; background:${def.sponsor.badgeBg};">
            ${def.sponsor.icon} ${def.sponsor.name}
          </span>
          <span class="sponsor-status-tag">${completed ? '✓ COMPLETE' : progressText}</span>
        </div>
        <div class="sponsor-goal-title">${def.title}</div>
        <div class="sponsor-goal-desc">${def.description}</div>
        <div class="sponsor-prog-track">
          <div class="sponsor-prog-fill" style="width:${pct.toFixed(1)}%"></div>
        </div>
        <div class="sponsor-reward-row">
          <span>🎁 Reward: ${def.rewardGearIcon} <strong>${def.rewardGearName}</strong></span>
          <span class="sponsor-gear-tag">${completed ? '✓ IN GARAGE' : def.rewardGearKind.toUpperCase()}</span>
        </div>
      `;
      this.sponsorsListHost.appendChild(card);
    }
  }

  public showSponsorToast(challenge: SponsorChallengeDef, newlyUnlockedGear: boolean): void {
    if (this.sponsorToastTimeoutId !== null) {
      window.clearTimeout(this.sponsorToastTimeoutId);
      this.sponsorToastTimeoutId = null;
    }
    this.sponsorToastIcon.textContent = challenge.rewardGearIcon;
    this.sponsorToastTitle.textContent = `🏆 ${challenge.sponsor.name.toUpperCase()} GOAL CLEAR!`;
    this.sponsorToastSub.textContent = newlyUnlockedGear
      ? `${challenge.title} · Unlocked ${challenge.rewardGearName} in Garage!`
      : `${challenge.title} · Sponsor Bonus +1,000 pts!`;
    this.hudSponsorToast.classList.add('visible');
    this.sponsorToastTimeoutId = window.setTimeout(() => {
      this.hudSponsorToast.classList.remove('visible');
      this.sponsorToastTimeoutId = null;
    }, 3400);
  }

  public openGarageModal(records: PersistedRecords): void {
    this.cachedRecords = records;
    this.previewHelmet = records.equippedHelmet;
    this.previewApparel = records.equippedApparel;
    this.previewPaint = records.equippedSledPaint;
    this.garageAdNotice.textContent = '';
    this.garageModalOpen = true;
    this.garageModal.classList.add('visible');
    this.rebuildGarageGrid(records);
  }

  public closeGarageModal(): void {
    this.garageModalOpen = false;
    this.garageModal.classList.remove('visible');
    this.garagePreviewBanner.classList.remove('visible');
    this.garageAdNotice.textContent = '';
  }

  public rebuildGarageGrid(records: PersistedRecords): void {
    this.cachedRecords = records;
    const sponsorUnlockedCount = records.unlockedSponsorGear.length;
    this.garageStatsSummary.textContent = `Boss Clears: ${records.bossChaseClears} · Sponsor Gear: ${sponsorUnlockedCount}/7`;
    this.garageGridHost.innerHTML = '';

    const sponsorGear = records.unlockedSponsorGear;
    const adGear = records.adUnlockedGear;
    const previewingLockedHelmet =
      this.previewHelmet !== records.equippedHelmet &&
      !isHelmetUnlocked(this.previewHelmet, records.bossChaseClears, records.bestBossScore, sponsorGear, adGear);
    const previewingLockedApparel =
      this.previewApparel !== records.equippedApparel &&
      !isApparelUnlocked(this.previewApparel, sponsorGear, adGear);
    const previewingLockedPaint =
      this.previewPaint !== records.equippedSledPaint &&
      !isSledPaintUnlocked(this.previewPaint, records.bossChaseClears, records.bestBossScore, sponsorGear, adGear);

    if (previewingLockedHelmet || previewingLockedApparel || previewingLockedPaint) {
      const reqText = previewingLockedHelmet
        ? HELMETS.find((h) => h.id === this.previewHelmet)?.unlockRequirementText ?? ''
        : previewingLockedApparel
          ? APPARELS.find((a) => a.id === this.previewApparel)?.unlockRequirementText ?? ''
          : SLED_PAINTS.find((p) => p.id === this.previewPaint)?.unlockRequirementText ?? '';
      this.garagePreviewText.textContent = `🔒 Previewing locked gear · ${reqText}`;
      this.garagePreviewBanner.classList.add('visible');
    } else {
      this.garagePreviewBanner.classList.remove('visible');
    }

    if (this.garageTab === 'helmets') {
      for (const h of HELMETS) {
        const unlocked = isHelmetUnlocked(h.id, records.bossChaseClears, records.bestBossScore, sponsorGear, adGear);
        const equipped = records.equippedHelmet === h.id;
        const previewing = this.previewHelmet === h.id && !equipped;
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `gear-card${equipped ? ' equipped' : ''}${previewing ? ' previewing' : ''}${!unlocked ? ' locked' : ''}`;
        const statusCls = equipped ? 'equipped' : unlocked ? 'unlocked' : 'locked';
        const statusLbl = equipped ? '✓ EQUIPPED' : unlocked ? 'EQUIP' : '🔒 LOCKED';
        const reqLabel = unlocked
          ? adGear.includes(h.id) && !sponsorGear.includes(h.id)
            ? '✓ Ad Unlocked'
            : h.sponsorBrand
              ? `✓ ${h.sponsorBrand}`
              : '✓ Unlocked'
          : h.unlockRequirementText;
        card.innerHTML = `
          <div class="gear-card-top">
            <span class="gear-swatch" style="background:linear-gradient(135deg, ${h.swatchPrimary}, ${h.swatchAccent})">${h.icon}</span>
            <span class="gear-status ${statusCls}">${statusLbl}</span>
          </div>
          <div class="gear-name">${h.name}</div>
          <div class="gear-tagline">${h.tagline}</div>
          <div class="gear-req">${reqLabel}</div>
        `;
        card.addEventListener('click', (e) => {
          e.stopPropagation();
          this.previewHelmet = h.id;
          if (unlocked) {
            this.callbacks.onEquipHelmet(h.id);
          } else {
            this.callbacks.onPreviewGear(this.previewHelmet, this.previewApparel, this.previewPaint);
          }
          if (this.cachedRecords) this.rebuildGarageGrid(this.cachedRecords);
        });
        this.garageGridHost.appendChild(card);
      }
    } else if (this.garageTab === 'apparel') {
      for (const a of APPARELS) {
        const unlocked = isApparelUnlocked(a.id, sponsorGear, adGear);
        const equipped = records.equippedApparel === a.id;
        const previewing = this.previewApparel === a.id && !equipped;
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `gear-card${equipped ? ' equipped' : ''}${previewing ? ' previewing' : ''}${!unlocked ? ' locked' : ''}`;
        const statusCls = equipped ? 'equipped' : unlocked ? 'unlocked' : 'locked';
        const statusLbl = equipped ? '✓ EQUIPPED' : unlocked ? 'EQUIP' : '🔒 LOCKED';
        const reqLabel = unlocked
          ? adGear.includes(a.id) && !sponsorGear.includes(a.id)
            ? '✓ Ad Unlocked'
            : a.sponsorBrand
              ? `✓ ${a.sponsorBrand}`
              : '✓ Unlocked'
          : a.unlockRequirementText;
        card.innerHTML = `
          <div class="gear-card-top">
            <span class="gear-swatch" style="background:linear-gradient(135deg, ${a.swatchPrimary}, ${a.swatchAccent})">${a.icon}</span>
            <span class="gear-status ${statusCls}">${statusLbl}</span>
          </div>
          <div class="gear-name">${a.name}</div>
          <div class="gear-tagline">${a.tagline}</div>
          <div class="gear-req">${reqLabel}</div>
        `;
        card.addEventListener('click', (e) => {
          e.stopPropagation();
          this.previewApparel = a.id;
          if (unlocked) {
            this.callbacks.onEquipApparel(a.id);
          } else {
            this.callbacks.onPreviewGear(this.previewHelmet, this.previewApparel, this.previewPaint);
          }
          if (this.cachedRecords) this.rebuildGarageGrid(this.cachedRecords);
        });
        this.garageGridHost.appendChild(card);
      }
    } else if (this.garageTab === 'paints') {
      for (const p of SLED_PAINTS) {
        const unlocked = isSledPaintUnlocked(p.id, records.bossChaseClears, records.bestBossScore, sponsorGear, adGear);
        const equipped = records.equippedSledPaint === p.id;
        const previewing = this.previewPaint === p.id && !equipped;
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `gear-card${equipped ? ' equipped' : ''}${previewing ? ' previewing' : ''}${!unlocked ? ' locked' : ''}`;
        const statusCls = equipped ? 'equipped' : unlocked ? 'unlocked' : 'locked';
        const statusLbl = equipped ? '✓ EQUIPPED' : unlocked ? 'EQUIP' : '🔒 LOCKED';
        const reqLabel = unlocked
          ? adGear.includes(p.id) && !sponsorGear.includes(p.id)
            ? '✓ Ad Unlocked'
            : p.sponsorBrand
              ? `✓ ${p.sponsorBrand}`
              : '✓ Unlocked'
          : p.unlockRequirementText;
        card.innerHTML = `
          <div class="gear-card-top">
            <span class="gear-swatch" style="background:linear-gradient(135deg, ${p.swatchPrimary}, ${p.swatchAccent})">${p.icon}</span>
            <span class="gear-status ${statusCls}">${statusLbl}</span>
          </div>
          <div class="gear-name">${p.name}</div>
          <div class="gear-tagline">${p.tagline}</div>
          <div class="gear-req">${reqLabel}</div>
        `;
        card.addEventListener('click', (e) => {
          e.stopPropagation();
          this.previewPaint = p.id;
          if (unlocked) {
            this.callbacks.onEquipSledPaint(p.id);
          } else {
            this.callbacks.onPreviewGear(this.previewHelmet, this.previewApparel, this.previewPaint);
          }
          if (this.cachedRecords) this.rebuildGarageGrid(this.cachedRecords);
        });
        this.garageGridHost.appendChild(card);
      }
    } else {
      for (const g of GHOST_GLOWS) {
        const equipped = records.equippedGhostGlow === g.id;
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `gear-card${equipped ? ' equipped' : ''}`;
        const statusCls = equipped ? 'equipped' : 'unlocked';
        const statusLbl = equipped ? '✓ ACTIVE' : 'SELECT';
        card.innerHTML = `
          <div class="gear-card-top">
            <span class="gear-swatch" style="background:linear-gradient(135deg, ${g.swatchPrimary}, ${g.swatchAccent}); box-shadow:0 0 12px ${g.swatchPrimary};">${g.icon}</span>
            <span class="gear-status ${statusCls}">${statusLbl}</span>
          </div>
          <div class="gear-name">${g.name}</div>
          <div class="gear-tagline">${g.tagline}</div>
          <div class="gear-req">✓ Ghost Sled Glow & Trail</div>
        `;
        card.addEventListener('click', (e) => {
          e.stopPropagation();
          this.callbacks.onEquipGhostGlow(g.id);
          if (this.cachedRecords) this.rebuildGarageGrid(this.cachedRecords);
        });
        this.garageGridHost.appendChild(card);
      }
    }
  }

  public getGarageTab(): GarageTabId {
    return this.garageTab;
  }

  private rebuildGhostGlowSwatches(activeGlow: GhostGlowId): void {
    this.lcGhostGlowSwatches.innerHTML = '';
    for (const g of GHOST_GLOWS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ghost-swatch-btn${g.id === activeGlow ? ' active' : ''}`;
      btn.innerHTML = `<span class="ghost-swatch-dot" style="background:${g.swatchPrimary}; box-shadow:0 0 8px ${g.swatchPrimary};"></span><span>${g.name}</span>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onEquipGhostGlow(g.id);
        this.rebuildGhostGlowSwatches(g.id);
      });
      this.lcGhostGlowSwatches.appendChild(btn);
    }
  }

  public rebuildLevelGrid(records: PersistedRecords, activeLevel: number): void {
    const completed = new Set(records.completedLevels);
    this.levelModalSummary.textContent = `Unlocked ${records.highestUnlockedLevel} / ${TOTAL_LEVELS} · Cleared ${completed.size}`;
    this.btnLevelsUnlock.style.display = records.highestUnlockedLevel >= TOTAL_LEVELS ? 'none' : '';
    this.levelGridHost.innerHTML = '';

    const zoneRanges: Array<[number, number, number]> = [
      [0, 1, 9],
      [1, 10, 18],
      [2, 19, 27],
      [3, 28, 36],
      [4, 37, 45],
      [5, 46, 55],
    ];

    for (const [zoneIdx, startLv, endLv] of zoneRanges) {
      const zone = ZONE_THEMES[zoneIdx];
      const startCfg = getLevelConfig(startLv);
      const endCfg = getLevelConfig(endLv);
      const minKmh = Math.round(startCfg.baseSpeed * 3.6);
      const maxKmh = Math.round(endCfg.maxSpeed * 3.6);

      const section = document.createElement('div');
      section.className = 'zone-section';

      const header = document.createElement('div');
      header.className = 'zone-header';
      header.innerHTML = `<span class="zone-dot" style="background:${zone.accentHex}"></span><span>${zone.name}</span><span class="zone-diff-pill" style="border-color:${zone.accentHex};color:${zone.accentHex}">${zone.difficultyLabel}</span><span class="zone-range">Lv ${startLv}–${endLv} · ${minKmh}–${maxKmh} km/h</span>`;
      section.appendChild(header);

      const grid = document.createElement('div');
      grid.className = 'level-grid';

      for (let lv = startLv; lv <= endLv; lv++) {
        const unlocked = lv <= records.highestUnlockedLevel;
        const done = completed.has(lv);
        const isBossLv = lv === TOTAL_LEVELS;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `lv-cell${unlocked ? ' unlocked' : ' locked'}${done ? ' done' : ''}${lv === activeLevel ? ' current' : ''}${isBossLv ? ' boss-level' : ''}`;
        btn.disabled = !unlocked;
        const mark = isBossLv ? (done ? '👑' : unlocked ? '❄️' : '🔒') : done ? '★' : unlocked ? '▸' : '🔒';
        btn.innerHTML = `<span class="lv-num">${lv}</span><span class="lv-mark">${mark}</span>`;
        if (unlocked) {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.closeLevelModal();
            this.callbacks.onSelectLevel(lv);
          });
        }
        grid.appendChild(btn);
      }

      section.appendChild(grid);
      this.levelGridHost.appendChild(section);
    }
  }

  public showCallout(text: string, variant: 'gold' | 'cyan' | 'ice' | 'crimson' = 'cyan'): void {
    const el = document.createElement('div');
    el.className = `callout-pill callout-${variant}`;
    el.textContent = text;
    this.calloutHost.appendChild(el);
    // Keep max 3 simultaneous callouts so HUD stays clean
    while (this.calloutHost.children.length > 3) {
      this.calloutHost.firstElementChild?.remove();
    }
    window.setTimeout(() => {
      el.remove();
    }, 1150);
  }

  public showTrickPopup(
    title: string,
    subtitle: string,
    tier: 'standard' | 'big' | 'mega' = 'standard',
  ): void {
    if (this.trickTimeoutId !== null) {
      window.clearTimeout(this.trickTimeoutId);
      this.trickTimeoutId = null;
    }
    this.trickHost.innerHTML = '';

    const el = document.createElement('div');
    el.className = `trick-popup trick-tier-${tier}`;

    const nameEl = document.createElement('div');
    nameEl.className = 'trick-name';
    nameEl.textContent = title;

    const subEl = document.createElement('div');
    subEl.className = 'trick-sub';
    subEl.textContent = subtitle;

    el.appendChild(nameEl);
    el.appendChild(subEl);
    this.trickHost.appendChild(el);

    this.trickTimeoutId = window.setTimeout(() => {
      el.remove();
      this.trickTimeoutId = null;
    }, 1450);
  }

  public sync(state: GameStateSnapshot, records: PersistedRecords): void {
    this.cachedRecords = records;

    // Screen visibility transitions
    if (state.screen !== this.lastScreen) {
      this.lastScreen = state.screen;
      this.hudOverlay.classList.toggle('visible', state.screen === 'playing');
      this.gameOverOverlay.classList.toggle('visible', state.screen === 'gameover');

      if (state.screen === 'title') {
        const lvCfg = getLevelConfig(state.level);
        this.titleLevelTag.textContent = `55 ALPINE LEVELS · ${lvCfg.zone.name.toUpperCase()} · ULTRA 3D`;
        this.btnStart.textContent = `PLAY LEVEL ${state.level} ▸`;
        this.titleBestVal.textContent = ytPlayables.formatNumber(records.bestScore);
        this.titleBestDist.textContent = `${ytPlayables.formatNumber(records.bestDistance)}m`;
        this.titleBestTrick.textContent = ytPlayables.formatNumber(records.bestTrickAttackScore);
        this.titleBestGhost.textContent =
          state.ghostBestTime !== null
            ? formatGhostTime(state.ghostBestTime)
            : records.bestGhostTime !== null
              ? formatGhostTime(records.bestGhostTime)
              : '--';
        this.rebuildLevelGrid(records, state.level);
      } else if (state.screen === 'levelcomplete') {
        const isFinal = state.level >= TOTAL_LEVELS;
        this.lcNewBestBadge.classList.remove('visible');
        this.lcStat1Lbl.textContent = 'Score';

        if (state.ghostRaceMode) {
          this.lcStat1Lbl.textContent = 'Finish Time';
          this.lcStat2Lbl.textContent = 'Best Time';
          this.lcStat3Lbl.textContent = 'Score';
          this.byId('btn-lc-replay').style.display = 'none';
          if (state.ghostIsBenchmarkRun) {
            this.lcTitle.textContent = 'BENCHMARK SET!';
            this.lcSubtitle.textContent = 'First Ghost Saved · Race against your ghost next run!';
            this.lcNewBestBadge.textContent = '👻 FIRST PERSONAL BEST SAVED!';
            this.lcNewBestBadge.classList.add('visible');
            this.lcNextBtn.textContent = 'RACE GHOST ▸';
          } else if (state.ghostNewPersonalBest) {
            this.lcTitle.textContent = 'NEW PERSONAL BEST!';
            const gain = Math.abs(state.ghostSplitSeconds ?? 0);
            this.lcSubtitle.textContent =
              gain > 0.005
                ? `Outraced your Ghost by +${gain.toFixed(2)}s!`
                : 'Fastest Alpine Ghost Sprint time!';
            this.lcNewBestBadge.textContent = '★ NEW PERSONAL BEST!';
            this.lcNewBestBadge.classList.add('visible');
            this.lcNextBtn.textContent = 'RACE NEW GHOST ▸';
          } else {
            this.lcTitle.textContent = 'GHOST RACE COMPLETE!';
            const behind = Math.abs(state.ghostSplitSeconds ?? 0);
            this.lcSubtitle.textContent = `Finished -${behind.toFixed(2)}s behind your Personal Best Ghost`;
            this.lcNextBtn.textContent = 'RACE GHOST AGAIN ▸';
          }
        } else if (state.trickAttackMode) {
          this.lcTitle.textContent = state.isNewBest ? 'NEW TRICK RECORD!' : 'TRICK ATTACK COMPLETE!';
          this.lcSubtitle.textContent = `Best Chain x${state.trickAttackBestChain.toFixed(1).replace(/\.0$/, '')} · Max Combo x${state.maxCombo}`;
          this.lcNextBtn.textContent = 'PLAY AGAIN ▸';
          this.byId('btn-lc-replay').style.display = 'none';
          this.lcStat2Lbl.textContent = 'Trick Best';
          this.lcStat3Lbl.textContent = 'Stunts Landed';
        } else if (state.avalancheEscapeMode) {
          this.lcTitle.textContent = 'AVALANCHE ESCAPED!';
          this.lcSubtitle.textContent = `Outran the Snow Wall · ${state.avalancheEscapeCheckpointsCleared}/${state.avalancheEscapeTotalCheckpoints} Checkpoints Cleared!`;
          this.lcNextBtn.textContent = 'ESCAPE AGAIN ▸';
          this.byId('btn-lc-replay').style.display = 'none';
          this.lcStat2Lbl.textContent = 'Escape Best';
          this.lcStat3Lbl.textContent = 'Checkpoints';
        } else if (state.bossMode) {
          this.lcTitle.textContent = 'RESCUED! AVALANCHE OUTRUN!';
          this.lcSubtitle.textContent = 'Air-lifted clear by the Rescue Chopper!';
          this.lcNextBtn.textContent = 'PLAY AGAIN ▸';
          this.byId('btn-lc-replay').style.display = 'none';
          this.lcStat2Lbl.textContent = 'Gifts';
          this.lcStat3Lbl.textContent = 'Close Calls';
        } else if (isFinal) {
          this.lcTitle.textContent = 'SUMMIT CONQUERED!';
          this.lcSubtitle.textContent = 'Air-lifted clear & mastered all 55 slopes!';
          this.lcNextBtn.textContent = 'PLAY LEVEL 1';
          this.byId('btn-lc-replay').style.display = '';
          this.lcStat2Lbl.textContent = 'Gifts';
          this.lcStat3Lbl.textContent = 'Close Calls';
        } else {
          this.lcTitle.textContent = `LEVEL ${state.level} CLEAR!`;
          this.lcSubtitle.textContent = state.isMajorCheckpointLevel
            ? `${state.zoneName} · Major Checkpoint Cleared! Bonus Avalanche Escape Ready!`
            : `${state.zoneName} · Finish Arch Reached`;
          this.lcNextBtn.textContent = `LEVEL ${state.level + 1} ▸`;
          this.byId('btn-lc-replay').style.display = '';
          this.lcStat2Lbl.textContent = 'Gifts';
          this.lcStat3Lbl.textContent = 'Close Calls';
        }

        // Show Bonus Avalanche Escape CTA after clearing a major campaign checkpoint level
        const showBonusEscape =
          !state.ghostRaceMode &&
          !state.trickAttackMode &&
          !state.bossMode &&
          !state.avalancheEscapeMode &&
          state.isMajorCheckpointLevel;
        this.lcEscapeBtn.style.display = showBonusEscape ? '' : 'none';

        // Show Ghost Glow quick-picker on Ghost Race finish screen
        this.lcGhostGlowStrip.classList.toggle('visible', state.ghostRaceMode);
        if (state.ghostRaceMode) {
          this.rebuildGhostGlowSwatches(state.equippedGhostGlow);
        }

        // Celebrate any newly unlocked custom helmets or sled paint jobs
        const hasUnlocks = state.newlyUnlockedGear.length > 0;
        this.lcUnlocks.classList.toggle('visible', hasUnlocks);
        this.lcUnlockChips.innerHTML = '';
        if (hasUnlocks) {
          for (const item of state.newlyUnlockedGear) {
            const chip = document.createElement('span');
            chip.className = 'unlock-chip';
            chip.textContent = `${item.icon} ${item.name}`;
            this.lcUnlockChips.appendChild(chip);
          }
        }
        this.lcGarageBtn.style.display = state.bossMode || hasUnlocks ? '' : 'none';

        if (state.ghostRaceMode) {
          this.lcScore.textContent = formatGhostTime(state.ghostElapsed);
          this.lcGifts.textContent =
            state.ghostBestTime !== null ? formatGhostTime(state.ghostBestTime) : formatGhostTime(state.ghostElapsed);
          this.lcCloseCalls.textContent = ytPlayables.formatNumber(state.score);
        } else {
          this.lcScore.textContent = ytPlayables.formatNumber(state.score);
          if (state.trickAttackMode) {
            this.lcGifts.textContent = ytPlayables.formatNumber(state.bestTrickAttackScore);
            this.lcCloseCalls.textContent = String(state.trickAttackStunts);
          } else if (state.avalancheEscapeMode) {
            this.lcGifts.textContent = ytPlayables.formatNumber(state.bestAvalancheEscapeScore);
            this.lcCloseCalls.textContent = `${state.avalancheEscapeCheckpointsCleared}/${state.avalancheEscapeTotalCheckpoints}`;
          } else {
            this.lcGifts.textContent = String(state.gifts);
            this.lcCloseCalls.textContent = String(state.closeCalls);
          }
        }
        this.rebuildLevelGrid(records, Math.min(TOTAL_LEVELS, state.level + 1));
      } else if (state.screen === 'gameover') {
        this.goAdNotice.textContent = '';
        if (state.crashCause === 'avalanche') {
          this.goTitle.textContent = 'ENGULFED!';
          this.goCause.textContent = state.avalancheEscapeMode
            ? 'Swallowed by the Collapsing Snow Wall!'
            : 'Swallowed by the Giant Avalanche!';
        } else if (state.crashCause === 'chasm') {
          this.goTitle.textContent = 'CHASM DROP!';
          this.goCause.textContent = 'Plunged off a Collapsing Ice Bridge!';
        } else if (state.crashCause === 'fallen_pine') {
          this.goTitle.textContent = 'WIPEOUT!';
          this.goCause.textContent = 'Clipped a Fallen Pine Trunk!';
        } else if (state.crashCause === 'animal') {
          this.goTitle.textContent = 'WILDLIFE TANGLE!';
          this.goCause.textContent = 'Startled by a Leaping Woodland Animal!';
        } else if (state.crashCause === 'bail') {
          this.goTitle.textContent = 'STUNT BAIL!';
          this.goCause.textContent = 'Landed Upside-Down Mid-Flip!';
        } else {
          this.goTitle.textContent = 'WIPEOUT!';
          this.goCause.textContent =
            state.crashCause === 'tree' ? 'Clipped a Snow-Dusted Pine!' : 'Tumbled by a Rolling Snowball!';
        }
        this.goScore.textContent = ytPlayables.formatNumber(state.score);
        this.goBest.textContent = state.ghostRaceMode && state.ghostBestTime !== null
          ? formatGhostTime(state.ghostBestTime)
          : ytPlayables.formatNumber(
              state.trickAttackMode
                ? state.bestTrickAttackScore
                : state.avalancheEscapeMode
                  ? state.bestAvalancheEscapeScore
                  : state.bestScore,
            );
        if (state.ghostRaceMode) {
          this.goProgressLbl.textContent = 'Ghost Slope';
          this.goProgress.textContent = `${Math.round(state.levelProgress * 100)}% · ${formatGhostTime(state.ghostElapsed)}`;
        } else if (state.trickAttackMode) {
          this.goProgressLbl.textContent = 'Stunts';
          this.goProgress.textContent = `${state.trickAttackStunts} Landed · ${Math.ceil(state.trickAttackTimeRemaining)}s left`;
        } else if (state.avalancheEscapeMode) {
          this.goProgressLbl.textContent = 'Escape Gate';
          this.goProgress.textContent = `${Math.round(state.levelProgress * 100)}% · CP ${state.avalancheEscapeCheckpointsCleared}/${state.avalancheEscapeTotalCheckpoints}`;
        } else if (state.endlessMode) {
          this.goProgressLbl.textContent = 'Distance';
          this.goProgress.textContent = `${ytPlayables.formatNumber(state.distance)}m · Best ${ytPlayables.formatNumber(state.bestDistance)}m`;
        } else {
          this.goProgressLbl.textContent = 'Reached';
          this.goProgress.textContent = state.bossMode
            ? `${Math.round(state.levelProgress * 100)}% of Boss Chase`
            : `${Math.round(state.levelProgress * 100)}% of Level ${state.level}`;
        }
        this.goNewBestBadge.classList.toggle('visible', state.isNewBest);
        this.rebuildLevelGrid(records, state.level);
      }
    }

    // Keep title & victory overlays tucked away while Garage 3D preview or Sponsors modal is open
    this.titleOverlay.classList.toggle(
      'visible',
      state.screen === 'title' && !this.garageModalOpen && !this.sponsorsModalOpen,
    );
    this.levelCompleteOverlay.classList.toggle(
      'visible',
      state.screen === 'levelcomplete' && !this.garageModalOpen,
    );

    // Title sponsor progress button label & Graphics quality toggle buttons
    this.btnTitleSponsors.textContent =
      state.dailyChallengesCompletedCount >= state.dailyChallengesTotal
        ? `🏆 SPONSORS ✓`
        : `🏆 SPONSORS (${state.dailyChallengesCompletedCount}/${state.dailyChallengesTotal})`;

    const isUltra = state.graphicsQuality === 'ultra';
    const gfxLabel = isUltra ? '✨ GRAPHICS: ULTRA' : '⚡ GRAPHICS: HIGH';
    this.btnTitleGraphics.textContent = gfxLabel;
    this.btnPauseGraphics.textContent = gfxLabel;
    if (state.screen === 'title') {
      const lvCfg = getLevelConfig(state.level);
      this.titleLevelTag.textContent = `55 ALPINE LEVELS · ${lvCfg.zone.name.toUpperCase()} · ${isUltra ? '8K ULTRA 3D' : 'HIGH 3D'}`;
    }

    // Pause overlay
    this.pauseOverlay.classList.toggle(
      'visible',
      state.screen === 'playing' &&
        state.paused &&
        !this.levelModalOpen &&
        !this.garageModalOpen &&
        !this.sponsorsModalOpen,
    );

    // Music & Master Mute button icons
    this.hudMusicBtn.textContent = state.musicEnabled ? '🎵' : '🎵';
    this.hudMusicBtn.classList.toggle('music-off', !state.musicEnabled || state.effectiveMuted);
    this.hudMusicBtn.setAttribute(
      'aria-label',
      state.musicEnabled ? 'Mute DJ music' : 'Enable DJ music',
    );
    this.hudMuteBtn.textContent = state.effectiveMuted ? '🔇' : '🔊';
    this.hudMuteBtn.setAttribute('aria-label', state.effectiveMuted ? 'Unmute audio' : 'Mute audio');

    // Live HUD counters
    if (state.screen === 'playing') {
      this.hudProgressFill.classList.toggle('trick-attack-bar', state.trickAttackMode);
      this.hudProgressFill.classList.toggle('ghost-race-bar', state.ghostRaceMode);
      this.hudProgressFill.classList.toggle('avalanche-escape-bar', state.avalancheEscapeMode);
      if (state.ghostRaceMode) {
        this.hudProgressText.classList.remove('timer-low');
        this.hudLevelLabel.textContent = '👻 GHOST RACE';
        this.hudZoneLabel.textContent =
          state.ghostBestTime !== null
            ? `PB ${formatGhostTime(state.ghostBestTime)}`
            : 'Benchmark Run · Setting PB';
        const pct = Math.max(0, Math.min(100, state.levelProgress * 100));
        this.hudProgressFill.style.width = `${pct.toFixed(1)}%`;
        this.hudProgressText.textContent = formatGhostTime(state.ghostElapsed);
      } else if (state.avalancheEscapeMode) {
        this.hudLevelLabel.textContent = '🌊 AVALANCHE ESCAPE';
        const cpLeft =
          state.avalancheEscapeCheckpointsCleared < state.avalancheEscapeTotalCheckpoints;
        const cpTimerText = cpLeft
          ? state.avalancheEscapeWallSurging
            ? 'WALL SURGING!'
            : `⏱ ${state.avalancheEscapeCheckpointTimer.toFixed(1)}s`
          : 'FINAL SPRINT!';
        this.hudZoneLabel.textContent = `CP ${state.avalancheEscapeCheckpointsCleared}/${state.avalancheEscapeTotalCheckpoints} · ${cpTimerText}`;
        const pct = Math.max(0, Math.min(100, state.levelProgress * 100));
        this.hudProgressFill.style.width = `${pct.toFixed(1)}%`;
        const remain = Math.max(0, Math.round(state.levelTargetDistance - state.distance));
        this.hudProgressText.textContent = `${remain}m`;
        this.hudProgressText.classList.toggle(
          'timer-low',
          cpLeft && (state.avalancheEscapeWallSurging || state.avalancheEscapeCheckpointTimer <= 3.5),
        );
      } else if (state.trickAttackMode) {
        this.hudLevelLabel.textContent = '⚡ TRICK ATTACK';
        const bestTrick = Math.max(records.bestTrickAttackScore, state.score);
        this.hudZoneLabel.textContent = `Best ${ytPlayables.formatNumber(bestTrick)} · ${state.trickAttackStunts} Stunts`;
        const secs = Math.max(0, Math.ceil(state.trickAttackTimeRemaining));
        const mins = Math.floor(secs / 60);
        const remSecs = secs % 60;
        const pct = Math.max(
          0,
          Math.min(100, (state.trickAttackTimeRemaining / Math.max(1, state.trickAttackDuration)) * 100),
        );
        this.hudProgressFill.style.width = `${pct.toFixed(1)}%`;
        this.hudProgressText.textContent = `${mins}:${remSecs < 10 ? '0' : ''}${remSecs}`;
        this.hudProgressText.classList.toggle('timer-low', secs <= 10);
      } else if (state.endlessMode) {
        this.hudProgressText.classList.remove('timer-low');
        this.hudLevelLabel.textContent = 'ENDLESS RUN';
        const bestDistDisplay = Math.max(records.bestDistance, state.distance);
        this.hudZoneLabel.textContent = `${state.zoneName} · Best ${ytPlayables.formatNumber(bestDistDisplay)}m`;
        const milestonePct = ((state.distance % 250) / 250) * 100;
        this.hudProgressFill.style.width = `${milestonePct.toFixed(1)}%`;
        this.hudProgressText.textContent = `${ytPlayables.formatNumber(state.distance)}m`;
      } else {
        this.hudProgressText.classList.remove('timer-low');
        const lvCfg = getLevelConfig(state.level);
        this.hudLevelLabel.textContent = state.bossMode
          ? 'BOSS CHASE'
          : `LV ${state.level} / ${state.totalLevels}`;
        this.hudZoneLabel.textContent = state.bossMode
          ? 'Giant Avalanche'
          : `${state.zoneName} · ${lvCfg.zone.difficultyLabel}`;
        const pct = Math.max(0, Math.min(100, state.levelProgress * 100));
        this.hudProgressFill.style.width = `${pct.toFixed(1)}%`;
        const remain = Math.max(0, Math.round(state.levelTargetDistance - state.distance));
        this.hudProgressText.textContent = state.rescueActive ? 'RESCUE!' : `${remain}m`;
      }

      // Live Ghost Race Split / Gap Indicator
      this.hudGhostSplit.classList.toggle('visible', state.ghostRaceMode);
      if (state.ghostRaceMode) {
        if (state.ghostActive && state.ghostSplitSeconds !== null) {
          const isAhead = state.ghostSplitSeconds >= 0;
          this.hudGhostSplit.classList.toggle('ahead', isAhead);
          this.hudGhostSplit.classList.toggle('behind', !isAhead);
          this.hudGhostSplit.classList.remove('benchmark');
          this.hudGhostSplitVal.textContent = formatSplitDelta(state.ghostSplitSeconds);
          this.hudGhostSplitTag.textContent = isAhead ? 'AHEAD OF GHOST' : 'BEHIND GHOST';
        } else {
          this.hudGhostSplit.classList.remove('ahead', 'behind');
          this.hudGhostSplit.classList.add('benchmark');
          this.hudGhostSplitVal.textContent = '👻 BENCHMARK RUN';
          this.hudGhostSplitTag.textContent = 'SETTING FIRST PB';
        }
      }

      const kmh = Math.round(state.speed * 3.6);
      this.hudSpeedVal.textContent = `${kmh}`;
      this.hudSpeedVal.classList.toggle('turbo', state.isBoosted);
      this.hudSpeedVal.classList.toggle('fast', !state.isBoosted && kmh >= 130);
      this.hudScoreVal.textContent = ytPlayables.formatNumber(state.score);
      this.hudGiftsVal.textContent = String(state.gifts);

      // Combo trick multiplier badge & decay bar
      const comboActive = state.comboCount > 0 && state.comboTimer > 0 && !state.rescueActive;
      this.hudComboCard.classList.toggle('visible', comboActive);
      this.hudComboCard.classList.toggle('festive', comboActive && state.comboMultiplier >= 10);
      if (comboActive) {
        this.hudComboMult.textContent = `x${state.comboMultiplier}`;
        this.hudComboTrick.textContent = state.lastTrickLabel ?? 'TRICK STREAK';
        const comboPct = Math.max(
          0,
          Math.min(100, (state.comboTimer / Math.max(0.1, state.comboMaxTime)) * 100),
        );
        this.hudComboFill.style.width = `${comboPct.toFixed(1)}%`;
        const showDj = state.musicEnabled && !state.effectiveMuted && state.djMusicTier >= 1;
        this.hudDjPill.classList.toggle('visible', showDj);
        this.hudDjPill.classList.toggle('drop', state.djMusicTier === 2);
        if (showDj) {
          this.hudDjPill.textContent =
            state.djMusicTier === 2 ? `🎧 BASS DROP · ${state.djBpm} BPM` : `🎧 SYNTH BUILD`;
        }
        if (state.comboCount !== this.lastComboCount) {
          this.lastComboCount = state.comboCount;
          this.hudComboCard.classList.remove('pulse');
          void this.hudComboCard.offsetWidth;
          this.hudComboCard.classList.add('pulse');
        }
      } else {
        this.hudDjPill.classList.remove('visible', 'drop');
        this.lastComboCount = 0;
      }

      // Avalanche pursuit meter (shared between Boss Chase Giant Snowball & Avalanche Escape Collapsing Snow Wall)
      const pursuitActive = (state.avalancheActive || state.avalancheEscapeMode) && !state.rescueActive;
      this.hudAvalancheBar.classList.toggle('visible', pursuitActive);
      if (pursuitActive) {
        const isWall = state.avalancheEscapeMode;
        const danger = Math.max(0, Math.min(1, isWall ? state.avalancheWallDanger : state.avalancheDanger));
        const gapMeters = Math.max(0, Math.round(isWall ? state.avalancheWallGap : state.avalancheGap));
        this.hudAvalancheTitle.textContent = isWall ? '🌊 COLLAPSING SNOW WALL' : '🏔 GIANT AVALANCHE';
        this.hudAvalancheBall.textContent = isWall ? '🌊' : '❄️';
        this.hudAvalancheBar.classList.toggle('danger', danger >= 0.62);
        this.hudAvalancheDist.textContent =
          danger >= 0.68 ? `DANGER! ${gapMeters}m` : `${gapMeters}m BEHIND`;
        const barPct = Math.max(6, Math.min(96, 8 + danger * 86));
        this.hudAvalancheFill.style.width = `${barPct.toFixed(1)}%`;
        this.hudAvalancheBall.style.left = `${barPct.toFixed(1)}%`;
      }

      // Dynamic blizzard weather banner
      const showBlizzard =
        !state.rescueActive &&
        (state.weatherState === 'incoming' ||
          state.weatherState === 'blizzard' ||
          state.blizzardIntensity > 0.25);
      this.hudBlizzardBanner.classList.toggle('visible', showBlizzard);
      if (showBlizzard) {
        this.hudBlizzardBanner.textContent =
          state.weatherState === 'incoming'
            ? '🌨 BLIZZARD INCOMING!'
            : '🌨 BLIZZARD · LOW VISIBILITY';
      }

      // Higher-level dynamic micro-weather banner (Snow Flurry / Rolling Fog Patch)
      const showDynamicWeather =
        !state.rescueActive && !showBlizzard && state.dynamicWeatherLabel !== null;
      this.hudWeatherBanner.classList.toggle('visible', showDynamicWeather);
      if (showDynamicWeather && state.dynamicWeatherLabel) {
        this.hudWeatherBanner.textContent = state.dynamicWeatherLabel;
      }

      // Turbo boost status bar
      this.hudTurboBanner.classList.toggle('visible', state.isBoosted && !state.rescueActive);
      if (state.isBoosted) {
        const boostPct = Math.max(0, Math.min(100, (state.boostRemaining / 5.0) * 100));
        this.hudTurboFill.style.width = `${boostPct.toFixed(1)}%`;
      }

      // Invincible Snow Plough Shield status bar
      this.hudPloughBanner.classList.toggle('visible', state.isPloughActive && !state.rescueActive);
      if (state.isPloughActive) {
        const ploughPct = Math.max(0, Math.min(100, (state.ploughRemaining / 7.5) * 100));
        this.hudPloughFill.style.width = `${ploughPct.toFixed(1)}%`;
      }

      // Magnetic Gift Puller status bar
      this.hudMagnetBanner.classList.toggle('visible', state.isMagnetActive && !state.rescueActive);
      if (state.isMagnetActive) {
        const magPct = Math.max(0, Math.min(100, (state.magnetRemaining / 8.0) * 100));
        this.hudMagnetFill.style.width = `${magPct.toFixed(1)}%`;
      }

      // Airborne stunt prompt & live trick chain indicator (avoid overlapping avalanche bar)
      const showStuntPrompt = state.isAirborne && !state.rescueActive && !pursuitActive;
      this.hudStuntPrompt.classList.toggle('visible', showStuntPrompt);
      if (showStuntPrompt) {
        const zoneTag = state.inStuntZone ? `🪵 ${state.stuntZoneMultiplier}x STUNT ZONE · ` : '';
        if (state.airTrickSummary) {
          this.hudStuntPrompt.classList.add('active-trick');
          const chainTag =
            state.airChainMultiplier > 1
              ? ` · x${state.airChainMultiplier.toFixed(1).replace(/\.0$/, '')} CHAIN`
              : '';
          const ptsTag =
            state.airPendingPoints > 0
              ? ` (+${ytPlayables.formatNumber(state.airPendingPoints)})`
              : '';
          this.hudStuntPrompt.textContent = `${zoneTag}★ ${state.airTrickSummary}${chainTag}${ptsTag}`;
        } else if (state.inStuntZone) {
          this.hudStuntPrompt.classList.add('active-trick');
          this.hudStuntPrompt.textContent = isCoarsePointer()
            ? `${zoneTag}SWIPE ↑↓ FLIP · DRAG ←→ SPIN`
            : `${zoneTag}W/S FLIP · A/D SPIN · SPACE GRAB`;
        } else {
          this.hudStuntPrompt.classList.remove('active-trick');
          this.hudStuntPrompt.textContent = isCoarsePointer()
            ? 'SWIPE ↑↓ FLIP · DRAG ←→ SPIN'
            : 'W/S FLIP · A/D SPIN · SPACE GRAB';
        }
      }

      // Slippery ice warning badge
      this.hudIceBanner.classList.toggle(
        'visible',
        state.onIce && !state.isBoosted && !state.isPloughActive && !state.isAirborne && !state.rescueActive,
      );

      // Subtle atmospheric vignettes for slow-mo, turbo/plough, blizzard/flurry/fog & avalanche danger
      const slowAlpha = state.timeScale < 0.92 ? Math.min(1, (0.95 - state.timeScale) * 1.45) : 0;
      this.slowMoVignette.style.opacity = slowAlpha.toFixed(2);
      this.turboVignette.style.opacity =
        (state.isBoosted || state.isPloughActive) && !state.rescueActive ? '0.85' : '0';
      const weatherVig = Math.max(
        state.blizzardIntensity * 0.78,
        state.flurryIntensity * 0.44,
        state.fogPatchIntensity * 0.56,
      );
      this.blizzardVignette.style.opacity = weatherVig.toFixed(2);
      const effectiveAvDanger = state.avalancheEscapeMode ? state.avalancheWallDanger : state.avalancheDanger;
      const avAlpha =
        !state.rescueActive && pursuitActive && effectiveAvDanger > 0.35
          ? Math.min(0.92, (effectiveAvDanger - 0.35) * 1.38)
          : 0;
      this.avalancheVignette.style.opacity = avAlpha.toFixed(2);
    } else {
      this.hudGhostSplit.classList.remove('visible');
      this.hudComboCard.classList.remove('visible');
      this.hudBlizzardBanner.classList.remove('visible');
      this.hudWeatherBanner.classList.remove('visible');
      this.hudMagnetBanner.classList.remove('visible');
      this.hudPloughBanner.classList.remove('visible');
      this.hudStuntPrompt.classList.remove('visible');
      this.hudAvalancheBar.classList.remove('visible');
      this.trickHost.innerHTML = '';
      if (this.trickTimeoutId !== null) {
        window.clearTimeout(this.trickTimeoutId);
        this.trickTimeoutId = null;
      }
      this.lastComboCount = 0;
      this.slowMoVignette.style.opacity = '0';
      this.turboVignette.style.opacity = '0';
      this.blizzardVignette.style.opacity = '0';
      this.avalancheVignette.style.opacity = '0';
    }
  }
}
