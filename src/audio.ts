import { Howl, Howler } from 'howler';

export type SfxKey =
  | 'gift'
  | 'gift_gold'
  | 'nearmiss'
  | 'tree_nearmiss'
  | 'boost_start'
  | 'smash'
  | 'ice_scrape'
  | 'crash'
  | 'carve'
  | 'click'
  | 'level_complete'
  | 'jump'
  | 'land'
  | 'combo'
  | 'avalanche_roar'
  | 'avalanche_engulf'
  | 'flip_complete'
  | 'bail_wobble'
  | 'animal_warn'
  | 'magnet_pickup'
  | 'plough_pickup'
  | 'air_whoosh'
  | 'grab_lock'
  | 'stunt_cheer'
  | 'firework'
  | 'bouncy_save'
  | 'sponsor_clear';

export class WinterAudio {
  private bgm: Howl | null = null;
  private snowLoop: Howl | null = null;
  private blizzardLoop: Howl | null = null;
  private avalancheRoarLoop: Howl | null = null;
  private sfx: Partial<Record<SfxKey, Howl>> = {};
  private unlocked = false;
  private audioPreloaded = false;
  private muted = false;
  private systemAudioEnabled = true;
  private systemPaused = false;
  private adMuted = false;
  private musicEnabled = true;
  private snowPlaying = false;
  private blizzardPlaying = false;
  private avalancheRoarPlaying = false;
  private avalancheRoarVol = 0;
  private avalancheRoarRate = 0.8;
  private avalancheAudioIntensity = 0;
  private lastCarveAt = 0;
  private lastIceScrapeAt = 0;
  private lastIceCrackAt = 0;
  private lastPlayedSfx: SfxKey | null = null;

  // Dynamic Procedural DJ Electronic Synth & Beat Engine (Web Audio API)
  private djMasterGain: GainNode | null = null;
  private djSynthFilter: BiquadFilterNode | null = null;
  private djActive = false;
  private djTier: 0 | 1 | 2 = 0;
  private djCombo = 1;
  private djTimeScale = 1;
  private djTrickAttack = false;
  private djBpm = 126;
  private djStep = 0;
  private djNextNoteTime = 0;
  private djTimerId: number | null = null;
  private djBassDropCount = 0;
  private djLastDropAt = 0;

  // Dynamic Web Audio API Wind Howling & Avalanche Rumble Synthesizer
  private windInitialized = false;
  private windMasterGain: GainNode | null = null;
  private windBreezeFilter: BiquadFilterNode | null = null;
  private windBreezeGain: GainNode | null = null;
  private windHowlFilter: BiquadFilterNode | null = null;
  private windHowlGain: GainNode | null = null;
  private windHowl2Filter: BiquadFilterNode | null = null;
  private windHowl2Gain: GainNode | null = null;
  private windWhistleOsc: OscillatorNode | null = null;
  private windWhistleGain: GainNode | null = null;
  private windNoiseSource: AudioBufferSourceNode | null = null;
  private snowCrunchSource: AudioBufferSourceNode | null = null;
  private snowCrunchFilter: BiquadFilterNode | null = null;
  private snowCrunchGain: GainNode | null = null;
  private snowPackFilter: BiquadFilterNode | null = null;
  private snowPackGain: GainNode | null = null;
  private windLfo1: OscillatorNode | null = null;
  private windLfo1Gain: GainNode | null = null;
  private windLfo2: OscillatorNode | null = null;
  private windLfo2Gain: GainNode | null = null;
  private avalancheRumbleFilter: BiquadFilterNode | null = null;
  private avalancheRumbleGain: GainNode | null = null;
  private avalancheMidFilter: BiquadFilterNode | null = null;
  private avalancheMidGain: GainNode | null = null;
  private avalancheDebrisFilter: BiquadFilterNode | null = null;
  private avalancheDebrisGain: GainNode | null = null;
  private avalancheChurnLfo: OscillatorNode | null = null;
  private avalancheChurnLfoGain: GainNode | null = null;
  private avalancheSubOsc: OscillatorNode | null = null;
  private avalancheSubGain: GainNode | null = null;
  private avalancheSub2Osc: OscillatorNode | null = null;
  private avalancheSub2Filter: BiquadFilterNode | null = null;
  private avalancheSub2Gain: GainNode | null = null;
  private avalancheTremorLfo: OscillatorNode | null = null;
  private avalancheTremorGain: GainNode | null = null;
  private heliMasterGain: GainNode | null = null;
  private heliChopFilter: BiquadFilterNode | null = null;
  private heliChopVca: GainNode | null = null;
  private heliChopLfo: OscillatorNode | null = null;
  private heliChopLfoGain: GainNode | null = null;
  private heliSubOsc: OscillatorNode | null = null;
  private heliSubGain: GainNode | null = null;
  private heliTurbineOsc: OscillatorNode | null = null;
  private heliTurbineGain: GainNode | null = null;
  private helicopterAudioIntensity = 0;
  private windIntensity = 0;
  private snowCrunchIntensity = 0;

  public init(initialMuted: boolean, initialMusicEnabled = true): void {
    this.muted = initialMuted;
    this.musicEnabled = initialMusicEnabled;
    Howler.mute(this.isEffectivelyMuted());

    this.bgm = new Howl({
      src: ['assets/audio/winter_bgm.mp3'],
      loop: true,
      volume: this.musicEnabled ? 0.30 : 0.0,
      preload: false,
    });

    this.snowLoop = new Howl({
      src: ['assets/audio/sfx_snow_loop.wav'],
      loop: true,
      volume: 0.0,
      preload: false,
    });

    this.blizzardLoop = new Howl({
      src: ['assets/audio/sfx_blizzard_wind.wav'],
      loop: true,
      volume: 0.0,
      preload: false,
    });

    this.avalancheRoarLoop = new Howl({
      src: ['assets/audio/sfx_avalanche_roar.wav'],
      loop: true,
      volume: 0.0,
      preload: false,
    });

    this.sfx.gift = new Howl({ src: ['assets/audio/sfx_gift.wav'], volume: 0.62, preload: false });
    this.sfx.gift_gold = new Howl({
      src: ['assets/audio/sfx_gift_gold.wav'],
      volume: 0.88,
      preload: false,
    });
    this.sfx.nearmiss = new Howl({
      src: ['assets/audio/sfx_nearmiss.wav'],
      volume: 0.86,
      preload: false,
    });
    this.sfx.tree_nearmiss = new Howl({
      src: ['assets/audio/sfx_tree_nearmiss.wav'],
      volume: 0.88,
      preload: false,
    });
    this.sfx.boost_start = new Howl({
      src: ['assets/audio/sfx_boost_start.wav'],
      volume: 0.84,
      preload: false,
    });
    this.sfx.smash = new Howl({
      src: ['assets/audio/sfx_smash.wav'],
      volume: 0.86,
      preload: false,
    });
    this.sfx.ice_scrape = new Howl({
      src: ['assets/audio/sfx_ice_scrape.wav'],
      volume: 0.64,
      preload: false,
    });
    this.sfx.crash = new Howl({ src: ['assets/audio/sfx_crash.wav'], volume: 0.78, preload: false });
    this.sfx.carve = new Howl({ src: ['assets/audio/sfx_carve.wav'], volume: 0.28, preload: false });
    this.sfx.click = new Howl({ src: ['assets/audio/sfx_click.wav'], volume: 0.45, preload: false });
    this.sfx.level_complete = new Howl({
      src: ['assets/audio/sfx_level_complete.wav'],
      volume: 0.85,
      preload: false,
    });
    this.sfx.jump = new Howl({ src: ['assets/audio/sfx_jump.wav'], volume: 0.78, preload: false });
    this.sfx.land = new Howl({ src: ['assets/audio/sfx_land.wav'], volume: 0.72, preload: false });
    this.sfx.combo = new Howl({ src: ['assets/audio/sfx_combo.wav'], volume: 0.74, preload: false });
    this.sfx.avalanche_roar = new Howl({
      src: ['assets/audio/sfx_avalanche_roar.wav'],
      volume: 0.92,
      preload: false,
    });
    this.sfx.avalanche_engulf = new Howl({
      src: ['assets/audio/sfx_avalanche_engulf.wav'],
      volume: 0.95,
      preload: false,
    });
    this.sfx.flip_complete = new Howl({
      src: ['assets/audio/sfx_flip_complete.wav'],
      volume: 0.84,
      preload: false,
    });
    this.sfx.bail_wobble = new Howl({
      src: ['assets/audio/sfx_bail_wobble.wav'],
      volume: 0.80,
      preload: false,
    });
    this.sfx.animal_warn = new Howl({
      src: ['assets/audio/sfx_animal_warn.wav'],
      volume: 0.78,
      preload: false,
    });
    this.sfx.magnet_pickup = new Howl({
      src: ['assets/audio/sfx_magnet_pickup.wav'],
      volume: 0.84,
      preload: false,
    });
    this.sfx.plough_pickup = new Howl({
      src: ['assets/audio/sfx_plough_pickup.wav'],
      volume: 0.88,
      preload: false,
    });
  }

  public preloadAll(): void {
    if (this.audioPreloaded) return;
    this.audioPreloaded = true;
    const ensureLoad = (h: Howl | null | undefined): void => {
      if (h && h.state() === 'unloaded') {
        h.load();
      }
    };
    ensureLoad(this.bgm);
    ensureLoad(this.snowLoop);
    ensureLoad(this.blizzardLoop);
    ensureLoad(this.avalancheRoarLoop);
    for (const key of Object.keys(this.sfx) as SfxKey[]) {
      ensureLoad(this.sfx[key]);
    }
  }

