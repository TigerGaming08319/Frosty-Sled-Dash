import * as THREE from 'three';

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
  maxLife: number;
  baseScale: number;
  gravity: number;
}

interface WindStreak {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  phase: number;
}

interface SpeedLine {
  mesh: THREE.Mesh;
  angle: number;
  radius: number;
  zOffset: number;
  speedScale: number;
  baseLen: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface TrackSample {
  x: number;
  z: number;
  grounded: boolean;
  onIce: boolean;
}

interface FogBank {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  baseScaleX: number;
  baseScaleY: number;
  phase: number;
}

export class WinterEffects {
  private readonly scene: THREE.Scene;

  // Ambient falling snow Points (pre-allocated for blizzard & flurry intensity scaling)
  private snowPoints: THREE.Points;
  private snowPositions: Float32Array;
  private snowVelocities: Float32Array;
  private readonly snowCount = 1550;
  private snowfallIntensity = 1.0;
  private blizzardIntensity = 0.0;
  private flurryIntensity = 0.0;
  private fogPatchIntensity = 0.0;

  // Pre-allocated 3D rolling fog patch mist banks for higher-level dynamic weather
  private fogBanks: FogBank[] = [];
  private readonly fogBankGeo = new THREE.PlaneGeometry(14, 6.2);
  private fogBankMat!: THREE.MeshBasicMaterial;
  private fogBankTex!: THREE.CanvasTexture;

  // Pre-allocated 3D blizzard wind streaks
  private windStreaks: WindStreak[] = [];
  private readonly windStreakGeo = new THREE.PlaneGeometry(3.4, 0.075);
  private readonly windStreakMat = new THREE.MeshBasicMaterial({
    color: 0xe6f6ff,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  // High-speed 3D downhill slipstream speed-lines around the sled/camera tunnel
  private speedLines: SpeedLine[] = [];
  private readonly speedLineGeo = new THREE.PlaneGeometry(0.055, 5.2);
  private readonly speedLineMat = new THREE.MeshBasicMaterial({
    color: 0xe0f7ff,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  // Twin 3D carved snow runner track ribbons behind the sled
  private readonly trackMaxSamples = 46;
  private trackSamples: TrackSample[] = [];
  private trackLeftGeo!: THREE.BufferGeometry;
  private trackRightGeo!: THREE.BufferGeometry;
  private trackMat!: THREE.ShaderMaterial;
  private trackLeftMesh!: THREE.Mesh;
  private trackRightMesh!: THREE.Mesh;
  private lastTrackZ = 9999;

  // Pooled 3D luminous shockwave rings (near-miss, golden gifts, turbo activation)
  private shockwaves: ShockwaveRing[] = [];
  private readonly shockwaveGeo = new THREE.RingGeometry(0.65, 1.0, 28);

  // Pooled 3D burst/spray particles (snow spray, shatter chunks, gift sparkles, turbo trails, fireworks)
  private pool: BurstParticle[] = [];
  private activeBursts: BurstParticle[] = [];
  private readonly poolSize = 1100;

  private readonly unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  private readonly unitOctaGeo = new THREE.OctahedronGeometry(0.65, 0);

  private readonly matSnowSpray = new THREE.MeshStandardMaterial({
    color: 0xf4faff,
    roughness: 0.7,
    metalness: 0.0,
  });
  private readonly matIceShard = new THREE.MeshStandardMaterial({
    color: 0x8ae8ff,
    roughness: 0.15,
    metalness: 0.2,
    emissive: 0x1ea7d6,
    emissiveIntensity: 0.45,
  });
  private readonly matPineChunk = new THREE.MeshStandardMaterial({
    color: 0x1e5c35,
    roughness: 0.75,
  });
  private readonly matWoodChunk = new THREE.MeshStandardMaterial({
    color: 0x6b3e22,
    roughness: 0.8,
  });
  private readonly matGoldSpark = new THREE.MeshStandardMaterial({
    color: 0xffd74a,
    roughness: 0.2,
    metalness: 0.8,
    emissive: 0xffaa1a,
    emissiveIntensity: 1.05,
  });
  private readonly matTurboSpark = new THREE.MeshStandardMaterial({
    color: 0x3bf2ff,
    roughness: 0.18,
    metalness: 0.3,
    emissive: 0x1bd4ff,
    emissiveIntensity: 1.25,
  });
  private readonly matCrimsonSpark = new THREE.MeshStandardMaterial({
    color: 0xff4d6d,
    roughness: 0.3,
    emissive: 0xe11d48,
    emissiveIntensity: 0.65,
  });
  private readonly matNeonSpark = new THREE.MeshStandardMaterial({
    color: 0xe879f9,
    roughness: 0.16,
    metalness: 0.35,
    emissive: 0xc026d3,
    emissiveIntensity: 1.2,
  });
  private readonly matEmeraldSpark = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    roughness: 0.16,
    metalness: 0.3,
    emissive: 0x10b981,
    emissiveIntensity: 1.3,
  });
  private readonly matAmberSpark = new THREE.MeshStandardMaterial({
    color: 0xfb923c,
    roughness: 0.18,
    metalness: 0.35,
    emissive: 0xf97316,
    emissiveIntensity: 1.35,
  });
  private readonly matGhostTrailPrimary = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    roughness: 0.14,
    metalness: 0.25,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.65,
  });
  private readonly matGhostTrailSecondary = new THREE.MeshStandardMaterial({
    color: 0xa5f3fc,
    roughness: 0.14,
    metalness: 0.25,
    emissive: 0xa5f3fc,
    emissiveIntensity: 1.45,
  });

  private sprayTimer = 0;
  private turboTrailTimer = 0;
  private ghostTrailTimer = 0;
  private wallPlumeTimer = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Build crisp 128x128 soft crystalline snowflake texture on an offscreen canvas
    const flakeCanvas = document.createElement('canvas');
    flakeCanvas.width = 128;
    flakeCanvas.height = 128;
    const fctx = flakeCanvas.getContext('2d');
    if (fctx) {
      const grad = fctx.createRadialGradient(64, 64, 4, 64, 64, 58);
      grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
      grad.addColorStop(0.28, 'rgba(242,251,255,0.92)');
      grad.addColorStop(0.62, 'rgba(220,242,255,0.36)');
      grad.addColorStop(1.0, 'rgba(210,236,255,0.0)');
      fctx.fillStyle = grad;
      fctx.fillRect(0, 0, 128, 128);

      // Subtle crystalline 6-point ice star highlight at core
      fctx.save();
      fctx.translate(64, 64);
      fctx.strokeStyle = 'rgba(255,255,255,0.62)';
      fctx.lineWidth = 2.6;
      fctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        fctx.beginPath();
        fctx.moveTo(-22, 0);
        fctx.lineTo(22, 0);
        fctx.stroke();
        fctx.rotate(Math.PI / 3);
      }
      fctx.restore();
    }
    const flakeTex = new THREE.CanvasTexture(flakeCanvas);
    flakeTex.colorSpace = THREE.SRGBColorSpace;