  private initWindSynth(): void {
    if (this.windInitialized) return;
    const ctx = Howler.ctx;
    if (!ctx) return;

    try {
      // Build a seamless 4-second pink-weighted noise buffer for organic alpine wind
      const sampleRate = ctx.sampleRate || 44100;
      const length = Math.floor(sampleRate * 4.0);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);

      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
        data[i] = Math.max(-1, Math.min(1, pink));
      }
      // Crossfade loop ends smoothly so there is zero click at wrap
      const fadeSamples = Math.min(2048, Math.floor(length * 0.05));
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / fadeSamples;
        const endIdx = length - fadeSamples + i;
        data[endIdx] = data[endIdx] * (1 - t) + data[i] * t;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      // Master gain for the procedural wind synth (connected to Howler.masterGain when available)
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0, ctx.currentTime);
      const dest: AudioNode = Howler.masterGain ?? ctx.destination;
      masterGain.connect(dest);

      // Layer 1: Broad alpine breeze / rush bandpass
      const breezeFilter = ctx.createBiquadFilter();
      breezeFilter.type = 'bandpass';
      breezeFilter.frequency.setValueAtTime(280, ctx.currentTime);
      breezeFilter.Q.setValueAtTime(1.2, ctx.currentTime);

      const breezeGain = ctx.createGain();
      breezeGain.gain.setValueAtTime(0.0, ctx.currentTime);

      noise.connect(breezeFilter);
      breezeFilter.connect(breezeGain);
      breezeGain.connect(masterGain);

      // Layer 2: Resonant howling gust bandpass
      const howlFilter = ctx.createBiquadFilter();
      howlFilter.type = 'bandpass';
      howlFilter.frequency.setValueAtTime(520, ctx.currentTime);
      howlFilter.Q.setValueAtTime(7.0, ctx.currentTime);

      const howlGain = ctx.createGain();
      howlGain.gain.setValueAtTime(0.0, ctx.currentTime);

      noise.connect(howlFilter);
      howlFilter.connect(howlGain);
      howlGain.connect(masterGain);

      // Layer 2b: Upper harmonic wind-howl overtone (~1.48x fifth) for eerie blizzard & avalanche pressure-front gusts
      const howl2Filter = ctx.createBiquadFilter();
      howl2Filter.type = 'bandpass';
      howl2Filter.frequency.setValueAtTime(780, ctx.currentTime);
      howl2Filter.Q.setValueAtTime(10.5, ctx.currentTime);

      const howl2Gain = ctx.createGain();
      howl2Gain.gain.setValueAtTime(0.0, ctx.currentTime);

      noise.connect(howl2Filter);
      howl2Filter.connect(howl2Gain);
      howl2Gain.connect(masterGain);

      // Layer 3: Subtle crystalline wind whistle oscillator for peak gusts
      const whistleOsc = ctx.createOscillator();
      whistleOsc.type = 'sine';
      whistleOsc.frequency.setValueAtTime(540, ctx.currentTime);

      const whistleGain = ctx.createGain();
      whistleGain.gain.setValueAtTime(0.0, ctx.currentTime);

      whistleOsc.connect(whistleGain);
      whistleGain.connect(masterGain);

      // Layer 3b: Continuous crisp granular snow-crunch & runner carving bed
      const crunchLen = Math.floor(sampleRate * 2.5);
      const crunchBuf = ctx.createBuffer(1, crunchLen, sampleRate);
      const crunchData = crunchBuf.getChannelData(0);
      let prevC = 0;
      for (let i = 0; i < crunchLen; i++) {
        // Combine crisp high-pass white noise with sparse micro-crystal snow-grain crackle spikes
        const w = Math.random() * 2 - 1;
        const hp = w - prevC * 0.65;
        prevC = w;
        const grain = Math.random() < 0.032 ? (Math.random() * 2 - 1) * 1.45 : 0;
        crunchData[i] = Math.max(-1, Math.min(1, hp * 0.42 + grain * 0.58));
      }
      const crunchFade = Math.min(1024, Math.floor(crunchLen * 0.05));
      for (let i = 0; i < crunchFade; i++) {
        const t = i / crunchFade;
        const endIdx = crunchLen - crunchFade + i;
        crunchData[endIdx] = crunchData[endIdx] * (1 - t) + crunchData[i] * t;
      }

      const snowCrunchSource = ctx.createBufferSource();
      snowCrunchSource.buffer = crunchBuf;
      snowCrunchSource.loop = true;

      const snowCrunchFilter = ctx.createBiquadFilter();
      snowCrunchFilter.type = 'bandpass';
      snowCrunchFilter.frequency.setValueAtTime(2200, ctx.currentTime);
      snowCrunchFilter.Q.setValueAtTime(1.35, ctx.currentTime);

      const snowCrunchGain = ctx.createGain();
      snowCrunchGain.gain.setValueAtTime(0.0, ctx.currentTime);

      snowCrunchSource.connect(snowCrunchFilter);
      snowCrunchFilter.connect(snowCrunchGain);
      snowCrunchGain.connect(masterGain);

      // Warm low-mid packed snow compression thrum under hard carves
      const snowPackFilter = ctx.createBiquadFilter();
      snowPackFilter.type = 'bandpass';
      snowPackFilter.frequency.setValueAtTime(340, ctx.currentTime);
      snowPackFilter.Q.setValueAtTime(1.6, ctx.currentTime);

      const snowPackGain = ctx.createGain();
      snowPackGain.gain.setValueAtTime(0.0, ctx.currentTime);

      snowCrunchSource.connect(snowPackFilter);
      snowPackFilter.connect(snowPackGain);
      snowPackGain.connect(masterGain);

      // LFO 1: Slow organic swell modulating breeze & howl cutoff frequencies
      const lfo1 = ctx.createOscillator();
      lfo1.type = 'sine';
      lfo1.frequency.setValueAtTime(0.21, ctx.currentTime);
      const lfo1Gain = ctx.createGain();
      lfo1Gain.gain.setValueAtTime(65, ctx.currentTime);
      lfo1.connect(lfo1Gain);
      lfo1Gain.connect(breezeFilter.frequency);
      lfo1Gain.connect(howlFilter.frequency);
      lfo1Gain.connect(howl2Filter.frequency);

      // LFO 2: Faster gust modulation on the howling resonance & whistle pitch
      const lfo2 = ctx.createOscillator();
      lfo2.type = 'sine';
      lfo2.frequency.setValueAtTime(0.43, ctx.currentTime);
      const lfo2Gain = ctx.createGain();
      lfo2Gain.gain.setValueAtTime(95, ctx.currentTime);
      lfo2.connect(lfo2Gain);
      lfo2Gain.connect(howlFilter.frequency);
      lfo2Gain.connect(howl2Filter.frequency);
      lfo2Gain.connect(whistleOsc.frequency);

      // Layer 4: Procedural Avalanche Boss & Wall Rumble (lowpass rumble + mid snow-wall roar + churning debris + dual sub-bass tremor)
      const avFilter = ctx.createBiquadFilter();
      avFilter.type = 'lowpass';
      avFilter.frequency.setValueAtTime(110, ctx.currentTime);
      avFilter.Q.setValueAtTime(1.8, ctx.currentTime);

      const avGain = ctx.createGain();
      avGain.gain.setValueAtTime(0.0, ctx.currentTime);

      noise.connect(avFilter);
      avFilter.connect(avGain);
      avGain.connect(masterGain);

      // Churning mid-frequency snow & ice debris roar bandpass
      const avMidFilter = ctx.createBiquadFilter();
      avMidFilter.type = 'bandpass';
      avMidFilter.frequency.setValueAtTime(220, ctx.currentTime);
      avMidFilter.Q.setValueAtTime(1.6, ctx.currentTime);

      const avMidGain = ctx.createGain();
      avMidGain.gain.setValueAtTime(0.0, ctx.currentTime);

      noise.connect(avMidFilter);
      avMidFilter.connect(avMidGain);
      avMidGain.connect(masterGain);

      // Upper-mid rolling snow & ice boulder debris crackle modulated by a fast churning LFO
      const avDebrisFilter = ctx.createBiquadFilter();
      avDebrisFilter.type = 'bandpass';
      avDebrisFilter.frequency.setValueAtTime(640, ctx.currentTime);
      avDebrisFilter.Q.setValueAtTime(1.9, ctx.currentTime);

      const avDebrisGain = ctx.createGain();
      avDebrisGain.gain.setValueAtTime(0.0, ctx.currentTime);

      const avChurnLfo = ctx.createOscillator();
      avChurnLfo.type = 'sine';
      avChurnLfo.frequency.setValueAtTime(4.8, ctx.currentTime);
      const avChurnLfoGain = ctx.createGain();
      avChurnLfoGain.gain.setValueAtTime(180, ctx.currentTime);
      avChurnLfo.connect(avChurnLfoGain);
      avChurnLfoGain.connect(avDebrisFilter.frequency);

      snowCrunchSource.connect(avDebrisFilter);
      avDebrisFilter.connect(avDebrisGain);
      avDebrisGain.connect(masterGain);

      const avSubOsc = ctx.createOscillator();
      avSubOsc.type = 'triangle';
      avSubOsc.frequency.setValueAtTime(42, ctx.currentTime);

      const avSubGain = ctx.createGain();
      avSubGain.gain.setValueAtTime(0.0, ctx.currentTime);

      // Secondary detuned sawtooth sub-growl through a deep 92 Hz lowpass for massive snow-wall weight
      const avSub2Osc = ctx.createOscillator();
      avSub2Osc.type = 'sawtooth';
      avSub2Osc.frequency.setValueAtTime(34, ctx.currentTime);
      const avSub2Filter = ctx.createBiquadFilter();
      avSub2Filter.type = 'lowpass';
      avSub2Filter.frequency.setValueAtTime(92, ctx.currentTime);
      avSub2Filter.Q.setValueAtTime(2.2, ctx.currentTime);
      const avSub2Gain = ctx.createGain();
      avSub2Gain.gain.setValueAtTime(0.0, ctx.currentTime);

      avSub2Osc.connect(avSub2Filter);
      avSub2Filter.connect(avSub2Gain);
      avSub2Gain.connect(masterGain);

      // Seismic tremor LFO modulating sub-bass frequency so the giant snowball / snow wall feels like it's rolling & pounding
      const avTremorLfo = ctx.createOscillator();
      avTremorLfo.type = 'sine';
      avTremorLfo.frequency.setValueAtTime(2.6, ctx.currentTime);
      const avTremorGain = ctx.createGain();
      avTremorGain.gain.setValueAtTime(6.0, ctx.currentTime);
      avTremorLfo.connect(avTremorGain);
      avTremorGain.connect(avSubOsc.frequency);
      avTremorGain.connect(avSub2Osc.frequency);

      avSubOsc.connect(avSubGain);
      avSubGain.connect(masterGain);

      // Layer 5: Procedural Rescue Helicopter Rotor Chop & Turbine Thrum
      const heliMasterGain = ctx.createGain();
      heliMasterGain.gain.setValueAtTime(0.0, ctx.currentTime);
      heliMasterGain.connect(masterGain);

      // Blade-slap air chop: lowpass-filtered pink noise amplitude-modulated at blade-pass rate (~12 Hz)
      const heliChopFilter = ctx.createBiquadFilter();
      heliChopFilter.type = 'lowpass';
      heliChopFilter.frequency.setValueAtTime(210, ctx.currentTime);
      heliChopFilter.Q.setValueAtTime(1.5, ctx.currentTime);

      const heliChopVca = ctx.createGain();
      heliChopVca.gain.setValueAtTime(0.45, ctx.currentTime);

      const heliChopLfo = ctx.createOscillator();
      heliChopLfo.type = 'sawtooth';
      heliChopLfo.frequency.setValueAtTime(11.8, ctx.currentTime);
      const heliChopLfoGain = ctx.createGain();
      heliChopLfoGain.gain.setValueAtTime(0.42, ctx.currentTime);
      heliChopLfo.connect(heliChopLfoGain);
      heliChopLfoGain.connect(heliChopVca.gain);

      noise.connect(heliChopFilter);
      heliChopFilter.connect(heliChopVca);
      heliChopVca.connect(heliMasterGain);

      // Deep rotor thrum body resonance
      const heliSubOsc = ctx.createOscillator();
      heliSubOsc.type = 'triangle';
      heliSubOsc.frequency.setValueAtTime(56, ctx.currentTime);
      const heliSubGain = ctx.createGain();
      heliSubGain.gain.setValueAtTime(0.24, ctx.currentTime);
      heliSubOsc.connect(heliSubGain);
      heliSubGain.connect(heliChopVca);

      // Subtle high-pitched rescue turbine whine
      const heliTurbineOsc = ctx.createOscillator();
      heliTurbineOsc.type = 'sine';
      heliTurbineOsc.frequency.setValueAtTime(740, ctx.currentTime);
      const heliTurbineGain = ctx.createGain();
      heliTurbineGain.gain.setValueAtTime(0.018, ctx.currentTime);
      heliTurbineOsc.connect(heliTurbineGain);
      heliTurbineGain.connect(heliMasterGain);

      noise.start();
      snowCrunchSource.start();
      whistleOsc.start();
      lfo1.start();
      lfo2.start();
      avSubOsc.start();
      avSub2Osc.start();
      avChurnLfo.start();
      avTremorLfo.start();
      heliChopLfo.start();
      heliSubOsc.start();
      heliTurbineOsc.start();

      this.windNoiseSource = noise;
      this.snowCrunchSource = snowCrunchSource;
      this.snowCrunchFilter = snowCrunchFilter;
      this.snowCrunchGain = snowCrunchGain;
      this.snowPackFilter = snowPackFilter;
      this.snowPackGain = snowPackGain;
      this.windMasterGain = masterGain;
      this.windBreezeFilter = breezeFilter;
      this.windBreezeGain = breezeGain;
      this.windHowlFilter = howlFilter;
      this.windHowlGain = howlGain;
      this.windHowl2Filter = howl2Filter;
      this.windHowl2Gain = howl2Gain;
      this.windWhistleOsc = whistleOsc;
      this.windWhistleGain = whistleGain;
      this.windLfo1 = lfo1;
      this.windLfo1Gain = lfo1Gain;
      this.windLfo2 = lfo2;
      this.windLfo2Gain = lfo2Gain;
      this.avalancheRumbleFilter = avFilter;
      this.avalancheRumbleGain = avGain;
      this.avalancheMidFilter = avMidFilter;
      this.avalancheMidGain = avMidGain;
      this.avalancheDebrisFilter = avDebrisFilter;
      this.avalancheDebrisGain = avDebrisGain;
      this.avalancheChurnLfo = avChurnLfo;
      this.avalancheChurnLfoGain = avChurnLfoGain;
      this.avalancheSubOsc = avSubOsc;
      this.avalancheSubGain = avSubGain;
      this.avalancheSub2Osc = avSub2Osc;
      this.avalancheSub2Filter = avSub2Filter;
      this.avalancheSub2Gain = avSub2Gain;
      this.avalancheTremorLfo = avTremorLfo;
      this.avalancheTremorGain = avTremorGain;
      this.heliMasterGain = heliMasterGain;
      this.heliChopFilter = heliChopFilter;
      this.heliChopVca = heliChopVca;
      this.heliChopLfo = heliChopLfo;
      this.heliChopLfoGain = heliChopLfoGain;
      this.heliSubOsc = heliSubOsc;
      this.heliSubGain = heliSubGain;
      this.heliTurbineOsc = heliTurbineOsc;
      this.heliTurbineGain = heliTurbineGain;
      this.windInitialized = true;
    } catch {
      // Gracefully fall back to recorded blizzard loop if Web Audio nodes fail.
    }
  }

  public unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    this.preloadAll();
    try {
      if (Howler.ctx && Howler.ctx.state === 'suspended' && !this.isEffectivelyMuted()) {
        void Howler.ctx.resume();
      }
    } catch {
      // Ignore audio context resume errors.
    }
    this.initWindSynth();
    if (this.bgm && !this.bgm.playing()) {
      this.bgm.play();
    }
    this.applyEffectiveMuteState();
  }

  public isEffectivelyMuted(): boolean {
    return this.muted || !this.systemAudioEnabled || this.systemPaused || this.adMuted;
  }

  private applyEffectiveMuteState(): void {
    const effMuted = this.isEffectivelyMuted();
    Howler.mute(effMuted);
    if (this.windMasterGain && Howler.ctx) {
      const now = Howler.ctx.currentTime;
      if (effMuted) {
        this.windMasterGain.gain.setTargetAtTime(0.0, now, 0.03);
        this.heliMasterGain?.gain.setTargetAtTime(0.0, now, 0.03);
      }
    }
    this.syncMusicGains();
    if (effMuted) {
      this.stopDjScheduler();
      try {
        const ctx = Howler.ctx as AudioContext | null;
        if (ctx && (this.systemPaused || this.adMuted) && ctx.state === 'running') {
          void ctx.suspend().catch(() => {});
        }
      } catch {
        // Ignore suspend errors.
      }
    } else if (this.unlocked) {
      try {
        const ctx = Howler.ctx as AudioContext | null;
        if (ctx && ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
      } catch {
        // Ignore resume errors.
      }
      if (this.bgm && !this.bgm.playing()) {
        this.bgm.play();
      }
      if (this.djActive && this.musicEnabled && this.djTimerId === null && Howler.ctx && this.ensureDjBus()) {
        this.djNextNoteTime = Howler.ctx.currentTime + 0.04;
        this.djTimerId = window.setInterval(() => this.pumpDjScheduler(), 32);
      }
    }
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    this.applyEffectiveMuteState();
  }

  public setSystemAudioEnabled(enabled: boolean): void {
    this.systemAudioEnabled = enabled;
    this.applyEffectiveMuteState();
  }

  public isSystemAudioEnabled(): boolean {
    return this.systemAudioEnabled;
  }

  public setSystemPaused(paused: boolean): void {
    this.systemPaused = paused;
    this.applyEffectiveMuteState();
  }

  public setAdPlaying(playing: boolean): void {
    this.adMuted = playing;
    this.applyEffectiveMuteState();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    this.syncMusicGains();
    if (!enabled) {
      this.stopDjScheduler();
    }
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public toggleMusic(): boolean {
    this.setMusicEnabled(!this.musicEnabled);
    return this.musicEnabled;
  }

  public getDjMusicTier(): 0 | 1 | 2 {
    return this.djTier;
  }

  public getDjBassDropCount(): number {
    return this.djBassDropCount;
  }

  public getDjBpm(): number {
    return this.djBpm;
  }

  private ensureDjBus(): boolean {
    const ctx = Howler.ctx;
    if (!ctx) return false;
    if (this.djMasterGain && this.djSynthFilter) return true;
    try {
      const dest: AudioNode = Howler.masterGain ?? ctx.destination;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0, ctx.currentTime);
      master.connect(dest);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1100, ctx.currentTime);
      filter.Q.setValueAtTime(1.4, ctx.currentTime);
      filter.connect(master);

      this.djMasterGain = master;
      this.djSynthFilter = filter;
      return true;
    } catch {
      return false;
    }
  }

  private syncMusicGains(): void {
    const playDj = this.djActive && this.musicEnabled && !this.isEffectivelyMuted();
    if (this.djMasterGain && Howler.ctx) {
      const now = Howler.ctx.currentTime;
      const targetDjGain = playDj ? (this.djTier === 2 ? 0.44 : this.djTier === 1 ? 0.38 : 0.32) : 0.0;
      this.djMasterGain.gain.setTargetAtTime(targetDjGain, now, 0.09);
    }
    if (this.bgm) {
      // Smoothly duck static winter_bgm during runs so procedural DJ synth shines cleanly
      const targetBgm = !this.musicEnabled || this.isEffectivelyMuted() || this.djActive ? 0.0 : 0.28;
      if (Math.abs(this.bgm.volume() - targetBgm) > 0.01) {
        this.bgm.volume(targetBgm);
      }
    }
  }

  private stopDjScheduler(): void {
    if (this.djTimerId !== null) {
      window.clearInterval(this.djTimerId);
      this.djTimerId = null;
    }
  }

  /**
   * Updates the Dynamic Procedural DJ Electronic Synth & Beat Engine.
   * Layering scales with comboMultiplier:
   *  - Tier 0 (1x–2x): Chill atmospheric synth pad + light hi-hat pulse
   *  - Tier 1 (3x–5x): Driving kick/snare beat + arpeggiated synth bassline + rising filter sweep
   *  - Tier 2 (6x+ / 10x): Punchy bass drop + deep sub-bass + energetic lead synth + crisp 16th percussion
   */
  public updateDjMusic(
    active: boolean,
    comboMultiplier: number,
    timeScale: number,
    trickAttackMode = false,
  ): boolean {
    const prevTier = this.djTier;
    const clampedCombo = Math.max(1, Math.floor(comboMultiplier));
    const nextTier: 0 | 1 | 2 = clampedCombo >= 6 ? 2 : clampedCombo >= 3 ? 1 : 0;

    this.djActive = active;
    this.djCombo = clampedCombo;
    this.djTimeScale = Math.max(0.35, Math.min(1.0, timeScale));
    this.djTrickAttack = trickAttackMode;
    this.djTier = active ? nextTier : 0;

    // Tempo gently accelerates with streak & Trick Attack energy
    const baseBpm = trickAttackMode ? 130 : 124;
    const tierBpmBoost = nextTier === 2 ? 8 : nextTier === 1 ? 4 : 0;
    const streakBpmBoost = Math.min(6, Math.max(0, clampedCombo - 6) * 0.75);
    this.djBpm = Math.round((baseBpm + tierBpmBoost + streakBpmBoost) * (0.65 + this.djTimeScale * 0.35));

    let bassDropTriggered = false;
    if (active && nextTier === 2 && prevTier < 2) {
      const nowMs = performance.now();
      if (nowMs - this.djLastDropAt > 1800) {
        this.djLastDropAt = nowMs;
        this.djBassDropCount += 1;
        bassDropTriggered = true;
        if (this.unlocked && this.musicEnabled && !this.isEffectivelyMuted()) {
          this.triggerDjBassDrop();
        }
      }
    }

    if (!active || !this.musicEnabled || this.isEffectivelyMuted() || !this.unlocked) {
      this.syncMusicGains();
      if (!active || !this.musicEnabled) {
        this.stopDjScheduler();
      }
      return bassDropTriggered;
    }

    if (!this.ensureDjBus() || !Howler.ctx || !this.djSynthFilter) {
      return bassDropTriggered;
    }

    // Dynamic rising low-pass filter sweep across 1x -> 5x -> 6x+
    const now = Howler.ctx.currentTime;
    const targetCutoff =
      nextTier === 0
        ? 900 + (clampedCombo - 1) * 280
        : nextTier === 1
          ? 1250 + (clampedCombo - 3) * 780
          : 4400 + Math.min(2600, (clampedCombo - 6) * 420);
    const targetQ = nextTier === 1 ? 2.6 + (clampedCombo - 3) * 0.9 : nextTier === 2 ? 1.8 : 1.1;
    this.djSynthFilter.frequency.setTargetAtTime(targetCutoff, now, 0.14);
    this.djSynthFilter.Q.setTargetAtTime(targetQ, now, 0.14);
    this.syncMusicGains();

    if (this.djTimerId === null) {
      this.djStep = 0;
      this.djNextNoteTime = Howler.ctx.currentTime + 0.04;
      this.djTimerId = window.setInterval(() => this.pumpDjScheduler(), 32);
    }

    return bassDropTriggered;
  }

  private pumpDjScheduler(): void {
    const ctx = Howler.ctx;
    if (!ctx || !this.djActive || !this.musicEnabled || this.isEffectivelyMuted() || !this.djMasterGain || !this.djSynthFilter) {
      return;
    }
    const lookahead = 0.11;
    // Catch up if tab was backgrounded
    if (this.djNextNoteTime < ctx.currentTime - 0.25) {
      this.djNextNoteTime = ctx.currentTime + 0.03;
    }
    while (this.djNextNoteTime < ctx.currentTime + lookahead) {
      this.scheduleDjStep(this.djStep, this.djNextNoteTime);
      const secPer16th = 60 / Math.max(76, this.djBpm) / 4;
      this.djNextNoteTime += secPer16th;
      this.djStep = (this.djStep + 1) % 64;
    }
  }

  private triggerDjBassDrop(): void {
    const ctx = Howler.ctx;
    if (!ctx || !this.ensureDjBus() || !this.djMasterGain) return;
    try {
      const now = ctx.currentTime;
      // 1. Punchy 808 Sub-Bass Impact Drop (120Hz -> 38Hz)
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(124, now);
      sub.frequency.exponentialRampToValueAtTime(38, now + 0.34);
      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.linearRampToValueAtTime(0.62, now + 0.012);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);
      sub.connect(subGain);
      subGain.connect(this.djMasterGain);
      sub.start(now);
      sub.stop(now + 0.58);

      // 2. Crisp white-noise drop burst
      const src = ctx.createBufferSource();
      src.buffer = this.getStuntNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2400, now);
      hp.frequency.exponentialRampToValueAtTime(520, now + 0.32);
      hp.Q.setValueAtTime(1.2, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.32, now + 0.01);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      src.connect(hp);
      hp.connect(nGain);
      nGain.connect(this.djMasterGain);
      src.start(now, 0, 0.38);

      // 3. Energetic supersaw drop chord stab (Am9)
      const stabFreqs = [220, 261.63, 329.63, 493.88];
      for (const freq of stabFreqs) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.085, now + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
        osc.connect(g);
        g.connect(this.djSynthFilter ?? this.djMasterGain);
        osc.start(now);
        osc.stop(now + 0.4);
      }
    } catch {
      // Ignore Web Audio transient errors.
    }
  }

  private scheduleDjStep(step: number, t: number): void {
    const ctx = Howler.ctx;
    if (!ctx || !this.djMasterGain || !this.djSynthFilter) return;
    const bar = Math.floor(step / 16); // 0..3
    const stepInBar = step % 16; // 0..15
    const tier = this.djTier;

    // 4-bar Alpine Electronic progression: Am9 -> Fmaj7 -> Cmaj9 -> G6
    const padChords: number[][] = [
      [220.0, 261.63, 329.63, 493.88],
      [174.61, 220.0, 261.63, 329.63],
      [261.63, 329.63, 392.0, 587.33],
      [196.0, 246.94, 293.66, 329.63],
    ];
    const bassRoots = [55.0, 43.65, 65.41, 49.0]; // A1, F1, C2, G1
    const arpOffsets = [1, 1.5, 2, 1.5, 1, 2, 2.5, 2]; // root, 5th, oct, etc.
    const leadMelody: Array<number | null> = [
      // Bar 0 (Am)
      880, null, 783.99, 659.25, null, 523.25, 659.25, null,
      880, null, 1046.5, null, 783.99, null, 659.25, null,
      // Bar 1 (F)
      698.46, null, 659.25, 523.25, null, 440.0, 523.25, null,
      698.46, null, 880.0, null, 659.25, null, 523.25, null,
      // Bar 2 (C)
      1046.5, null, 987.77, 783.99, null, 659.25, 783.99, null,
      1046.5, null, 1174.66, null, 987.77, null, 783.99, null,
      // Bar 3 (G)
      783.99, null, 659.25, 587.33, null, 493.88, 587.33, null,
      783.99, 880.0, 987.77, null, 880.0, null, 783.99, null,
    ];

    const secPer16th = 60 / Math.max(76, this.djBpm) / 4;

    try {
      // LAYER 0 (All tiers: 1x+): Warm atmospheric synth pad on bar downbeat
      if (stepInBar === 0) {
        const chord = padChords[bar];
        const padDur = secPer16th * 15.5;
        const padLevel = tier === 2 ? 0.042 : tier === 1 ? 0.052 : 0.068;
        for (let i = 0; i < chord.length; i++) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = i % 2 === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(chord[i], t);
          osc.detune.setValueAtTime(i % 2 === 0 ? -5 : 5, t);
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(padLevel, t + 0.16);
          gain.gain.setValueAtTime(padLevel * 0.85, t + padDur * 0.7);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + padDur);
          osc.connect(gain);
          gain.connect(this.djSynthFilter);
          osc.start(t);
          osc.stop(t + padDur + 0.03);
        }
      }

      // LAYER 0 (All tiers: 1x+): Light hi-hat pulse (8th offbeats on Tier 0; crisp 16ths on Tier 2)
      const playHat =
        tier === 2 ? true : tier === 1 ? stepInBar % 2 === 0 : stepInBar % 4 === 2;
      if (playHat) {
        const isOpenHat = tier >= 1 && stepInBar % 4 === 2;
        const hatDur = isOpenHat ? 0.095 : 0.036;
        const hatVol = tier === 2 ? (isOpenHat ? 0.11 : 0.065) : tier === 1 ? 0.075 : 0.048;
        const src = ctx.createBufferSource();
        src.buffer = this.getStuntNoiseBuffer(ctx);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(isOpenHat ? 5800 : 7600, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(hatVol, t + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, t + hatDur);
        src.connect(hp);
        hp.connect(g);
        g.connect(this.djMasterGain);
        src.start(t, (step % 7) * 0.09, hatDur + 0.01);
      }

      // LAYER 1 (Tier 1 & 2: 3x+): Driving 4-on-the-floor kick & snappy snare/clap + arpeggiated synth bassline
      if (tier >= 1) {
        // Kick drum on beats 1, 2, 3, 4 (plus syncopated ghost kick on step 14 in Tier 2)
        if (stepInBar % 4 === 0 || (tier === 2 && stepInBar === 14 && bar === 3)) {
          const kick = ctx.createOscillator();
          const kGain = ctx.createGain();
          kick.type = 'sine';
          kick.frequency.setValueAtTime(tier === 2 ? 158 : 138, t);
          kick.frequency.exponentialRampToValueAtTime(42, t + 0.11);
          const kAmp = tier === 2 ? 0.42 : 0.30;
          kGain.gain.setValueAtTime(0.001, t);
          kGain.gain.linearRampToValueAtTime(kAmp, t + 0.005);
          kGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
          kick.connect(kGain);
          kGain.connect(this.djMasterGain);
          kick.start(t);
          kick.stop(t + 0.18);
        }

        // Snare / electronic clap on beats 2 & 4 (plus rapid snare fill on bar 3 end in Tier 2)
        const isSnareFill = tier === 2 && bar === 3 && stepInBar >= 12 && stepInBar % 2 === 0;
        if (stepInBar === 4 || stepInBar === 12 || isSnareFill) {
          const src = ctx.createBufferSource();
          src.buffer = this.getStuntNoiseBuffer(ctx);
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(1850, t);
          bp.Q.setValueAtTime(1.1, t);
          const sGain = ctx.createGain();
          const sAmp = tier === 2 ? 0.22 : 0.16;
          sGain.gain.setValueAtTime(0.001, t);
          sGain.gain.linearRampToValueAtTime(sAmp, t + 0.004);
          sGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
          src.connect(bp);
          bp.connect(sGain);
          sGain.connect(this.djMasterGain);
          src.start(t, 0.12, 0.14);
        }

        // Rolling arpeggiated synth bassline (sawtooth routed through sweeping djSynthFilter)
        if (stepInBar % 2 === 0 || tier === 2) {
          const root = bassRoots[bar];
          const mult = arpOffsets[stepInBar % arpOffsets.length];
          const bassOsc = ctx.createOscillator();
          const bGain = ctx.createGain();
          bassOsc.type = 'sawtooth';
          bassOsc.frequency.setValueAtTime(root * mult, t);
          const bDur = secPer16th * (tier === 2 ? 0.92 : 1.5);
          const bAmp = tier === 2 ? 0.14 : 0.11;
          bGain.gain.setValueAtTime(0.0001, t);
          bGain.gain.linearRampToValueAtTime(bAmp, t + 0.008);
          bGain.gain.exponentialRampToValueAtTime(0.0001, t + bDur);
          bassOsc.connect(bGain);
          bGain.connect(this.djSynthFilter);
          bassOsc.start(t);
          bassOsc.stop(t + bDur + 0.02);
        }
      }

      // LAYER 2 (Tier 2: 6x+ / 10x+): Deep pumping sub-bass + energetic lead synth melody
      if (tier === 2) {
        // Pumping offbeat sub-bass (gives classic sidechain dance groove around the kick)
        if (stepInBar % 4 === 2 || stepInBar % 4 === 0) {
          const sub = ctx.createOscillator();
          const sGain = ctx.createGain();
          sub.type = 'sine';
          sub.frequency.setValueAtTime(bassRoots[bar], t);
          const isOffbeat = stepInBar % 4 === 2;
          const sDur = secPer16th * 1.9;
          sGain.gain.setValueAtTime(0.0001, t);
          sGain.gain.linearRampToValueAtTime(isOffbeat ? 0.28 : 0.16, t + 0.015);
          sGain.gain.exponentialRampToValueAtTime(0.0001, t + sDur);
          sub.connect(sGain);
          sGain.connect(this.djMasterGain);
          sub.start(t);
          sub.stop(t + sDur + 0.02);
        }

        // Energetic synth lead melody
        const noteFreq = leadMelody[step];
        if (noteFreq) {
          const octaveSparkle = this.djCombo >= 10 && stepInBar % 4 === 0 ? 1.5 : 1.0;
          const lead = ctx.createOscillator();
          const lGain = ctx.createGain();
          lead.type = this.djTrickAttack ? 'square' : 'sawtooth';
          lead.frequency.setValueAtTime(noteFreq * octaveSparkle, t);
          const lDur = secPer16th * 1.75;
          lGain.gain.setValueAtTime(0.0001, t);
          lGain.gain.linearRampToValueAtTime(0.095, t + 0.008);
          lGain.gain.exponentialRampToValueAtTime(0.0001, t + lDur);
          lead.connect(lGain);
          lGain.connect(this.djSynthFilter);
          lead.start(t);
          lead.stop(t + lDur + 0.02);
        }
      }
    } catch {
      // Ignore Web Audio transient errors.
    }
  }

  /** Celebratory sponsor challenge completion & gear unlock synth fanfare */
  public playSponsorCompleteFanfare(): void {
    this.lastPlayedSfx = 'sponsor_clear';
    if (!this.unlocked || this.isEffectivelyMuted() || !Howler.ctx) return;
    try {
      const ctx = Howler.ctx;
      const now = ctx.currentTime;
      const dest: AudioNode = Howler.masterGain ?? ctx.destination;
      const notes = [587.33, 739.99, 880.0, 1174.66, 1479.98];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.055;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === notes.length - 1 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.15, t0 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t0);
        osc.stop(t0 + 0.45);
      }
    } catch {
      // Ignore Web Audio transient errors.
    }
  }

  public getLastPlayedSfx(): SfxKey | null {
    return this.lastPlayedSfx;
  }

  public getWindIntensity(): number {
    return this.windIntensity;
  }

  public getSnowCrunchIntensity(): number {
    return this.snowCrunchIntensity;
  }

  public getAvalancheAudioIntensity(): number {
    return this.avalancheAudioIntensity;
  }

  public getHelicopterAudioIntensity(): number {
    return this.helicopterAudioIntensity;
  }

  public playRescueHook(): void {
    if (!this.unlocked || this.isEffectivelyMuted() || !Howler.ctx) return;
    try {
      const ctx = Howler.ctx;
      const now = ctx.currentTime;
      const dest: AudioNode = Howler.masterGain ?? ctx.destination;

      // Crisp metallic harness latch clank
      const clank = ctx.createOscillator();
      const clankGain = ctx.createGain();
      clank.type = 'triangle';
      clank.frequency.setValueAtTime(620, now);
      clank.frequency.exponentialRampToValueAtTime(190, now + 0.09);
      clankGain.gain.setValueAtTime(0.001, now);
      clankGain.gain.linearRampToValueAtTime(0.24, now + 0.006);
      clankGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      clank.connect(clankGain);
      clankGain.connect(dest);
      clank.start(now);
      clank.stop(now + 0.13);

      // Triumphant rising rescue winch arpeggio
      const notes = [523.25, 659.25, 783.99, 1046.5];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + 0.04 + i * 0.065;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.14, t0 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t0);
        osc.stop(t0 + 0.36);
      }
    } catch {
      // Ignore Web Audio transient errors.
    }
  }

  public updateHelicopterAudio(intensity: number, climbFactor = 0): void {
    const clamped = Math.max(0, Math.min(1, intensity));
    const climb = Math.max(0, Math.min(1, climbFactor));
    this.helicopterAudioIntensity = Math.round(clamped * 1000) / 1000;

    if (!this.unlocked) return;
    if (!this.windInitialized) {
      this.initWindSynth();
    }
    if (
      !this.windInitialized ||
      !Howler.ctx ||
      !this.heliMasterGain ||
      !this.heliChopFilter ||
      !this.heliChopLfo ||
      !this.heliSubOsc ||
      !this.heliTurbineOsc ||
      !this.windMasterGain
    ) {
      return;
    }

    const now = Howler.ctx.currentTime;
    if (this.isEffectivelyMuted() || clamped <= 0.005) {
      this.heliMasterGain.gain.setTargetAtTime(0.0, now, 0.09);
      return;
    }

    // Ensure master bus is open during cinematic extraction even when sled snow loop is stopped
    this.windMasterGain.gain.setTargetAtTime(1.0, now, 0.06);
    const targetGain = 0.08 + Math.pow(clamped, 1.15) * 0.44;
    this.heliMasterGain.gain.setTargetAtTime(targetGain, now, 0.07);
    // Rotor chop speeds up & deepens slightly as the chopper pulls collective to lift the sled
    this.heliChopLfo.frequency.setTargetAtTime(11.4 + climb * 3.4, now, 0.08);
    this.heliChopFilter.frequency.setTargetAtTime(175 + clamped * 110 + climb * 75, now, 0.09);
    this.heliSubOsc.frequency.setTargetAtTime(52 + climb * 12, now, 0.09);
    this.heliTurbineOsc.frequency.setTargetAtTime(710 + climb * 165, now, 0.1);
  }

  public resetLastPlayedSfx(): void {
    this.lastPlayedSfx = null;
  }

  public playIceBridgeCrack(intensity = 1.0): void {
    const nowMs = performance.now();
    if (nowMs - this.lastIceCrackAt < 130) return;
    this.lastIceCrackAt = nowMs;

    // Layer crisp recorded ice scrape with procedural crystalline fracture ping
    this.playSfx('ice_scrape', 1.15 + Math.random() * 0.25);

    if (!this.unlocked || this.isEffectivelyMuted() || !Howler.ctx) return;
    try {
      const ctx = Howler.ctx;
      const now = ctx.currentTime;
      const dest: AudioNode = Howler.masterGain ?? ctx.destination;
      const clamped = Math.max(0.4, Math.min(1.4, intensity));

      // Sharp crystalline fracture harmonics
      const freqs = [1480 + Math.random() * 260, 2320 + Math.random() * 420];
      for (let i = 0; i < freqs.length; i++) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freqs[i], now);
        osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.42, now + 0.14);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.11 * clamped, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + 0.17);
      }
    } catch {
      // Ignore Web Audio transient errors.
    }
  }

  private lastAirWhooshAt = 0;
  private stuntNoiseBuffer: AudioBuffer | null = null;

  private getStuntNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.stuntNoiseBuffer && this.stuntNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.stuntNoiseBuffer;
    }
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.floor(sampleRate * 1.4);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Slightly warm white/pink hybrid noise for crisp whooshes & natural crowd texture
      last = 0.62 * last + 0.38 * white;
      data[i] = Math.max(-1, Math.min(1, last * 1.65));
    }
    this.stuntNoiseBuffer = buffer;
    return buffer;
  }

  /** Procedural mid-air rotation spin-up whoosh (sweeping filtered air + rising whip harmonic) */
  public playAirWhoosh(intensity = 1.0, comboStep = 0): void {
    const nowMs = performance.now();
    if (nowMs - this.lastAirWhooshAt < 185) return;
    this.lastAirWhooshAt = nowMs;
    this.lastPlayedSfx = 'air_whoosh';

    if (!this.unlocked || this.isEffectivelyMuted() || !Howler.ctx) return;
    try {
      const ctx = Howler.ctx;
      const now = ctx.currentTime;
      const dest: AudioNode = Howler.masterGain ?? ctx.destination;
      const clamped = Math.max(0.45, Math.min(1.4, intensity));
      const pitchBoost = 1.0 + Math.min(4, comboStep) * 0.09;

      // Sweeping bandpass air rush
      const src = ctx.createBufferSource();
      src.buffer = this.getStuntNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(2.6, now);
      bp.frequency.setValueAtTime(300 * pitchBoost, now);
      bp.frequency.exponentialRampToValueAtTime(1480 * pitchBoost, now + 0.11);
      bp.frequency.exponentialRampToValueAtTime(420 * pitchBoost, now + 0.25);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.24 * clamped, now + 0.055);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

      src.connect(bp);
      bp.connect(nGain);
      nGain.connect(dest);
      src.start(now, Math.random() * 0.4, 0.28);

      // Subtle rising wind-whip tone that gives tactile spin-up feel
      const whip = ctx.createOscillator();
      const wGain = ctx.createGain();
      whip.type = 'sine';
      whip.frequency.setValueAtTime(230 * pitchBoost, now);
      whip.frequency.exponentialRampToValueAtTime(540 * pitchBoost, now + 0.12);
      whip.frequency.exponentialRampToValueAtTime(290 * pitchBoost, now + 0.22);

      wGain.gain.setValueAtTime(0.0001, now);
      wGain.gain.linearRampToValueAtTime(0.075 * clamped, now + 0.045);
      wGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.23);

      whip.connect(wGain);
      wGain.connect(dest);
      whip.start(now);
      whip.stop(now + 0.24);
    } catch {
      // Ignore Web Audio transient errors.
    }
  }

  /** Crisp sled-edge grab lock-in click + resonant harmonic snap */
  public playGrabLock(isSuperGrab = false): void {
    this.lastPlayedSfx = 'grab_lock';
    if (!this.unlocked || this.isEffectivelyMuted() || !Howler.ctx) return;
    try {
      const ctx = Howler.ctx;
      const now = ctx.currentTime;
      const dest: AudioNode = Howler.masterGain ?? ctx.destination;

      // Tactile high-frequency snap transient (glove gripping wooden sled rail)
      const src = ctx.createBufferSource();
      src.buffer = this.getStuntNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1900, now);
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.0001, now);
      cGain.gain.linearRampToValueAtTime(0.22, now + 0.006);
      cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

      src.connect(hp);
      hp.connect(cGain);
      cGain.connect(dest);
      src.start(now, Math.random() * 0.5, 0.05);

      // Crisp resonant two-note lock chime (higher & brighter for Super Grab)
      const freqs = isSuperGrab ? [783.99, 1174.66, 1567.98] : [587.33, 880.0];
      for (let i = 0; i < freqs.length; i++) {
        const t0 = now + i * 0.022;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freqs[i], t0);
        osc.frequency.exponentialRampToValueAtTime(freqs[i] * 1.03, t0 + 0.11);

        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(isSuperGrab ? 0.14 : 0.12, t0 + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(t0);
        osc.stop(t0 + 0.15);
      }
    } catch {
      // Ignore Web Audio transient errors.
    }
  }

  /** Satisfying clean-landing chime cascade + alpine crowd cheer burst when stomping aerial stunts */
  public playStuntLandingCheer(trickCount: number, isCleanLanding: boolean, isMega: boolean): void {
    this.lastPlayedSfx = 'stunt_cheer';
    if (!this.unlocked || this.isEffectivelyMuted() || !Howler.ctx) return;
    try {
      const ctx = Howler.ctx;
      const now = ctx.currentTime;
      const dest: AudioNode = Howler.masterGain ?? ctx.destination;
      const intensity = Math.min(1.35, 0.68 + trickCount * 0.22 + (isMega ? 0.25 : 0));

      // 1. Sparkling clean-landing chime arpeggio
      const chimeNotes = isMega
        ? [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98]
        : trickCount >= 2
          ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
          : [523.25, 659.25, 783.99, 1046.5];
      const stepSec = isMega ? 0.042 : 0.048;

      for (let i = 0; i < chimeNotes.length; i++) {
        const t0 = now + i * stepSec;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(chimeNotes[i], t0);

        const peak = (isCleanLanding ? 0.14 : 0.10) * Math.min(1.2, intensity);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(peak, t0 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + (isMega ? 0.48 : 0.34));

        osc.connect(gain);
        gain.connect(dest);
        osc.start(t0);
        osc.stop(t0 + 0.50);
      }

      // 2. Alpine crowd cheer burst (formant-filtered noise choir + celebratory "wooo!" swells)
      const cheerDur = isMega ? 1.15 : trickCount >= 2 ? 0.92 : 0.68;
      const formants: Array<[number, number, number]> = [
        [680, 3.2, 0.15],
        [1280, 3.8, 0.13],
        [2350, 4.2, 0.09],
        [3450, 3.0, 0.06],
      ];
      for (const [freq, q, weight] of formants) {
        const src = ctx.createBufferSource();
        src.buffer = this.getStuntNoiseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.setValueAtTime(q, now);
        bp.frequency.setValueAtTime(freq * 0.88, now);
        bp.frequency.linearRampToValueAtTime(freq * 1.12, now + cheerDur * 0.35);
        bp.frequency.linearRampToValueAtTime(freq * 0.94, now + cheerDur);

        const g = ctx.createGain();
        const amp = weight * intensity;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(amp, now + 0.07);
        g.gain.setValueAtTime(amp * 0.92, now + cheerDur * 0.38);
        g.gain.exponentialRampToValueAtTime(0.0001, now + cheerDur);

        src.connect(bp);
        bp.connect(g);
        g.connect(dest);
        src.start(now, Math.random() * 0.25, cheerDur + 0.04);
      }

      // Celebratory vocal cheer swell ("Wooo!") for flips & big combos
      if (trickCount >= 1 || isMega) {
        const vocalPairs: Array<[number, number, number]> = isMega
          ? [
              [340, 560, 0.04],
              [440, 680, 0.09],
              [523, 784, 0.14],
            ]
          : [
              [350, 520, 0.05],
              [440, 640, 0.10],
            ];
        for (const [fStart, fPeak, delay] of vocalPairs) {
          const t0 = now + delay;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(fStart, t0);
          osc.frequency.exponentialRampToValueAtTime(fPeak, t0 + 0.18);
          osc.frequency.exponentialRampToValueAtTime(fPeak * 0.88, t0 + 0.56);

          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1100, t0);
          filter.Q.setValueAtTime(2.4, t0);

          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.055 * intensity, t0 + 0.09);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.58);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(dest);
          osc.start(t0);
          osc.stop(t0 + 0.60);
        }
      }
    } catch {
      // Ignore Web Audio transient errors.
    }
  }

  /** Festive sky firework launch pop + sparkling crackle cluster */
  public playFireworkBurst(pitchScale = 1.0): void {
    this.lastPlayedSfx = 'firework';
    if (!this.unlocked || this.isEffectivelyMuted() || !Howler.ctx) return;
    try {
      const ctx = Howler.ctx;
      const now = ctx.currentTime;
      const dest: AudioNode = Howler.masterGain ?? ctx.destination;
      const p = Math.max(0.75, Math.min(1.4, pitchScale));

      // 1. Crisp mortar boom / shell pop
      const boomOsc = ctx.createOscillator();
      const boomGain = ctx.createGain();
      boomOsc.type = 'sine';
      boomOsc.frequency.setValueAtTime(165 * p, now);
      boomOsc.frequency.exponentialRampToValueAtTime(42, now + 0.22);
      boomGain.gain.setValueAtTime(0.001, now);
      boomGain.gain.linearRampToValueAtTime(0.26, now + 0.01);
      boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      boomOsc.connect(boomGain);
      boomGain.connect(dest);
      boomOsc.start(now);
      boomOsc.stop(now + 0.27);

      // 2. Burst air crack (bandpass noise burst)
      const burstSrc = ctx.createBufferSource();
      burstSrc.buffer = this.getStuntNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1150 * p, now);
      bp.Q.setValueAtTime(1.1, now);
      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.0001, now);
      bGain.gain.linearRampToValueAtTime(0.24, now + 0.012);
      bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      burstSrc.connect(bp);
      bp.connect(bGain);
      bGain.connect(dest);
      burstSrc.start(now, Math.random() * 0.35, 0.3);

      // 3. Staggered glittering crackle sparkles
      for (let i = 0; i < 6; i++) {
        const t0 = now + 0.08 + i * 0.048 + Math.random() * 0.025;
        const cSrc = ctx.createBufferSource();
        cSrc.buffer = this.getStuntNoiseBuffer(ctx);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(2800 + Math.random() * 1400, t0);
        const cGain = ctx.createGain();
        cGain.gain.setValueAtTime(0.0001, t0);
        cGain.gain.linearRampToValueAtTime(0.11, t0 + 0.005);
        cGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.045);
        cSrc.connect(hp);
        hp.connect(cGain);
        cGain.connect(dest);
        cSrc.start(t0, Math.random() * 0.5, 0.06);
      }
    } catch {
      // Ignore Web Audio transient errors.
    }
  }

  /** Celebratory winter festival fanfare arpeggio when hitting 10x / 20x / 30x combo milestones */
  public playComboMilestoneFanfare(milestone = 10): void {
    this.lastPlayedSfx = 'firework';
    if (!this.unlocked || this.isEffectivelyMuted() || !Howler.ctx) return;
    try {
      const ctx = Howler.ctx;
      const now = ctx.currentTime;
      const dest: AudioNode = Howler.masterGain ?? ctx.destination;
      const shift = milestone >= 20 ? 1.12 : 1.0;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.055;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(notes[i] * shift, t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.14, t0 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t0);
        osc.stop(t0 + 0.58);
      }
    } catch {
      // Ignore Web Audio transient errors.
    }
  }

  /** Springy suspension bounce + cushioned snow thump for borderline bouncy recoveries */
  public playBouncySave(): void {
    this.lastPlayedSfx = 'bouncy_save';
    if (!this.unlocked || this.isEffectivelyMuted() || !Howler.ctx) return;
    try {
      const ctx = Howler.ctx;
      const now = ctx.currentTime;
      const dest: AudioNode = Howler.masterGain ?? ctx.destination;

      // Springy rubber/suspension boing sweep
      const boing = ctx.createOscillator();
      const bGain = ctx.createGain();
      boing.type = 'triangle';
      boing.frequency.setValueAtTime(145, now);
      boing.frequency.exponentialRampToValueAtTime(340, now + 0.11);
      boing.frequency.exponentialRampToValueAtTime(215, now + 0.24);
      boing.frequency.exponentialRampToValueAtTime(295, now + 0.34);
      bGain.gain.setValueAtTime(0.001, now);
      bGain.gain.linearRampToValueAtTime(0.22, now + 0.015);
      bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      boing.connect(bGain);
      bGain.connect(dest);
      boing.start(now);
      boing.stop(now + 0.4);

      // Soft snow cushion puff
      const puffSrc = ctx.createBufferSource();
      puffSrc.buffer = this.getStuntNoiseBuffer(ctx);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(620, now);
      const pGain = ctx.createGain();
      pGain.gain.setValueAtTime(0.001, now);
      pGain.gain.linearRampToValueAtTime(0.18, now + 0.02);
      pGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      puffSrc.connect(lp);
      lp.connect(pGain);
      pGain.connect(dest);
      puffSrc.start(now, Math.random() * 0.4, 0.26);
    } catch {
      // Ignore Web Audio transient errors.
    }
  }

  public playSfx(key: SfxKey, rate = 1.0): void {
    const now = performance.now();
    if (key === 'carve') {
      if (now - this.lastCarveAt < 260) return;
      this.lastCarveAt = now;
    } else if (key === 'ice_scrape') {
      if (now - this.lastIceScrapeAt < 420) return;
      this.lastIceScrapeAt = now;
    }
    this.lastPlayedSfx = key;

    if (!this.unlocked || this.isEffectivelyMuted()) return;
    const sound = this.sfx[key];
    if (!sound) return;
    const id = sound.play();
    if (rate !== 1.0) {
      sound.rate(rate, id);
    }
  }

  /** Crisp layered packed-snow landing crunch (thud + granular snow-crust crackle) */
  public playSnowCrunchLand(intensity = 1.0, isStuntZone = false): void {
    if (!this.unlocked || this.isEffectivelyMuted() || !Howler.ctx) return;
    try {
      const ctx = Howler.ctx;
      const now = ctx.currentTime;
      const dest: AudioNode = Howler.masterGain ?? ctx.destination;
      const amp = Math.max(0.45, Math.min(1.5, intensity));

      // 1. Packed snow low-end compression thump
      const thump = ctx.createOscillator();
      const tGain = ctx.createGain();
      thump.type = 'triangle';
      thump.frequency.setValueAtTime(isStuntZone ? 115 : 98, now);
      thump.frequency.exponentialRampToValueAtTime(36, now + 0.14);
      tGain.gain.setValueAtTime(0.001, now);
      tGain.gain.linearRampToValueAtTime(0.24 * amp, now + 0.008);
      tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      thump.connect(tGain);
      tGain.connect(dest);
      thump.start(now);
      thump.stop(now + 0.2);

      // 2. Crisp high-frequency snow-crust crunch burst
      const src = ctx.createBufferSource();
      src.buffer = this.getStuntNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2950, now);
      bp.frequency.exponentialRampToValueAtTime(1150, now + 0.18);
      bp.Q.setValueAtTime(1.4, now);
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.0001, now);
      cGain.gain.linearRampToValueAtTime(0.26 * amp, now + 0.012);
      cGain.gain.exponentialRampToValueAtTime(0.0001, now + (isStuntZone ? 0.28 : 0.21));
      src.connect(bp);
      bp.connect(cGain);
      cGain.connect(dest);
      src.start(now, Math.random() * 0.45, 0.30);
    } catch {
      // Ignore Web Audio transient errors.
    }
  }

  /** Resonant wooden plank launch thump + soaring stunt-zone air rush for Massive Wooden Ski Jump Ramps */
  public playWoodenLaunch(): void {
    this.lastPlayedSfx = 'jump';
    if (!this.unlocked || this.isEffectivelyMuted() || !Howler.ctx) return;
    try {
      const ctx = Howler.ctx;
      const now = ctx.currentTime;
      const dest: AudioNode = Howler.masterGain ?? ctx.destination;

      // 1. Hollow timber deck resonance kick
      const woodOsc = ctx.createOscillator();
      const woodGain = ctx.createGain();
      woodOsc.type = 'triangle';
      woodOsc.frequency.setValueAtTime(195, now);
      woodOsc.frequency.exponentialRampToValueAtTime(72, now + 0.16);
      woodGain.gain.setValueAtTime(0.001, now);
      woodGain.gain.linearRampToValueAtTime(0.32, now + 0.008);
      woodGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.20);
      woodOsc.connect(woodGain);
      woodGain.connect(dest);
      woodOsc.start(now);
      woodOsc.stop(now + 0.22);

      // 2. Heroic rising stunt-zone shimmer chord
      const notes = [392.0, 587.33, 783.99, 1174.66];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + i * 0.032;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(notes[i], t0);
        osc.frequency.exponentialRampToValueAtTime(notes[i] * 1.04, t0 + 0.28);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.095, t0 + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
        osc.connect(g);
        g.connect(dest);
        osc.start(t0);
        osc.stop(t0 + 0.36);
      }

      // 3. Upward air-whoosh lift
      const src = ctx.createBufferSource();
      src.buffer = this.getStuntNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(340, now);
      bp.frequency.exponentialRampToValueAtTime(1950, now + 0.28);
      bp.Q.setValueAtTime(1.8, now);
      const wGain = ctx.createGain();
      wGain.gain.setValueAtTime(0.0001, now);
      wGain.gain.linearRampToValueAtTime(0.24, now + 0.04);
      wGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      src.connect(bp);
      bp.connect(wGain);
      wGain.connect(dest);
      src.start(now, Math.random() * 0.35, 0.38);
    } catch {
      // Ignore Web Audio transient errors.
    }
  }

  public updateSledAudio(
    active: boolean,
    speedRatio: number,
    timeScale: number,
    boosted = false,
    airborne = false,
    blizzardIntensity = 0,
    avalancheActive = false,
    avalancheGap = 38,
    carveIntensity = 0,
    onIce = false,
  ): void {
    const clampedSpeed = Math.max(0, Math.min(1.4, speedRatio));
    const clampedBlizz = Math.max(0, Math.min(1, blizzardIntensity));
    const clampedCarve = Math.max(0, Math.min(1, carveIntensity));

    // Distance-driven avalanche proximity & urgency curve:
    // Smoothly ramps up as the giant snowball / snow wall closes in (gap -> 0m) and eases proportionally as the player pulls ahead
    const clampedGap = Math.max(0, Math.min(38, avalancheGap));
    const rawProximity = avalancheActive ? Math.max(0, Math.min(1, 1 - clampedGap / 34)) : 0;
    const targetAvIntensity = avalancheActive
      ? Math.min(1, 0.14 + Math.pow(rawProximity, 1.25) * 0.86)
      : 0;
    // Fast attack when wall closes in, smooth proportional release when player pulls ahead
    const avLerp = targetAvIntensity > this.avalancheAudioIntensity ? 0.25 : 0.14;
    this.avalancheAudioIntensity = active && avalancheActive
      ? Math.round((this.avalancheAudioIntensity + (targetAvIntensity - this.avalancheAudioIntensity) * avLerp) * 1000) / 1000
      : 0;
    const avIntensity = this.avalancheAudioIntensity;

    // Compute normalized wind energy (0..1) and snow crunch intensity (0..1) even before unlock for accurate state telemetry
    const rawEnergy = active
      ? Math.min(
          1,
          0.14 +
            clampedSpeed * 0.34 +
            (boosted ? 0.24 : 0) +
            (airborne ? 0.16 : 0) +
            clampedBlizz * 0.58 +
            avIntensity * 0.38,
        )
      : 0;
    this.windIntensity = Math.round(rawEnergy * 100) / 100;

    const rawCrunch =
      active && !airborne
        ? Math.min(
            1,
            (onIce ? 0.08 : 0.16 + clampedSpeed * 0.28 + clampedCarve * 0.56 + (boosted ? 0.12 : 0)),
          )
        : 0;
    this.snowCrunchIntensity = Math.round(rawCrunch * 100) / 100;

    if (!this.unlocked) return;

    if (this.bgm && this.bgm.playing()) {
      const slowRatio = Math.max(0, Math.min(1, (1 - timeScale) / 0.72));
      const baseRate = boosted ? 1.09 : 1.0 + avIntensity * 0.08;
      const targetBgmRate = baseRate - slowRatio * 0.36;
      const clampedBgmRate = Math.max(0.62, Math.min(1.16, targetBgmRate));
      if (Math.abs(this.bgm.rate() - clampedBgmRate) > 0.015) {
        this.bgm.rate(clampedBgmRate);
      }
    }

    if (this.snowLoop) {
      if (active) {
        if (!this.snowPlaying) {
          this.snowPlaying = true;
          this.snowLoop.play();
        }
        const slowFactor = timeScale < 0.9 ? 0.35 + timeScale * 0.65 : 1.0;
        const boostFactor = boosted ? 1.25 : 1.0;
        const airFactor = airborne ? 0.10 : 1.0;
        const carveLift = 1.0 + clampedCarve * 0.32;
        const targetVol =
          Math.min(0.40, (0.10 + clampedSpeed * 0.18) * boostFactor * carveLift) * slowFactor * airFactor;
        const targetRate = Math.max(
          0.45,
          (0.85 + clampedSpeed * 0.35 + clampedCarve * 0.16) * (boosted ? 1.18 : 1.0) * (0.35 + timeScale * 0.65),
        );
        this.snowLoop.volume(targetVol);
        this.snowLoop.rate(targetRate);
      } else if (this.snowPlaying) {
        this.snowPlaying = false;
        this.snowLoop.stop();
      }
    }

    // Layer recorded blizzard wind loop with procedural wind howling synth (also swells during Avalanche Escape!)
    if (this.blizzardLoop) {
      const speedLayer = active ? Math.max(0, clampedSpeed - 0.5) * 0.22 + (boosted ? 0.12 : 0) : 0;
      const avWindLayer = avalancheActive ? avIntensity * 0.42 : 0;
      const combinedLoop = Math.min(1, clampedBlizz + speedLayer + avWindLayer);
      if (active && combinedLoop > 0.03) {
        if (!this.blizzardPlaying) {
          this.blizzardPlaying = true;
          this.blizzardLoop.play();
        }
        const slowFactor = timeScale < 0.9 ? 0.5 + timeScale * 0.5 : 1.0;
        const windVol = combinedLoop * 0.36 * slowFactor;
        const windRate =
          (0.86 + clampedBlizz * 0.26 + avIntensity * 0.18 + (boosted ? 0.12 : 0)) *
          (0.55 + timeScale * 0.45);
        this.blizzardLoop.volume(windVol);
        this.blizzardLoop.rate(Math.max(0.5, windRate));
      } else if (this.blizzardPlaying) {
        this.blizzardPlaying = false;
        this.blizzardLoop.stop();
      }
    }

    // Dynamic looping Giant Avalanche / Snow Wall Roar scaled directly by sled-to-wall distance
    if (this.avalancheRoarLoop) {
      if (active && avalancheActive && avIntensity > 0.01) {
        if (!this.avalancheRoarPlaying) {
          this.avalancheRoarPlaying = true;
          this.avalancheRoarLoop.play();
        }
        const slowFactor = timeScale < 0.9 ? 0.58 + timeScale * 0.42 : 1.0;
        const targetRoarVol = Math.min(0.80, (0.08 + Math.pow(avIntensity, 1.12) * 0.72) * slowFactor);
        const targetRoarRate = Math.max(
          0.52,
          (0.76 + avIntensity * 0.46) * (timeScale < 0.9 ? 0.64 + timeScale * 0.36 : 1.0),
        );
        this.avalancheRoarVol += (targetRoarVol - this.avalancheRoarVol) * 0.22;
        this.avalancheRoarRate += (targetRoarRate - this.avalancheRoarRate) * 0.18;
        this.avalancheRoarLoop.volume(this.avalancheRoarVol);
        if (Math.abs(this.avalancheRoarLoop.rate() - this.avalancheRoarRate) > 0.012) {
          this.avalancheRoarLoop.rate(this.avalancheRoarRate);
        }
      } else if (this.avalancheRoarPlaying) {
        this.avalancheRoarPlaying = false;
        this.avalancheRoarVol = 0;
        this.avalancheRoarLoop.stop();
      }
    }

    // Update procedural Web Audio API wind howling, snow crunching & 4-layer avalanche rumble synthesizer
    if (!this.windInitialized) {
      this.initWindSynth();
    }
    if (
      this.windInitialized &&
      Howler.ctx &&
      this.windMasterGain &&
      this.windBreezeFilter &&
      this.windBreezeGain &&
      this.windHowlFilter &&
      this.windHowlGain &&
      this.windWhistleOsc &&
      this.windWhistleGain &&
      this.windLfo1Gain &&
      this.windLfo2Gain
    ) {
      const now = Howler.ctx.currentTime;
      const slowPitch = timeScale < 0.9 ? 0.62 + timeScale * 0.38 : 1.0;

      if (!active || this.isEffectivelyMuted()) {
        this.windMasterGain.gain.setTargetAtTime(0.0, now, 0.07);
        this.windBreezeGain.gain.setTargetAtTime(0.0, now, 0.07);
        this.windHowlGain.gain.setTargetAtTime(0.0, now, 0.07);
        this.windHowl2Gain?.gain.setTargetAtTime(0.0, now, 0.07);
        this.windWhistleGain.gain.setTargetAtTime(0.0, now, 0.06);
        this.snowCrunchGain?.gain.setTargetAtTime(0.0, now, 0.06);
        this.snowPackGain?.gain.setTargetAtTime(0.0, now, 0.06);
        this.avalancheRumbleGain?.gain.setTargetAtTime(0.0, now, 0.08);
        this.avalancheMidGain?.gain.setTargetAtTime(0.0, now, 0.08);
        this.avalancheDebrisGain?.gain.setTargetAtTime(0.0, now, 0.08);
        this.avalancheSubGain?.gain.setTargetAtTime(0.0, now, 0.08);
        this.avalancheSub2Gain?.gain.setTargetAtTime(0.0, now, 0.08);
        this.heliMasterGain?.gain.setTargetAtTime(0.0, now, 0.08);
        this.helicopterAudioIntensity = 0;
      } else {
        this.windMasterGain.gain.setTargetAtTime(1.0, now, 0.08);

        // 1. Dynamic Wind Howling: swells in pitch & volume with blizzard intensity, sled speed & avalanche proximity
        const breezeTarget =
          0.032 +
          clampedSpeed * 0.085 +
          (boosted ? 0.065 : 0) +
          (airborne ? 0.048 : 0) +
          clampedBlizz * 0.13 +
          avIntensity * 0.095;
        const breezeFreq =
          (240 +
            clampedSpeed * 260 +
            (boosted ? 160 : 0) +
            (airborne ? 130 : 0) +
            clampedBlizz * 245 +
            avIntensity * 175) *
          slowPitch;
        const breezeQ = 1.15 + clampedBlizz * 1.3 + avIntensity * 0.75 + (boosted ? 0.45 : 0);

        const howlDrive = Math.max(
          0,
          clampedBlizz * 0.92 +
            avIntensity * 0.68 +
            Math.max(0, clampedSpeed - 0.25) * 0.48 +
            (boosted ? 0.38 : 0) +
            (airborne ? 0.24 : 0),
        );
        const howlClamped = Math.min(1.4, howlDrive);
        const howlTarget = 0.008 + howlClamped * 0.155;
        const howlFreq =
          (410 + clampedSpeed * 245 + (boosted ? 185 : 0) + clampedBlizz * 330 + avIntensity * 220) *
          slowPitch;
        const howlQ = 5.5 + clampedBlizz * 9.0 + avIntensity * 4.5 + (boosted ? 2.5 : 0);

        // Secondary harmonic wind-howl overtone (~1.48x fifth) swells strongly during heavy blizzards & close avalanche walls
        const howl2Drive = Math.max(0, clampedBlizz * 0.95 + avIntensity * 0.78 - 0.18);
        const howl2Target = Math.min(0.11, howl2Drive * 0.082);
        const howl2Freq = howlFreq * 1.48;

        // Subtle high-altitude whistle swells during peak blizzard gusts, close avalanche pressure front, or turbo speed
        const whistleDrive =
          Math.max(0, clampedBlizz - 0.24) * 1.15 +
          Math.max(0, avIntensity - 0.35) * 0.75 +
          (boosted ? 0.45 : 0) +
          Math.max(0, clampedSpeed - 0.72) * 0.5;
        const whistleTarget = Math.min(0.026, whistleDrive * 0.019);
        const whistleFreq = howlFreq * 1.14;

        this.windBreezeGain.gain.setTargetAtTime(Math.min(0.28, breezeTarget), now, 0.1);
        this.windBreezeFilter.frequency.setTargetAtTime(Math.max(140, breezeFreq), now, 0.1);
        this.windBreezeFilter.Q.setTargetAtTime(breezeQ, now, 0.12);

        this.windHowlGain.gain.setTargetAtTime(Math.min(0.24, howlTarget), now, 0.11);
        this.windHowlFilter.frequency.setTargetAtTime(Math.max(220, howlFreq), now, 0.11);
        this.windHowlFilter.Q.setTargetAtTime(howlQ, now, 0.14);

        if (this.windHowl2Gain && this.windHowl2Filter) {
          this.windHowl2Gain.gain.setTargetAtTime(howl2Target, now, 0.12);
          this.windHowl2Filter.frequency.setTargetAtTime(Math.max(320, howl2Freq), now, 0.12);
          this.windHowl2Filter.Q.setTargetAtTime(8.5 + clampedBlizz * 6.0 + avIntensity * 3.5, now, 0.14);
        }

        this.windWhistleGain.gain.setTargetAtTime(whistleTarget, now, 0.14);
        this.windWhistleOsc.frequency.setTargetAtTime(Math.max(260, whistleFreq), now, 0.14);

        // Modulate gust sweep depth so blizzard & avalanche gusts heave dramatically
        this.windLfo1Gain.gain.setTargetAtTime(
          45 + clampedBlizz * 125 + avIntensity * 75 + (boosted ? 40 : 0),
          now,
          0.15,
        );
        this.windLfo2Gain.gain.setTargetAtTime(
          55 + clampedBlizz * 175 + avIntensity * 95 + (boosted ? 60 : 0),
          now,
          0.15,
        );

        // 2. Crisp Crunching & Carving Snow Bed (responds directly to carving intensity, sled speed & ice/airborne state)
        if (this.snowCrunchGain && this.snowCrunchFilter && this.snowPackGain && this.snowPackFilter) {
          const grounded = !airborne;
          const crunchTarget =
            grounded && !onIce
              ? Math.min(0.22, 0.018 + clampedSpeed * 0.045 + clampedCarve * 0.145 + (boosted ? 0.028 : 0))
              : grounded && onIce
                ? 0.015 + clampedCarve * 0.035
                : 0.0;
          const crunchFreq = (onIce ? 3600 + clampedCarve * 1200 : 1550 + clampedSpeed * 650 + clampedCarve * 1650) * slowPitch;
          const packTarget =
            grounded && !onIce
              ? Math.min(0.14, 0.012 + clampedSpeed * 0.025 + clampedCarve * 0.095)
              : 0.0;
          const packFreq = (280 + clampedSpeed * 95 + clampedCarve * 140) * slowPitch;

          this.snowCrunchGain.gain.setTargetAtTime(crunchTarget, now, 0.045);
          this.snowCrunchFilter.frequency.setTargetAtTime(Math.max(900, crunchFreq), now, 0.05);
          this.snowCrunchFilter.Q.setTargetAtTime(onIce ? 3.2 : 1.2 + clampedCarve * 0.85, now, 0.06);
          this.snowPackGain.gain.setTargetAtTime(packTarget, now, 0.05);
          this.snowPackFilter.frequency.setTargetAtTime(Math.max(180, packFreq), now, 0.06);
        }

        // 3. Deep 4-Layer Avalanche Rumble, Mid Roar, Churning Debris Crackle & Dual Sub-Bass Tremor
        if (this.avalancheRumbleGain && this.avalancheRumbleFilter && this.avalancheSubGain && this.avalancheSubOsc) {
          const isAvOn = avalancheActive && avIntensity > 0.01;
          const rumbleVol = isAvOn ? 0.07 + avIntensity * 0.50 : 0.0;
          const rumbleFreq = (80 + avIntensity * 310) * slowPitch;
          const rumbleQ = 1.45 + avIntensity * 2.1;
          const subVol = isAvOn ? 0.03 + avIntensity * 0.22 : 0.0;
          const subFreq = (36 + avIntensity * 28) * slowPitch;

          this.avalancheRumbleGain.gain.setTargetAtTime(rumbleVol, now, 0.08);
          this.avalancheRumbleFilter.frequency.setTargetAtTime(Math.max(60, rumbleFreq), now, 0.09);
          this.avalancheRumbleFilter.Q.setTargetAtTime(rumbleQ, now, 0.1);
          this.avalancheSubGain.gain.setTargetAtTime(subVol, now, 0.08);
          this.avalancheSubOsc.frequency.setTargetAtTime(Math.max(28, subFreq), now, 0.09);

          if (this.avalancheSub2Gain && this.avalancheSub2Osc && this.avalancheSub2Filter) {
            const sub2Vol = isAvOn ? 0.018 + Math.pow(avIntensity, 1.25) * 0.15 : 0.0;
            const sub2Freq = (29 + avIntensity * 22) * slowPitch;
            this.avalancheSub2Gain.gain.setTargetAtTime(sub2Vol, now, 0.08);
            this.avalancheSub2Osc.frequency.setTargetAtTime(Math.max(22, sub2Freq), now, 0.09);
            this.avalancheSub2Filter.frequency.setTargetAtTime(75 + avIntensity * 95, now, 0.1);
          }

          if (this.avalancheMidGain && this.avalancheMidFilter) {
            const midVol = isAvOn ? 0.025 + Math.pow(avIntensity, 1.3) * 0.27 : 0.0;
            const midFreq = (185 + avIntensity * 370) * slowPitch;
            this.avalancheMidGain.gain.setTargetAtTime(midVol, now, 0.08);
            this.avalancheMidFilter.frequency.setTargetAtTime(Math.max(120, midFreq), now, 0.09);
          }

          if (this.avalancheDebrisGain && this.avalancheDebrisFilter && this.avalancheChurnLfo && this.avalancheChurnLfoGain) {
            const debrisVol = isAvOn ? 0.012 + Math.pow(avIntensity, 1.45) * 0.165 : 0.0;
            const debrisFreq = (520 + avIntensity * 540) * slowPitch;
            this.avalancheDebrisGain.gain.setTargetAtTime(debrisVol, now, 0.08);
            this.avalancheDebrisFilter.frequency.setTargetAtTime(Math.max(300, debrisFreq), now, 0.09);
            this.avalancheChurnLfo.frequency.setTargetAtTime(3.6 + avIntensity * 5.8, now, 0.12);
            this.avalancheChurnLfoGain.gain.setTargetAtTime(120 + avIntensity * 240, now, 0.12);
          }

          if (this.avalancheTremorLfo && this.avalancheTremorGain) {
            this.avalancheTremorLfo.frequency.setTargetAtTime(2.1 + avIntensity * 6.8, now, 0.1);
            this.avalancheTremorGain.gain.setTargetAtTime(4.0 + avIntensity * 15.0, now, 0.1);
          }
        }
      }
    }
  }

  public destroy(): void {
    this.stopDjScheduler();
    this.djActive = false;
    try {
      this.djSynthFilter?.disconnect();
      this.djMasterGain?.disconnect();
    } catch {
      // Ignore already-disconnected errors.
    }
    this.djSynthFilter = null;
    this.djMasterGain = null;

    try {
      this.windNoiseSource?.stop();
      this.snowCrunchSource?.stop();
      this.windWhistleOsc?.stop();
      this.windLfo1?.stop();
      this.windLfo2?.stop();
      this.avalancheSubOsc?.stop();
      this.avalancheSub2Osc?.stop();
      this.avalancheChurnLfo?.stop();
      this.avalancheTremorLfo?.stop();
      this.heliChopLfo?.stop();
      this.heliSubOsc?.stop();
      this.heliTurbineOsc?.stop();
      this.windNoiseSource?.disconnect();
      this.snowCrunchSource?.disconnect();
      this.snowCrunchFilter?.disconnect();
      this.snowCrunchGain?.disconnect();
      this.snowPackFilter?.disconnect();
      this.snowPackGain?.disconnect();
      this.windWhistleOsc?.disconnect();
      this.windLfo1?.disconnect();
      this.windLfo1Gain?.disconnect();
      this.windLfo2?.disconnect();
      this.windLfo2Gain?.disconnect();
      this.windBreezeFilter?.disconnect();
      this.windBreezeGain?.disconnect();
      this.windHowlFilter?.disconnect();
      this.windHowlGain?.disconnect();
      this.windHowl2Filter?.disconnect();
      this.windHowl2Gain?.disconnect();
      this.windWhistleGain?.disconnect();
      this.avalancheRumbleFilter?.disconnect();
      this.avalancheRumbleGain?.disconnect();
      this.avalancheMidFilter?.disconnect();
      this.avalancheMidGain?.disconnect();
      this.avalancheDebrisFilter?.disconnect();
      this.avalancheDebrisGain?.disconnect();
      this.avalancheChurnLfo?.disconnect();
      this.avalancheChurnLfoGain?.disconnect();
      this.avalancheSubOsc?.disconnect();
      this.avalancheSubGain?.disconnect();
      this.avalancheSub2Osc?.disconnect();
      this.avalancheSub2Filter?.disconnect();
      this.avalancheSub2Gain?.disconnect();
      this.avalancheTremorLfo?.disconnect();
      this.avalancheTremorGain?.disconnect();
      this.heliChopLfo?.disconnect();
      this.heliChopLfoGain?.disconnect();
      this.heliChopFilter?.disconnect();
      this.heliChopVca?.disconnect();
      this.heliSubOsc?.disconnect();
      this.heliSubGain?.disconnect();
      this.heliTurbineOsc?.disconnect();
      this.heliTurbineGain?.disconnect();
      this.heliMasterGain?.disconnect();
      this.windMasterGain?.disconnect();
    } catch {
      // Ignore already-stopped node errors.
    }
    this.windInitialized = false;
    this.windNoiseSource = null;
    this.snowCrunchSource = null;
    this.snowCrunchFilter = null;
    this.snowCrunchGain = null;
    this.snowPackFilter = null;
    this.snowPackGain = null;
    this.windWhistleOsc = null;
    this.windLfo1 = null;
    this.windLfo1Gain = null;
    this.windLfo2 = null;
    this.windLfo2Gain = null;
    this.windBreezeFilter = null;
    this.windBreezeGain = null;
    this.windHowlFilter = null;
    this.windHowlGain = null;
    this.windHowl2Filter = null;
    this.windHowl2Gain = null;
    this.windWhistleGain = null;
    this.avalancheRumbleFilter = null;
    this.avalancheRumbleGain = null;
    this.avalancheMidFilter = null;
    this.avalancheMidGain = null;
    this.avalancheDebrisFilter = null;
    this.avalancheDebrisGain = null;
    this.avalancheChurnLfo = null;
    this.avalancheChurnLfoGain = null;
    this.avalancheSubOsc = null;
    this.avalancheSubGain = null;
    this.avalancheSub2Osc = null;
    this.avalancheSub2Filter = null;
    this.avalancheSub2Gain = null;
    this.avalancheTremorLfo = null;
    this.avalancheTremorGain = null;
    this.heliMasterGain = null;
    this.heliChopFilter = null;
    this.heliChopVca = null;
    this.heliChopLfo = null;
    this.heliChopLfoGain = null;
    this.heliSubOsc = null;
    this.heliSubGain = null;
    this.heliTurbineOsc = null;
    this.heliTurbineGain = null;
    this.windMasterGain = null;

    this.bgm?.unload();
    this.snowLoop?.unload();
    this.blizzardLoop?.unload();
    this.avalancheRoarLoop?.unload();
    for (const key of Object.keys(this.sfx) as SfxKey[]) {
      this.sfx[key]?.unload();
    }
    this.bgm = null;
    this.snowLoop = null;
    this.blizzardLoop = null;
    this.avalancheRoarLoop = null;
    this.sfx = {};
  }
}