    this.snowPositions = new Float32Array(this.snowCount * 3);
    this.snowVelocities = new Float32Array(this.snowCount * 3);
    for (let i = 0; i < this.snowCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 64;
      this.snowPositions[i * 3 + 1] = Math.random() * 28;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 90 - 20;
      this.snowVelocities[i * 3] = (Math.random() - 0.5) * 2.4;
      this.snowVelocities[i * 3 + 1] = -(2.8 + Math.random() * 3.8);
      this.snowVelocities[i * 3 + 2] = (Math.random() - 0.5) * 2.0;
    }

    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      size: 0.42,
      map: flakeTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.NormalBlending,
      color: 0xffffff,
    });
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.snowPoints.frustumCulled = false;
    this.scene.add(this.snowPoints);

    // Pre-allocate 3D rolling fog patch mist banks (soft radial alpha wisps drifting across the slope)
    const fogCanvas = document.createElement('canvas');
    fogCanvas.width = 128;
    fogCanvas.height = 128;
    const fogCtx = fogCanvas.getContext('2d');
    if (fogCtx) {
      const g1 = fogCtx.createRadialGradient(64, 68, 6, 64, 64, 60);
      g1.addColorStop(0.0, 'rgba(232, 245, 255, 0.72)');
      g1.addColorStop(0.45, 'rgba(218, 238, 252, 0.36)');
      g1.addColorStop(0.8, 'rgba(205, 230, 248, 0.10)');
      g1.addColorStop(1.0, 'rgba(200, 226, 246, 0.0)');
      fogCtx.fillStyle = g1;
      fogCtx.fillRect(0, 0, 128, 128);
    }
    this.fogBankTex = new THREE.CanvasTexture(fogCanvas);
    this.fogBankTex.colorSpace = THREE.SRGBColorSpace;
    this.fogBankMat = new THREE.MeshBasicMaterial({
      map: this.fogBankTex,
      color: 0xe2f2ff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(this.fogBankGeo, this.fogBankMat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.fogBanks.push({
        mesh,
        x: (Math.random() - 0.5) * 26,
        y: 1.6 + Math.random() * 2.8,
        z: -14 - i * 6.8,
        vx: (i % 2 === 0 ? 1 : -1) * (2.2 + Math.random() * 2.4),
        vz: 1.2 + Math.random() * 2.2,
        baseScaleX: 0.9 + Math.random() * 0.75,
        baseScaleY: 0.75 + Math.random() * 0.55,
        phase: i * 0.85,
      });
    }

    // Pre-allocate 3D blizzard wind streak ribbons
    for (let i = 0; i < 28; i++) {
      const mesh = new THREE.Mesh(this.windStreakGeo, this.windStreakMat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.rotation.z = -0.18;
      this.scene.add(mesh);
      this.windStreaks.push({
        mesh,
        x: (Math.random() - 0.5) * 32,
        y: 1.0 + Math.random() * 9.0,
        z: -Math.random() * 44,
        vx: -(24 + Math.random() * 16),
        vz: 10 + Math.random() * 14,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Pre-allocate 3D high-speed slipstream speed-lines around camera periphery
    this.speedLineGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 32; i++) {
      const mesh = new THREE.Mesh(this.speedLineGeo, this.speedLineMat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      const angle = (i / 32) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      this.speedLines.push({
        mesh,
        angle,
        radius: 3.6 + Math.random() * 4.4,
        zOffset: -Math.random() * 34,
        speedScale: 0.85 + Math.random() * 0.65,
        baseLen: 0.7 + Math.random() * 0.9,
      });
    }

    // Twin 3D carved snow runner track ribbons (smooth vertex-alpha fade behind the sled)
    const buildTrackGeo = (): THREE.BufferGeometry => {
      const vertCount = this.trackMaxSamples * 2;
      const positions = new Float32Array(vertCount * 3);
      const alphas = new Float32Array(vertCount);
      const indices: number[] = [];
      for (let i = 0; i < this.trackMaxSamples - 1; i++) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      g.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
      g.setIndex(indices);
      g.setDrawRange(0, 0);
      return g;
    };
    this.trackLeftGeo = buildTrackGeo();
    this.trackRightGeo = buildTrackGeo();
    this.trackMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      uniforms: {
        uColor: { value: new THREE.Color(0x5b82ab) },
      },
      vertexShader: `
        attribute float aAlpha;
        varying float vAlpha;
        void main() {
          vAlpha = aAlpha;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.005) discard;
          gl_FragColor = vec4(uColor, vAlpha * 0.44);
        }
      `,
    });
    this.trackLeftMesh = new THREE.Mesh(this.trackLeftGeo, this.trackMat);
    this.trackLeftMesh.frustumCulled = false;
    this.trackRightMesh = new THREE.Mesh(this.trackRightGeo, this.trackMat);
    this.trackRightMesh.frustumCulled = false;
    this.scene.add(this.trackLeftMesh);
    this.scene.add(this.trackRightMesh);

    // Pre-allocate 3D luminous shockwave ring pool
    this.shockwaveGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.shockwaves.push({
        mesh,
        mat,
        life: 0,
        maxLife: 0.45,
        startScale: 0.6,
        endScale: 3.4,
      });
    }

    // Pre-allocate 3D particle pool
    for (let i = 0; i < this.poolSize; i++) {
      const mesh = new THREE.Mesh(this.unitOctaGeo, this.matSnowSpray);
      mesh.visible = false;
      mesh.castShadow = false;
      this.scene.add(mesh);
      this.pool.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        life: 0,
        maxLife: 1,
        baseScale: 1,
        gravity: 12,
      });
    }
  }

  public setSnowfallIntensity(rate: number): void {
    this.snowfallIntensity = Math.max(0.4, Math.min(2.2, rate));
    this.refreshSnowMaterial();
  }

  public setBlizzardIntensity(intensity: number): void {
    this.blizzardIntensity = Math.max(0, Math.min(1, intensity));
    this.refreshSnowMaterial();
  }

  public setDynamicWeather(flurryIntensity: number, fogPatchIntensity: number, fogColorHex?: number): void {
    this.flurryIntensity = Math.max(0, Math.min(1, flurryIntensity));
    this.fogPatchIntensity = Math.max(0, Math.min(1, fogPatchIntensity));
    if (fogColorHex !== undefined && this.fogBankMat) {
      this.fogBankMat.color.setHex(fogColorHex);
    }
    this.refreshSnowMaterial();
  }

  private refreshSnowMaterial(): void {
    const mat = this.snowPoints.material as THREE.PointsMaterial;
    const stormBoost = Math.max(this.blizzardIntensity, this.flurryIntensity * 0.85);
    const effRate = this.snowfallIntensity + stormBoost * 1.45;
    mat.size = 0.36 + effRate * 0.14;
    mat.opacity = Math.min(0.98, 0.78 + stormBoost * 0.2);
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    scale: number,
    life: number,
    gravity: number,
    material: THREE.Material,
    useBox = false,
  ): void {
    const p = this.pool.pop();
    if (!p) return;
    p.mesh.geometry = useBox ? this.unitBoxGeo : this.unitOctaGeo;
    p.mesh.material = material;
    p.mesh.position.set(x, y, z);
    p.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    p.mesh.scale.setScalar(scale);
    p.mesh.visible = true;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.rx = (Math.random() - 0.5) * 10;
    p.ry = (Math.random() - 0.5) * 10;
    p.life = life;
    p.maxLife = life;
    p.baseScale = scale;
    p.gravity = gravity;
    this.activeBursts.push(p);
  }

  public emitShockwaveRing(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    startScale = 0.55,
    endScale = 3.2,
    duration = 0.42,
  ): void {
    const slot = this.shockwaves.find((s) => s.life <= 0) ?? this.shockwaves[0];
    if (!slot) return;
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.82;
    slot.mesh.position.set(x, Math.max(0.08, y), z);
    slot.mesh.scale.setScalar(startScale);
    slot.mesh.visible = true;
    slot.life = duration;
    slot.maxLife = duration;
    slot.startScale = startScale;
    slot.endScale = endScale;
  }

  public emitNearMissBurst(x: number, y: number, z: number): void {
    this.emitShockwaveRing(x, y + 0.18, z, 0x38bdf8, 0.7, 3.8, 0.45);
    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 2 + Math.random() * 0.2;
      const spd = 4.2 + Math.random() * 4.6;
      const mat = i % 3 === 0 ? this.matGoldSpark : i % 2 === 0 ? this.matTurboSpark : this.matIceShard;
      this.spawnParticle(
        x + Math.cos(ang) * 0.55,
        y + 0.55 + Math.random() * 0.4,
        z + Math.sin(ang) * 0.55,
        Math.cos(ang) * spd,
        2.2 + Math.random() * 3.4,
        Math.sin(ang) * spd + 1.8,
        0.16 + Math.random() * 0.12,
        0.42 + Math.random() * 0.24,
        6.8,
        mat,
        false,
      );
    }
  }

  public updateRunnerTracks(
    sledX: number,
    sledZ: number,
    grounded: boolean,
    onIce: boolean,
  ): void {
    const dz = Math.abs(this.lastTrackZ - sledZ);
    if (dz < 0.72 && this.trackSamples.length > 0) return;
    this.lastTrackZ = sledZ;

    this.trackSamples.unshift({
      x: sledX,
      z: sledZ + 0.85,
      grounded,
      onIce,
    });
    if (this.trackSamples.length > this.trackMaxSamples) {
      this.trackSamples.length = this.trackMaxSamples;
    }

    const n = this.trackSamples.length;
    if (n < 2) {
      this.trackLeftGeo.setDrawRange(0, 0);
      this.trackRightGeo.setDrawRange(0, 0);
      return;
    }

    const runnerOffset = 0.42;
    const halfWidth = 0.125;
    const fillRibbon = (geo: THREE.BufferGeometry, sideOffset: number): void => {
      const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
      const alphaAttr = geo.getAttribute('aAlpha') as THREE.BufferAttribute;
      const posArr = posAttr.array as Float32Array;
      const alphaArr = alphaAttr.array as Float32Array;

      for (let i = 0; i < n; i++) {
        const s = this.trackSamples[i];
        const fade = Math.pow(1 - i / (n - 1), 1.45);
        const alpha = s.grounded ? fade * (s.onIce ? 0.52 : 1.0) : 0.0;
        const cx = s.x + sideOffset;
        const y = 0.032;
        const v0 = i * 2;
        const v1 = v0 + 1;

        posArr[v0 * 3] = cx - halfWidth;
        posArr[v0 * 3 + 1] = y;
        posArr[v0 * 3 + 2] = s.z;

        posArr[v1 * 3] = cx + halfWidth;
        posArr[v1 * 3 + 1] = y;
        posArr[v1 * 3 + 2] = s.z;

        alphaArr[v0] = alpha;
        alphaArr[v1] = alpha;
      }
      posAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;
      geo.setDrawRange(0, (n - 1) * 6);
    };

    fillRibbon(this.trackLeftGeo, -runnerOffset);
    fillRibbon(this.trackRightGeo, runnerOffset);
  }

  public emitCarveSpray(
    sledX: number,
    sledY: number,
    sledZ: number,
    steerStrength: number,
    speed: number,
    onIce: boolean,
    boosted: boolean,
    dt: number,
  ): void {
    const absSteer = Math.min(1, Math.abs(steerStrength));
    const speedFactor = Math.max(0.72, Math.min(1.9, speed / 26));
    const rate = 0.013 + (1 - absSteer) * 0.020;
    this.sprayTimer += dt;
    if (this.sprayTimer >= rate) {
      this.sprayTimer = 0;
      const mat = onIce ? this.matIceShard : this.matSnowSpray;
      // Left and right runner spray + stronger rooster-tail plume on the outside carving edge
      for (const side of [-0.42, 0.42]) {
        const isOutsideEdge = absSteer > 0.20 && Math.sign(side) === -Math.sign(steerStrength);
        const edgeBoost = isOutsideEdge ? 1.65 + absSteer * 0.95 : 1.0;
        const kick = -steerStrength * (4.8 * edgeBoost) + side * 1.5 + (Math.random() - 0.5) * 1.4;
        this.spawnParticle(
          sledX + side,
          sledY + 0.12,
          sledZ + 0.95,
          kick,
          (1.55 + absSteer * 3.1) * edgeBoost + Math.random() * 1.35,
          speed * 0.28 + 2.8 + Math.random() * 2.3,
          (0.17 + absSteer * 0.17) * (isOutsideEdge ? 1.32 : 0.95) + Math.random() * 0.07,
          0.36 + Math.random() * 0.25,
          9.4,
          isOutsideEdge && (onIce ? Math.random() < 0.45 : Math.random() < 0.16)
            ? onIce
              ? this.matTurboSpark
              : this.matIceShard
            : mat,
          false,
        );
      }

      // Dramatic high-arc rooster-tail powder fan + sunlit ice-crystal flecks during hard carves
      if (absSteer > 0.34) {
        const outerSide = -Math.sign(steerStrength) * 0.54;
        const fanCount = absSteer > 0.68 ? 2 : 1;
        for (let f = 0; f < fanCount; f++) {
          const isGlint = f === 1 && Math.random() < 0.55;
          this.spawnParticle(
            sledX + outerSide + (Math.random() - 0.5) * 0.18,
            sledY + 0.20 + f * 0.08,
            sledZ + 0.68 + f * 0.24,
            -steerStrength * (6.0 * speedFactor) + (Math.random() - 0.5) * 1.6,
            2.9 + absSteer * 3.5 + Math.random() * 1.5,
            speed * 0.22 + 2.0 + Math.random() * 2.0,
            (isGlint ? 0.16 : 0.25) + absSteer * 0.15,
            0.44 + Math.random() * 0.22,
            8.0,
            isGlint ? this.matIceShard : onIce ? this.matIceShard : this.matSnowSpray,
            false,
          );
        }
      }
    }

    if (boosted) {
      this.turboTrailTimer += dt;
      if (this.turboTrailTimer >= 0.014) {
        this.turboTrailTimer = 0;
        // Twin runner electric cyan-gold afterburner streams
        for (const side of [-0.46, 0.46]) {
          const mat = Math.random() > 0.34 ? this.matTurboSpark : this.matGoldSpark;
          this.spawnParticle(
            sledX + side + (Math.random() - 0.5) * 0.22,
            sledY + 0.24 + Math.random() * 0.42,
            sledZ + 1.08,
            side * 1.1 + (Math.random() - 0.5) * 1.4,
            0.75 + Math.random() * 1.5,
            7.2 + Math.random() * 4.8,
            0.20 + Math.random() * 0.13,
            0.34 + Math.random() * 0.18,
            1.8,
            mat,
            false,
          );
        }
      }
    }
  }

  public emitGiftBurst(x: number, y: number, z: number, golden: boolean): void {
    this.emitShockwaveRing(
      x,
      y + 0.35,
      z,
      golden ? 0xfbbf24 : 0xfb7185,
      0.4,
      golden ? 3.2 : 2.1,
      golden ? 0.42 : 0.32,
    );
    const count = golden ? 28 : 16;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const spd = (golden ? 6.5 : 4.6) + Math.random() * 3.8;
      const mat = golden
        ? this.matGoldSpark
        : i % 2 === 0
          ? this.matCrimsonSpark
          : this.matGoldSpark;
      this.spawnParticle(
        x,
        y + 0.65,
        z,
        Math.cos(ang) * spd,
        3.2 + Math.random() * 4.5,
        Math.sin(ang) * spd,
        golden ? 0.24 + Math.random() * 0.15 : 0.18 + Math.random() * 0.1,
        0.55 + Math.random() * 0.35,
        9.0,
        mat,
        false,
      );
    }
  }

  public emitTurboPickupBurst(x: number, y: number, z: number): void {
    this.emitShockwaveRing(x, y + 0.35, z, 0x22d3ee, 0.5, 4.2, 0.48);
    for (let i = 0; i < 30; i++) {
      const ang = (i / 30) * Math.PI * 2;
      const spd = 6.0 + Math.random() * 5.0;
      const mat = i % 3 === 0 ? this.matGoldSpark : this.matTurboSpark;
      this.spawnParticle(
        x,
        y + 0.8,
        z,
        Math.cos(ang) * spd,
        2.5 + Math.random() * 5.0,
        Math.sin(ang) * spd,
        0.25 + Math.random() * 0.16,
        0.6 + Math.random() * 0.3,
        6.5,
        mat,
        false,
      );
    }
  }

  public emitSmashShatter(x: number, y: number, z: number, type: 'snowball' | 'tree'): void {
    this.emitShockwaveRing(x, y + 0.35, z, type === 'tree' ? 0xfacc15 : 0x67e8f9, 0.55, 3.6, 0.38);
    const count = type === 'tree' ? 30 : 26;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 5.5 + Math.random() * 7.5;
      let mat: THREE.Material = this.matSnowSpray;
      let useBox = false;
      if (type === 'tree') {
        const r = Math.random();
        if (r < 0.48) {
          mat = this.matPineChunk;
          useBox = false;
        } else if (r < 0.72) {
          mat = this.matWoodChunk;
          useBox = true;
        } else {
          mat = this.matSnowSpray;
        }
      } else {
        mat = i % 4 === 0 ? this.matIceShard : this.matSnowSpray;
      }
      this.spawnParticle(
        x + (Math.random() - 0.5) * 1.1,
        y + 0.7 + Math.random() * (type === 'tree' ? 2.4 : 0.8),
        z + (Math.random() - 0.5) * 0.8,
        Math.cos(ang) * spd,
        4.0 + Math.random() * 6.5,
        Math.sin(ang) * spd - 4.0,
        0.26 + Math.random() * 0.28,
        0.65 + Math.random() * 0.45,
        15.0,
        mat,
        useBox,
      );
    }
  }

  public emitCrashBurst(x: number, y: number, z: number): void {
    this.emitShockwaveRing(x, y + 0.25, z, 0xfb7185, 0.65, 4.4, 0.44);
    for (let i = 0; i < 36; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 4.2 + Math.random() * 7.0;
      const mat = i % 3 === 0 ? this.matIceShard : this.matSnowSpray;
      this.spawnParticle(
        x,
        y + 0.6,
        z,
        Math.cos(ang) * spd,
        3.6 + Math.random() * 5.8,
        Math.sin(ang) * spd,
        0.26 + Math.random() * 0.22,
        0.75 + Math.random() * 0.45,
        13.5,
        mat,
        false,
      );
    }
  }

  public emitJumpBurst(x: number, y: number, z: number, boosted = false, comboMultiplier = 1): void {
    const comboExtra = Math.min(20, Math.max(0, comboMultiplier - 1) * 3);
    const count = (boosted ? 52 : 44) + comboExtra;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.28;
      const isOuterRing = i < Math.floor(count * 0.45);
      const spd = (boosted ? 6.2 : 4.8) + Math.random() * (isOuterRing ? 6.8 : 4.2);
      const mat =
        comboMultiplier >= 4 && i % 5 === 0
          ? this.matNeonSpark
          : i % 3 === 0
            ? this.matGoldSpark
            : i % 4 === 0
              ? this.matTurboSpark
              : i % 5 === 0
                ? this.matIceShard
                : this.matSnowSpray;
      this.spawnParticle(
        x + (Math.random() - 0.5) * 1.9,
        y + 0.24 + (isOuterRing ? 0.15 : 0),
        z + (Math.random() - 0.5) * 1.0,
        Math.cos(ang) * spd,
        (isOuterRing ? 6.2 : 4.6) + Math.random() * 6.4,
        Math.sin(ang) * spd + 3.8,
        0.28 + Math.random() * 0.24,
        0.68 + Math.random() * 0.38,
        10.2,
        mat,
        i % 6 === 0,
      );
    }
  }

  public emitLandingBurst(
    x: number,
    z: number,
    intensity = 1.0,
    isStunt = false,
    comboMultiplier = 1,
  ): void {
    const scale = Math.max(0.9, Math.min(1.8, intensity));
    const count = Math.round((isStunt ? 44 : 30) * scale) + Math.min(16, Math.max(0, comboMultiplier - 2) * 3);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.22;
      const isSparkle = isStunt && i % 2 === 0;
      const spd = (isSparkle ? 5.6 : 4.8 + Math.random() * 6.2) * scale;
      const mat = isStunt
        ? comboMultiplier >= 4 && i % 5 === 0
          ? this.matNeonSpark
          : i % 3 === 0
            ? this.matGoldSpark
            : i % 4 === 0
              ? this.matTurboSpark
              : i % 5 === 0
                ? this.matIceShard
                : this.matSnowSpray
        : i % 5 === 0
          ? this.matIceShard
          : this.matSnowSpray;
      this.spawnParticle(
        x + Math.cos(ang) * 0.72,
        0.22,
        z + Math.sin(ang) * 0.72,
        Math.cos(ang) * spd,
        (isSparkle ? 4.4 : 2.6) * scale + Math.random() * 4.6 * scale,
        Math.sin(ang) * spd + 2.4,
        (0.26 + Math.random() * 0.22) * Math.min(1.3, scale),
        0.54 + Math.random() * 0.36,
        isSparkle ? 9.5 : 12.2,
        mat,
        isSparkle && i % 6 === 0,
      );
    }
  }

  public emitComboTrickBurst(x: number, y: number, z: number, comboMultiplier: number): void {
    const tier = Math.max(1, Math.min(8, comboMultiplier));
    const count = Math.min(72, 28 + tier * 6);
    const mats =
      tier >= 4
        ? [this.matGoldSpark, this.matTurboSpark, this.matNeonSpark, this.matCrimsonSpark, this.matSnowSpray]
        : [this.matGoldSpark, this.matTurboSpark, this.matCrimsonSpark, this.matSnowSpray];
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.24;
      const isSpiralCrown = tier >= 3 && i % 3 === 0;
      const spd = (isSpiralCrown ? 6.8 : 5.2) + Math.random() * (5.2 + tier * 0.7);
      this.spawnParticle(
        x + (Math.random() - 0.5) * 1.25,
        y + 0.85 + Math.random() * 0.75,
        z + (Math.random() - 0.5) * 0.9,
        Math.cos(ang) * spd,
        (isSpiralCrown ? 6.4 : 4.8) + Math.random() * (5.6 + tier * 0.52),
        Math.sin(ang) * spd,
        0.27 + Math.random() * (0.2 + tier * 0.018),
        0.72 + Math.random() * 0.4,
        isSpiralCrown ? 7.4 : 8.6,
        mats[i % mats.length],
        i % 5 === 0,
      );
    }
  }

  public emitIceBridgeCollapse(
    x: number,
    y: number,
    z: number,
    width = 6.0,
    countScale = 1.0,
  ): void {
    const count = Math.round(22 * Math.max(0.5, Math.min(1.6, countScale)));
    for (let i = 0; i < count; i++) {
      const sx = x + (Math.random() - 0.5) * width;
      const sz = z + (Math.random() - 0.5) * 2.2;
      const isShard = i % 3 !== 0;
      const mat = isShard ? this.matIceShard : this.matSnowSpray;
      this.spawnParticle(
        sx,
        y + 0.1 + Math.random() * 0.35,
        sz,
        (Math.random() - 0.5) * 5.8,
        2.2 + Math.random() * 4.4,
        (Math.random() - 0.5) * 4.2 + 2.0,
        0.22 + Math.random() * 0.28,
        0.62 + Math.random() * 0.42,
        15.5,
        mat,
        isShard && i % 2 === 0,
      );
    }
  }

  public emitAerialClearSparkle(x: number, y: number, z: number): void {
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const spd = 3.6 + Math.random() * 3.0;
      const mat = i % 2 === 0 ? this.matGoldSpark : this.matTurboSpark;
      this.spawnParticle(
        x,
        y + 0.5,
        z,
        Math.cos(ang) * spd,
        1.8 + Math.random() * 2.8,
        Math.sin(ang) * spd,
        0.18 + Math.random() * 0.12,
        0.38 + Math.random() * 0.2,
        6.5,
        mat,
        false,
      );
    }
  }

  public emitFlipSparkle(x: number, y: number, z: number, colorHex = 0xfef08a): void {
    this.emitShockwaveRing(x, y + 0.5, z, colorHex, 0.5, 3.6, 0.42);
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2 + Math.random() * 0.2;
      const spd = 4.6 + Math.random() * 4.4;
      const mat =
        i % 3 === 0 ? this.matGoldSpark : i % 3 === 1 ? this.matTurboSpark : this.matNeonSpark;
      this.spawnParticle(
        x + Math.cos(ang) * 0.4,
        y + 0.65 + (Math.random() - 0.5) * 0.4,
        z + Math.sin(ang) * 0.4,
        Math.cos(ang) * spd,
        1.5 + Math.random() * 3.8,
        Math.sin(ang) * spd,
        0.22 + Math.random() * 0.14,
        0.48 + Math.random() * 0.24,
        4.5,
        mat,
        i % 5 === 0,
      );
    }
  }

  public emitMagnetPickupBurst(x: number, y: number, z: number): void {
    this.emitShockwaveRing(x, y + 0.4, z, 0xe879f9, 0.5, 4.4, 0.5);
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2;
      const spd = 5.2 + Math.random() * 4.5;
      const mat = i % 3 === 0 ? this.matTurboSpark : this.matNeonSpark;
      this.spawnParticle(
        x,
        y + 0.8,
        z,
        Math.cos(ang) * spd,
        2.0 + Math.random() * 4.4,
        Math.sin(ang) * spd,
        0.22 + Math.random() * 0.14,
        0.55 + Math.random() * 0.28,
        5.5,
        mat,
        false,
      );
    }
  }

  public emitMagnetPullSpark(
    gx: number,
    gy: number,
    gz: number,
    px: number,
    py: number,
    pz: number,
  ): void {
    const dx = px - gx;
    const dy = py - gy;
    const dz = pz - gz;
    const len = Math.max(0.2, Math.hypot(dx, dy, dz));
    const speed = 7.5;
    this.spawnParticle(
      gx + (Math.random() - 0.5) * 0.3,
      gy + (Math.random() - 0.5) * 0.3,
      gz + (Math.random() - 0.5) * 0.3,
      (dx / len) * speed,
      (dy / len) * speed + 0.5,
      (dz / len) * speed,
      0.16 + Math.random() * 0.08,
      0.26 + Math.random() * 0.12,
      1.0,
      Math.random() < 0.65 ? this.matNeonSpark : this.matGoldSpark,
      false,
    );
  }

  public emitPloughPickupBurst(x: number, y: number, z: number): void {
    this.emitShockwaveRing(x, y + 0.4, z, 0xfacc15, 0.6, 4.8, 0.52);
    for (let i = 0; i < 32; i++) {
      const ang = (i / 32) * Math.PI * 2;
      const spd = 6.2 + Math.random() * 5.2;
      const mat = i % 2 === 0 ? this.matGoldSpark : this.matTurboSpark;
      this.spawnParticle(
        x,
        y + 0.7,
        z,
        Math.cos(ang) * spd,
        2.6 + Math.random() * 5.2,
        Math.sin(ang) * spd,
        0.26 + Math.random() * 0.16,
        0.6 + Math.random() * 0.3,
        7.5,
        mat,
        i % 4 === 0,
      );
    }
  }

  private ploughWakeTimer = 0;

  public emitPloughWake(x: number, y: number, z: number, speed: number, dt: number): void {
    this.ploughWakeTimer += dt;
    if (this.ploughWakeTimer < 0.022) return;
    this.ploughWakeTimer = 0;
    for (const side of [-1, 1]) {
      this.spawnParticle(
        x + side * 0.95,
        y + 0.25,
        z - 1.15,
        side * (4.2 + Math.random() * 3.2),
        2.4 + Math.random() * 2.6,
        speed * 0.22 + 1.8,
        0.24 + Math.random() * 0.14,
        0.38 + Math.random() * 0.18,
        10.5,
        Math.random() < 0.35 ? this.matGoldSpark : this.matSnowSpray,
        false,
      );
    }
  }

  public emitAnimalKickup(x: number, z: number, dirX: number): void {
    for (let i = 0; i < 16; i++) {
      this.spawnParticle(
        x + (Math.random() - 0.5) * 0.9,
        0.22 + Math.random() * 0.35,
        z + (Math.random() - 0.5) * 0.9,
        dirX * (2.5 + Math.random() * 4.2) + (Math.random() - 0.5) * 2.0,
        2.8 + Math.random() * 3.8,
        (Math.random() - 0.5) * 2.5,
        0.24 + Math.random() * 0.18,
        0.48 + Math.random() * 0.26,
        11.0,
        i % 4 === 0 ? this.matPineChunk : this.matSnowSpray,
        false,
      );
    }
  }

  public emitFinishCelebration(x: number, y: number, z: number): void {
    this.emitShockwaveRing(x, y + 0.45, z, 0xfacc15, 0.9, 6.2, 0.56);
    this.emitShockwaveRing(x, y + 1.8, z, 0x38bdf8, 0.7, 5.2, 0.48);
    const mats = [
      this.matGoldSpark,
      this.matCrimsonSpark,
      this.matTurboSpark,
      this.matEmeraldSpark,
      this.matSnowSpray,
    ];
    for (let i = 0; i < 64; i++) {
      const ang = Math.random() * Math.PI * 2;
      const isFountain = i < 24;
      const side = i % 2 === 0 ? -4.2 : 4.2;
      const spd = isFountain ? 2.4 + Math.random() * 4.2 : 4.8 + Math.random() * 8.5;
      this.spawnParticle(
        isFountain ? x + side + (Math.random() - 0.5) * 0.9 : x + (Math.random() - 0.5) * 5.2,
        isFountain ? y + 0.6 + Math.random() * 1.4 : y + 2.4 + Math.random() * 2.8,
        z + (Math.random() - 0.5) * 1.6,
        isFountain ? -Math.sign(side) * (1.2 + Math.random() * 2.5) + (Math.random() - 0.5) * 2.0 : Math.cos(ang) * spd,
        (isFountain ? 8.5 : 5.4) + Math.random() * 6.8,
        Math.sin(ang) * spd,
        0.24 + Math.random() * 0.18,
        1.15 + Math.random() * 0.7,
        8.2,
        mats[i % mats.length],
        i % 2 === 0,
      );
    }
  }

  /** Multi-colored 3D spherical winter firework burst high in the sky ahead of the sled */
  public emitFireworkBurst(
    x: number,
    y: number,
    z: number,
    paletteIndex = 0,
  ): void {
    const palettes: Array<{ ringHex: number; mats: THREE.Material[] }> = [
      { ringHex: 0xfacc15, mats: [this.matGoldSpark, this.matCrimsonSpark, this.matAmberSpark] },
      { ringHex: 0x38bdf8, mats: [this.matTurboSpark, this.matNeonSpark, this.matGoldSpark] },
      { ringHex: 0x34d399, mats: [this.matEmeraldSpark, this.matGoldSpark, this.matTurboSpark] },
      { ringHex: 0xf472b6, mats: [this.matNeonSpark, this.matCrimsonSpark, this.matTurboSpark] },
    ];
    const pal = palettes[((paletteIndex % palettes.length) + palettes.length) % palettes.length];
    this.emitShockwaveRing(x, y, z, pal.ringHex, 0.9, 6.4, 0.55);

    // Spherical chrysanthemum firework shell (outer ring + inner sparkling core)
    const count = 54;
    for (let i = 0; i < count; i++) {
      const isOuter = i < 38;
      // Golden-spiral distribution on a sphere for a crisp, balanced firework bloom
      const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i + Math.random() * 0.25;
      const dx = Math.sin(phi) * Math.cos(theta);
      const dy = Math.cos(phi);
      const dz = Math.sin(phi) * Math.sin(theta);
      const spd = isOuter ? 7.8 + Math.random() * 3.8 : 3.2 + Math.random() * 2.8;
      const mat = isOuter ? pal.mats[i % pal.mats.length] : this.matGoldSpark;
      this.spawnParticle(
        x + dx * 0.35,
        y + dy * 0.35,
        z + dz * 0.35,
        dx * spd,
        dy * spd + 1.8,
        dz * spd,
        isOuter ? 0.34 + Math.random() * 0.18 : 0.26 + Math.random() * 0.12,
        1.15 + Math.random() * 0.65,
        5.2,
        mat,
        i % 5 === 0,
      );
    }
  }

  /** Springy snow spray + cyan-gold shockwave for bouncy stunt recoveries */
  public emitBouncySaveBurst(x: number, y: number, z: number): void {
    this.emitShockwaveRing(x, y + 0.16, z, 0x38bdf8, 0.6, 3.4, 0.4);
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2 + Math.random() * 0.2;
      const spd = 4.2 + Math.random() * 5.6;
      const mat =
        i % 5 === 0 ? this.matGoldSpark : i % 3 === 0 ? this.matIceShard : this.matSnowSpray;
      this.spawnParticle(
        x + Math.cos(ang) * 0.7,
        y + 0.22,
        z + Math.sin(ang) * 0.7,
        Math.cos(ang) * spd,
        3.2 + Math.random() * 4.4,
        Math.sin(ang) * spd + 2.2,
        0.24 + Math.random() * 0.2,
        0.5 + Math.random() * 0.3,
        11.2,
        mat,
        false,
      );
    }
  }

  private avalanchePlumeTimer = 0;

  public emitAvalanchePlume(
    centerX: number,
    frontZ: number,
    halfWidth: number,
    danger: number,
    forwardSpeed: number,
    dt: number,
  ): void {
    const interval = Math.max(0.016, 0.048 - danger * 0.028);
    this.avalanchePlumeTimer += dt;
    if (this.avalanchePlumeTimer < interval) return;
    this.avalanchePlumeTimer = 0;

    const burstCount = 3 + Math.round(danger * 4);
    for (let i = 0; i < burstCount; i++) {
      const spreadX = (Math.random() - 0.5) * halfWidth * 2.1;
      const isIce = Math.random() < 0.22;
      const isRock = !isIce && Math.random() < 0.12;
      const mat = isIce ? this.matIceShard : isRock ? this.matWoodChunk : this.matSnowSpray;
      this.spawnParticle(
        centerX + spreadX,
        0.35 + Math.random() * (2.6 + danger * 2.2),
        frontZ + (Math.random() - 0.5) * 3.2,
        spreadX * 0.35 + (Math.random() - 0.5) * 3.8,
        3.2 + Math.random() * (4.5 + danger * 3.5),
        -forwardSpeed * (0.28 + Math.random() * 0.22),
        0.38 + Math.random() * (0.42 + danger * 0.26),
        0.55 + Math.random() * 0.45,
        8.5,
        mat,
        isRock,
      );
    }
  }

  public emitAvalancheEngulfBurst(x: number, y: number, z: number): void {
    for (let i = 0; i < 65; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 4.0 + Math.random() * 10.5;
      const mat = i % 4 === 0 ? this.matIceShard : this.matSnowSpray;
      this.spawnParticle(
        x + (Math.random() - 0.5) * 4.2,
        y + 0.5 + Math.random() * 2.6,
        z + (Math.random() - 0.5) * 3.0,
        Math.cos(ang) * spd,
        4.2 + Math.random() * 8.0,
        Math.sin(ang) * spd - 5.0,
        0.42 + Math.random() * 0.48,
        0.95 + Math.random() * 0.65,
        10.0,
        mat,
        false,
      );
    }
  }

  public emitBossVictoryCelebration(x: number, y: number, z: number): void {
    const mats = [this.matGoldSpark, this.matTurboSpark, this.matCrimsonSpark, this.matSnowSpray];
    for (let i = 0; i < 72; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 5.5 + Math.random() * 10.5;
      this.spawnParticle(
        x + (Math.random() - 0.5) * 6.5,
        y + 1.8 + Math.random() * 3.5,
        z + (Math.random() - 0.5) * 3.0,
        Math.cos(ang) * spd,
        6.5 + Math.random() * 8.5,
        Math.sin(ang) * spd,
        0.28 + Math.random() * 0.22,
        1.3 + Math.random() * 0.75,
        8.0,
        mats[i % mats.length],
        i % 2 === 0,
      );
    }
  }

  private rotorWashTimer = 0;

  public emitRotorWash(x: number, y: number, z: number, intensity: number, dt: number): void {
    if (intensity <= 0.05) return;
    this.rotorWashTimer += dt;
    if (this.rotorWashTimer < 0.028) return;
    this.rotorWashTimer = 0;

    const count = 3 + Math.round(intensity * 3);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = 1.0 + Math.random() * 2.8;
      const spd = (5.5 + Math.random() * 5.2) * intensity;
      this.spawnParticle(
        x + Math.cos(ang) * r,
        y + 0.15 + Math.random() * 0.45,
        z + Math.sin(ang) * r,
        Math.cos(ang) * spd,
        1.6 + Math.random() * 2.8,
        Math.sin(ang) * spd,
        0.26 + Math.random() * 0.22,
        0.48 + Math.random() * 0.34,
        4.2,
        i % 4 === 0 ? this.matIceShard : this.matSnowSpray,
        false,
      );
    }
  }

  public emitAvalancheArchImpact(x: number, y: number, z: number, halfWidth: number): void {
    // Massive snow-burst explosion + glacial shards + splintered finish-arch timber & red banners
    const count = 110;
    for (let i = 0; i < count; i++) {
      const spreadX = (Math.random() - 0.5) * halfWidth * 2.2;
      const ang = Math.random() * Math.PI * 2;
      const spd = 6.5 + Math.random() * 14.5;
      const r = Math.random();
      let mat: THREE.Material = this.matSnowSpray;
      let useBox = false;
      if (r < 0.18) {
        mat = this.matIceShard;
      } else if (r < 0.28) {
        mat = this.matWoodChunk;
        useBox = true;
      } else if (r < 0.36) {
        mat = this.matCrimsonSpark;
        useBox = true;
      } else if (r < 0.42) {
        mat = this.matGoldSpark;
      }
      this.spawnParticle(
        x + spreadX,
        y + 0.6 + Math.random() * 4.5,
        z + (Math.random() - 0.5) * 3.5,
        Math.cos(ang) * spd + spreadX * 0.45,
        6.5 + Math.random() * 13.5,
        Math.sin(ang) * spd - 9.0,
        0.38 + Math.random() * 0.58,
        1.05 + Math.random() * 0.85,
        11.0,
        mat,
        useBox,
      );
    }
  }

  /** Massive wide billowing powder plume for the collapsing Avalanche Escape snow wall */
  public emitAvalancheWallPlume(
    centerX: number,
    frontZ: number,
    halfWidth: number,
    danger: number,
    forwardSpeed: number,
    dt: number,
  ): void {
    const interval = Math.max(0.014, 0.036 - danger * 0.018);
    this.wallPlumeTimer += dt;
    if (this.wallPlumeTimer < interval) return;
    this.wallPlumeTimer = 0;

    const burstCount = 5 + Math.round(danger * 5);
    for (let i = 0; i < burstCount; i++) {
      const spreadX = (Math.random() - 0.5) * halfWidth * 2.4;
      const isCrestBillow = i % 3 === 0;
      const isIce = Math.random() < 0.16;
      const mat = isIce ? this.matIceShard : this.matSnowSpray;
      this.spawnParticle(
        centerX + spreadX,
        isCrestBillow ? 2.4 + Math.random() * 3.8 : 0.35 + Math.random() * 2.2,
        frontZ + (Math.random() - 0.5) * 3.8,
        spreadX * 0.25 + (Math.random() - 0.5) * 4.5,
        isCrestBillow ? 4.4 + Math.random() * 5.2 : 2.6 + Math.random() * 3.6,
        -forwardSpeed * (0.34 + Math.random() * 0.28),
        (isCrestBillow ? 0.58 : 0.42) + Math.random() * (0.46 + danger * 0.28),
        0.65 + Math.random() * 0.52,
        6.8,
        mat,
        false,
      );
    }
  }

  /** Luminous custom-colored holographic particle trail behind the Ghost Sled */
  public emitGhostTrail(
    x: number,
    y: number,
    z: number,
    primaryHex: number,
    secondaryHex: number,
    isAirborne: boolean,
    isTrick: boolean,
    dt: number,
  ): void {
    this.matGhostTrailPrimary.color.setHex(primaryHex);
    this.matGhostTrailPrimary.emissive.setHex(primaryHex);
    this.matGhostTrailSecondary.color.setHex(secondaryHex);
    this.matGhostTrailSecondary.emissive.setHex(secondaryHex);

    const interval = isTrick ? 0.012 : isAirborne ? 0.016 : 0.02;
    this.ghostTrailTimer += dt;
    if (this.ghostTrailTimer < interval) return;
    this.ghostTrailTimer = 0;

    // Twin glowing runner ribbons + floating holographic spark motes
    for (const side of [-0.46, 0.46]) {
      const mat = Math.random() < 0.65 ? this.matGhostTrailPrimary : this.matGhostTrailSecondary;
      this.spawnParticle(
        x + side + (Math.random() - 0.5) * 0.16,
        y + 0.22 + (isAirborne ? 0.22 : 0) + Math.random() * 0.28,
        z + 0.95 + Math.random() * 0.25,
        side * 0.8 + (Math.random() - 0.5) * 1.1,
        (isTrick ? 2.2 : isAirborne ? 1.4 : 0.85) + Math.random() * 1.4,
        5.2 + Math.random() * 3.6,
        (isTrick ? 0.24 : 0.18) + Math.random() * 0.11,
        0.38 + Math.random() * 0.24,
        1.4,
        mat,
        false,
      );
    }

    if (isTrick || Math.random() < 0.45) {
      this.spawnParticle(
        x + (Math.random() - 0.5) * 0.7,
        y + 0.75 + Math.random() * 0.65,
        z + 0.3,
        (Math.random() - 0.5) * 2.2,
        1.6 + Math.random() * 2.2,
        3.5 + Math.random() * 2.6,
        0.15 + Math.random() * 0.09,
        0.44 + Math.random() * 0.24,
        0.6,
        this.matGhostTrailSecondary,
        false,
      );
    }
  }

  public update(
    dt: number,
    anchorX: number,
    anchorZ: number,
    forwardSpeed: number,
    boosted = false,
  ): void {
    // Update falling & swirling snow around the sled/camera anchor (blizzard + dynamic snow flurries)
    const posAttr = this.snowPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const nowSec = performance.now() * 0.001;
    const blizz = this.blizzardIntensity;
    const flurry = this.flurryIntensity;
    const stormCombined = Math.max(blizz, flurry * 0.85);
    const gustWave = Math.sin(nowSec * 1.35) * 0.5 + Math.cos(nowSec * 2.4) * 0.5;
    const flurryGust = Math.sin(nowSec * 2.9) * 0.65 + Math.cos(nowSec * 4.3) * 0.35;
    const baseWindX = Math.sin(nowSec * 0.5) * 2.2 * this.snowfallIntensity;
    const blizzardWindX = -(13.5 + gustWave * 6.5) * blizz;
    const flurryWindX = (flurryGust * 10.5 - 5.5) * flurry;
    const totalWindX = baseWindX + blizzardWindX + flurryWindX;
    const fallScale = this.snowfallIntensity + stormCombined * 1.35;
    const swirlAmp = blizz * 5.2 + flurry * 4.6;

    for (let i = 0; i < this.snowCount; i++) {
      const idx = i * 3;
      const swirl = swirlAmp > 0.05 ? Math.sin(nowSec * 4.2 + i * 0.37) * swirlAmp : 0;
      let px = this.snowPositions[idx] + (this.snowVelocities[idx] + totalWindX + swirl) * dt;
      let py =
        this.snowPositions[idx + 1] +
        (this.snowVelocities[idx + 1] * fallScale + Math.cos(nowSec * 3.1 + i) * stormCombined * 1.8) * dt;
      let pz =
        this.snowPositions[idx + 2] +
        (this.snowVelocities[idx + 2] + forwardSpeed * (0.35 + stormCombined * 0.38)) * dt;

      if (py < -1) py = 24 + Math.random() * 6;
      if (px - anchorX > 34) px -= 68;
      else if (px - anchorX < -34) px += 68;
      if (pz - anchorZ > 22) pz -= 92;
      else if (pz - anchorZ < -70) pz += 92;

      this.snowPositions[idx] = px;
      this.snowPositions[idx + 1] = py;
      this.snowPositions[idx + 2] = pz;
    }
    posAttr.needsUpdate = true;

    // Update 3D blizzard & snow flurry wind streak ribbons
    const streakIntensity = Math.max(blizz, flurry * 0.68);
    const showStreaks = streakIntensity > 0.08;
    this.windStreakMat.opacity = showStreaks ? Math.min(0.42, streakIntensity * 0.42) : 0.0;
    for (let i = 0; i < this.windStreaks.length; i++) {
      const ws = this.windStreaks[i];
      ws.mesh.visible = showStreaks;
      if (!showStreaks) continue;

      ws.x += ws.vx * (0.65 + streakIntensity * 0.65) * dt;
      ws.z += (ws.vz + forwardSpeed * 0.55) * dt;
      ws.y += Math.sin(nowSec * 5.0 + ws.phase) * 1.4 * dt;

      if (ws.x - anchorX < -22) ws.x = anchorX + 20 + Math.random() * 8;
      if (ws.z - anchorZ > 10) {
        ws.z = anchorZ - 36 - Math.random() * 14;
        ws.y = 1.0 + Math.random() * 8.5;
      }
      ws.mesh.position.set(ws.x, ws.y, ws.z);
    }

    // Update 3D rolling fog patch mist banks
    const fogPatch = this.fogPatchIntensity;
    const showFogBanks = fogPatch > 0.04;
    this.fogBankMat.opacity = showFogBanks ? Math.min(0.34, fogPatch * 0.34) : 0.0;
    for (let i = 0; i < this.fogBanks.length; i++) {
      const fb = this.fogBanks[i];
      fb.mesh.visible = showFogBanks;
      if (!showFogBanks) continue;

      fb.x += fb.vx * dt;
      fb.z += (fb.vz + forwardSpeed * 0.42) * dt;
      if (fb.x - anchorX > 22) fb.x = anchorX - 20;
      else if (fb.x - anchorX < -22) fb.x = anchorX + 20;
      if (fb.z - anchorZ > 4) {
        fb.z = anchorZ - 58 - Math.random() * 26;
        fb.x = anchorX + (Math.random() - 0.5) * 26;
        fb.y = 1.4 + Math.random() * 2.8;
      }
      const breathe = 1 + Math.sin(nowSec * 1.1 + fb.phase) * 0.08;
      fb.mesh.position.set(fb.x, fb.y + Math.sin(nowSec * 0.8 + fb.phase) * 0.35, fb.z);
      fb.mesh.scale.set(fb.baseScaleX * breathe, fb.baseScaleY * breathe, 1);
    }

    // Update high-speed 3D downhill slipstream speed-lines around camera periphery
    const speedIntensity = Math.max(
      boosted ? 0.92 : 0,
      Math.min(1, (forwardSpeed - 27) / 24),
    );
    const showSpeedLines = speedIntensity > 0.04;
    this.speedLineMat.opacity = showSpeedLines ? speedIntensity * (boosted ? 0.52 : 0.34) : 0.0;
    this.speedLineMat.color.setHex(boosted ? 0x67e8f9 : 0xe0f7ff);
    for (let i = 0; i < this.speedLines.length; i++) {
      const sl = this.speedLines[i];
      sl.mesh.visible = showSpeedLines;
      if (!showSpeedLines) continue;
      sl.zOffset += forwardSpeed * (1.25 + speedIntensity * 0.65) * sl.speedScale * dt;
      if (sl.zOffset > 10) {
        sl.zOffset = -28 - Math.random() * 16;
      }
      const sx = anchorX + Math.cos(sl.angle) * sl.radius;
      const sy = Math.max(0.75, 3.2 + Math.sin(sl.angle) * sl.radius * 0.58);
      sl.mesh.position.set(sx, sy, anchorZ + sl.zOffset);
      sl.mesh.scale.set(1, 1, sl.baseLen * (0.75 + speedIntensity * 1.15));
    }

    // Update pooled 3D shockwave rings
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      if (sw.life <= 0) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.mesh.visible = false;
        sw.mat.opacity = 0;
        continue;
      }
      const p = 1 - sw.life / sw.maxLife;
      const eased = 1 - Math.pow(1 - p, 2.2);
      const scale = sw.startScale + (sw.endScale - sw.startScale) * eased;
      sw.mesh.scale.setScalar(scale);
      sw.mat.opacity = (1 - p) * (1 - p) * 0.85;
    }

    // Update pooled 3D burst particles
    for (let i = this.activeBursts.length - 1; i >= 0; i--) {
      const p = this.activeBursts[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        this.activeBursts.splice(i, 1);
        this.pool.push(p);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      const ratio = Math.max(0.01, p.life / p.maxLife);
      p.mesh.scale.setScalar(p.baseScale * ratio);
    }
  }

  public clearBursts(): void {
    while (this.activeBursts.length > 0) {
      const p = this.activeBursts.pop()!;
      p.mesh.visible = false;
      this.pool.push(p);
    }
    this.trackSamples = [];
    this.lastTrackZ = 9999;
    this.trackLeftGeo.setDrawRange(0, 0);
    this.trackRightGeo.setDrawRange(0, 0);
    for (const sw of this.shockwaves) {
      sw.life = 0;
      sw.mesh.visible = false;
      sw.mat.opacity = 0;
    }
  }

  public dispose(): void {
    this.clearBursts();
    this.snowPoints.geometry.dispose();
    (this.snowPoints.material as THREE.Material).dispose();
    this.fogBankGeo.dispose();
    this.fogBankMat.dispose();
    this.fogBankTex.dispose();
    this.windStreakGeo.dispose();
    this.windStreakMat.dispose();
    this.speedLineGeo.dispose();
    this.speedLineMat.dispose();
    this.trackLeftGeo.dispose();
    this.trackRightGeo.dispose();
    this.trackMat.dispose();
    this.shockwaveGeo.dispose();
    for (const sw of this.shockwaves) {
      sw.mat.dispose();
    }
    this.unitBoxGeo.dispose();
    this.unitOctaGeo.dispose();
    this.matSnowSpray.dispose();
    this.matIceShard.dispose();
    this.matPineChunk.dispose();
    this.matWoodChunk.dispose();
    this.matGoldSpark.dispose();
    this.matTurboSpark.dispose();
    this.matCrimsonSpark.dispose();
    this.matNeonSpark.dispose();
    this.matEmeraldSpark.dispose();
    this.matAmberSpark.dispose();
    this.matGhostTrailPrimary.dispose();
    this.matGhostTrailSecondary.dispose();
  }
}
