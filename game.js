/**
 * Crystal Hollow - The Geode Trails
 * Modular HTML5 Canvas 2D Game Architecture
 *
 * Subsystems:
 *  1. CONFIG & LEVELS      - Arena geometry, palette, and multi-chamber definitions
 *  2. AudioSystem          - Procedural Web Audio API crystal sound synthesis
 *  3. GameStateManager     - Finite state machine & overlay synchronization
 *  4. InputHandler         - Keyboard & touch directional input with buffering
 *  5. LevelManager         - Grid initialization, chutes, crystal nodes, and shards
 *  6. CollisionSystem      - Shard-wall bounces, trail-shard hits, and safe checks
 *  7. UpdateSystem         - Wheel movement, BFS flood-fill capture, chutes, FX
 *  8. RenderSystem         - Offscreen cave/territory caches + 60fps canvas draw
 *  9. GameController       - Initialization, UI binding, resize, and main loop
 */

'use strict';

/* ============================================================================
 * 1. CONFIG & LEVELS
 * ========================================================================== */

const CONFIG = {
  CANVAS_WIDTH: 1200,
  CANVAS_HEIGHT: 720,
  GRID_COLS: 56,
  GRID_ROWS: 36,
  CELL_SIZE: 16,
  ARENA_X: (1200 - 56 * 16) / 2, // 152
  ARENA_Y: (720 - 36 * 16) / 2,  // 72
  ARENA_WIDTH: 56 * 16,          // 896
  ARENA_HEIGHT: 36 * 16,         // 576
  PLAYER_SPEED_CELLS: 15.5,      // Cells per second
  INITIAL_LIVES: 3,
  INVULNERABLE_TIME: 1.6,
  MAX_DT: 0.05
};

const CELL_TYPE = {
  UNCLAIMED: 0,
  CAPTURED: 1,
  TRAIL: 2
};

const HAZARD_TYPE = {
  STATIONARY: 'stationary',
  ROTATING: 'rotating',
  PULSATING: 'pulsating',
  GUARDIAN: 'guardian'
};

const HAZARD_PHASE = {
  DORMANT: 'DORMANT',
  WARNING: 'WARNING',
  ACTIVE: 'ACTIVE'
};

const COLLECTIBLE_TYPE = {
  AMETHYST: 'amethyst',
  AZURE: 'azure',
  EMERALD: 'emerald',
  GOLDEN: 'golden',
  PRISM: 'prism'
};

const COLLECTIBLE_CATALOG = {
  amethyst: {
    label: 'Amethyst Shard',
    color: '#c084fc',
    glow: '#a855f7',
    outline: '#f3e8ff',
    popup: '+250 AMETHYST'
  },
  azure: {
    label: 'Azure Crystal',
    color: '#00d4ff',
    glow: '#38bdf8',
    outline: '#e0f7ff',
    popup: 'SPEED BOOST!'
  },
  emerald: {
    label: 'Emerald Crystal',
    color: '#10b981',
    glow: '#34d399',
    outline: '#d1fae5',
    popup: '+1 ENERGY UNIT'
  },
  golden: {
    label: 'Golden Geode',
    color: '#fbbf24',
    glow: '#f59e0b',
    outline: '#fffbeb',
    popup: '+850 GEODE!'
  },
  prism: {
    label: 'Prism Crystal',
    color: '#ff70d9',
    glow: '#38f2d8',
    outline: '#ffffff',
    popup: 'PRISM SHIELD!'
  }
};

const GAME_STATES = {
  MENU: 'MENU',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
  GAME_OVER: 'GAME_OVER',
  VICTORY: 'VICTORY'
};

const PALETTE = {
  caveDeep: '#101b42',
  caveMid: '#1c2e66',
  caveVein: 'rgba(103, 248, 228, 0.24)',
  unclaimedFill: '#182752',
  unclaimedTileA: '#1e3163',
  unclaimedTileB: '#233870',
  unclaimedGrid: 'rgba(130, 190, 255, 0.24)',
  safeTileFill: '#0e7c86',
  safeTileGlow: '#5ffbf1',
  capturedColors: [
    { base: '#00b4d8', light: '#72efdd', edge: '#b8fff6' }, // Cyan
    { base: '#06d6a0', light: '#80ffdb', edge: '#c4fff0' }, // Turquoise
    { base: '#d946ef', light: '#f5a3ff', edge: '#ffd6ff' }, // Magenta
    { base: '#f59e0b', light: '#fde68a', edge: '#fff5c0' }  // Gold
  ],
  capturedEdge: '#c8fff8',
  trailCore: '#fff3b0',
  trailGlow: '#ffd166',
  trailLine: '#6fffe9',
  dangerFill: 'rgba(255, 46, 126, 0.28)',
  dangerGlow: '#ff2e7e',
  wheelOuter: '#a5fff6',
  wheelInner: '#ffd166',
  aetherCyan: '#2ef2d8',
  surgeRose: '#ff3b8d',
  surgeAmber: '#ffb703',
  nodeGold: '#ffd166',
  shardMagenta: '#ff2e88',
  shardViolet: '#c084fc'
};

const STORAGE_KEY_UNLOCKED = 'crystal_hollow_unlocked_level';

const LEVELS = [
  {
    id: 1,
    name: 'Crystal Awakening',
    gridCols: 36,
    gridRows: 24,
    targetPercent: 25,
    shardCount: 1,
    hazards: { guardian: 1, stationary: 0, rotating: 0, pulsating: 0 },
    shardSpeed: 98,
    nodeCount: 4,
    ambientChuteRate: 0.45,
    requiresBalance: true,
    balanceTolerance: 40,
    isTutorial: true,
    objective: { type: 'balanced', label: 'Capture 25% & balance Azure/Ember (±40%)' },
    accentColor: '#5eead4',
    environment: {
      bgInner: '#1e3e6a',
      bgMid: '#252463',
      bgOuter: '#14153d',
      poolColors: ['rgba(46, 242, 216, 0.24)', 'rgba(192, 132, 252, 0.24)', 'rgba(94, 234, 212, 0.20)', 'rgba(167, 139, 250, 0.20)'],
      unclaimedA: '#1c2b5e',
      unclaimedB: '#22336e',
      crystalHues: ['#2ef2d8', '#c4b5fd', '#5eead4', '#a78bfa']
    }
  },
  {
    id: 2,
    name: 'Amethyst Labyrinth',
    gridCols: 46,
    gridRows: 30,
    targetPercent: 35,
    shardCount: 6,
    hazards: { guardian: 2, stationary: 1, rotating: 2, pulsating: 1 },
    shardSpeed: 132,
    nodeCount: 5,
    ambientChuteRate: 0.72,
    requiresBalance: true,
    balanceTolerance: 26,
    layout: 'amethyst_labyrinth',
    magentaTrail: true,
    objective: { type: 'balanced', label: 'Capture 35% through crystal maze with chutes balanced' },
    accentColor: '#e879f9',
    environment: {
      bgInner: '#361859',
      bgMid: '#241042',
      bgOuter: '#140928',
      poolColors: [
        'rgba(232, 121, 249, 0.25)',
        'rgba(244, 114, 182, 0.24)',
        'rgba(168, 85, 247, 0.22)',
        'rgba(217, 70, 239, 0.16)'
      ],
      unclaimedA: '#23133d',
      unclaimedB: '#2b1749',
      crystalHues: ['#e879f9', '#f472b6', '#c084fc', '#fb7185']
    }
  },
  {
    id: 3,
    name: 'Emerald Resonance',
    gridCols: 50,
    gridRows: 32,
    targetPercent: 45,
    shardCount: 7,
    hazards: { guardian: 1, stationary: 1, rotating: 1, pulsating: 4 },
    shardSpeed: 138,
    nodeCount: 6,
    ambientChuteRate: 0.85,
    requiresBalance: true,
    balanceTolerance: 24,
    layout: 'emerald_resonance',
    resonantWavesAffectDrawing: true,
    complexArrays: true,
    objective: { type: 'arrays', minArrays: 3, label: 'Capture 45%, balance chutes, & align 3 Complex Arrays' },
    accentColor: '#10e89b',
    environment: {
      bgInner: '#0e4f47',
      bgMid: '#093435',
      bgOuter: '#061d24',
      poolColors: [
        'rgba(16, 232, 155, 0.25)',
        'rgba(45, 212, 191, 0.22)',
        'rgba(52, 211, 153, 0.20)',
        'rgba(6, 182, 212, 0.16)'
      ],
      unclaimedA: '#0b2e33',
      unclaimedB: '#0f3a3e',
      crystalHues: ['#10e89b', '#2dd4bf', '#34d399', '#22d3ee']
    }
  },
  {
    id: 4,
    name: 'Sapphire Pressure',
    gridCols: 54,
    gridRows: 34,
    targetPercent: 50,
    shardCount: 7,
    hazards: { guardian: 3, stationary: 1, rotating: 2, pulsating: 1 },
    shardSpeed: 176,
    nodeCount: 6,
    ambientChuteRate: 1.12,
    requiresBalance: true,
    balanceTolerance: 16,
    layout: 'sapphire_pressure',
    hasPressureZones: true,
    objective: { type: 'arrays', minArrays: 4, label: 'Capture 50%, balance chutes (±16%), & activate all 4 Arrays' },
    accentColor: '#3b82f6',
    environment: {
      bgInner: '#0c3570',
      bgMid: '#07224d',
      bgOuter: '#04122e',
      poolColors: [
        'rgba(59, 130, 246, 0.28)',
        'rgba(14, 165, 233, 0.24)',
        'rgba(96, 165, 250, 0.20)',
        'rgba(37, 99, 235, 0.18)'
      ],
      unclaimedA: '#081f47',
      unclaimedB: '#0c2757',
      crystalHues: ['#3b82f6', '#60a5fa', '#0ea5e9', '#93c5fd']
    }
  },
  {
    id: 5,
    name: 'Ruby Inferno',
    gridCols: 58,
    gridRows: 36,
    targetPercent: 60,
    shardCount: 9,
    hazards: { guardian: 3, stationary: 2, rotating: 2, pulsating: 2 },
    shardSpeed: 194,
    nodeCount: 6,
    ambientChuteRate: 1.24,
    requiresBalance: true,
    balanceTolerance: 15,
    unstableChutes: true,
    smallerSafeZones: true,
    hasHazardSurges: true,
    layout: 'ruby_inferno',
    objective: {
      type: 'multi',
      minArrays: 3,
      minCollected: 3,
      minSealed: 1,
      label: 'Capture 60%, tight balance (±15%), 3 Arrays, 3 Crystals & 1 Sealed Shard'
    },
    accentColor: '#fb7185',
    environment: {
      bgInner: '#5c1414',
      bgMid: '#3a0b12',
      bgOuter: '#1c050a',
      poolColors: [
        'rgba(239, 68, 68, 0.30)',
        'rgba(249, 115, 22, 0.25)',
        'rgba(245, 158, 11, 0.22)',
        'rgba(244, 63, 94, 0.18)'
      ],
      unclaimedA: '#2b0b12',
      unclaimedB: '#380e16',
      crystalHues: ['#ef4444', '#f97316', '#f59e0b', '#fbbf24']
    }
  },
  {
    id: 6,
    name: 'Prism Convergence',
    gridCols: 60,
    gridRows: 38,
    targetPercent: 70,
    shardCount: 9,
    hazards: { guardian: 3, stationary: 2, rotating: 2, pulsating: 2 },
    shardSpeed: 204,
    nodeCount: 3,
    limitedPowerups: true,
    ambientChuteRate: 1.32,
    requiresBalance: true,
    balanceTolerance: 13,
    unstableChutes: true,
    complexArrays: true,
    resonantWavesAffectDrawing: true,
    layout: 'prism_convergence',
    objective: {
      type: 'arrays',
      minArrays: 4,
      label: 'Capture 70%, tight balance (±13%), & align all 4 Complex Arrays'
    },
    accentColor: '#f472b6',
    environment: {
      bgInner: '#2e1658',
      bgMid: '#181340',
      bgOuter: '#0a0824',
      poolColors: [
        'rgba(244, 114, 182, 0.25)',
        'rgba(56, 189, 248, 0.24)',
        'rgba(52, 211, 153, 0.22)',
        'rgba(250, 204, 21, 0.22)'
      ],
      unclaimedA: '#16143b',
      unclaimedB: '#1d194a',
      crystalHues: ['#ff5ea8', '#38bdf8', '#34d399', '#fbbf24', '#c084fc']
    }
  },
  {
    id: 7,
    name: 'The Geode Core',
    gridCols: 68,
    gridRows: 42,
    targetPercent: 80,
    shardCount: 11,
    hazards: { guardian: 4, stationary: 2, rotating: 3, pulsating: 2 },
    shardSpeed: 212,
    nodeCount: 7,
    ambientChuteRate: 1.4,
    requiresBalance: true,
    balanceTolerance: 12,
    unstableChutes: true,
    complexArrays: true,
    finalActivationSequence: true,
    layout: 'geode_core',
    objective: {
      type: 'arrays',
      minArrays: 4,
      label: 'Capture 80%, balance Chutes (±12%), & Awaken all 4 Heart Arrays'
    },
    accentColor: '#ffd166',
    environment: {
      bgInner: '#431f7a',
      bgMid: '#23134f',
      bgOuter: '#100829',
      poolColors: [
        'rgba(255, 209, 102, 0.25)',
        'rgba(255, 94, 168, 0.24)',
        'rgba(56, 242, 216, 0.22)',
        'rgba(192, 132, 252, 0.22)'
      ],
      unclaimedA: '#211852',
      unclaimedB: '#291e63',
      crystalHues: ['#ffd166', '#ff5ea8', '#38f2d8', '#38bdf8', '#c084fc', '#fb923c']
    }
  }
];

/* ============================================================================
 * 2. AUDIO SYSTEM (Procedural Web Audio Synthesizer)
 * ========================================================================== */

const AudioSystem = {
  ctx: null,
  enabled: true,
  musicEnabled: true,
  masterVolume: 0.8,
  musicTimer: null,
  musicStep: 0,
  lastWarningAt: 0,
  lastMoveAt: 0,

  ensureContext(force = false) {
    if (!this.enabled && !force) return null;
    if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  },

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  },

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    if (this.musicEnabled) {
      this.startMusic();
    } else {
      this.stopMusic();
    }
    return this.musicEnabled;
  },

  startMusic() {
    if (!this.musicEnabled || this.musicTimer) return;
    const ctx = this.ensureContext(true);
    if (!ctx) return;

    const scale = [261.63, 329.63, 392.0, 493.88, 587.33, 739.99, 783.99, 987.77];
    const chords = [
      [130.81, 196.0, 246.94], // Cmaj7
      [110.0, 164.81, 220.0],  // Am7
      [174.61, 220.0, 261.63], // Fmaj
      [146.83, 220.0, 293.66]  // Dsus2
    ];
    const pattern = [0, 2, 4, 5, 7, 5, 4, 3, 1, 2, 4, 6, 7, 4, 2, 0];

    this.musicTimer = setInterval(() => {
      if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
      try {
        const now = this.ctx.currentTime;
        const noteFreq = scale[pattern[this.musicStep % pattern.length]];

        const mv = Math.max(0.05, this.masterVolume);
        // Ethereal crystal bell arpeggio note
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(noteFreq, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.022 * mv, now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.95);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 1.0);

        // Warm harmonic cavern pad every 8 steps
        if (this.musicStep % 8 === 0) {
          const chord = chords[Math.floor(this.musicStep / 8) % chords.length];
          chord.forEach((padFreq) => {
            const padOsc = this.ctx.createOscillator();
            const padGain = this.ctx.createGain();
            padOsc.type = 'triangle';
            padOsc.frequency.setValueAtTime(padFreq, now);
            padGain.gain.setValueAtTime(0.0005, now);
            padGain.gain.linearRampToValueAtTime(0.011 * mv, now + 0.65);
            padGain.gain.exponentialRampToValueAtTime(0.0005, now + 3.6);
            padOsc.connect(padGain);
            padGain.connect(this.ctx.destination);
            padOsc.start(now);
            padOsc.stop(now + 3.7);
          });
        }
        this.musicStep = (this.musicStep + 1) % 64;
      } catch (_) {
        // Ignore background audio glitches
      }
    }, 520);
  },

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  },

  playTone(freq, duration, type = 'sine', volume = 0.08, slideTo = null) {
    const ctx = this.ensureContext();
    if (!ctx || this.masterVolume <= 0.01) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      }
      gain.gain.setValueAtTime(Math.max(0.0015, volume * this.masterVolume), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    } catch (_) {
      // Ignore audio errors when context is unavailable
    }
  },

  playUiClick() {
    this.playTone(620, 0.06, 'sine', 0.04, 780);
  },

  playCrystalMove(isTrailing = false) {
    const now = performance.now();
    if (now - this.lastMoveAt < 85) return;
    this.lastMoveAt = now;
    if (isTrailing) {
      this.playTone(520, 0.045, 'triangle', 0.025, 620);
    } else {
      this.playTone(360, 0.035, 'sine', 0.014, 410);
    }
  },

  playCapture(areaRatio) {
    const base = 360 + Math.min(340, areaRatio * 900);
    this.playTone(base, 0.18, 'triangle', 0.09, base * 1.35);
    setTimeout(() => this.playTone(base * 1.5, 0.22, 'sine', 0.07), 55);
  },

  playChuteActivate() {
    this.playTone(440, 0.18, 'sine', 0.055, 660);
    setTimeout(() => this.playTone(554.37, 0.2, 'triangle', 0.05, 830.61), 65);
  },

  playHazardWarning() {
    const now = performance.now();
    if (now - this.lastWarningAt < 1800) return;
    this.lastWarningAt = now;
    this.playTone(740, 0.14, 'triangle', 0.055, 587.33);
  },

  playNodeCollect() {
    this.playTone(660, 0.14, 'sine', 0.09, 990);
    setTimeout(() => this.playTone(990, 0.2, 'triangle', 0.07, 1320), 60);
  },

  playCollectible(type) {
    if (type === COLLECTIBLE_TYPE.AMETHYST) {
      this.playTone(587.33, 0.14, 'triangle', 0.08, 880);
      setTimeout(() => this.playTone(880, 0.16, 'sine', 0.06), 45);
    } else if (type === COLLECTIBLE_TYPE.AZURE) {
      [523.25, 659.25, 987.77].forEach((f, idx) => {
        setTimeout(() => this.playTone(f, 0.12, 'sine', 0.07, f * 1.18), idx * 35);
      });
    } else if (type === COLLECTIBLE_TYPE.EMERALD) {
      this.playTone(440, 0.16, 'sine', 0.08, 554.37);
      setTimeout(() => this.playTone(659.25, 0.24, 'triangle', 0.08, 880), 65);
    } else if (type === COLLECTIBLE_TYPE.GOLDEN) {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, idx) => {
        setTimeout(() => this.playTone(f, 0.18, 'triangle', 0.08), idx * 45);
      });
    } else if (type === COLLECTIBLE_TYPE.PRISM) {
      [493.88, 739.99, 987.77, 1479.98].forEach((f, idx) => {
        setTimeout(() => this.playTone(f, 0.22, 'sine', 0.07), idx * 50);
      });
    } else {
      this.playNodeCollect();
    }
  },

  playTrailStep() {
    this.playCrystalMove(true);
  },

  playDamage() {
    this.playTone(210, 0.28, 'sawtooth', 0.09, 75);
    setTimeout(() => this.playTone(145, 0.25, 'square', 0.05, 55), 50);
  },

  playLevelComplete() {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      setTimeout(() => this.playTone(freq, 0.24, 'triangle', 0.08), i * 80);
    });
  },

  playVictory() {
    [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5, 1567.98].forEach((freq, i) => {
      setTimeout(() => this.playTone(freq, 0.34, 'triangle', 0.085), i * 95);
    });
  }
};

/* ============================================================================
 * 3. GAME STATE MANAGER
 * ========================================================================== */

function createGameState() {
  return {
    phase: GAME_STATES.MENU,
    unlockedMaxLevel: 1,
    levelRecords: {},
    selectedLevelIndex: 0,
    currentLevelIndex: 0,
    score: 0,
    lives: CONFIG.INITIAL_LIVES,
    capturedCells: 0,
    initialCapturedInterior: 0,
    totalInteriorCells: (CONFIG.GRID_COLS - 2) * (CONFIG.GRID_ROWS - 2),
    capturedPercent: 0,
    bestPercentThisRun: 0,
    levelStats: {
      collectedCount: 0,
      sealedHazardsCount: 0
    },
    tutorial: {
      hasMoved: false,
      hasStartedTrail: false,
      hasCapturedOnce: false
    },
    completingTimer: 0,
    grid: new Uint8Array(CONFIG.GRID_COLS * CONFIG.GRID_ROWS),
    trailCells: [],
    player: {
      gx: Math.floor(CONFIG.GRID_COLS / 2),
      gy: 0,
      targetGx: Math.floor(CONFIG.GRID_COLS / 2),
      targetGy: 0,
      px: 0,
      py: 0,
      dir: { dx: 1, dy: 0 },
      visualHeading: 0,
      moving: false,
      moveProgress: 0,
      isTrailing: false,
      safeAnchor: { gx: Math.floor(CONFIG.GRID_COLS / 2), gy: 0 },
      wheelAngle: 0,
      innerAngle: 0,
      movePulse: 0,
      snapPulse: 0,
      sparkTimer: 0,
      wakePoints: [],
      invulnTimer: 0,
      azureSpeedTimer: 0,
      prismShieldTimer: 0,
      waveDampenTimer: 0,
      pressureMod: 1.0,
      pressureTimer: 0,
      pressureLabel: '',
      scorchHeat: 0
    },
    collectibleRespawnTimer: 0,
    hazardSurge: {
      timer: 8.5,
      activeTimer: 0,
      warningTimer: 0
    },
    chutes: {
      azure: { charge: 34, throughput: 42, efficiency: 95, pulse: 0, flowTimer: 0, unstable: false },
      ember: { charge: 34, throughput: 42, efficiency: 95, pulse: 0, flowTimer: 0, unstable: false },
      imbalanceDiff: 0,
      isBalanced: true,
      isWarning: false,
      warningLabel: 'BALANCED'
    },
    shards: [],
    pressureZones: [],
    crystalNodes: [],
    planimeterArrays: [],
    activeArrayCount: 0,
    particles: [],
    floatingTexts: [],
    captureFlashes: [],
    crystalExpansions: [],
    ambientMotes: [],
    shakeTimer: 0,
    shakeIntensity: 0,
    elapsedTime: 0,
    dirtyTerritory: true,
    dirtyEnvironment: true,
    settings: {
      fxHigh: true,
      screenShake: true,
      speedMultiplier: 1.0
    }
  };
}

const GameStateManager = {
  setState(state, nextPhase, dom) {
    state.phase = nextPhase;
    this.syncOverlays(state, dom);
  },

  syncOverlays(state, dom) {
    const overlays = {
      [GAME_STATES.MENU]: dom.overlayMenu,
      [GAME_STATES.PAUSED]: dom.overlayPause,
      [GAME_STATES.LEVEL_COMPLETE]: dom.overlayLevelComplete,
      [GAME_STATES.GAME_OVER]: dom.overlayGameOver,
      [GAME_STATES.VICTORY]: dom.overlayVictory
    };

    Object.values(overlays).forEach((el) => {
      if (el) el.classList.remove('active');
    });
    const activeOverlay = overlays[state.phase];
    if (activeOverlay) {
      activeOverlay.classList.add('active');
    }

    if (state.phase === GAME_STATES.PAUSED) {
      const level = LEVELS[state.currentLevelIndex];
      dom.pauseChamberName.textContent = `Chamber 0${level.id}: ${level.name}`;
    } else if (state.phase === GAME_STATES.LEVEL_COMPLETE) {
      const balancePct = Math.max(0, Math.round(100 - state.chutes.imbalanceDiff));
      dom.summaryCaptured.textContent = `${state.capturedPercent.toFixed(1)}%`;
      dom.summaryAether.textContent = `${balancePct}% SYNC`;
      dom.summaryScore.textContent = state.score.toLocaleString();
    } else if (state.phase === GAME_STATES.GAME_OVER) {
      dom.gameoverEyebrow.textContent = 'Resonance Shattered';
      dom.gameoverHeading.textContent = 'Wheel Fractured';
      dom.gameoverDesc.textContent = 'The crystal resonance overwhelmed your boundary wheel shields.';
      dom.gameoverLevel.textContent = `0${LEVELS[state.currentLevelIndex].id}`;
      dom.gameoverCaptured.textContent = `${Math.floor(state.bestPercentThisRun)}%`;
      dom.gameoverScore.textContent = state.score.toLocaleString();
      dom.btnRetry.textContent = 'Retry Chamber';
    } else if (state.phase === GAME_STATES.VICTORY) {
      dom.victoryChambers.textContent = `0${LEVELS.length} / 0${LEVELS.length}`;
      dom.victoryCapture.textContent = `${state.capturedPercent.toFixed(1)}%`;
      dom.victoryScore.textContent = state.score.toLocaleString();
      AudioSystem.playVictory();
    }
  },

  togglePause(state, dom) {
    if (state.phase === GAME_STATES.PLAYING) {
      this.setState(state, GAME_STATES.PAUSED, dom);
    } else if (state.phase === GAME_STATES.PAUSED) {
      this.setState(state, GAME_STATES.PLAYING, dom);
    }
  }
};

/* ============================================================================
 * 4. INPUT HANDLER
 * ========================================================================== */

const DIRECTIONS = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 }
};

const KEY_TO_DIR = {
  ArrowUp: 'up',
  KeyW: 'up',
  w: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  s: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  a: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  d: 'right'
};

const InputHandler = {
  heldStack: [],
  bufferedDir: null,
  bufferExpireAt: 0,
  virtualDir: null,

  resolveKeyDir(e) {
    return KEY_TO_DIR[e.code] || KEY_TO_DIR[e.key && e.key.toLowerCase()] || null;
  },

  init(onPauseToggle, onAudioToggle, onMenuEscape) {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyP' || e.code === 'Escape' || e.code === 'Space') {
        if (e.code === 'Escape' && onMenuEscape && onMenuEscape()) {
          e.preventDefault();
          return;
        }
        if (e.code === 'Space' && document.activeElement && document.activeElement.tagName === 'BUTTON') {
          e.preventDefault();
        }
        if (e.code === 'Space') {
          e.preventDefault();
          onPauseToggle();
          return;
        }
        e.preventDefault();
        onPauseToggle();
        return;
      }
      if (e.code === 'KeyM') {
        e.preventDefault();
        onAudioToggle();
        return;
      }

      const dirName = this.resolveKeyDir(e);
      if (dirName) {
        e.preventDefault();
        if (!e.repeat) {
          this.handleDirectionPress(dirName);
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      const dirName = this.resolveKeyDir(e);
      if (dirName) {
        this.handleDirectionRelease(dirName);
      }
    });

    window.addEventListener('blur', () => {
      this.reset();
    });
  },

  bindTouchButtons(buttons) {
    buttons.forEach((btn) => {
      const dirName = btn.dataset.dir;
      const start = (e) => {
        e.preventDefault();
        this.virtualDir = dirName;
        this.bufferedDir = dirName;
        this.bufferExpireAt = performance.now() + 260;
      };
      const end = (e) => {
        e.preventDefault();
        if (this.virtualDir === dirName) {
          this.virtualDir = null;
        }
      };

      btn.addEventListener('pointerdown', start);
      btn.addEventListener('pointerup', end);
      btn.addEventListener('pointercancel', end);
      btn.addEventListener('pointerleave', end);
    });
  },

  handleDirectionPress(dirName) {
    // Move newly pressed direction to the top of the held stack for crisp priority
    this.heldStack = this.heldStack.filter((d) => d !== dirName);
    this.heldStack.push(dirName);
    this.bufferedDir = dirName;
    this.bufferExpireAt = performance.now() + 240;
  },

  handleDirectionRelease(dirName) {
    this.heldStack = this.heldStack.filter((d) => d !== dirName);
  },

  peekHeldDirection() {
    if (this.virtualDir) {
      return DIRECTIONS[this.virtualDir];
    }
    if (this.heldStack.length > 0) {
      return DIRECTIONS[this.heldStack[this.heldStack.length - 1]];
    }
    return null;
  },

  getDesiredDirection() {
    if (this.virtualDir) {
      return DIRECTIONS[this.virtualDir];
    }
    if (this.heldStack.length > 0) {
      const latest = this.heldStack[this.heldStack.length - 1];
      this.bufferedDir = null;
      return DIRECTIONS[latest];
    }
    if (this.bufferedDir && performance.now() <= this.bufferExpireAt) {
      const dir = DIRECTIONS[this.bufferedDir];
      this.bufferedDir = null;
      return dir;
    }
    this.bufferedDir = null;
    return null;
  },

  reset() {
    this.heldStack = [];
    this.bufferedDir = null;
    this.bufferExpireAt = 0;
    this.virtualDir = null;
  }
};

/* ============================================================================
 * 5. LEVEL MANAGER
 * ========================================================================== */

const LevelManager = {
  loadUnlockedProgress() {
    try {
      const saved = parseInt(localStorage.getItem(STORAGE_KEY_UNLOCKED), 10);
      if (!Number.isNaN(saved) && saved >= 1) {
        return Math.min(LEVELS.length, saved);
      }
    } catch (_) {
      // Ignore storage errors in restricted environments
    }
    return 1;
  },

  saveUnlockedProgress(maxLevel) {
    try {
      localStorage.setItem(STORAGE_KEY_UNLOCKED, String(Math.max(1, Math.min(LEVELS.length, maxLevel))));
    } catch (_) {
      // Ignore storage errors
    }
  },

  loadSettings() {
    try {
      const raw = localStorage.getItem('crystal_hollow_settings');
      if (raw) return JSON.parse(raw);
    } catch (_) {
      // Ignore storage errors
    }
    return null;
  },

  saveSettings(settings, sfxEnabled, musicEnabled, masterVolume = 0.8) {
    try {
      localStorage.setItem(
        'crystal_hollow_settings',
        JSON.stringify({
          fxHigh: settings.fxHigh,
          screenShake: settings.screenShake,
          speedMultiplier: settings.speedMultiplier,
          sfxEnabled,
          musicEnabled,
          masterVolume
        })
      );
    } catch (_) {
      // Ignore storage errors
    }
  },

  loadRecords() {
    try {
      const raw = localStorage.getItem('crystal_hollow_records');
      if (raw) return JSON.parse(raw);
    } catch (_) {
      // Ignore storage errors
    }
    return {};
  },

  recordLevelClear(state, levelId, score, capturedPct) {
    const key = String(levelId);
    const prev = state.levelRecords[key] || { bestScore: 0, bestPct: 0 };
    state.levelRecords[key] = {
      bestScore: Math.max(prev.bestScore, score),
      bestPct: Math.max(prev.bestPct, Math.round(capturedPct))
    };
    try {
      localStorage.setItem('crystal_hollow_records', JSON.stringify(state.levelRecords));
    } catch (_) {
      // Ignore storage errors
    }
  },

  unlockLevel(state, levelId) {
    const clamped = Math.max(1, Math.min(LEVELS.length, levelId));
    if (clamped > state.unlockedMaxLevel) {
      state.unlockedMaxLevel = clamped;
      this.saveUnlockedProgress(clamped);
    }
  },

  resetUnlockedProgress(state) {
    state.unlockedMaxLevel = 1;
    state.selectedLevelIndex = 0;
    state.levelRecords = {};
    this.saveUnlockedProgress(1);
    try {
      localStorage.removeItem('crystal_hollow_records');
    } catch (_) {
      // Ignore storage errors
    }
  },

  applyLevelDimensions(state, level) {
    CONFIG.GRID_COLS = level.gridCols;
    CONFIG.GRID_ROWS = level.gridRows;
    CONFIG.CELL_SIZE = Math.floor(Math.min(896 / level.gridCols, 576 / level.gridRows));
    CONFIG.ARENA_WIDTH = level.gridCols * CONFIG.CELL_SIZE;
    CONFIG.ARENA_HEIGHT = level.gridRows * CONFIG.CELL_SIZE;
    CONFIG.ARENA_X = Math.floor((CONFIG.CANVAS_WIDTH - CONFIG.ARENA_WIDTH) / 2);
    CONFIG.ARENA_Y = Math.floor((CONFIG.CANVAS_HEIGHT - CONFIG.ARENA_HEIGHT) / 2);

    state.totalInteriorCells = (CONFIG.GRID_COLS - 2) * (CONFIG.GRID_ROWS - 2);
    state.grid = new Uint8Array(CONFIG.GRID_COLS * CONFIG.GRID_ROWS);
    state.dirtyEnvironment = true;
  },

  gridIndex(gx, gy) {
    return gy * CONFIG.GRID_COLS + gx;
  },

  isSafeSanctuaryRimTile(gx, gy) {
    const midX = Math.floor(CONFIG.GRID_COLS / 2);
    const midY = Math.floor(CONFIG.GRID_ROWS / 2);
    const inCorner = (gx <= 4 || gx >= CONFIG.GRID_COLS - 5) && (gy <= 3 || gy >= CONFIG.GRID_ROWS - 4);
    const inTopBotPad = Math.abs(gx - midX) <= 4 && (gy === 0 || gy === CONFIG.GRID_ROWS - 1);
    const inSidePad = Math.abs(gy - midY) <= 3 && (gx === 0 || gx === CONFIG.GRID_COLS - 1);
    return inCorner || inTopBotPad || inSidePad;
  },

  gridToWorldCenter(gx, gy) {
    return {
      x: CONFIG.ARENA_X + gx * CONFIG.CELL_SIZE + CONFIG.CELL_SIZE * 0.5,
      y: CONFIG.ARENA_Y + gy * CONFIG.CELL_SIZE + CONFIG.CELL_SIZE * 0.5
    };
  },

  worldToGrid(x, y) {
    const gx = Math.floor((x - CONFIG.ARENA_X) / CONFIG.CELL_SIZE);
    const gy = Math.floor((y - CONFIG.ARENA_Y) / CONFIG.CELL_SIZE);
    return {
      gx: Math.max(0, Math.min(CONFIG.GRID_COLS - 1, gx)),
      gy: Math.max(0, Math.min(CONFIG.GRID_ROWS - 1, gy))
    };
  },

  loadLevel(state, levelIndex, resetScoreAndLives = false) {
    state.currentLevelIndex = Math.max(0, Math.min(LEVELS.length - 1, levelIndex));
    const level = LEVELS[state.currentLevelIndex];

    this.applyLevelDimensions(state, level);

    if (resetScoreAndLives) {
      state.score = 0;
      state.lives = CONFIG.INITIAL_LIVES;
      state.bestPercentThisRun = 0;
    }

    state.levelStats = { collectedCount: 0, sealedHazardsCount: 0 };
    state.tutorial = { hasMoved: false, hasStartedTrail: false, hasCapturedOnce: false };
    state.completingTimer = 0;
    state.hazardSurge = { timer: 8.5, activeTimer: 0, warningTimer: 0 };

    this.initGrid(state, level);
    this.resetPlayer(state);
    this.initChutes(state);
    this.initPlanimeterArrays(state, level);
    this.initPressureZones(state, level);
    this.spawnCrystalNodes(state, level);
    this.spawnShards(state, level);
    this.initAmbientMotes(state);

    state.particles = [];
    state.floatingTexts = [];
    state.captureFlashes = [];
    state.crystalExpansions = [];
    state.shakeTimer = 0;
    state.dirtyTerritory = true;
    InputHandler.reset();
  },

  initGrid(state, level) {
    state.grid.fill(CELL_TYPE.UNCLAIMED);
    for (let y = 0; y < CONFIG.GRID_ROWS; y++) {
      for (let x = 0; x < CONFIG.GRID_COLS; x++) {
        if (x === 0 || x === CONFIG.GRID_COLS - 1 || y === 0 || y === CONFIG.GRID_ROWS - 1) {
          state.grid[this.gridIndex(x, y)] = CELL_TYPE.CAPTURED;
        }
      }
    }

    let prebuiltInterior = 0;
    const placeWall = (gx, gy) => {
      if (gx <= 0 || gx >= CONFIG.GRID_COLS - 1 || gy <= 0 || gy >= CONFIG.GRID_ROWS - 1) return;
      const idx = this.gridIndex(gx, gy);
      if (state.grid[idx] !== CELL_TYPE.CAPTURED) {
        state.grid[idx] = CELL_TYPE.CAPTURED;
        prebuiltInterior++;
      }
    };

    if (level && level.layout === 'amethyst_labyrinth') {
      // Symmetric amethyst crystal maze ribs forming fair, navigable narrow paths
      for (let y = 4; y <= 10; y++) {
        placeWall(12, y);
        placeWall(33, y);
      }
      for (let y = 19; y <= 25; y++) {
        placeWall(12, y);
        placeWall(33, y);
      }
      for (let x = 16; x <= 20; x++) {
        placeWall(x, 8);
        placeWall(x, 21);
      }
      for (let x = 25; x <= 29; x++) {
        placeWall(x, 8);
        placeWall(x, 21);
      }
      for (let x = 4; x <= 8; x++) {
        placeWall(x, 14);
      }
      for (let x = 37; x <= 41; x++) {
        placeWall(x, 14);
      }
    } else if (level && level.layout === 'prism_convergence') {
      // Advanced geometric diamond-lattice prism anchors across the 60x38 chamber
      const midX = Math.floor(CONFIG.GRID_COLS / 2);
      const midY = Math.floor(CONFIG.GRID_ROWS / 2);
      // Four diagonal prism wing chevrons framing central convergence channels
      for (let d = 3; d <= 7; d++) {
        placeWall(midX - d, midY - (9 - d));
        placeWall(midX + d, midY - (9 - d));
        placeWall(midX - d, midY + (9 - d));
        placeWall(midX + d, midY + (9 - d));
      }
      // Four outer quadrant prism anchor bars
      for (let dx = -2; dx <= 2; dx++) {
        placeWall(14 + dx, 9);
        placeWall(CONFIG.GRID_COLS - 15 + dx, 9);
        placeWall(14 + dx, CONFIG.GRID_ROWS - 10);
        placeWall(CONFIG.GRID_COLS - 15 + dx, CONFIG.GRID_ROWS - 10);
      }
    }

    state.initialCapturedInterior = prebuiltInterior;
    state.totalInteriorCells = Math.max(
      1,
      (CONFIG.GRID_COLS - 2) * (CONFIG.GRID_ROWS - 2) - prebuiltInterior
    );
    state.trailCells = [];
    state.capturedCells = 0;
    state.capturedPercent = 0;
  },

  resetPlayer(state) {
    const startX = Math.floor(CONFIG.GRID_COLS / 2);
    const startY = 0;
    const world = this.gridToWorldCenter(startX, startY);
    Object.assign(state.player, {
      gx: startX,
      gy: startY,
      targetGx: startX,
      targetGy: startY,
      px: world.x,
      py: world.y,
      dir: { dx: 1, dy: 0 },
      visualHeading: 0,
      moving: false,
      moveProgress: 0,
      isTrailing: false,
      safeAnchor: { gx: startX, gy: startY },
      wheelAngle: 0,
      innerAngle: 0,
      movePulse: 0,
      snapPulse: 0.6,
      sparkTimer: 0,
      wakePoints: [],
      invulnTimer: 0,
      azureSpeedTimer: 0,
      prismShieldTimer: 0,
      waveDampenTimer: 0,
      pressureMod: 1.0,
      pressureTimer: 0,
      pressureLabel: '',
      scorchHeat: 0
    });
    state.collectibleRespawnTimer = 0;
  },

  initPressureZones(state, level) {
    state.pressureZones = [];
    if (!level || !level.hasPressureZones) return;

    const specs = [
      { rx: 0.28, ry: 0.31, mode: 'heavy', speedFactor: 0.56, duration: 2.2, label: 'HIGH PRESSURE (-44%)' },
      { rx: 0.72, ry: 0.31, mode: 'surge', speedFactor: 1.48, duration: 2.2, label: 'HYDRO SURGE (+48%)' },
      { rx: 0.28, ry: 0.69, mode: 'surge', speedFactor: 1.48, duration: 2.2, label: 'HYDRO SURGE (+48%)' },
      { rx: 0.72, ry: 0.69, mode: 'heavy', speedFactor: 0.56, duration: 2.2, label: 'HIGH PRESSURE (-44%)' }
    ];

    specs.forEach((sp, idx) => {
      state.pressureZones.push({
        x: CONFIG.ARENA_X + CONFIG.ARENA_WIDTH * sp.rx,
        y: CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT * sp.ry,
        radius: 56,
        mode: sp.mode,
        speedFactor: sp.speedFactor,
        duration: sp.duration,
        label: sp.label,
        phase: idx * 1.4,
        retriggerCooldown: 0
      });
    });
  },

  initPlanimeterArrays(state, level) {
    const midX = Math.floor(CONFIG.GRID_COLS / 2);
    const midY = Math.floor(CONFIG.GRID_ROWS / 2);
    const isComplex = Boolean(level && level.complexArrays);
    const reqPct = isComplex
      ? Math.max(24, level.targetPercent <= 50 ? level.targetPercent - 11 : level.targetPercent - 16)
      : Math.max(20, level.targetPercent - 14);

    const defs = [
      {
        id: 'NW',
        title: 'NW • AZURE',
        symbol: '◈',
        x1: 1, x2: midX - 1,
        y1: 1, y2: midY - 1,
        panelX: 12, panelY: 16,
        anchorX: CONFIG.ARENA_X, anchorY: CONFIG.ARENA_Y,
        hue: '#00d4ff',
        core: '#c8fff8'
      },
      {
        id: 'NE',
        title: 'NE • PRISM',
        symbol: '✦',
        x1: midX, x2: CONFIG.GRID_COLS - 2,
        y1: 1, y2: midY - 1,
        panelX: CONFIG.CANVAS_WIDTH - 140, panelY: 16,
        anchorX: CONFIG.ARENA_X + CONFIG.ARENA_WIDTH, anchorY: CONFIG.ARENA_Y,
        hue: '#e848d8',
        core: '#ffd6ff'
      },
      {
        id: 'SW',
        title: 'SW • VERDANT',
        symbol: '❖',
        x1: 1, x2: midX - 1,
        y1: midY, y2: CONFIG.GRID_ROWS - 2,
        panelX: 12, panelY: CONFIG.CANVAS_HEIGHT - 208,
        anchorX: CONFIG.ARENA_X, anchorY: CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT,
        hue: '#06d6a0',
        core: '#d1fae5'
      },
      {
        id: 'SE',
        title: 'SE • SOLAR',
        symbol: '✧',
        x1: midX, x2: CONFIG.GRID_COLS - 2,
        y1: midY, y2: CONFIG.GRID_ROWS - 2,
        panelX: CONFIG.CANVAS_WIDTH - 140, panelY: CONFIG.CANVAS_HEIGHT - 208,
        anchorX: CONFIG.ARENA_X + CONFIG.ARENA_WIDTH, anchorY: CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT,
        hue: '#ffd166',
        core: '#fff7cc'
      }
    ];

    state.planimeterArrays = defs.map((d, idx) => {
      const totalCells = (d.x2 - d.x1 + 1) * (d.y2 - d.y1 + 1);
      return {
        ...d,
        panelW: 128,
        panelH: 192,
        totalCells,
        capturedCells: 0,
        currentPct: 0,
        requiredPct: reqPct,
        isComplex,
        harmonicPhase: idx * Math.PI * 0.5,
        activated: false,
        animTimer: 0,
        spinAngle: Math.random() * Math.PI * 2
      };
    });
    state.activeArrayCount = 0;
  },

  initChutes(state) {
    state.chutes.azure = {
      name: 'Azure Chute',
      x: 52,
      y: CONFIG.CANVAS_HEIGHT / 2,
      charge: 34,
      throughput: 42,
      efficiency: 96,
      pulse: 0,
      flowTimer: 0,
      unstable: false
    };
    state.chutes.ember = {
      name: 'Ember Chute',
      x: CONFIG.CANVAS_WIDTH - 52,
      y: CONFIG.CANVAS_HEIGHT / 2,
      charge: 34,
      throughput: 42,
      efficiency: 96,
      pulse: 0,
      flowTimer: 0,
      unstable: false
    };
    state.chutes.imbalanceDiff = 0;
    state.chutes.isBalanced = true;
    state.chutes.isWarning = false;
    state.chutes.warningLabel = 'BALANCED';
  },

  spawnCrystalNodes(state, level) {
    state.crystalNodes = [];
    if (level && level.limitedPowerups) {
      const limitedPool = [COLLECTIBLE_TYPE.AMETHYST, COLLECTIBLE_TYPE.GOLDEN, COLLECTIBLE_TYPE.PRISM];
      const total = Math.max(2, level.nodeCount);
      for (let i = 0; i < total; i++) {
        this.spawnSingleCollectible(state, limitedPool[i % limitedPool.length]);
      }
      return;
    }

    const pool = [
      COLLECTIBLE_TYPE.GOLDEN,
      COLLECTIBLE_TYPE.PRISM,
      COLLECTIBLE_TYPE.AZURE,
      COLLECTIBLE_TYPE.EMERALD,
      COLLECTIBLE_TYPE.AMETHYST,
      COLLECTIBLE_TYPE.AMETHYST,
      COLLECTIBLE_TYPE.AZURE
    ];
    const total = Math.max(5, level.nodeCount + 1);
    for (let i = 0; i < total; i++) {
      this.spawnSingleCollectible(state, pool[i % pool.length]);
    }
  },

  spawnSingleCollectible(state, forcedType = null) {
    const level = LEVELS[state.currentLevelIndex];
    const types = (level && level.limitedPowerups)
      ? [
          COLLECTIBLE_TYPE.AMETHYST,
          COLLECTIBLE_TYPE.AMETHYST,
          COLLECTIBLE_TYPE.AMETHYST,
          COLLECTIBLE_TYPE.GOLDEN,
          COLLECTIBLE_TYPE.AZURE,
          COLLECTIBLE_TYPE.PRISM
        ]
      : [
          COLLECTIBLE_TYPE.AMETHYST,
          COLLECTIBLE_TYPE.AMETHYST,
          COLLECTIBLE_TYPE.AZURE,
          COLLECTIBLE_TYPE.EMERALD,
          COLLECTIBLE_TYPE.GOLDEN,
          COLLECTIBLE_TYPE.PRISM
        ];
    const type = forcedType || types[Math.floor(Math.random() * types.length)];
    const marginX = 6;
    const marginY = 4;

    let chosen = null;
    for (let attempt = 0; attempt < 35; attempt++) {
      const gx = marginX + Math.floor(Math.random() * (CONFIG.GRID_COLS - marginX * 2));
      const gy = marginY + Math.floor(Math.random() * (CONFIG.GRID_ROWS - marginY * 2));
      if (state.grid[this.gridIndex(gx, gy)] !== CELL_TYPE.UNCLAIMED) continue;
      const tooClose = state.crystalNodes.some((n) => !n.captured && Math.hypot(n.gx - gx, n.gy - gy) < 5);
      if (!tooClose) {
        chosen = { gx, gy };
        break;
      }
    }

    if (!chosen) return;
    const pos = this.gridToWorldCenter(chosen.gx, chosen.gy);
    state.crystalNodes.push({
      type,
      gx: chosen.gx,
      gy: chosen.gy,
      x: pos.x,
      y: pos.y,
      phase: Math.random() * Math.PI * 2,
      sparkleTimer: Math.random() * 0.4,
      captured: false
    });
  },

  pickHazardPosition(existing, minDist = 85, state = null) {
    const padX = CONFIG.CELL_SIZE * 6;
    const padY = CONFIG.CELL_SIZE * 5;
    let x = CONFIG.ARENA_X + CONFIG.ARENA_WIDTH * 0.5;
    let y = CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT * 0.5;

    for (let attempt = 0; attempt < 60; attempt++) {
      const candX = CONFIG.ARENA_X + padX + Math.random() * (CONFIG.ARENA_WIDTH - padX * 2);
      const candY = CONFIG.ARENA_Y + padY + Math.random() * (CONFIG.ARENA_HEIGHT - padY * 2);
      const tooClose = existing.some((h) => Math.hypot(h.x - candX, h.y - candY) < minDist);
      if (tooClose) continue;
      if (state && CollisionSystem.checkShardAgainstCaptured(state, candX, candY, 24)) {
        continue;
      }
      x = candX;
      y = candY;
      break;
    }
    return { x, y };
  },

  spawnShards(state, level) {
    state.shards = [];
    const cfg = level.hazards || { guardian: level.shardCount, stationary: 0, rotating: 0, pulsating: 0 };

    const isEmeraldResonance = Boolean(level && level.layout === 'emerald_resonance');
    const resonanceAnchors = [
      { x: CONFIG.ARENA_X + CONFIG.ARENA_WIDTH * 0.27, y: CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT * 0.30, beat: 0 },
      { x: CONFIG.ARENA_X + CONFIG.ARENA_WIDTH * 0.73, y: CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT * 0.70, beat: 0 },
      { x: CONFIG.ARENA_X + CONFIG.ARENA_WIDTH * 0.73, y: CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT * 0.30, beat: 1 },
      { x: CONFIG.ARENA_X + CONFIG.ARENA_WIDTH * 0.27, y: CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT * 0.70, beat: 1 }
    ];
    let pulsatingIdx = 0;

    const createHazard = (type, index) => {
      let pos;
      let startPhase = HAZARD_PHASE.WARNING;
      let startTimer;

      if (isEmeraldResonance && type === HAZARD_TYPE.PULSATING) {
        const anchor = resonanceAnchors[pulsatingIdx % resonanceAnchors.length];
        pos = { x: anchor.x, y: anchor.y };
        // Alternating Beat A / Beat B creates an observable, rhythmic pattern
        if (anchor.beat === 0) {
          startPhase = HAZARD_PHASE.WARNING;
          startTimer = 1.45;
        } else {
          startPhase = HAZARD_PHASE.DORMANT;
          startTimer = 2.6;
        }
        pulsatingIdx++;
      } else {
        pos = this.pickHazardPosition(state.shards, type === HAZARD_TYPE.GUARDIAN ? 95 : 88, state);
      }

      const angle = Math.PI * 0.25 + (index * Math.PI) / 2 + (Math.random() - 0.5) * 0.45;
      const speed = level.shardSpeed * (0.92 + Math.random() * 0.16);
      const phaseOffset = (index * 0.65) % 1.8;

      return {
        type,
        x: pos.x,
        y: pos.y,
        vx: type === HAZARD_TYPE.GUARDIAN ? Math.cos(angle) * speed : 0,
        vy: type === HAZARD_TYPE.GUARDIAN ? Math.sin(angle) * speed : 0,
        baseSpeed: speed,
        radius: type === HAZARD_TYPE.STATIONARY ? 14 : type === HAZARD_TYPE.ROTATING ? 13 : 13,
        dangerRadius: type === HAZARD_TYPE.STATIONARY ? 24 : type === HAZARD_TYPE.ROTATING ? 34 : 26,
        bladeLength: 34,
        angle: Math.random() * Math.PI * 2,
        spinSpeed: (index % 2 === 0 ? 1 : -1) * (type === HAZARD_TYPE.ROTATING ? 2.4 : 1.9),
        phase: startPhase,
        phaseTimer:
          startTimer !== undefined
            ? startTimer
            : type === HAZARD_TYPE.GUARDIAN
              ? 1.4
              : 0.6 + phaseOffset,
        warningDuration: isEmeraldResonance && type === HAZARD_TYPE.PULSATING ? 1.45 : 1.35,
        activeDuration: type === HAZARD_TYPE.STATIONARY ? 2.3 : type === HAZARD_TYPE.ROTATING ? 2.5 : 2.1,
        dormantDuration: isEmeraldResonance && type === HAZARD_TYPE.PULSATING ? 2.2 : 1.7,
        vibration: 0,
        waves: [],
        waveSpawnTimer: 0,
        neutralized: false
      };
    };

    let idx = 0;
    for (let i = 0; i < cfg.guardian; i++) state.shards.push(createHazard(HAZARD_TYPE.GUARDIAN, idx++));
    for (let i = 0; i < cfg.stationary; i++) state.shards.push(createHazard(HAZARD_TYPE.STATIONARY, idx++));
    for (let i = 0; i < cfg.rotating; i++) state.shards.push(createHazard(HAZARD_TYPE.ROTATING, idx++));
    for (let i = 0; i < cfg.pulsating; i++) state.shards.push(createHazard(HAZARD_TYPE.PULSATING, idx++));
  },

  initAmbientMotes(state) {
    const level = LEVELS[state.currentLevelIndex];
    const hues = (level && level.environment && level.environment.crystalHues) || ['#5ef7e2', '#b78cff'];
    const isEmerald = Boolean(level && level.layout === 'emerald_resonance');
    const isSapphire = Boolean(level && level.layout === 'sapphire_pressure');
    const isRuby = Boolean(level && level.layout === 'ruby_inferno');
    const isPrism = Boolean(level && level.layout === 'prism_convergence');
    const isGeodeCore = Boolean(level && level.layout === 'geode_core');
    const count = isGeodeCore ? 84 : isRuby ? 72 : isPrism ? 68 : isSapphire ? 64 : isEmerald ? 70 : (level && level.isTutorial ? 56 : 42);
    state.ambientMotes = [];
    for (let i = 0; i < count; i++) {
      state.ambientMotes.push({
        x: Math.random() * CONFIG.CANVAS_WIDTH,
        y: Math.random() * CONFIG.CANVAS_HEIGHT,
        r: isSapphire ? 2.2 + Math.random() * 4.4 : (isEmerald || isRuby || isPrism || isGeodeCore ? 1.4 : 1.0) + Math.random() * 2.4,
        vx: (Math.random() - 0.5) * (isRuby ? 22 : isSapphire ? 10 : 16),
        vy: isRuby ? -16 - Math.random() * 22 : isSapphire ? -14 - Math.random() * 20 : -6 - Math.random() * 14,
        alpha: (isEmerald || isSapphire || isRuby || isPrism || isGeodeCore ? 0.38 : 0.25) + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        glow: (isEmerald || isRuby || isPrism || isGeodeCore) && i % 2 === 0,
        isBubble: isSapphire,
        isSpark: isRuby,
        hue: isRuby ? (i % 2 === 0 ? '#fbbf24' : '#fb923c') : hues[i % hues.length]
      });
    }
  },

  advanceLevel(state, dom) {
    if (state.currentLevelIndex + 1 < LEVELS.length) {
      this.loadLevel(state, state.currentLevelIndex + 1, false);
      GameStateManager.setState(state, GAME_STATES.PLAYING, dom);
    } else {
      GameStateManager.setState(state, GAME_STATES.VICTORY, dom);
    }
  }
};

/* ============================================================================
 * 6. COLLISION SYSTEM
 * ========================================================================== */

const CollisionSystem = {
  circleIntersectsRect(cx, cy, r, rx, ry, rw, rh) {
    const closestX = Math.max(rx, Math.min(cx, rx + rw));
    const closestY = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < r * r;
  },

  checkShardAgainstCaptured(state, cx, cy, r) {
    const minGx = Math.max(0, Math.floor((cx - r - CONFIG.ARENA_X) / CONFIG.CELL_SIZE));
    const maxGx = Math.min(CONFIG.GRID_COLS - 1, Math.floor((cx + r - CONFIG.ARENA_X) / CONFIG.CELL_SIZE));
    const minGy = Math.max(0, Math.floor((cy - r - CONFIG.ARENA_Y) / CONFIG.CELL_SIZE));
    const maxGy = Math.min(CONFIG.GRID_ROWS - 1, Math.floor((cy + r - CONFIG.ARENA_Y) / CONFIG.CELL_SIZE));

    for (let gy = minGy; gy <= maxGy; gy++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        if (state.grid[LevelManager.gridIndex(gx, gy)] === CELL_TYPE.CAPTURED) {
          const rx = CONFIG.ARENA_X + gx * CONFIG.CELL_SIZE;
          const ry = CONFIG.ARENA_Y + gy * CONFIG.CELL_SIZE;
          if (this.circleIntersectsRect(cx, cy, r, rx, ry, CONFIG.CELL_SIZE, CONFIG.CELL_SIZE)) {
            return true;
          }
        }
      }
    }
    return false;
  },

  resolveShardBounce(state, shard, dt) {
    const stepX = shard.vx * dt;
    const stepY = shard.vy * dt;

    // Horizontal step
    const nextX = shard.x + stepX;
    if (this.checkShardAgainstCaptured(state, nextX, shard.y, shard.radius)) {
      shard.vx = -shard.vx;
      UpdateSystem.spawnSparkBurst(state, shard.x, shard.y, PALETTE.shardMagenta, 5);
    } else {
      shard.x = nextX;
    }

    // Vertical step
    const nextY = shard.y + stepY;
    if (this.checkShardAgainstCaptured(state, shard.x, nextY, shard.radius)) {
      shard.vy = -shard.vy;
      UpdateSystem.spawnSparkBurst(state, shard.x, shard.y, PALETTE.shardMagenta, 5);
    } else {
      shard.y = nextY;
    }

    // Clamp to interior arena bounds
    const minBoundX = CONFIG.ARENA_X + CONFIG.CELL_SIZE + shard.radius;
    const maxBoundX = CONFIG.ARENA_X + CONFIG.ARENA_WIDTH - CONFIG.CELL_SIZE - shard.radius;
    const minBoundY = CONFIG.ARENA_Y + CONFIG.CELL_SIZE + shard.radius;
    const maxBoundY = CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT - CONFIG.CELL_SIZE - shard.radius;
    shard.x = Math.max(minBoundX, Math.min(maxBoundX, shard.x));
    shard.y = Math.max(minBoundY, Math.min(maxBoundY, shard.y));
  },

  ensureShardInUnclaimed(state, shard) {
    const start = LevelManager.worldToGrid(shard.x, shard.y);
    if (state.grid[LevelManager.gridIndex(start.gx, start.gy)] === CELL_TYPE.UNCLAIMED) {
      return;
    }

    // BFS to nearest UNCLAIMED cell if territory capture squeezed the shard
    const total = CONFIG.GRID_COLS * CONFIG.GRID_ROWS;
    const visited = new Uint8Array(total);
    const queue = [start.gx, start.gy];
    visited[LevelManager.gridIndex(start.gx, start.gy)] = 1;
    let head = 0;

    while (head < queue.length) {
      const gx = queue[head++];
      const gy = queue[head++];
      const idx = LevelManager.gridIndex(gx, gy);
      if (state.grid[idx] === CELL_TYPE.UNCLAIMED) {
        const pos = LevelManager.gridToWorldCenter(gx, gy);
        shard.x = pos.x;
        shard.y = pos.y;
        return;
      }
      const neighbors = [
        [gx + 1, gy],
        [gx - 1, gy],
        [gx, gy + 1],
        [gx, gy - 1]
      ];
      for (let i = 0; i < neighbors.length; i++) {
        const nx = neighbors[i][0];
        const ny = neighbors[i][1];
        if (nx > 0 && nx < CONFIG.GRID_COLS - 1 && ny > 0 && ny < CONFIG.GRID_ROWS - 1) {
          const nIdx = LevelManager.gridIndex(nx, ny);
          if (!visited[nIdx]) {
            visited[nIdx] = 1;
            queue.push(nx, ny);
          }
        }
      }
    }
  },

  pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  },

  checkHazardCollisions(state) {
    const player = state.player;
    if (state.completingTimer > 0 || player.invulnTimer > 0 || player.prismShieldTimer > 0 || !player.isTrailing) {
      return null;
    }

    for (let i = 0; i < state.shards.length; i++) {
      const shard = state.shards[i];
      if (shard.neutralized || shard.phase !== HAZARD_PHASE.ACTIVE) {
        continue;
      }

      const hitRadius = shard.radius * 0.85;

      // 1. Core collision with exposed Boundary Wheel
      if (Math.hypot(shard.x - player.px, shard.y - player.py) < hitRadius + 10) {
        return shard;
      }

      // 2. Core collision with any active trail cell
      for (let t = 0; t < state.trailCells.length; t++) {
        const cell = state.trailCells[t];
        const rx = CONFIG.ARENA_X + cell.gx * CONFIG.CELL_SIZE;
        const ry = CONFIG.ARENA_Y + cell.gy * CONFIG.CELL_SIZE;
        if (this.circleIntersectsRect(shard.x, shard.y, hitRadius, rx, ry, CONFIG.CELL_SIZE, CONFIG.CELL_SIZE)) {
          return shard;
        }
      }

      // 3. Rotating crystal blade collision (3 blades when ACTIVE)
      if (shard.type === HAZARD_TYPE.ROTATING) {
        for (let b = 0; b < 3; b++) {
          const ba = shard.angle + (b * Math.PI * 2) / 3;
          const bx = shard.x + Math.cos(ba) * shard.bladeLength;
          const by = shard.y + Math.sin(ba) * shard.bladeLength;

          if (this.pointToSegmentDist(player.px, player.py, shard.x, shard.y, bx, by) < 10) {
            return shard;
          }
          for (let t = 0; t < state.trailCells.length; t++) {
            const cellCenter = LevelManager.gridToWorldCenter(state.trailCells[t].gx, state.trailCells[t].gy);
            if (this.pointToSegmentDist(cellCenter.x, cellCenter.y, shard.x, shard.y, bx, by) < 8) {
              return shard;
            }
          }
        }
      }

      // 4. Pulsating crystal expanding energy wave collision
      if (shard.type === HAZARD_TYPE.PULSATING && shard.waves.length > 0) {
        for (let w = 0; w < shard.waves.length; w++) {
          const wave = shard.waves[w];
          if (wave.alpha < 0.35 || (wave.affectsDrawing && wave.r > 58)) continue;

          const distPlayer = Math.hypot(shard.x - player.px, shard.y - player.py);
          if (Math.abs(distPlayer - wave.r) < 6.5) {
            return shard;
          }
          for (let t = 0; t < state.trailCells.length; t++) {
            const cellCenter = LevelManager.gridToWorldCenter(state.trailCells[t].gx, state.trailCells[t].gy);
            const distCell = Math.hypot(shard.x - cellCenter.x, shard.y - cellCenter.y);
            if (Math.abs(distCell - wave.r) < 6) {
              return shard;
            }
          }
        }
      }
    }
    return null;
  }
};

/* ============================================================================
 * 7. UPDATE SYSTEM
 * ========================================================================== */

const UpdateSystem = {
  updateGame(state, dt, dom) {
    state.elapsedTime += dt;
    this.updateAmbientMotes(state, dt);
    this.updateParticles(state, dt);
    this.updateCaptureFlashes(state, dt);
    this.updateCrystalExpansions(state, dt);
    this.updateFloatingTexts(state, dt);
    PlanimeterSystem.update(state, dt);

    if (state.shakeTimer > 0) {
      state.shakeTimer = Math.max(0, state.shakeTimer - dt);
    }

    if (state.phase !== GAME_STATES.PLAYING) {
      return;
    }

    if (state.completingTimer > 0) {
      const prevTimer = state.completingTimer;
      state.completingTimer -= dt;
      const level = LEVELS[state.currentLevelIndex];
      const isFinal = Boolean(level && level.finalActivationSequence);
      if (Math.random() < dt * (isFinal ? 20 : 10)) {
        const rx = CONFIG.ARENA_X + Math.random() * CONFIG.ARENA_WIDTH;
        const ry = CONFIG.ARENA_Y + Math.random() * CONFIG.ARENA_HEIGHT;
        this.spawnColourfulCrystalBurst(state, rx, ry, isFinal ? 16 : 10);
      }
      if (isFinal && Math.floor(prevTimer * 3) !== Math.floor(state.completingTimer * 3)) {
        const cx = CONFIG.ARENA_X + CONFIG.ARENA_WIDTH * 0.5;
        const cy = CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT * 0.5;
        const tiers = [
          BoundaryWheelSystem.ENERGY_TIERS.calm,
          BoundaryWheelSystem.ENERGY_TIERS.harmonic,
          BoundaryWheelSystem.ENERGY_TIERS.solar,
          BoundaryWheelSystem.ENERGY_TIERS.prism,
          BoundaryWheelSystem.ENERGY_TIERS.magenta
        ];
        const tier = tiers[Math.floor(Math.random() * tiers.length)];
        this.spawnCrystalExpansion(state, cx, cy, 0.22, tier);
      }
      if (state.completingTimer <= 0) {
        state.completingTimer = 0;
        const isFinalChamber = state.currentLevelIndex >= LEVELS.length - 1;
        GameStateManager.setState(state, isFinalChamber ? GAME_STATES.VICTORY : GAME_STATES.LEVEL_COMPLETE, dom);
      }
      return;
    }

    if (state.player.invulnTimer > 0) {
      state.player.invulnTimer = Math.max(0, state.player.invulnTimer - dt);
    }
    if (state.player.azureSpeedTimer > 0) {
      state.player.azureSpeedTimer = Math.max(0, state.player.azureSpeedTimer - dt);
    }
    if (state.player.prismShieldTimer > 0) {
      state.player.prismShieldTimer = Math.max(0, state.player.prismShieldTimer - dt);
    }
    if (state.player.waveDampenTimer > 0) {
      state.player.waveDampenTimer = Math.max(0, state.player.waveDampenTimer - dt);
    }
    if (state.player.pressureTimer > 0) {
      state.player.pressureTimer = Math.max(0, state.player.pressureTimer - dt);
      if (state.player.pressureTimer <= 0) {
        state.player.pressureMod = 1.0;
        state.player.pressureLabel = '';
      }
    }

    this.updatePressureZones(state, dt);
    this.updateHazardSurge(state, dt);
    this.updateScorchedRimHeat(state, dt, dom);
    this.updatePlayerWheel(state, dt, dom);
    this.updateCollectibles(state, dt);
    this.updateShards(state, dt);
    this.updateChutes(state, dt, dom);

    const hitShard = CollisionSystem.checkHazardCollisions(state);
    if (hitShard) {
      this.handlePlayerHit(state, dom, 'Crystal Resonance Hit!', hitShard);
    }
  },

  canStepTo(state, gx, gy) {
    if (gx < 0 || gx >= CONFIG.GRID_COLS || gy < 0 || gy >= CONFIG.GRID_ROWS) {
      return false;
    }
    return state.grid[LevelManager.gridIndex(gx, gy)] !== CELL_TYPE.TRAIL;
  },

  lerpAngle(current, target, t) {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * t;
  },

  updatePlayerWheel(state, dt, dom) {
    const player = state.player;
    const spinSign = (player.dir.dx + player.dir.dy) >= 0 ? 1 : -1;
    const baseSpin = player.moving ? (player.isTrailing ? 9.2 : 6.4) : 1.6;
    player.wheelAngle += dt * baseSpin * spinSign;
    player.innerAngle -= dt * baseSpin * 1.45 * spinSign;

    // Smoothly pivot directional pointer toward logical heading
    const targetHeading = Math.atan2(player.dir.dy, player.dir.dx);
    player.visualHeading = this.lerpAngle(player.visualHeading, targetHeading, Math.min(1, dt * 22));

    // Decay snap & movement animation pulses
    player.snapPulse = Math.max(0, player.snapPulse - dt * 2.8);
    player.movePulse = player.moving
      ? Math.min(1, player.movePulse + dt * 6)
      : Math.max(0, player.movePulse - dt * 5);

    // Update glowing player motion wake
    for (let i = player.wakePoints.length - 1; i >= 0; i--) {
      player.wakePoints[i].life -= dt;
      if (player.wakePoints[i].life <= 0) {
        player.wakePoints.splice(i, 1);
      }
    }

    if (!player.moving) {
      const desired = InputHandler.getDesiredDirection();
      if (desired) {
        state.tutorial.hasMoved = true;
        const nx = player.gx + desired.dx;
        const ny = player.gy + desired.dy;
        if (this.canStepTo(state, nx, ny)) {
          this.beginStep(state, desired);
        } else {
          // Blocked at arena boundary or trail: keep snapped inside arena
          player.dir = { dx: desired.dx, dy: desired.dy };
          player.snapPulse = 0.55;
        }
      }
      return;
    }

    // Allow responsive mid-step 180-degree reversal when gliding safely on captured borders
    if (!player.isTrailing) {
      const held = InputHandler.peekHeldDirection();
      if (held && held.dx === -player.dir.dx && held.dy === -player.dir.dy) {
        const oldGx = player.gx;
        const oldGy = player.gy;
        player.gx = player.targetGx;
        player.gy = player.targetGy;
        player.targetGx = oldGx;
        player.targetGy = oldGy;
        player.dir = { dx: held.dx, dy: held.dy };
        player.moveProgress = Math.max(0, 1 - player.moveProgress);
        player.snapPulse = 0.5;
      }
    }

    const speedBoost = player.azureSpeedTimer > 0 ? 1.4 : 1.0;
    const waveDrag = player.waveDampenTimer > 0 ? 0.52 : 1.0;
    const pressureMul = player.pressureTimer > 0 ? player.pressureMod : 1.0;
    player.moveProgress += CONFIG.PLAYER_SPEED_CELLS * state.settings.speedMultiplier * speedBoost * waveDrag * pressureMul * dt;

    while (player.moveProgress >= 1) {
      const prevGx = player.gx;
      const prevGy = player.gy;
      player.gx = Math.max(0, Math.min(CONFIG.GRID_COLS - 1, player.targetGx));
      player.gy = Math.max(0, Math.min(CONFIG.GRID_ROWS - 1, player.targetGy));
      player.moveProgress -= 1;

      const arrivedIdx = LevelManager.gridIndex(player.gx, player.gy);
      const arrivedType = state.grid[arrivedIdx];

      if (arrivedType === CELL_TYPE.UNCLAIMED) {
        if (!player.isTrailing) {
          player.isTrailing = true;
          state.tutorial.hasStartedTrail = true;
          player.safeAnchor = { gx: prevGx, gy: prevGy };
          player.snapPulse = 0.9;
        }
        state.grid[arrivedIdx] = CELL_TYPE.TRAIL;
        state.trailCells.push({ gx: player.gx, gy: player.gy });
        AudioSystem.playTrailStep();
      } else if (arrivedType === CELL_TYPE.CAPTURED && player.isTrailing) {
        player.isTrailing = false;
        state.tutorial.hasCapturedOnce = true;
        player.snapPulse = 1.0;
        this.completeTrailCapture(state, dom);
        if (state.phase !== GAME_STATES.PLAYING) {
          player.moving = false;
          player.moveProgress = 0;
          break;
        }
      }

      // Decide next grid step with input buffering and strict arena clamping
      const desired = InputHandler.getDesiredDirection();
      let nextDir = null;

      if (desired && this.canStepTo(state, player.gx + desired.dx, player.gy + desired.dy)) {
        if (desired.dx !== player.dir.dx || desired.dy !== player.dir.dy) {
          player.snapPulse = 0.7;
        }
        nextDir = desired;
      } else if (
        player.isTrailing &&
        this.canStepTo(state, player.gx + player.dir.dx, player.gy + player.dir.dy)
      ) {
        nextDir = player.dir;
      } else if (desired === null && arrivedType === CELL_TYPE.CAPTURED) {
        player.moving = false;
        player.moveProgress = 0;
        player.snapPulse = 0.55;
        break;
      } else if (desired && this.canStepTo(state, player.gx + player.dir.dx, player.gy + player.dir.dy)) {
        nextDir = player.dir;
      } else {
        player.moving = false;
        player.moveProgress = 0;
        player.snapPulse = 0.55;
        break;
      }

      this.beginStep(state, nextDir, player.moveProgress);
      if (player.moving) {
        AudioSystem.playCrystalMove(player.isTrailing);
      }
    }

    const from = LevelManager.gridToWorldCenter(player.gx, player.gy);
    if (player.moving) {
      const to = LevelManager.gridToWorldCenter(player.targetGx, player.targetGy);
      player.px = from.x + (to.x - from.x) * player.moveProgress;
      player.py = from.y + (to.y - from.y) * player.moveProgress;

      // Record glowing motion wake point & emit occasional crystal sparkles
      player.wakePoints.push({ x: player.px, y: player.py, life: 0.24, maxLife: 0.24 });
      if (player.wakePoints.length > 22) {
        player.wakePoints.shift();
      }
      player.sparkTimer += dt;
      if (player.sparkTimer > 0.045) {
        player.sparkTimer = 0;
        const energy = BoundaryWheelSystem.getEnergyProfile(state);
        state.particles.push({
          x: player.px - player.dir.dx * 6 + (Math.random() - 0.5) * 6,
          y: player.py - player.dir.dy * 6 + (Math.random() - 0.5) * 6,
          vx: -player.dir.dx * 24 + (Math.random() - 0.5) * 20,
          vy: -player.dir.dy * 24 + (Math.random() - 0.5) * 20,
          life: 0.28,
          maxLife: 0.28,
          size: 1.6 + Math.random() * 1.4,
          color: player.isTrailing ? energy.core : energy.line
        });
      }
    } else {
      // Exact grid snap when stationary
      player.px = from.x;
      player.py = from.y;
    }

    // Hard safety clamp inside arena bounds
    const minPx = CONFIG.ARENA_X + CONFIG.CELL_SIZE * 0.5;
    const maxPx = CONFIG.ARENA_X + CONFIG.ARENA_WIDTH - CONFIG.CELL_SIZE * 0.5;
    const minPy = CONFIG.ARENA_Y + CONFIG.CELL_SIZE * 0.5;
    const maxPy = CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT - CONFIG.CELL_SIZE * 0.5;
    player.px = Math.max(minPx, Math.min(maxPx, player.px));
    player.py = Math.max(minPy, Math.min(maxPy, player.py));
  },

  beginStep(state, dir, carryProgress = 0) {
    const player = state.player;
    const nextGx = Math.max(0, Math.min(CONFIG.GRID_COLS - 1, player.gx + dir.dx));
    const nextGy = Math.max(0, Math.min(CONFIG.GRID_ROWS - 1, player.gy + dir.dy));
    if (nextGx === player.gx && nextGy === player.gy) {
      player.moving = false;
      player.moveProgress = 0;
      return;
    }
    player.dir = { dx: dir.dx, dy: dir.dy };
    player.targetGx = nextGx;
    player.targetGy = nextGy;
    player.moving = true;
    player.moveProgress = carryProgress;
  },

  /**
   * Reliable 4-connected grid BFS flood-fill from every active shard hazard.
   * Any UNCLAIMED cell unreachable from all hazards is sealed inside the
   * player's closed boundary loop and converted into CAPTURED crystal ground.
   */
  floodFillTerritory(state) {
    const total = CONFIG.GRID_COLS * CONFIG.GRID_ROWS;
    const reachable = new Uint8Array(total);
    const queue = [];

    for (let s = 0; s < state.shards.length; s++) {
      const shard = state.shards[s];
      if (shard.neutralized || shard.type !== HAZARD_TYPE.GUARDIAN) continue;
      const seed = this.findUnclaimedSeedForShard(state, shard);
      if (seed) {
        const sIdx = LevelManager.gridIndex(seed.gx, seed.gy);
        if (!reachable[sIdx]) {
          reachable[sIdx] = 1;
          queue.push(seed.gx, seed.gy);
        }
      }
    }

    let head = 0;
    while (head < queue.length) {
      const gx = queue[head++];
      const gy = queue[head++];

      const neighbors = [
        [gx + 1, gy],
        [gx - 1, gy],
        [gx, gy + 1],
        [gx, gy - 1]
      ];
      for (let i = 0; i < neighbors.length; i++) {
        const nx = neighbors[i][0];
        const ny = neighbors[i][1];
        if (nx > 0 && nx < CONFIG.GRID_COLS - 1 && ny > 0 && ny < CONFIG.GRID_ROWS - 1) {
          const nIdx = LevelManager.gridIndex(nx, ny);
          if (!reachable[nIdx] && state.grid[nIdx] === CELL_TYPE.UNCLAIMED) {
            reachable[nIdx] = 1;
            queue.push(nx, ny);
          }
        }
      }
    }

    const enclosedCells = [];
    for (let y = 1; y < CONFIG.GRID_ROWS - 1; y++) {
      for (let x = 1; x < CONFIG.GRID_COLS - 1; x++) {
        const idx = LevelManager.gridIndex(x, y);
        if (state.grid[idx] === CELL_TYPE.UNCLAIMED && !reachable[idx]) {
          state.grid[idx] = CELL_TYPE.CAPTURED;
          enclosedCells.push({ gx: x, gy: y });
        }
      }
    }

    return enclosedCells;
  },

  completeTrailCapture(state, dom) {
    // 1. Convert active boundary trail cells into sealed captured territory
    const newlyCapturedCells = [];
    for (let i = 0; i < state.trailCells.length; i++) {
      const c = state.trailCells[i];
      const idx = LevelManager.gridIndex(c.gx, c.gy);
      if (state.grid[idx] !== CELL_TYPE.CAPTURED) {
        state.grid[idx] = CELL_TYPE.CAPTURED;
        newlyCapturedCells.push({ gx: c.gx, gy: c.gy });
      }
    }
    state.trailCells = [];

    // 2. Flood-fill enclosed hazard-free pockets into captured crystal territory
    const enclosedCells = this.floodFillTerritory(state);
    const totalNewCells = newlyCapturedCells.length + enclosedCells.length;

    let enclosedCentroidX = 0;
    let enclosedCentroidY = 0;
    let rightSideCount = 0;

    for (let i = 0; i < enclosedCells.length; i++) {
      const c = enclosedCells[i];
      enclosedCentroidX += c.gx;
      enclosedCentroidY += c.gy;
      if (c.gx >= CONFIG.GRID_COLS / 2) {
        rightSideCount++;
      }
    }

    // Spawn smooth crystalline capture-wave shimmer across newly sealed tiles
    const waveOriginX = enclosedCells.length > 0
      ? enclosedCentroidX / enclosedCells.length
      : state.player.gx;
    const waveOriginY = enclosedCells.length > 0
      ? enclosedCentroidY / enclosedCells.length
      : state.player.gy;
    const allNew = newlyCapturedCells.concat(enclosedCells);
    const stepStride = allNew.length > 350 ? 2 : 1;
    for (let i = 0; i < allNew.length; i += stepStride) {
      const cell = allNew[i];
      const dist = Math.hypot(cell.gx - waveOriginX, cell.gy - waveOriginY);
      state.captureFlashes.push({
        gx: cell.gx,
        gy: cell.gy,
        delay: Math.min(0.24, dist * 0.008),
        life: 0.36,
        maxLife: 0.36
      });
    }

    // 3. Recalculate exact captured territory percentage (net of pre-built maze ribs)
    let interiorCaptured = 0;
    for (let y = 1; y < CONFIG.GRID_ROWS - 1; y++) {
      for (let x = 1; x < CONFIG.GRID_COLS - 1; x++) {
        if (state.grid[LevelManager.gridIndex(x, y)] === CELL_TYPE.CAPTURED) {
          interiorCaptured++;
        }
      }
    }
    const netCaptured = Math.max(0, interiorCaptured - (state.initialCapturedInterior || 0));
    state.capturedCells = netCaptured;
    state.capturedPercent = (netCaptured / state.totalInteriorCells) * 100;
    state.bestPercentThisRun = Math.max(state.bestPercentThisRun, state.capturedPercent);
    state.dirtyTerritory = true;

    // Ensure Moving Guardians stay in unclaimed space; neutralize anchored hazards enclosed by territory
    for (let s = 0; s < state.shards.length; s++) {
      const shard = state.shards[s];
      if (shard.neutralized) continue;
      if (shard.type === HAZARD_TYPE.GUARDIAN) {
        CollisionSystem.ensureShardInUnclaimed(state, shard);
      } else {
        const cell = LevelManager.worldToGrid(shard.x, shard.y);
        if (state.grid[LevelManager.gridIndex(cell.gx, cell.gy)] === CELL_TYPE.CAPTURED) {
          shard.neutralized = true;
          shard.waves = [];
          state.levelStats.sealedHazardsCount += 1;
          state.score += 350;
          const targetChute = cell.gx < CONFIG.GRID_COLS / 2 ? state.chutes.azure : state.chutes.ember;
          const chuteColor = cell.gx < CONFIG.GRID_COLS / 2 ? '#38bdf8' : '#ff9f43';
          targetChute.charge = Math.min(100, targetChute.charge + 10);
          targetChute.pulse = 1.0;
          this.spawnColourfulCrystalBurst(state, shard.x, shard.y, 22);
          this.spawnChuteStream(state, shard.x, shard.y, targetChute, chuteColor, 8);
          this.spawnFloatingText(state, shard.x, shard.y - 10, '+350 SEALED!', PALETTE.nodeGold);
        }
      }
    }

    // 4. Spatial Energy Routing: Left half feeds Azure Chute, Right half feeds Ember Chute
    let leftCapturedCount = 0;
    let rightCapturedCount = 0;
    let leftCentroidX = 0;
    let leftCentroidY = 0;
    let rightCentroidX = 0;
    let rightCentroidY = 0;

    for (let i = 0; i < allNew.length; i++) {
      const c = allNew[i];
      if (c.gx < CONFIG.GRID_COLS / 2) {
        leftCapturedCount++;
        leftCentroidX += c.gx;
        leftCentroidY += c.gy;
      } else {
        rightCapturedCount++;
        rightCentroidX += c.gx;
        rightCentroidY += c.gy;
      }
    }

    const areaRatio = totalNewCells / state.totalInteriorCells;
    const gainedPercent = areaRatio * 100;
    const comboMult = areaRatio > 0.14 ? 2.0 : areaRatio > 0.06 ? 1.4 : 1.0;
    const arrayMult = 1 + state.activeArrayCount * 0.15;
    let gainedScore = Math.round(totalNewCells * 18 * comboMult * arrayMult);

    if (leftCapturedCount > 0 || rightCapturedCount > 0) {
      AudioSystem.playChuteActivate();
    }

    if (leftCapturedCount > 0) {
      const leftRatio = leftCapturedCount / state.totalInteriorCells;
      const azureGain = Math.min(34, 4 + leftRatio * 185);
      state.chutes.azure.charge = Math.min(100, state.chutes.azure.charge + azureGain);
      state.chutes.azure.pulse = 1.0;
      const lPos = LevelManager.gridToWorldCenter(
        Math.round(leftCentroidX / leftCapturedCount),
        Math.round(leftCentroidY / leftCapturedCount)
      );
      this.spawnChuteStream(state, lPos.x, lPos.y, state.chutes.azure, '#38f2d8', 10);
    }

    if (rightCapturedCount > 0) {
      const rightRatio = rightCapturedCount / state.totalInteriorCells;
      const emberGain = Math.min(34, 4 + rightRatio * 185);
      state.chutes.ember.charge = Math.min(100, state.chutes.ember.charge + emberGain);
      state.chutes.ember.pulse = 1.0;
      const rPos = LevelManager.gridToWorldCenter(
        Math.round(rightCentroidX / rightCapturedCount),
        Math.round(rightCentroidY / rightCapturedCount)
      );
      this.spawnChuteStream(state, rPos.x, rPos.y, state.chutes.ember, '#ff9f43', 10);
    }

    // Check captured collectibles (enclosing inside territory also collects them)
    for (let i = 0; i < state.crystalNodes.length; i++) {
      const node = state.crystalNodes[i];
      if (!node.captured && state.grid[LevelManager.gridIndex(node.gx, node.gy)] === CELL_TYPE.CAPTURED) {
        this.collectItem(state, node);
      }
    }

    state.score += gainedScore;

    // Visual celebration, crystal expansion wave & clear territory % feedback
    const fxPos = enclosedCells.length > 0
      ? LevelManager.gridToWorldCenter(
          Math.round(enclosedCentroidX / enclosedCells.length),
          Math.round(enclosedCentroidY / enclosedCells.length)
        )
      : { x: state.player.px, y: state.player.py };

    const wheelEnergy = BoundaryWheelSystem.getEnergyProfile(state);
    this.spawnCrystalExpansion(state, fxPos.x, fxPos.y, areaRatio, wheelEnergy);
    this.spawnSparkBurst(state, fxPos.x, fxPos.y, wheelEnergy.line, Math.min(32, 10 + enclosedCells.length));
    const pctLabel = gainedPercent >= 0.1 ? ` (+${gainedPercent.toFixed(1)}%)` : '';
    this.spawnFloatingText(
      state,
      fxPos.x,
      fxPos.y,
      `+${gainedScore}${pctLabel}`,
      wheelEnergy.core
    );

    if (areaRatio > 0) {
      AudioSystem.playCapture(areaRatio);
    }

    // 5. Evaluate Planimeter Arrays, Chute Balance & Level Completion Objective
    PlanimeterSystem.evaluateArrays(state, this);
    this.evaluateChuteBalance(state);
    this.checkLevelCompletion(state, dom);
  },

  getObjectiveBlockedReason(state) {
    const level = LEVELS[state.currentLevelIndex];
    const obj = level.objective;
    if (level.requiresBalance && !state.chutes.isBalanced) {
      return `BALANCE CHUTES (${state.chutes.warningLabel})`;
    }
    if (obj.type === 'arrays' && state.activeArrayCount < obj.minArrays) {
      return `ACTIVATE ARRAYS (${state.activeArrayCount}/${obj.minArrays})`;
    }
    if (obj.type === 'collect' && state.levelStats.collectedCount < obj.minCollected) {
      return `COLLECT CRYSTALS (${state.levelStats.collectedCount}/${obj.minCollected})`;
    }
    if (obj.type === 'seal_hazards' && state.levelStats.sealedHazardsCount < obj.minSealed) {
      return `SEAL ANCHORED SHARDS (${state.levelStats.sealedHazardsCount}/${obj.minSealed})`;
    }
    if (obj.type === 'multi') {
      const pending = [];
      if (state.activeArrayCount < obj.minArrays) {
        pending.push(`ARRAYS ${state.activeArrayCount}/${obj.minArrays}`);
      }
      if (state.levelStats.collectedCount < obj.minCollected) {
        pending.push(`CRYSTALS ${state.levelStats.collectedCount}/${obj.minCollected}`);
      }
      if (state.levelStats.sealedHazardsCount < obj.minSealed) {
        pending.push(`SEAL ${state.levelStats.sealedHazardsCount}/${obj.minSealed}`);
      }
      if (pending.length > 0) return pending.join(' • ');
    }
    return null;
  },

  checkLevelCompletion(state, dom) {
    if (state.phase !== GAME_STATES.PLAYING || state.completingTimer > 0) return;
    const level = LEVELS[state.currentLevelIndex];
    if (state.capturedPercent < level.targetPercent) return;

    if (!this.getObjectiveBlockedReason(state)) {
      const balanceBonus = Math.round(Math.max(0, 100 - state.chutes.imbalanceDiff) * 12);
      state.score += 600 + balanceBonus;

      // Save clear record & unlock next chamber in localStorage, then refresh Level Selection UI
      LevelManager.recordLevelClear(state, level.id, state.score, state.capturedPercent);
      if (level.id < LEVELS.length) {
        LevelManager.unlockLevel(state, level.id + 1);
      }
      GameController.buildLevelButtons();

      // Trigger beautiful crystal completion animation before showing summary
      const isFinal = Boolean(level.finalActivationSequence);
      state.completingTimer = isFinal ? 2.85 : 1.35;
      AudioSystem.playLevelComplete();
      if (isFinal) {
        [659.25, 783.99, 987.77, 1318.5, 1567.98].forEach((f, idx) => {
          setTimeout(() => AudioSystem.playTone(f, 0.34, 'triangle', 0.08), idx * 120);
        });
      }
      const cx = CONFIG.ARENA_X + CONFIG.ARENA_WIDTH * 0.5;
      const cy = CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT * 0.5;
      this.spawnCrystalExpansion(state, cx, cy, isFinal ? 0.36 : 0.25, {
        line: level.accentColor,
        glow: level.accentColor,
        core: '#ffffff'
      });
      this.spawnCrystalExpansion(state, cx - 180, cy - 80, isFinal ? 0.22 : 0.14, BoundaryWheelSystem.ENERGY_TIERS.calm);
      this.spawnCrystalExpansion(state, cx + 180, cy + 80, isFinal ? 0.22 : 0.14, BoundaryWheelSystem.ENERGY_TIERS.prism);
      if (isFinal) {
        this.spawnCrystalExpansion(state, cx - 180, cy + 80, 0.22, BoundaryWheelSystem.ENERGY_TIERS.harmonic);
        this.spawnCrystalExpansion(state, cx + 180, cy - 80, 0.22, BoundaryWheelSystem.ENERGY_TIERS.solar);
      }
      this.spawnColourfulCrystalBurst(state, cx, cy, isFinal ? 72 : 40);
      this.spawnFloatingText(
        state,
        cx,
        cy - 18,
        isFinal
          ? 'THE GEODE CORE AWAKENED!'
          : level.id === 1
            ? 'CRYSTAL AWAKENED!'
            : `CHAMBER 0${level.id} STABILIZED!`,
        '#ffffff'
      );
    }
  },

  evaluateChuteBalance(state) {
    const level = LEVELS[state.currentLevelIndex];
    const az = state.chutes.azure;
    const em = state.chutes.ember;

    const diff = az.charge - em.charge;
    const absDiff = Math.abs(diff);
    state.chutes.imbalanceDiff = absDiff;

    const computeEfficiency = (chute) => {
      let eff = 100 - absDiff * 0.85;
      if (chute.charge < 20) eff -= (20 - chute.charge) * 1.4;
      if (chute.charge > 80) eff -= (chute.charge - 80) * 2.1;
      return Math.max(15, Math.min(100, Math.round(eff)));
    };

    az.efficiency = computeEfficiency(az);
    em.efficiency = computeEfficiency(em);
    az.throughput = Math.round((az.charge * 0.95) * (az.efficiency / 100));
    em.throughput = Math.round((em.charge * 0.95) * (em.efficiency / 100));

    az.unstable = az.charge >= 84;
    em.unstable = em.charge >= 84;

    const overThreshold = az.unstable || em.unstable;
    state.chutes.isBalanced = absDiff <= level.balanceTolerance && !overThreshold;
    state.chutes.isWarning = !state.chutes.isBalanced;

    if (overThreshold) {
      state.chutes.warningLabel = az.charge >= em.charge ? 'AZURE OVERLOAD' : 'EMBER OVERLOAD';
    } else if (absDiff > level.balanceTolerance) {
      state.chutes.warningLabel = diff > 0 ? 'FEED EMBER ▶' : '◀ FEED AZURE';
    } else {
      state.chutes.warningLabel = 'BALANCED';
    }
  },

  findUnclaimedSeedForShard(state, shard) {
    const center = LevelManager.worldToGrid(shard.x, shard.y);
    if (state.grid[LevelManager.gridIndex(center.gx, center.gy)] === CELL_TYPE.UNCLAIMED) {
      return center;
    }

    // Quick 3x3 check first
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = center.gx + dx;
        const ny = center.gy + dy;
        if (nx > 0 && nx < CONFIG.GRID_COLS - 1 && ny > 0 && ny < CONFIG.GRID_ROWS - 1) {
          if (state.grid[LevelManager.gridIndex(nx, ny)] === CELL_TYPE.UNCLAIMED) {
            return { gx: nx, gy: ny };
          }
        }
      }
    }

    // Full BFS fallback if a trail cut directly across the shard's cell
    const total = CONFIG.GRID_COLS * CONFIG.GRID_ROWS;
    const visited = new Uint8Array(total);
    const queue = [center.gx, center.gy];
    visited[LevelManager.gridIndex(center.gx, center.gy)] = 1;
    let head = 0;

    while (head < queue.length) {
      const gx = queue[head++];
      const gy = queue[head++];
      if (state.grid[LevelManager.gridIndex(gx, gy)] === CELL_TYPE.UNCLAIMED) {
        return { gx, gy };
      }
      const neighbors = [
        [gx + 1, gy],
        [gx - 1, gy],
        [gx, gy + 1],
        [gx, gy - 1]
      ];
      for (let i = 0; i < neighbors.length; i++) {
        const nx = neighbors[i][0];
        const ny = neighbors[i][1];
        if (nx > 0 && nx < CONFIG.GRID_COLS - 1 && ny > 0 && ny < CONFIG.GRID_ROWS - 1) {
          const nIdx = LevelManager.gridIndex(nx, ny);
          if (!visited[nIdx]) {
            visited[nIdx] = 1;
            queue.push(nx, ny);
          }
        }
      }
    }
    return null;
  },

  updateCollectibles(state, dt) {
    const player = state.player;
    let activeCount = 0;

    for (let i = 0; i < state.crystalNodes.length; i++) {
      const item = state.crystalNodes[i];
      if (item.captured) continue;
      activeCount++;

      const spec = COLLECTIBLE_CATALOG[item.type] || COLLECTIBLE_CATALOG.amethyst;

      // Sparkling micro-particles around floating collectible
      item.sparkleTimer -= dt;
      if (item.sparkleTimer <= 0) {
        item.sparkleTimer = 0.28 + Math.random() * 0.28;
        state.particles.push({
          x: item.x + (Math.random() - 0.5) * 16,
          y: item.y + (Math.random() - 0.5) * 14,
          vx: (Math.random() - 0.5) * 14,
          vy: -18 - Math.random() * 18,
          life: 0.42,
          maxLife: 0.42,
          size: 1.5 + Math.random() * 1.4,
          color: spec.outline
        });
      }

      // Direct Boundary Wheel pickup
      if (Math.hypot(item.x - player.px, item.y - player.py) < 20) {
        this.collectItem(state, item);
      }
    }

    // Periodically spawn a fresh collectible in remaining unclaimed territory (scarce on limitedPowerups stages)
    const level = LEVELS[state.currentLevelIndex];
    const maxNodes = level && level.limitedPowerups ? 2 : 4;
    const respawnDelay = level && level.limitedPowerups ? 22 : 10;
    if (activeCount < maxNodes && state.capturedPercent < 88) {
      state.collectibleRespawnTimer += dt;
      if (state.collectibleRespawnTimer >= respawnDelay) {
        state.collectibleRespawnTimer = 0;
        LevelManager.spawnSingleCollectible(state);
      }
    }
  },

  collectItem(state, item) {
    if (item.captured) return;
    item.captured = true;
    state.levelStats.collectedCount += 1;

    const spec = COLLECTIBLE_CATALOG[item.type] || COLLECTIBLE_CATALOG.amethyst;
    const isLeft = item.gx < CONFIG.GRID_COLS / 2;
    const targetChute = isLeft ? state.chutes.azure : state.chutes.ember;
    const chuteColor = isLeft ? '#38f2d8' : '#ffb703';

    AudioSystem.playCollectible(item.type);
    this.spawnSparkBurst(state, item.x, item.y, spec.color, 20);
    this.spawnChuteStream(state, item.x, item.y, targetChute, chuteColor, 8);

    if (item.type === COLLECTIBLE_TYPE.AMETHYST) {
      state.score += 250;
      targetChute.charge = Math.min(100, targetChute.charge + 5);
      this.spawnFloatingText(state, item.x, item.y - 12, '+250 AMETHYST!', spec.outline);
    } else if (item.type === COLLECTIBLE_TYPE.AZURE) {
      state.score += 150;
      state.player.azureSpeedTimer = 7.0;
      targetChute.charge = Math.min(100, targetChute.charge + 6);
      this.spawnFloatingText(state, item.x, item.y - 12, 'AZURE SPEED x1.4!', spec.outline);
    } else if (item.type === COLLECTIBLE_TYPE.EMERALD) {
      if (state.lives < CONFIG.INITIAL_LIVES) {
        state.lives += 1;
        this.spawnFloatingText(state, item.x, item.y - 12, '+1 ENERGY UNIT!', spec.outline);
      } else {
        state.score += 350;
        state.chutes.azure.charge = Math.min(100, state.chutes.azure.charge + 7);
        state.chutes.ember.charge = Math.min(100, state.chutes.ember.charge + 7);
        this.spawnFloatingText(state, item.x, item.y - 12, '+350 ENERGY FULL!', spec.outline);
      }
    } else if (item.type === COLLECTIBLE_TYPE.GOLDEN) {
      state.score += 850;
      targetChute.charge = Math.min(100, targetChute.charge + 10);
      this.spawnColourfulCrystalBurst(state, item.x, item.y, 24);
      this.spawnFloatingText(state, item.x, item.y - 12, '+850 GOLDEN GEODE!', spec.outline);
    } else if (item.type === COLLECTIBLE_TYPE.PRISM) {
      state.score += 200;
      state.player.prismShieldTimer = 6.5;
      this.spawnColourfulCrystalBurst(state, item.x, item.y, 22);
      this.spawnFloatingText(state, item.x, item.y - 12, 'PRISM SHIELD!', spec.outline);
    }
  },

  updateShards(state, dt) {
    const level = LEVELS[state.currentLevelIndex];
    const isResonantWaveLevel = Boolean(level && level.resonantWavesAffectDrawing);
    const surgeActive = Boolean(level && level.hasHazardSurges && state.hazardSurge.activeTimer > 0);
    const surgeMul = surgeActive ? 1.5 : 1.0;
    const slowFactor = (1 - state.activeArrayCount * 0.06) * surgeMul;
    for (let i = 0; i < state.shards.length; i++) {
      const shard = state.shards[i];
      if (shard.neutralized) continue;

      shard.phaseTimer -= dt * surgeMul;

      if (shard.type === HAZARD_TYPE.GUARDIAN) {
        // Guardians warn on spawn before moving & turning dangerous, then patrol continuously
        if (shard.phase === HAZARD_PHASE.WARNING) {
          shard.vibration = 3.2;
          shard.angle += shard.spinSpeed * 1.8 * dt;
          if (shard.phaseTimer <= 0) {
            shard.phase = HAZARD_PHASE.ACTIVE;
            shard.phaseTimer = 4.5 + Math.random() * 2.5;
            shard.vibration = 0;
          }
        } else {
          shard.angle += shard.spinSpeed * dt;
          CollisionSystem.resolveShardBounce(state, shard, dt * slowFactor);
          shard.vibration = shard.phaseTimer < 0.8 ? 2.0 : 0.4;

          // Periodic harmonic ripple from patrolling guardians
          shard.waveSpawnTimer += dt;
          if (shard.waveSpawnTimer >= 2.3) {
            shard.waveSpawnTimer = 0;
            shard.waves.push({ r: shard.radius, maxR: 46, alpha: 0.72, speed: 44 });
          }
          if (shard.phaseTimer <= 0) {
            shard.phaseTimer = 4.5 + Math.random() * 2.5;
          }
        }
      } else {
        // Anchored hazards (Stationary, Rotating, Pulsating) cycle: DORMANT -> WARNING -> ACTIVE
        if (shard.phase === HAZARD_PHASE.DORMANT) {
          shard.vibration = 0;
          shard.angle += shard.spinSpeed * 0.35 * dt;
          if (shard.phaseTimer <= 0) {
            shard.phase = HAZARD_PHASE.WARNING;
            shard.phaseTimer = shard.warningDuration;
            AudioSystem.playHazardWarning();
          }
        } else if (shard.phase === HAZARD_PHASE.WARNING) {
          const warnProgress = 1 - Math.max(0, shard.phaseTimer / shard.warningDuration);
          shard.vibration = 1.6 + warnProgress * 3.4;
          shard.angle += shard.spinSpeed * (0.8 + warnProgress * 1.8) * dt;
          if (shard.phaseTimer <= 0) {
            shard.phase = HAZARD_PHASE.ACTIVE;
            shard.phaseTimer = shard.activeDuration;
            shard.waveSpawnTimer = 0;
            if (shard.type === HAZARD_TYPE.PULSATING) {
              shard.waves.push({
                r: shard.radius,
                maxR: isResonantWaveLevel ? 172 : 76,
                alpha: 0.94,
                speed: isResonantWaveLevel ? 68 : 58,
                affectsDrawing: isResonantWaveLevel,
                hitPlayer: false
              });
            }
          }
        } else {
          // ACTIVE dangerous phase
          shard.vibration = 1.8;
          shard.angle += shard.spinSpeed * (shard.type === HAZARD_TYPE.ROTATING ? 1.9 : 1.1) * dt;
          if (shard.type === HAZARD_TYPE.PULSATING) {
            shard.waveSpawnTimer += dt;
            if (shard.waveSpawnTimer >= (isResonantWaveLevel ? 0.95 : 0.9)) {
              shard.waveSpawnTimer = 0;
              shard.waves.push({
                r: shard.radius,
                maxR: isResonantWaveLevel ? 172 : 76,
                alpha: 0.94,
                speed: isResonantWaveLevel ? 68 : 58,
                affectsDrawing: isResonantWaveLevel,
                hitPlayer: false
              });
            }
          }
          if (shard.phaseTimer <= 0) {
            shard.phase = HAZARD_PHASE.DORMANT;
            shard.phaseTimer = shard.dormantDuration;
            shard.vibration = 0;
          }
        }
      }

      // Advance animated energy waves & apply Emerald Resonance drawing interference
      for (let w = shard.waves.length - 1; w >= 0; w--) {
        const wave = shard.waves[w];
        wave.r += wave.speed * dt;
        wave.alpha = Math.max(0, 1 - (wave.r - shard.radius) / (wave.maxR - shard.radius));

        if (
          wave.affectsDrawing &&
          !wave.hitPlayer &&
          wave.alpha > 0.16 &&
          state.player.prismShieldTimer <= 0 &&
          state.player.invulnTimer <= 0
        ) {
          const distP = Math.hypot(shard.x - state.player.px, shard.y - state.player.py);
          if (Math.abs(distP - wave.r) < 10) {
            wave.hitPlayer = true;
            state.player.waveDampenTimer = 1.65;
            AudioSystem.playTone(392, 0.18, 'sine', 0.04, 294);
            this.spawnColourfulCrystalBurst(state, state.player.px, state.player.py, 7);
            if (state.player.isTrailing) {
              this.spawnFloatingText(state, state.player.px, state.player.py - 18, 'RESONANCE WAVE! (-48% DRAW SPD)', '#34d399');
            }
          }
        }

        if (wave.r >= wave.maxR || wave.alpha <= 0.02) {
          shard.waves.splice(w, 1);
        }
      }
    }
  },

  updateChutes(state, dt, dom) {
    const level = LEVELS[state.currentLevelIndex];
    const az = state.chutes.azure;
    const em = state.chutes.ember;

    // Calculate captured ratio on left vs right halves of the arena
    const midX = Math.floor(CONFIG.GRID_COLS / 2);
    let leftCaptured = 0;
    let rightCaptured = 0;
    const halfTotal = state.totalInteriorCells * 0.5;
    for (let y = 1; y < CONFIG.GRID_ROWS - 1; y++) {
      for (let x = 1; x < CONFIG.GRID_COLS - 1; x++) {
        if (state.grid[LevelManager.gridIndex(x, y)] === CELL_TYPE.CAPTURED) {
          if (x < midX) leftCaptured++;
          else rightCaptured++;
        }
      }
    }

    const leftRatio = leftCaptured / halfTotal;
    const rightRatio = rightCaptured / halfTotal;

    // Captured territory generates steady energy into its corresponding chute,
    // while each chute continuously outputs energy (preventing permanent soft-lock)
    let azIn = level.ambientChuteRate * (0.4 + leftRatio * 2.1);
    let emIn = level.ambientChuteRate * (0.4 + rightRatio * 2.1);
    if (level && level.unstableChutes) {
      const flux = Math.sin(state.elapsedTime * 1.45) * 1.65;
      azIn += Math.max(0, flux);
      emIn += Math.max(0, -flux);
    }
    const azOut = 0.7 + (az.charge / 100) * 3.1;
    const emOut = 0.7 + (em.charge / 100) * 3.1;

    az.charge = Math.max(8, Math.min(100, az.charge + (azIn - azOut) * dt));
    em.charge = Math.max(8, Math.min(100, em.charge + (emIn - emOut) * dt));

    az.pulse = Math.max(0, az.pulse - dt * 1.8);
    em.pulse = Math.max(0, em.pulse - dt * 1.8);

    // Colourful ambient energy particles flowing into Azure & Ember chutes
    az.flowTimer += dt;
    if (az.flowTimer > 0.34) {
      az.flowTimer = 0;
      const ay = CONFIG.ARENA_Y + 60 + Math.random() * (CONFIG.ARENA_HEIGHT - 120);
      this.spawnChuteStream(state, CONFIG.ARENA_X + 32, ay, az, az.unstable ? '#ff3b8d' : '#38f2d8', 3);
    }

    em.flowTimer += dt;
    if (em.flowTimer > 0.34) {
      em.flowTimer = 0;
      const ey = CONFIG.ARENA_Y + 60 + Math.random() * (CONFIG.ARENA_HEIGHT - 120);
      this.spawnChuteStream(
        state,
        CONFIG.ARENA_X + CONFIG.ARENA_WIDTH - 32,
        ey,
        em,
        em.unstable ? '#ff2e88' : '#ffb703',
        3
      );
    }

    // Instability check: if either chute receives too much energy (100%), system destabilizes!
    if (az.charge >= 100) {
      az.charge = 58;
      az.pulse = 1.0;
      this.spawnColourfulCrystalBurst(state, az.x + 30, az.y, 24);
      this.handlePlayerHit(state, dom, 'Azure Chute Unstable!');
    } else if (em.charge >= 100) {
      em.charge = 58;
      em.pulse = 1.0;
      this.spawnColourfulCrystalBurst(state, em.x - 30, em.y, 24);
      this.handlePlayerHit(state, dom, 'Ember Chute Unstable!');
    }

    this.evaluateChuteBalance(state);
    this.checkLevelCompletion(state, dom);
  },

  spawnColourfulCrystalBurst(state, x, y, count = 28) {
    const burstColors = ['#00d4ff', '#ff2e88', '#06d6a0', '#ffd166', '#c084fc', '#ffffff'];
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const speed = 75 + Math.random() * 195;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.55 + Math.random() * 0.4,
        maxLife: 0.95,
        size: 3.4 + Math.random() * 3.8,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 12,
        shape: 'crystal',
        color: burstColors[i % burstColors.length]
      });
    }
  },

  handlePlayerHit(state, dom, reasonText, hitShard = null) {
    const player = state.player;
    AudioSystem.playDamage();
    if (state.settings.screenShake) {
      state.shakeTimer = 0.38;
      state.shakeIntensity = 8;
    }

    // Colourful crystal burst animations on hazard impact
    this.spawnColourfulCrystalBurst(state, player.px, player.py, 30);
    if (hitShard) {
      this.spawnColourfulCrystalBurst(state, hitShard.x, hitShard.y, 18);
    }
    this.spawnCrystalExpansion(state, player.px, player.py, 0.04, BoundaryWheelSystem.ENERGY_TIERS.prism);
    this.spawnFloatingText(state, player.px, player.py - 16, reasonText, PALETTE.surgeRose);

    // Clear broken trail
    for (let i = 0; i < state.trailCells.length; i++) {
      const c = state.trailCells[i];
      state.grid[LevelManager.gridIndex(c.gx, c.gy)] = CELL_TYPE.UNCLAIMED;
    }
    state.trailCells = [];

    // Return wheel to last safe captured anchor
    player.gx = player.safeAnchor.gx;
    player.gy = player.safeAnchor.gy;
    player.targetGx = player.gx;
    player.targetGy = player.gy;
    player.moving = false;
    player.moveProgress = 0;
    player.isTrailing = false;
    player.wakePoints = [];
    player.snapPulse = 0.8;
    player.invulnTimer = CONFIG.INVULNERABLE_TIME;
    const anchorPos = LevelManager.gridToWorldCenter(player.gx, player.gy);
    player.px = anchorPos.x;
    player.py = anchorPos.y;
    InputHandler.reset();

    state.lives -= 1;
    if (state.lives <= 0) {
      state.lives = 0;
      GameStateManager.setState(state, GAME_STATES.GAME_OVER, dom);
    }
  },

  spawnSparkBurst(state, x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * 140;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.35 + Math.random() * 0.4,
        maxLife: 0.75,
        size: 1.8 + Math.random() * 2.6,
        color
      });
    }
  },

  spawnChuteStream(state, fromX, fromY, chute, color, count = 7) {
    for (let i = 0; i < count; i++) {
      const jitterY = (Math.random() - 0.5) * 28;
      const dx = chute.x - fromX;
      const dy = chute.y + jitterY - fromY;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const speed = 260 + Math.random() * 130;
      const travelTime = Math.min(0.85, dist / speed);
      state.particles.push({
        x: fromX + (Math.random() - 0.5) * 14,
        y: fromY + (Math.random() - 0.5) * 14,
        vx: (dx / dist) * speed,
        vy: (dy / dist) * speed,
        life: travelTime,
        maxLife: travelTime,
        size: 2.2 + Math.random() * 1.8,
        color
      });
    }
  },

  spawnFloatingText(state, x, y, text, color) {
    state.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 1.05,
      maxLife: 1.05
    });
  },

  updateParticles(state, dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.97;
      p.vy *= 0.97;
      if (p.spin) {
        p.angle += p.spin * dt;
      }
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
      }
    }
  },

  updateCaptureFlashes(state, dt) {
    for (let i = state.captureFlashes.length - 1; i >= 0; i--) {
      const cf = state.captureFlashes[i];
      if (cf.delay > 0) {
        cf.delay -= dt;
        continue;
      }
      cf.life -= dt;
      if (cf.life <= 0) {
        state.captureFlashes.splice(i, 1);
      }
    }
  },

  spawnCrystalExpansion(state, x, y, areaRatio, energyProfile) {
    const maxRadius = 68 + Math.min(180, areaRatio * 720);
    const shardRays = [];
    const count = 12;
    for (let i = 0; i < count; i++) {
      shardRays.push({
        angle: (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.15,
        speedScale: 0.78 + Math.random() * 0.42,
        size: 4 + Math.random() * 4
      });
    }
    state.crystalExpansions.push({
      x,
      y,
      radius: 12,
      maxRadius,
      life: 0.58,
      maxLife: 0.58,
      rotation: Math.random() * Math.PI,
      color: energyProfile.line,
      glow: energyProfile.glow,
      core: energyProfile.core,
      rays: shardRays
    });
  },

  updateCrystalExpansions(state, dt) {
    for (let i = state.crystalExpansions.length - 1; i >= 0; i--) {
      const ex = state.crystalExpansions[i];
      ex.life -= dt;
      ex.rotation += dt * 1.4;
      const progress = 1 - Math.max(0, ex.life / ex.maxLife);
      // Smooth cubic ease-out expansion
      const eased = 1 - Math.pow(1 - progress, 3);
      ex.radius = 12 + (ex.maxRadius - 12) * eased;
      if (ex.life <= 0) {
        state.crystalExpansions.splice(i, 1);
      }
    }
  },

  updateFloatingTexts(state, dt) {
    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = state.floatingTexts[i];
      ft.y -= 28 * dt;
      ft.life -= dt;
      if (ft.life <= 0) {
        state.floatingTexts.splice(i, 1);
      }
    }
  },

  updateHazardSurge(state, dt) {
    const level = LEVELS[state.currentLevelIndex];
    if (!level || !level.hasHazardSurges) return;

    const hs = state.hazardSurge;
    if (hs.activeTimer > 0) {
      hs.activeTimer = Math.max(0, hs.activeTimer - dt);
      return;
    }

    hs.timer -= dt;
    const prevWarn = hs.warningTimer;
    hs.warningTimer = hs.timer <= 1.8 && hs.timer > 0 ? hs.timer : 0;
    if (hs.warningTimer > 0 && prevWarn <= 0) {
      AudioSystem.playHazardWarning();
    }

    if (hs.timer <= 0) {
      hs.activeTimer = 3.8;
      hs.warningTimer = 0;
      hs.timer = 11.0;
      AudioSystem.playTone(185, 0.28, 'sawtooth', 0.05, 310);
      const cx = CONFIG.ARENA_X + CONFIG.ARENA_WIDTH * 0.5;
      const cy = CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT * 0.5;
      this.spawnFloatingText(state, cx, CONFIG.ARENA_Y + 46, 'INFERNO HAZARD SURGE! (1.5x SPEED)', '#fb923c');
      for (let i = 0; i < state.shards.length; i++) {
        const s = state.shards[i];
        if (!s.neutralized) {
          this.spawnSparkBurst(state, s.x, s.y, '#fbbf24', 10);
        }
      }
    }
  },

  updateScorchedRimHeat(state, dt, dom) {
    const level = LEVELS[state.currentLevelIndex];
    const player = state.player;
    if (!level || !level.smallerSafeZones) {
      player.scorchHeat = 0;
      return;
    }

    const isBorder =
      player.gx === 0 ||
      player.gx === CONFIG.GRID_COLS - 1 ||
      player.gy === 0 ||
      player.gy === CONFIG.GRID_ROWS - 1;
    const onScorchedRim =
      !player.isTrailing && isBorder && !LevelManager.isSafeSanctuaryRimTile(player.gx, player.gy);

    if (onScorchedRim && player.invulnTimer <= 0 && player.prismShieldTimer <= 0) {
      player.scorchHeat += (player.moving ? 0.25 : 0.85) * dt;
      if (player.scorchHeat >= 1.8) {
        player.scorchHeat = 0;
        this.handlePlayerHit(state, dom, 'Scorched Lava Rim Overheat!');
      }
    } else {
      player.scorchHeat = Math.max(0, player.scorchHeat - 1.45 * dt);
    }
  },

  updatePressureZones(state, dt) {
    if (!state.pressureZones || state.pressureZones.length === 0) return;
    const player = state.player;
    for (let i = 0; i < state.pressureZones.length; i++) {
      const z = state.pressureZones[i];
      if (z.retriggerCooldown > 0) {
        z.retriggerCooldown = Math.max(0, z.retriggerCooldown - dt);
      }
      const dist = Math.hypot(player.px - z.x, player.py - z.y);
      if (dist <= z.radius && z.retriggerCooldown <= 0) {
        z.retriggerCooldown = 1.15;
        player.pressureMod = z.speedFactor;
        player.pressureTimer = z.duration;
        player.pressureLabel = z.mode === 'heavy' ? 'PRESSURE DRAG' : 'HYDRO SURGE';
        AudioSystem.playTone(z.mode === 'heavy' ? 196 : 587, 0.22, 'sine', 0.05, z.mode === 'heavy' ? 146 : 784);
        this.spawnColourfulCrystalBurst(state, player.px, player.py, 8);
        this.spawnFloatingText(
          state,
          player.px,
          player.py - 18,
          z.mode === 'heavy' ? 'DEEP PRESSURE (-44% SPD)' : 'HYDRO SURGE (+48% SPD)',
          z.mode === 'heavy' ? '#60a5fa' : '#38bdf8'
        );
      }
    }
  },

  updateAmbientMotes(state, dt) {
    const level = LEVELS[state.currentLevelIndex];
    const sway = level && (level.layout === 'emerald_resonance' || level.layout === 'sapphire_pressure');
    for (let i = 0; i < state.ambientMotes.length; i++) {
      const m = state.ambientMotes[i];
      const driftX = sway ? Math.sin(state.elapsedTime * 1.6 + (m.phase || 0)) * (m.isBubble ? 16 : 12) : 0;
      m.x += (m.vx + driftX) * dt;
      m.y += m.vy * dt;
      if (m.y < -8) m.y = CONFIG.CANVAS_HEIGHT + 8;
      if (m.x < -8) m.x = CONFIG.CANVAS_WIDTH + 8;
      if (m.x > CONFIG.CANVAS_WIDTH + 8) m.x = -8;
    }
  }
};

/* ============================================================================
 * 7A. PLANIMETER SYSTEM (Quadrant Measurement & Strategic Array Activation)
 * ========================================================================== */

const PlanimeterSystem = {
  update(state, dt) {
    for (let i = 0; i < state.planimeterArrays.length; i++) {
      const arr = state.planimeterArrays[i];
      arr.spinAngle += dt * (arr.activated ? 1.85 : 0.65) * (i % 2 === 0 ? 1 : -1);
      if (arr.animTimer > 0) {
        arr.animTimer = Math.max(0, arr.animTimer - dt);
      }
    }
  },

  evaluateArrays(state, updateSystem) {
    let activeCount = 0;

    for (let i = 0; i < state.planimeterArrays.length; i++) {
      const arr = state.planimeterArrays[i];
      let captured = 0;

      for (let y = arr.y1; y <= arr.y2; y++) {
        for (let x = arr.x1; x <= arr.x2; x++) {
          if (state.grid[LevelManager.gridIndex(x, y)] === CELL_TYPE.CAPTURED) {
            captured++;
          }
        }
      }

      arr.capturedCells = captured;
      arr.currentPct = (captured / arr.totalCells) * 100;

      if (!arr.activated && arr.currentPct >= arr.requiredPct) {
        arr.activated = true;
        arr.animTimer = 1.4;
        state.score += 500;
        AudioSystem.playNodeCollect();

        const centerX = arr.panelX + arr.panelW * 0.5;
        const centerY = arr.panelY + arr.panelH * 0.5;
        updateSystem.spawnColourfulCrystalBurst(state, arr.anchorX, arr.anchorY, 24);
        updateSystem.spawnColourfulCrystalBurst(state, centerX, centerY, 18);
        updateSystem.spawnCrystalExpansion(state, arr.anchorX, arr.anchorY, 0.08, {
          line: arr.hue,
          glow: arr.hue,
          core: arr.core
        });
        updateSystem.spawnFloatingText(state, arr.anchorX, arr.anchorY - 12, `${arr.id} ARRAY ACTIVE! +500`, arr.hue);
      }

      if (arr.activated) {
        activeCount++;
      }
    }

    // Strategic reward: restoring 1 shield when 2nd or 4th array comes online
    if (activeCount > state.activeArrayCount && (activeCount === 2 || activeCount === 4)) {
      if (state.lives < CONFIG.INITIAL_LIVES) {
        state.lives += 1;
        updateSystem.spawnFloatingText(state, state.player.px, state.player.py - 20, '+1 SHIELD RESTORED!', '#6ee7b7');
      }
    }

    // Final Planimeter Activation Sequence on Level 7 when all 4 arrays lock into the Heart Core
    const level = LEVELS[state.currentLevelIndex];
    if (level && level.finalActivationSequence && activeCount === 4 && state.activeArrayCount < 4) {
      const hcx = CONFIG.ARENA_X + CONFIG.ARENA_WIDTH * 0.5;
      const hcy = CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT * 0.5;
      updateSystem.spawnColourfulCrystalBurst(state, hcx, hcy, 36);
      updateSystem.spawnCrystalExpansion(state, hcx, hcy, 0.26, BoundaryWheelSystem.ENERGY_TIERS.prism);
      updateSystem.spawnFloatingText(state, hcx, hcy - 28, 'HEART ARRAYS SYNCHRONIZED!', '#ffd166');
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        setTimeout(() => AudioSystem.playTone(freq, 0.25, 'sine', 0.06), i * 65);
      });
    }

    state.activeArrayCount = activeCount;
  }
};

/* ============================================================================
 * 7B. BOUNDARY WHEEL SYSTEM (Energy Profiles & Visual State)
 * ========================================================================== */

const BoundaryWheelSystem = {
  ENERGY_TIERS: {
    calm: {
      tier: 'CYAN',
      line: '#48f5e0',
      glow: '#00d4ff',
      core: '#c8fff8',
      wakeRgba: '72, 245, 224',
      tileFill: 'rgba(0, 212, 255, 0.44)',
      segmentAlt: '#7dd3fc'
    },
    harmonic: {
      tier: 'TURQUOISE',
      line: '#5cffc4',
      glow: '#06d6a0',
      core: '#d1fae5',
      wakeRgba: '92, 255, 196',
      tileFill: 'rgba(6, 214, 160, 0.46)',
      segmentAlt: '#67f8e4'
    },
    solar: {
      tier: 'GOLD',
      line: '#ffe066',
      glow: '#ffb703',
      core: '#fff7cc',
      wakeRgba: '255, 224, 102',
      tileFill: 'rgba(255, 183, 3, 0.46)',
      segmentAlt: '#fde68a'
    },
    prism: {
      tier: 'PRISM',
      line: '#ff70d9',
      glow: '#d946ef',
      core: '#ffe4fa',
      wakeRgba: '255, 112, 217',
      tileFill: 'rgba(217, 70, 239, 0.48)',
      segmentAlt: '#c084fc'
    },
    magenta: {
      tier: 'AMETHYST',
      line: '#f472d0',
      glow: '#e879f9',
      core: '#ffe8fa',
      wakeRgba: '244, 114, 208',
      tileFill: 'rgba(232, 121, 249, 0.46)',
      segmentAlt: '#f9a8d4'
    }
  },

  getEnergyProfile(state) {
    const az = state.chutes.azure.charge;
    const em = state.chutes.ember.charge;
    const avg = (az + em) * 0.5;
    const level = LEVELS[state.currentLevelIndex];
    if (az >= 84 || em >= 84 || state.chutes.imbalanceDiff > 32) return this.ENERGY_TIERS.prism;
    if (level && level.magentaTrail) return this.ENERGY_TIERS.magenta;
    if (avg >= 55) return this.ENERGY_TIERS.solar;
    if (avg >= 38) return this.ENERGY_TIERS.harmonic;
    return this.ENERGY_TIERS.calm;
  }
};

/* ============================================================================
 * 8. RENDER SYSTEM
 * ========================================================================== */

const RenderSystem = {
  caveCache: null,
  territoryCache: null,

  initCaches(level) {
    this.caveCache = document.createElement('canvas');
    this.caveCache.width = CONFIG.CANVAS_WIDTH;
    this.caveCache.height = CONFIG.CANVAS_HEIGHT;
    this.buildCaveBackdropCache(level);

    this.territoryCache = document.createElement('canvas');
    this.territoryCache.width = CONFIG.ARENA_WIDTH;
    this.territoryCache.height = CONFIG.ARENA_HEIGHT;
  },

  drawRoundedTilePath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  },

  buildCaveBackdropCache(level) {
    const env = (level && level.environment) || LEVELS[0].environment;
    const ctx = this.caveCache.getContext('2d');
    const w = CONFIG.CANVAS_WIDTH;
    const h = CONFIG.CANVAS_HEIGHT;

    // Level-specific luminous crystal cavern gradient
    const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.48, 90, w * 0.5, h * 0.5, w * 0.78);
    bgGrad.addColorStop(0, env.bgInner);
    bgGrad.addColorStop(0.45, env.bgMid);
    bgGrad.addColorStop(0.8, env.bgOuter);
    bgGrad.addColorStop(1, '#0b0e24');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Colourful ambient crystal glow pools matching this chamber's environment
    const glowPools = [
      { x: w * 0.16, y: h * 0.25, r: 245, color: env.poolColors[0] },
      { x: w * 0.84, y: h * 0.28, r: 245, color: env.poolColors[1] },
      { x: w * 0.2, y: h * 0.78, r: 225, color: env.poolColors[2] },
      { x: w * 0.82, y: h * 0.78, r: 225, color: env.poolColors[3] }
    ];
    glowPools.forEach((p) => {
      const g = ctx.createRadialGradient(p.x, p.y, 12, p.x, p.y, p.r);
      g.addColorStop(0, p.color);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });

    // Luminous mineral strata veins across the cavern walls
    ctx.strokeStyle = PALETTE.caveVein;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 16; i++) {
      const startY = (i / 15) * h;
      ctx.beginPath();
      ctx.moveTo(0, startY);
      ctx.bezierCurveTo(w * 0.25, startY - 32, w * 0.75, startY + 32, w, startY);
      ctx.stroke();
    }

    // Decorative crystal formations tinted to the level's environment palette
    const hues = env.crystalHues;
    const crystalClusters = [
      { x: 38, y: 54, angle: 0.48, scale: 1.22, hue: hues[0] },
      { x: 108, y: 24, angle: 1.15, scale: 0.92, hue: hues[1] },
      { x: w - 42, y: 56, angle: -0.55, scale: 1.25, hue: hues[2] },
      { x: w - 116, y: 26, angle: -1.1, scale: 0.9, hue: hues[3] },
      { x: 42, y: h - 54, angle: 2.55, scale: 1.25, hue: hues[1] },
      { x: 116, y: h - 24, angle: 2.02, scale: 0.92, hue: hues[3] },
      { x: w - 44, y: h - 56, angle: -2.48, scale: 1.3, hue: hues[3] },
      { x: w - 120, y: h - 24, angle: -2.02, scale: 0.92, hue: hues[2] },
      { x: w * 0.3, y: 22, angle: Math.PI, scale: 0.78, hue: hues[0] },
      { x: w * 0.7, y: 22, angle: Math.PI, scale: 0.78, hue: hues[2] },
      { x: w * 0.3, y: h - 22, angle: 0, scale: 0.78, hue: hues[1] },
      { x: w * 0.7, y: h - 22, angle: 0, scale: 0.78, hue: hues[3] }
    ];

    crystalClusters.forEach((c) => {
      this.drawCrystalCluster(ctx, c.x, c.y, c.angle, c.scale, c.hue);
    });

    // Subtle glowing rounded frame around the arena
    ctx.save();
    ctx.shadowColor = level ? level.accentColor : '#5ffbf1';
    ctx.shadowBlur = 16;
    ctx.strokeStyle = 'rgba(165, 248, 240, 0.55)';
    ctx.lineWidth = 3;
    this.drawRoundedTilePath(
      ctx,
      CONFIG.ARENA_X - 5,
      CONFIG.ARENA_Y - 5,
      CONFIG.ARENA_WIDTH + 10,
      CONFIG.ARENA_HEIGHT + 10,
      10
    );
    ctx.stroke();
    ctx.restore();
  },

  drawCrystalCluster(ctx, x, y, angle, scale, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    const shards = [
      { ox: -11, oy: 4, w: 13, h: 38, rot: -0.28 },
      { ox: 11, oy: 4, w: 13, h: 36, rot: 0.3 },
      { ox: 0, oy: 0, w: 17, h: 52, rot: 0 }
    ];

    shards.forEach((s) => {
      ctx.save();
      ctx.translate(s.ox, s.oy);
      ctx.rotate(s.rot);
      const grad = ctx.createLinearGradient(0, -s.h, 0, 8);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.32, color);
      grad.addColorStop(1, 'rgba(18, 28, 66, 0.92)');
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.moveTo(0, -s.h);
      ctx.lineTo(s.w * 0.55, -s.h * 0.25);
      ctx.lineTo(s.w * 0.4, 8);
      ctx.lineTo(-s.w * 0.4, 8);
      ctx.lineTo(-s.w * 0.55, -s.h * 0.25);
      ctx.closePath();
      ctx.fill();

      // Specular facet highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.beginPath();
      ctx.moveTo(0, -s.h);
      ctx.lineTo(0, 8);
      ctx.lineTo(-s.w * 0.4, 8);
      ctx.lineTo(-s.w * 0.55, -s.h * 0.25);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    });
    ctx.restore();
  },

  getCrystalSwatch(gx, gy) {
    // Harmonic mosaic weighting: Cyan, Turquoise, Magenta, Gold
    const hash = Math.abs((gx * 7 + gy * 13) % 10);
    if (hash < 3) return PALETTE.capturedColors[0]; // Cyan
    if (hash < 6) return PALETTE.capturedColors[1]; // Turquoise
    if (hash < 8) return PALETTE.capturedColors[2]; // Magenta
    return PALETTE.capturedColors[3];               // Gold
  },

  rebuildTerritoryCache(state) {
    if (this.territoryCache.width !== CONFIG.ARENA_WIDTH || this.territoryCache.height !== CONFIG.ARENA_HEIGHT) {
      this.territoryCache.width = CONFIG.ARENA_WIDTH;
      this.territoryCache.height = CONFIG.ARENA_HEIGHT;
    }
    const level = LEVELS[state.currentLevelIndex];
    const env = (level && level.environment) || LEVELS[0].environment;
    const ctx = this.territoryCache.getContext('2d');
    const cs = CONFIG.CELL_SIZE;
    ctx.clearRect(0, 0, CONFIG.ARENA_WIDTH, CONFIG.ARENA_HEIGHT);

    // Arena base floor behind rounded tiles
    ctx.fillStyle = env.unclaimedA;
    ctx.fillRect(0, 0, CONFIG.ARENA_WIDTH, CONFIG.ARENA_HEIGHT);

    for (let y = 0; y < CONFIG.GRID_ROWS; y++) {
      for (let x = 0; x < CONFIG.GRID_COLS; x++) {
        const px = x * cs;
        const py = y * cs;
        const type = state.grid[LevelManager.gridIndex(x, y)];
        const isBorder = x === 0 || x === CONFIG.GRID_COLS - 1 || y === 0 || y === CONFIG.GRID_ROWS - 1;

        if (type === CELL_TYPE.CAPTURED) {
          if (isBorder) {
            const scorched = level && level.smallerSafeZones && !LevelManager.isSafeSanctuaryRimTile(x, y);
            // SAFE AREA vs SCORCHED LAVA RIM (Level 5 smaller safe zones)
            this.drawRoundedTilePath(ctx, px + 1, py + 1, cs - 2, cs - 2, 3.5);
            ctx.fillStyle = scorched ? '#7c1d18' : PALETTE.safeTileFill;
            ctx.fill();

            // Crystal facet highlight
            ctx.fillStyle = scorched ? 'rgba(251, 146, 60, 0.36)' : 'rgba(130, 255, 245, 0.34)';
            ctx.beginPath();
            ctx.moveTo(px + 2, py + 2);
            ctx.lineTo(px + cs - 2, py + 2);
            ctx.lineTo(px + 2, py + cs - 2);
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle = scorched ? 'rgba(249, 115, 22, 0.82)' : 'rgba(110, 255, 242, 0.65)';
            ctx.lineWidth = 1;
            this.drawRoundedTilePath(ctx, px + 1.2, py + 1.2, cs - 2.4, cs - 2.4, 3.2);
            ctx.stroke();
          } else {
            // CAPTURED TERRITORY: Colourful rounded crystal tiles (cyan, turquoise, magenta, gold)
            const swatch = this.getCrystalSwatch(x, y);
            const tileGrad = ctx.createLinearGradient(px, py, px + cs, py + cs);
            tileGrad.addColorStop(0, swatch.light);
            tileGrad.addColorStop(1, swatch.base);

            this.drawRoundedTilePath(ctx, px + 1, py + 1, cs - 2, cs - 2, 3.5);
            ctx.fillStyle = tileGrad;
            ctx.fill();

            // Faceted crystal bevel texture
            ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
            ctx.beginPath();
            ctx.moveTo(px + 2, py + 2);
            ctx.lineTo(px + cs - 3, py + 2);
            ctx.lineTo(px + cs * 0.5, py + cs * 0.5);
            ctx.lineTo(px + 2, py + cs - 3);
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle = swatch.edge;
            ctx.globalAlpha = 0.55;
            ctx.lineWidth = 0.9;
            this.drawRoundedTilePath(ctx, px + 1.2, py + 1.2, cs - 2.4, cs - 2.4, 3.2);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }

          // ACTIVE BOUNDARY LINES: Crisp glowing frontier edges against uncaptured territory
          ctx.fillStyle = PALETTE.capturedEdge;
          if (y > 0 && state.grid[LevelManager.gridIndex(x, y - 1)] !== CELL_TYPE.CAPTURED) {
            ctx.fillRect(px, py, cs, 2.2);
          }
          if (y < CONFIG.GRID_ROWS - 1 && state.grid[LevelManager.gridIndex(x, y + 1)] !== CELL_TYPE.CAPTURED) {
            ctx.fillRect(px, py + cs - 2.2, cs, 2.2);
          }
          if (x > 0 && state.grid[LevelManager.gridIndex(x - 1, y)] !== CELL_TYPE.CAPTURED) {
            ctx.fillRect(px, py, 2.2, cs);
          }
          if (x < CONFIG.GRID_COLS - 1 && state.grid[LevelManager.gridIndex(x + 1, y)] !== CELL_TYPE.CAPTURED) {
            ctx.fillRect(px + cs - 2.2, py, 2.2, cs);
          }
        } else {
          // UNCAPTURED TERRITORY: Clearly visible rounded square grid tiles
          this.drawRoundedTilePath(ctx, px + 1, py + 1, cs - 2, cs - 2, 3);
          ctx.fillStyle = (x + y) % 2 === 0 ? env.unclaimedA : env.unclaimedB;
          ctx.fill();

          ctx.strokeStyle = PALETTE.unclaimedGrid;
          ctx.lineWidth = 1;
          ctx.stroke();

          // Subtle crystal lattice sparkle on every 4th tile for depth without clutter
          if ((x * 3 + y * 5) % 9 === 0) {
            ctx.fillStyle = 'rgba(130, 210, 255, 0.10)';
            ctx.beginPath();
            ctx.moveTo(px + cs * 0.5, py + 4);
            ctx.lineTo(px + cs - 4, py + cs * 0.5);
            ctx.lineTo(px + cs * 0.5, py + cs - 4);
            ctx.lineTo(px + 4, py + cs * 0.5);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }

    state.dirtyTerritory = false;
  },

  renderGame(ctx, state, dom) {
    const level = LEVELS[state.currentLevelIndex];
    if (!this.caveCache) {
      this.initCaches(level);
      state.dirtyEnvironment = false;
    } else if (state.dirtyEnvironment) {
      this.buildCaveBackdropCache(level);
      state.dirtyEnvironment = false;
    }
    if (state.dirtyTerritory) {
      this.rebuildTerritoryCache(state);
    }

    ctx.save();

    // Micro screen shake on impact
    if (state.shakeTimer > 0) {
      const mag = (state.shakeTimer / 0.35) * state.shakeIntensity;
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    // 1. Bright Colourful Geode Cave Backdrop + Reflections, Streams & Animated Cave Walls
    ctx.drawImage(this.caveCache, 0, 0);
    this.renderWaterReflections(ctx, state);
    this.renderRainbowReflections(ctx, state);
    this.renderOrangeStreams(ctx, state);
    this.renderAnimatedCaveWalls(ctx, state);

    // 2. Ambient floating particles, crystal plants, sapphire, ruby & rotating prism structures
    this.renderAmbientMotes(ctx, state);
    this.renderCrystalPlants(ctx, state);
    this.renderSapphireFormations(ctx, state);
    this.renderRubyFormations(ctx, state);
    this.renderRotatingPrisms(ctx, state);
    this.renderFloatingCaveCrystals(ctx, state);

    // 3. Territory Grid (Uncaptured, Captured Colourful Tiles, Safe Perimeter, Sealed Boundaries)
    ctx.drawImage(this.territoryCache, CONFIG.ARENA_X, CONFIG.ARENA_Y);
    this.renderGeodeHeartCore(ctx, state);
    this.renderPrismBeams(ctx, state);
    this.renderPressureZones(ctx, state);
    this.renderMagicalEnergyRings(ctx, state);
    this.renderCaptureFlashes(ctx, state);

    // 4. Dangerous Area Warnings (Shard danger zones & Surge Chute intake warning)
    this.renderDangerZones(ctx, state);

    // 5. Player Starting Position Beacon & Safe Anchor Cue
    this.renderStartingBeacon(ctx, state);

    // 6. Active Boundary Lines (Live Carving Trail)
    this.renderActiveTrail(ctx, state);

    // 7. Crystal-Facet Planimeter Arrays (4 Corner Measurement Arrays) + Equilibrium Guide & % Badge
    this.renderPlanimeterArrays(ctx, state);
    this.renderEquilibriumGuide(ctx, state);
    this.renderActivePowerupBadges(ctx, state);
    this.renderTerritoryBadge(ctx, state);

    // 8. Two Competing Energy Output Chutes
    this.renderCompetingChutes(ctx, state);

    // 9. Capturable Geode Crystal Nodes
    this.renderCrystalNodes(ctx, state);

    // 10. Resonant Crystal Shard Hazards
    this.renderResonantShards(ctx, state);

    // 11. Player Glowing Circular Boundary Wheel
    this.renderBoundaryWheel(ctx, state);

    // 12. Crystal Expansion Waves, Particles, Floating Popups, Level 1 Tutorial & Timing/Surge Guides
    this.renderCrystalExpansions(ctx, state);
    this.renderParticlesAndPopups(ctx, state);
    this.renderResonanceTimingGuide(ctx, state);
    this.renderInfernoSurgeBanner(ctx, state);
    this.renderTutorialPrompt(ctx, state);

    ctx.restore();

    // 13. Synchronize DOM HUD
    this.updateHud(state, dom);
  },

  renderCaptureFlashes(ctx, state) {
    if (state.captureFlashes.length === 0) return;

    const cs = CONFIG.CELL_SIZE;
    ctx.save();
    for (let i = 0; i < state.captureFlashes.length; i++) {
      const cf = state.captureFlashes[i];
      if (cf.delay > 0) continue;

      const t = Math.max(0, cf.life / cf.maxLife);
      const px = CONFIG.ARENA_X + cf.gx * cs;
      const py = CONFIG.ARENA_Y + cf.gy * cs;
      ctx.globalAlpha = t * 0.72;
      ctx.fillStyle = t > 0.55 ? '#ffffff' : '#80ffdb';
      this.drawRoundedTilePath(ctx, px + 1, py + 1, cs - 2, cs - 2, 3.5);
      ctx.fill();
    }
    ctx.restore();
  },

  renderEquilibriumGuide(ctx, state) {
    const midX = CONFIG.ARENA_X + CONFIG.ARENA_WIDTH * 0.5;
    const topY = CONFIG.ARENA_Y;
    const botY = CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT;

    // Subtle spatial routing meridian dividing Azure (left) vs Ember (right) territory feed
    ctx.save();
    ctx.strokeStyle = 'rgba(180, 225, 255, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(midX, topY + 18);
    ctx.lineTo(midX, botY - 18);
    ctx.stroke();
    ctx.setLineDash([]);

    // Top-rim routing cues
    ctx.font = '700 9px "Segoe UI", sans-serif';
    ctx.fillStyle = '#5ef7e2';
    ctx.textAlign = 'right';
    ctx.fillText('◀ AZURE', midX - 10, topY - 11);
    ctx.fillStyle = '#ff9f43';
    ctx.textAlign = 'left';
    ctx.fillText('EMBER ▶', midX + 10, topY - 11);

    // Energy Imbalance / Unique Objective status pill
    const level = LEVELS[state.currentLevelIndex];
    const blockedReason = state.capturedPercent >= level.targetPercent
      ? UpdateSystem.getObjectiveBlockedReason(state)
      : null;

    if (state.chutes.isWarning || blockedReason) {
      const pulse = 0.72 + 0.28 * Math.sin(state.elapsedTime * 8);
      const isOverload = state.chutes.azure.unstable || state.chutes.ember.unstable;
      const msg = blockedReason
        ? `COMPLETE OBJECTIVE: ${blockedReason}`
        : `IMBALANCE WARNING • ${state.chutes.warningLabel}`;

      ctx.globalAlpha = pulse;
      ctx.fillStyle = isOverload ? 'rgba(120, 18, 52, 0.92)' : 'rgba(92, 46, 12, 0.90)';
      ctx.strokeStyle = isOverload ? '#ff3b8d' : '#ffb703';
      ctx.lineWidth = 1.6;
      this.drawRoundedTilePath(ctx, midX - 185, topY - 46, 370, 24, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isOverload ? '#ffd6e8' : '#fef3c7';
      ctx.font = '700 11px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(msg, midX, topY - 30);
    }
    ctx.restore();
  },

  renderAnimatedCaveWalls(ctx, state) {
    const level = LEVELS[state.currentLevelIndex];
    const t = state.elapsedTime;
    const w = CONFIG.CANVAS_WIDTH;
    const h = CONFIG.CANVAS_HEIGHT;
    const isAmethyst = level && (level.layout === 'amethyst_labyrinth' || level.magentaTrail);
    const waveColor = isAmethyst ? 'rgba(232, 121, 249, 0.22)' : 'rgba(94, 247, 226, 0.14)';
    const altColor = isAmethyst ? 'rgba(244, 114, 182, 0.18)' : 'rgba(183, 140, 255, 0.12)';

    ctx.save();
    ctx.lineWidth = isAmethyst ? 2.2 : 1.5;

    // Animated energy waves rippling along top & bottom cavern walls
    for (let band = 0; band < 2; band++) {
      ctx.strokeStyle = band === 0 ? waveColor : altColor;
      const baseY = band === 0 ? 22 : h - 22;
      const dir = band === 0 ? 1 : -1;
      ctx.beginPath();
      for (let x = 60; x <= w - 60; x += 28) {
        const y = baseY + Math.sin(x * 0.015 + t * (1.8 + band * 0.5) * dir) * 7;
        if (x === 60) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Pulsing cavern perimeter aura around the maze frame
    const glowAlpha = (isAmethyst ? 0.26 : 0.15) + 0.1 * Math.sin(t * 2.3);
    ctx.strokeStyle = level && level.accentColor ? level.accentColor : '#5ffbf1';
    ctx.globalAlpha = glowAlpha;
    ctx.lineWidth = isAmethyst ? 2.8 : 2;
    this.drawRoundedTilePath(
      ctx,
      CONFIG.ARENA_X - 9,
      CONFIG.ARENA_Y - 9,
      CONFIG.ARENA_WIDTH + 18,
      CONFIG.ARENA_HEIGHT + 18,
      12
    );
    ctx.stroke();
    ctx.restore();
  },

  renderFloatingCaveCrystals(ctx, state) {
    const level = LEVELS[state.currentLevelIndex];
    const hues = (level && level.environment && level.environment.crystalHues) || ['#2ef2d8', '#c4b5fd'];
    const isAmethyst = level && (level.layout === 'amethyst_labyrinth' || level.magentaTrail);
    const spots = isAmethyst
      ? [
          { x: 185, y: 36, s: 10.5, p: 0.2 },
          { x: 460, y: 28, s: 8.5, p: 1.1 },
          { x: 740, y: 28, s: 8.5, p: 2.0 },
          { x: 1015, y: 36, s: 10.5, p: 1.8 },
          { x: 185, y: 684, s: 10.5, p: 3.1 },
          { x: 460, y: 692, s: 8.5, p: 3.9 },
          { x: 740, y: 692, s: 8.5, p: 4.9 },
          { x: 1015, y: 684, s: 10.5, p: 4.5 }
        ]
      : [
          { x: 185, y: 36, s: 7.5, p: 0.2 },
          { x: 1015, y: 36, s: 8.0, p: 1.8 },
          { x: 185, y: 684, s: 7.5, p: 3.1 },
          { x: 1015, y: 684, s: 8.0, p: 4.5 }
        ];
    for (let i = 0; i < spots.length; i++) {
      const sp = spots[i];
      const bob = Math.sin(state.elapsedTime * 2.2 + sp.p) * 4;
      const hue = hues[i % hues.length];
      ctx.save();
      ctx.translate(sp.x, sp.y + bob);
      ctx.rotate(
        isAmethyst
          ? state.elapsedTime * (i % 2 === 0 ? 1.15 : -1.05) + sp.p
          : Math.sin(state.elapsedTime * 0.9 + sp.p) * 0.25
      );
      ctx.globalAlpha = isAmethyst ? 0.85 : 0.72;
      ctx.shadowColor = hue;
      ctx.shadowBlur = isAmethyst ? 18 : 14;
      ctx.fillStyle = hue;
      ctx.beginPath();
      ctx.moveTo(0, -sp.s);
      ctx.lineTo(sp.s * 0.55, 0);
      ctx.lineTo(0, sp.s);
      ctx.lineTo(-sp.s * 0.55, 0);
      ctx.closePath();
      ctx.fill();

      if (isAmethyst) {
        ctx.fillStyle = 'rgba(255, 240, 252, 0.78)';
        ctx.beginPath();
        ctx.moveTo(0, -sp.s * 0.55);
        ctx.lineTo(sp.s * 0.26, 0);
        ctx.lineTo(0, sp.s * 0.55);
        ctx.lineTo(-sp.s * 0.26, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  },

  renderGeodeHeartCore(ctx, state) {
    const level = LEVELS[state.currentLevelIndex];
    if (!level || level.layout !== 'geode_core') return;

    const cx = CONFIG.ARENA_X + CONFIG.ARENA_WIDTH * 0.5;
    const cy = CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT * 0.5;
    const t = state.elapsedTime;
    const rainbow = ['#ff5ea8', '#fb923c', '#ffd166', '#38f2d8', '#38bdf8', '#c084fc'];
    const awakeningBoost = state.completingTimer > 0 ? 1.55 : 1 + state.activeArrayCount * 0.1;

    ctx.save();

    // Final Planimeter Activation Conduits from activated Corner Arrays & Chutes to the Heart Core
    state.planimeterArrays.forEach((arr, idx) => {
      if (!arr.activated && state.completingTimer <= 0) return;
      const hue = rainbow[(idx + Math.floor(t * 2)) % rainbow.length];
      ctx.save();
      ctx.strokeStyle = hue;
      ctx.shadowColor = hue;
      ctx.shadowBlur = 14;
      ctx.globalAlpha = state.completingTimer > 0 ? 0.85 : 0.45 + 0.15 * Math.sin(t * 4 + idx);
      ctx.lineWidth = state.completingTimer > 0 ? 3.2 : 2.1;
      ctx.beginPath();
      ctx.moveTo(arr.anchorX, arr.anchorY);
      ctx.lineTo(cx, cy);
      ctx.stroke();

      // Gliding harmonic photon toward core
      const pProg = (t * 0.65 + idx * 0.25) % 1;
      const px = arr.anchorX + (cx - arr.anchorX) * pProg;
      const py = arr.anchorY + (cy - arr.anchorY) * pProg;
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // Swirling Rainbow Core Aura
    ctx.translate(cx, cy);
    ctx.scale(awakeningBoost, awakeningBoost);
    const auraGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, 74);
    const liveHue = `hsl(${(t * 54) % 360}, 95%, 66%)`;
    auraGrad.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    auraGrad.addColorStop(0.35, 'rgba(255, 209, 102, 0.28)');
    auraGrad.addColorStop(0.7, 'rgba(217, 70, 239, 0.16)');
    auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.fill();

    // Outer Sacred Rainbow Halo Ring
    ctx.save();
    ctx.rotate(t * 0.55);
    ctx.strokeStyle = liveHue;
    ctx.shadowColor = liveHue;
    ctx.shadowBlur = 16;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 2;
    ctx.setLineDash([9, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Rotating 12-Petal Rainbow Crystal Lotus
    ctx.save();
    ctx.rotate(-t * 0.85);
    for (let p = 0; p < 12; p++) {
      const ang = (p * Math.PI * 2) / 12;
      const col = rainbow[p % rainbow.length];
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 12;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(5, -24);
      ctx.lineTo(0, -34);
      ctx.lineTo(-5, -24);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Inner Golden Prismatic Crystal Heart Diamond
    ctx.save();
    ctx.rotate(t * 1.45);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffd166';
    ctx.shadowColor = '#ffd166';
    ctx.shadowBlur = 18;
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    for (let v = 0; v < 6; v++) {
      const a = (v * Math.PI) / 3;
      const r = v % 2 === 0 ? 15 : 10;
      if (v === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 4 Orbiting Micro-Crystal Satellites
    for (let s = 0; s < 4; s++) {
      const sa = t * 1.3 + (s * Math.PI) / 2;
      const sx = Math.cos(sa) * 44;
      const sy = Math.sin(sa) * 44;
      ctx.fillStyle = rainbow[s];
      ctx.shadowColor = rainbow[s];
      ctx.shadowBlur = 10;
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  },

  renderRainbowReflections(ctx, state) {
    const level = LEVELS[state.currentLevelIndex];
    if (!level || level.layout !== 'prism_convergence') return;

    const t = state.elapsedTime;
    const w = CONFIG.CANVAS_WIDTH;
    const h = CONFIG.CANVAS_HEIGHT;
    const spectrum = ['#ff5ea8', '#fbbf24', '#34d399', '#38bdf8', '#c084fc'];

    ctx.save();
    for (let i = 0; i < spectrum.length; i++) {
      const sway = Math.sin(t * 0.65 + i * 1.1) * 65;
      const xBand = 120 + i * 215 + sway;
      const grad = ctx.createLinearGradient(xBand, 0, xBand + 140, h);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.5, spectrum[i]);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = 0.11;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(xBand, 0);
      ctx.lineTo(xBand + 85, 0);
      ctx.lineTo(xBand + 210, h);
      ctx.lineTo(xBand + 105, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  },

  renderRotatingPrisms(ctx, state) {
    const level = LEVELS[state.currentLevelIndex];
    if (!level || level.layout !== 'prism_convergence') return;

    const t = state.elapsedTime;
    const nodes = [
      { x: 168, y: 32, r: 17, speed: 0.9 },
      { x: CONFIG.CANVAS_WIDTH - 168, y: 32, r: 17, speed: -0.9 },
      { x: 168, y: CONFIG.CANVAS_HEIGHT - 32, r: 17, speed: -0.9 },
      { x: CONFIG.CANVAS_WIDTH - 168, y: CONFIG.CANVAS_HEIGHT - 32, r: 17, speed: 0.9 },
      { x: CONFIG.CANVAS_WIDTH * 0.5, y: 26, r: 15, speed: 1.25 },
      { x: CONFIG.CANVAS_WIDTH * 0.5, y: CONFIG.CANVAS_HEIGHT - 26, r: 15, speed: -1.25 }
    ];
    const hues = ['#ff5ea8', '#38bdf8', '#34d399', '#fbbf24', '#c084fc'];

    for (let i = 0; i < nodes.length; i++) {
      const p = nodes[i];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(t * p.speed + i);
      ctx.shadowColor = hues[i % hues.length];
      ctx.shadowBlur = 16;

      // 6 rainbow crystalline prism facets
      for (let f = 0; f < 6; f++) {
        const a0 = (f * Math.PI) / 3;
        const a1 = a0 + Math.PI / 3;
        ctx.fillStyle = hues[(f + i) % hues.length];
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a0) * p.r, Math.sin(a0) * p.r);
        ctx.lineTo(Math.cos(a1) * p.r, Math.sin(a1) * p.r);
        ctx.closePath();
        ctx.fill();
      }

      // Inner counter-rotating prism triangle core
      ctx.rotate(-t * p.speed * 2.1);
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let v = 0; v < 3; v++) {
        const a = (v * Math.PI * 2) / 3;
        const rx = Math.cos(a) * p.r * 0.65;
        const ry = Math.sin(a) * p.r * 0.65;
        if (v === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  },

  renderPrismBeams(ctx, state) {
    const level = LEVELS[state.currentLevelIndex];
    if (!level || level.layout !== 'prism_convergence') return;

    const t = state.elapsedTime;
    const cx = CONFIG.ARENA_X + CONFIG.ARENA_WIDTH * 0.5;
    const cy = CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT * 0.5;
    const beams = [
      { x1: CONFIG.ARENA_X, y1: CONFIG.ARENA_Y, x2: cx, y2: cy, color: '#38bdf8' },
      { x1: CONFIG.ARENA_X + CONFIG.ARENA_WIDTH, y1: CONFIG.ARENA_Y, x2: cx, y2: cy, color: '#ff5ea8' },
      { x1: CONFIG.ARENA_X, y1: CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT, x2: cx, y2: cy, color: '#34d399' },
      { x1: CONFIG.ARENA_X + CONFIG.ARENA_WIDTH, y1: CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT, x2: cx, y2: cy, color: '#fbbf24' },
      { x1: CONFIG.ARENA_X + 20, y1: cy, x2: CONFIG.ARENA_X + CONFIG.ARENA_WIDTH - 20, y2: cy, color: '#c084fc' }
    ];

    ctx.save();
    for (let i = 0; i < beams.length; i++) {
      const b = beams[i];
      const pulse = 0.22 + 0.14 * Math.sin(t * 3.1 + i * 1.2);
      ctx.strokeStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 12;
      ctx.globalAlpha = pulse;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      // Photon pulse bead gliding along beam
      const prog = ((t * 0.45) + i * 0.2) % 1;
      const px = b.x1 + (b.x2 - b.x1) * prog;
      const py = b.y1 + (b.y2 - b.y1) * prog;
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.arc(px, py, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },

  renderOrangeStreams(ctx, state) {
    const level = LEVELS[state.currentLevelIndex];
    if (!level || level.layout !== 'ruby_inferno') return;

    const t = state.elapsedTime;
    const w = CONFIG.CANVAS_WIDTH;
    const h = CONFIG.CANVAS_HEIGHT;

    ctx.save();
    // Molten orange magma streams gliding along the upper and lower cavern walls
    for (let s = 0; s < 3; s++) {
      const yBase = s === 0 ? 28 : s === 1 ? h - 28 : h * 0.5;
      ctx.strokeStyle = s === 2 ? 'rgba(249, 115, 22, 0.14)' : 'rgba(251, 146, 60, 0.34)';
      ctx.shadowColor = '#f97316';
      ctx.shadowBlur = 14;
      ctx.lineWidth = s === 2 ? 2.2 : 4.2;
      ctx.beginPath();
      for (let x = 80; x <= w - 80; x += 26) {
        const y = yBase + Math.sin(x * 0.016 - t * (2.1 + s * 0.4) + s) * (s === 2 ? 22 : 6);
        if (x === 80) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  },

  renderRubyFormations(ctx, state) {
    const level = LEVELS[state.currentLevelIndex];
    if (!level || level.layout !== 'ruby_inferno') return;

    const rubies = [
      { x: 164, y: 24, angle: 0.25, scale: 1.0, hue: '#ef4444' },
      { x: CONFIG.CANVAS_WIDTH - 164, y: 24, angle: -0.25, scale: 1.0, hue: '#f97316' },
      { x: 164, y: CONFIG.CANVAS_HEIGHT - 24, angle: Math.PI - 0.25, scale: 1.05, hue: '#f59e0b' },
      { x: CONFIG.CANVAS_WIDTH - 164, y: CONFIG.CANVAS_HEIGHT - 24, angle: Math.PI + 0.25, scale: 1.05, hue: '#ef4444' },
      { x: CONFIG.CANVAS_WIDTH * 0.5, y: 22, angle: Math.PI, scale: 0.9, hue: '#fbbf24' },
      { x: CONFIG.CANVAS_WIDTH * 0.5, y: CONFIG.CANVAS_HEIGHT - 22, angle: 0, scale: 0.9, hue: '#f97316' }
    ];

    const t = state.elapsedTime;
    for (let i = 0; i < rubies.length; i++) {
      const rb = rubies[i];
      const throb = 0.72 + 0.26 * Math.sin(t * 3.1 + i);
      ctx.save();
      ctx.translate(rb.x, rb.y);
      ctx.rotate(rb.angle);
      ctx.scale(rb.scale, rb.scale);
      ctx.globalAlpha = throb;
      ctx.shadowColor = rb.hue;
      ctx.shadowBlur = 16;

      this.drawCrystalCluster(ctx, 0, 0, 0, 0.58, rb.hue);
      ctx.restore();
    }
  },

  renderInfernoSurgeBanner(ctx, state) {
    const level = LEVELS[state.currentLevelIndex];
    if (!level || !level.hasHazardSurges || state.phase !== GAME_STATES.PLAYING || state.completingTimer > 0) {
      return;
    }

    const hs = state.hazardSurge;
    if (hs.activeTimer <= 0 && hs.warningTimer <= 0 && state.player.scorchHeat < 0.2) return;

    const cx = CONFIG.CANVAS_WIDTH * 0.5;
    const py = CONFIG.ARENA_Y + 24;
    let label = '';
    let stroke = '#fb923c';
    let bg = 'rgba(74, 20, 12, 0.90)';

    if (hs.activeTimer > 0) {
      label = `INFERNO SURGE ACTIVE (${hs.activeTimer.toFixed(1)}s) — HAZARDS 1.5x SPEED`;
      stroke = '#ef4444';
    } else if (hs.warningTimer > 0) {
      label = `HAZARD SURGE INCOMING (${hs.warningTimer.toFixed(1)}s) — SEEK SANCTUARY!`;
      stroke = '#fbbf24';
    } else {
      label = 'SCORCHED LAVA RIM! MOVE TO CORNERS OR CAPTURED GROUND';
      stroke = '#f97316';
    }

    ctx.save();
    ctx.fillStyle = bg;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    this.drawRoundedTilePath(ctx, cx - 225, py - 12, 450, 22, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff3e0';
    ctx.font = '700 10.5px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, py + 2.5);
    ctx.restore();
  },

  renderWaterReflections(ctx, state) {
    const level = LEVELS[state.currentLevelIndex];
    if (!level || level.layout !== 'sapphire_pressure') return;

    const t = state.elapsedTime;
    const w = CONFIG.CANVAS_WIDTH;
    const h = CONFIG.CANVAS_HEIGHT;

    ctx.save();
    // Shimmering diagonal underwater caustic light rays
    for (let i = 0; i < 6; i++) {
      const sway = Math.sin(t * 0.75 + i * 1.15) * 42;
      const xTop = 140 + i * 185 + sway;
      const grad = ctx.createLinearGradient(xTop, 0, xTop + 90, h);
      grad.addColorStop(0, 'rgba(125, 211, 252, 0.14)');
      grad.addColorStop(0.55, 'rgba(59, 130, 246, 0.06)');
      grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(xTop, 0);
      ctx.lineTo(xTop + 72, 0);
      ctx.lineTo(xTop + 175, h);
      ctx.lineTo(xTop + 55, h);
      ctx.closePath();
      ctx.fill();
    }

    // Subtle undulating caustic water ripples across the cavern floor
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.16)';
    ctx.lineWidth = 1.6;
    for (let r = 0; r < 5; r++) {
      const baseY = 90 + r * 135;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 32) {
        const y = baseY + Math.sin(x * 0.014 + t * 1.35 + r * 0.9) * 14;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  },

  renderSapphireFormations(ctx, state) {
    const level = LEVELS[state.currentLevelIndex];
    if (!level || level.layout !== 'sapphire_pressure') return;

    const formations = [
      { x: 156, y: 24, angle: 0.3, scale: 1.0, hue: '#3b82f6' },
      { x: CONFIG.CANVAS_WIDTH - 156, y: 24, angle: -0.3, scale: 1.0, hue: '#0ea5e9' },
      { x: 156, y: CONFIG.CANVAS_HEIGHT - 24, angle: Math.PI - 0.3, scale: 1.05, hue: '#60a5fa' },
      { x: CONFIG.CANVAS_WIDTH - 156, y: CONFIG.CANVAS_HEIGHT - 24, angle: Math.PI + 0.3, scale: 1.05, hue: '#3b82f6' },
      { x: CONFIG.CANVAS_WIDTH * 0.5, y: 22, angle: Math.PI, scale: 0.88, hue: '#93c5fd' },
      { x: CONFIG.CANVAS_WIDTH * 0.5, y: CONFIG.CANVAS_HEIGHT - 22, angle: 0, scale: 0.88, hue: '#60a5fa' }
    ];

    const t = state.elapsedTime;
    for (let i = 0; i < formations.length; i++) {
      const f = formations[i];
      const gleam = 0.68 + 0.28 * Math.sin(t * 2.4 + i * 1.1);
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.angle + Math.sin(t * 1.2 + i) * 0.06);
      ctx.scale(f.scale, f.scale);
      ctx.globalAlpha = gleam;
      ctx.shadowColor = f.hue;
      ctx.shadowBlur = 16;

      // Triple hexagonal sapphire crystal cluster
      const shards = [
        { dx: -10, h: 18, w: 6, rot: -0.25 },
        { dx: 0, h: 28, w: 8, rot: 0 },
        { dx: 10, h: 20, w: 6, rot: 0.26 }
      ];
      shards.forEach((sh) => {
        ctx.save();
        ctx.translate(sh.dx, 0);
        ctx.rotate(sh.rot);
        ctx.fillStyle = f.hue;
        ctx.beginPath();
        ctx.moveTo(0, -sh.h);
        ctx.lineTo(sh.w, -sh.h * 0.25);
        ctx.lineTo(sh.w * 0.7, 6);
        ctx.lineTo(-sh.w * 0.7, 6);
        ctx.lineTo(-sh.w, -sh.h * 0.25);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
        ctx.beginPath();
        ctx.moveTo(0, -sh.h * 0.82);
        ctx.lineTo(sh.w * 0.42, -sh.h * 0.28);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });
      ctx.restore();
    }
  },

  renderPressureZones(ctx, state) {
    if (!state.pressureZones || state.pressureZones.length === 0) return;

    const t = state.elapsedTime;
    for (let i = 0; i < state.pressureZones.length; i++) {
      const z = state.pressureZones[i];
      const isHeavy = z.mode === 'heavy';
      const primary = isHeavy ? '#3b82f6' : '#38bdf8';
      const accent = isHeavy ? '#93c5fd' : '#bae6fd';
      const pulse = 0.88 + 0.12 * Math.sin(t * 2.5 + z.phase);

      ctx.save();
      ctx.translate(z.x, z.y);

      // Soft translucent deep-sea pressure fill
      const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, z.radius * pulse);
      grad.addColorStop(0, isHeavy ? 'rgba(30, 64, 175, 0.34)' : 'rgba(14, 165, 233, 0.28)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, z.radius * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Animated inward (heavy pressure) or outward (hydro surge) rings
      for (let r = 0; r < 2; r++) {
        const frac = ((t * 0.55) + r * 0.5) % 1;
        const ringFrac = isHeavy ? 1 - frac : frac;
        const rad = 14 + ringFrac * (z.radius - 14);
        ctx.strokeStyle = primary;
        ctx.globalAlpha = (1 - frac) * 0.58;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Outer dashed perimeter & zone speed label
      ctx.globalAlpha = 0.62;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.85;
      ctx.font = '700 8.5px "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(isHeavy ? 'PRESSURE -44%' : 'SURGE +48%', 0, 3);
      ctx.restore();
    }
  },

  renderCrystalPlants(ctx, state) {
    const level = LEVELS[state.currentLevelIndex];
    if (!level || level.layout !== 'emerald_resonance') return;

    const plants = [
      { x: 162, y: CONFIG.ARENA_Y + 4, swayDir: 1, flipY: 1, scale: 0.95, hue: '#10e89b' },
      { x: 310, y: CONFIG.ARENA_Y - 2, swayDir: 1, flipY: 1, scale: 0.78, hue: '#2dd4bf' },
      { x: 890, y: CONFIG.ARENA_Y - 2, swayDir: -1, flipY: 1, scale: 0.78, hue: '#34d399' },
      { x: 1038, y: CONFIG.ARENA_Y + 4, swayDir: -1, flipY: 1, scale: 0.95, hue: '#22d3ee' },
      { x: 162, y: CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT - 4, swayDir: 1, flipY: -1, scale: 1.0, hue: '#34d399' },
      { x: 325, y: CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT + 2, swayDir: 1, flipY: -1, scale: 0.82, hue: '#10e89b' },
      { x: 875, y: CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT + 2, swayDir: -1, flipY: -1, scale: 0.82, hue: '#2dd4bf' },
      { x: 1038, y: CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT - 4, swayDir: -1, flipY: -1, scale: 1.0, hue: '#10e89b' }
    ];

    const t = state.elapsedTime;
    for (let i = 0; i < plants.length; i++) {
      const pl = plants[i];
      const sway = Math.sin(t * 1.8 + i * 0.9) * 0.14 * pl.swayDir;
      ctx.save();
      ctx.translate(pl.x, pl.y);
      ctx.scale(pl.scale, pl.scale * pl.flipY);
      ctx.rotate(sway);
      ctx.shadowColor = pl.hue;
      ctx.shadowBlur = 14;

      // Three luminous emerald crystal fronds per cluster
      const fronds = [-0.46, 0, 0.44];
      for (let f = 0; f < fronds.length; f++) {
        ctx.save();
        ctx.rotate(fronds[f]);
        const len = f === 1 ? 26 : 19;
        ctx.fillStyle = f === 1 ? pl.hue : '#2dd4bf';
        ctx.globalAlpha = f === 1 ? 0.86 : 0.72;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-4.2, -len * 0.55);
        ctx.lineTo(0, -len);
        ctx.lineTo(4.2, -len * 0.55);
        ctx.closePath();
        ctx.fill();

        // Glowing frond tip spore
        ctx.fillStyle = '#d1fae5';
        ctx.beginPath();
        ctx.arc(0, -len - 2, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  },

  renderMagicalEnergyRings(ctx, state) {
    const level = LEVELS[state.currentLevelIndex];
    if (!level || level.layout !== 'emerald_resonance') return;

    const cx = CONFIG.ARENA_X + CONFIG.ARENA_WIDTH * 0.5;
    const cy = CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT * 0.5;
    const t = state.elapsedTime;

    ctx.save();
    for (let ring = 0; ring < 3; ring++) {
      const progress = ((t * 0.32) + ring / 3) % 1;
      const radius = 55 + progress * 240;
      const alpha = (1 - progress) * 0.24;
      ctx.strokeStyle = ring % 2 === 0 ? '#10e89b' : '#2dd4bf';
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius * 1.45, radius * 0.9, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  },

  renderResonanceTimingGuide(ctx, state) {
    const level = LEVELS[state.currentLevelIndex];
    if (!level || !level.resonantWavesAffectDrawing || state.phase !== GAME_STATES.PLAYING || state.completingTimer > 0) {
      return;
    }

    const pulsars = state.shards.filter((s) => !s.neutralized && s.type === HAZARD_TYPE.PULSATING);
    if (pulsars.length === 0) return;

    const activeCount = pulsars.filter((s) => s.phase === HAZARD_PHASE.ACTIVE).length;
    const warnCount = pulsars.filter((s) => s.phase === HAZARD_PHASE.WARNING).length;
    const cx = CONFIG.CANVAS_WIDTH * 0.5;
    const py = CONFIG.ARENA_Y + 24;

    let label = 'SAFE RESONANCE WINDOW — DRAW NOW';
    let stroke = '#34d399';
    let bg = 'rgba(7, 46, 40, 0.86)';
    if (activeCount > 0) {
      label = `PULSE SURGE (${activeCount} ACTIVE) — OBSERVE & TIME BOUNDARY`;
      stroke = '#2dd4bf';
      bg = 'rgba(10, 42, 54, 0.9)';
    } else if (warnCount > 0) {
      label = `RESONANCE CHARGING (${warnCount}) — PREPARE TO PAUSE`;
      stroke = '#fbbf24';
      bg = 'rgba(46, 36, 14, 0.88)';
    }

    ctx.save();
    ctx.fillStyle = bg;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.4;
    this.drawRoundedTilePath(ctx, cx - 220, py - 12, 440, 22, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e6fff7';
    ctx.font = '700 10.5px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, py + 2.5);
    ctx.restore();
  },

  renderTutorialPrompt(ctx, state) {
    const level = LEVELS[state.currentLevelIndex];
    if (!level || !level.isTutorial || state.phase !== GAME_STATES.PLAYING || state.completingTimer > 0) {
      return;
    }

    const tut = state.tutorial;
    let prompt = '';
    if (!tut.hasMoved) {
      prompt = 'TUTORIAL 1/4: Move along the glowing border with WASD or Arrow Keys';
    } else if (!tut.hasStartedTrail && !state.player.isTrailing) {
      prompt = 'TUTORIAL 2/4: Steer inward into the dark grid to draw a glowing trail';
    } else if (state.player.isTrailing) {
      prompt = 'TUTORIAL 3/4: Return to any glowing turquoise edge to capture crystal ground!';
    } else {
      prompt = 'TUTORIAL 4/4: Capture 25% & keep Azure/Ember balanced (±40%) to awaken the cave!';
    }

    const cx = CONFIG.CANVAS_WIDTH * 0.5;
    const py = CONFIG.ARENA_Y + 34;

    ctx.save();
    ctx.fillStyle = 'rgba(20, 32, 74, 0.88)';
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.65)';
    ctx.lineWidth = 1.5;
    this.drawRoundedTilePath(ctx, cx - 260, py - 15, 520, 30, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e0fdf9';
    ctx.font = '700 11.5px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(prompt, cx, py + 4);
    ctx.restore();

    // Gentle inward arrow hint during Step 2
    if (tut.hasMoved && !tut.hasStartedTrail && !state.player.isTrailing) {
      const pulse = Math.sin(state.elapsedTime * 5) * 4;
      ctx.save();
      ctx.translate(state.player.px, state.player.py + 26 + pulse);
      ctx.fillStyle = '#5eead4';
      ctx.shadowColor = '#5eead4';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(0, 9);
      ctx.lineTo(-7, -3);
      ctx.lineTo(7, -3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  },

  renderTerritoryBadge(ctx, state) {
    const level = LEVELS[state.currentLevelIndex];
    const pctText = `${state.capturedPercent.toFixed(1)}% / ${level.targetPercent}%`;
    const cx = CONFIG.CANVAS_WIDTH * 0.5;
    const by = CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT + 24;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 27, 62, 0.88)';
    ctx.strokeStyle = 'rgba(109, 249, 228, 0.45)';
    ctx.lineWidth = 1.4;
    this.drawRoundedTilePath(ctx, cx - 148, by - 13, 296, 26, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#a5f3fc';
    ctx.font = '700 10px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(level.requiresBalance ? 'CAPTURED (SYNC REQ)' : 'CAPTURED', cx - 134, by + 3.5);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 12px "Consolas", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(pctText, cx + 134, by + 4);
    ctx.restore();
  },

  renderDangerZones(ctx, state) {
    const pulse = 0.5 + 0.5 * Math.sin(state.elapsedTime * 5.2);

    // Warning telegraphs & Glowing Danger Zones for each hazard
    for (let i = 0; i < state.shards.length; i++) {
      const s = state.shards[i];
      if (s.neutralized || s.phase === HAZARD_PHASE.DORMANT) continue;

      if (s.phase === HAZARD_PHASE.WARNING) {
        // Visible warning animation before becoming dangerous
        const warnProgress = 1 - Math.max(0, s.phaseTimer / s.warningDuration);
        const warnR = s.dangerRadius + 10;
        ctx.save();
        ctx.fillStyle = `rgba(255, 183, 3, ${0.10 + warnProgress * 0.16})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, warnR, 0, Math.PI * 2);
        ctx.fill();

        // Charging radial warning arc
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(s.x, s.y, warnR - 3, -Math.PI / 2, -Math.PI / 2 + warnProgress * Math.PI * 2);
        ctx.stroke();

        // Rotating blade-sweep telegraph for Rotating Shards
        if (s.type === HAZARD_TYPE.ROTATING) {
          ctx.strokeStyle = 'rgba(255, 209, 102, 0.45)';
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1.4;
          for (let b = 0; b < 3; b++) {
            const ba = s.angle + (b * Math.PI * 2) / 3;
            ctx.beginPath();
            ctx.moveTo(s.x, s.y);
            ctx.lineTo(s.x + Math.cos(ba) * s.bladeLength, s.y + Math.sin(ba) * s.bladeLength);
            ctx.stroke();
          }
          ctx.setLineDash([]);
        }
        ctx.restore();
        continue;
      }

      // ACTIVE Glowing Danger Zone
      const dangerR = s.dangerRadius + 18 + pulse * 6;
      const grad = ctx.createRadialGradient(s.x, s.y, 6, s.x, s.y, dangerR);
      grad.addColorStop(0, 'rgba(255, 46, 126, 0.36)');
      grad.addColorStop(0.65, 'rgba(255, 46, 126, 0.14)');
      grad.addColorStop(1, 'rgba(255, 46, 126, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(s.x, s.y, dangerR, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.strokeStyle = 'rgba(255, 78, 152, 0.58)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([5, 5]);
      ctx.lineDashOffset = -state.elapsedTime * 22;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.dangerRadius + 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Subtle danger glow on whichever chute is approaching overload
    const azRatio = Math.min(1, state.chutes.azure.charge / 100);
    if (azRatio > 0.72) {
      const intakeX = CONFIG.ARENA_X + CONFIG.CELL_SIZE;
      const intakeY = CONFIG.CANVAS_HEIGHT / 2;
      const azGrad = ctx.createRadialGradient(intakeX, intakeY, 8, intakeX, intakeY, 90);
      azGrad.addColorStop(0, `rgba(56, 189, 248, ${(azRatio - 0.65) * 0.8})`);
      azGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = azGrad;
      ctx.beginPath();
      ctx.arc(intakeX, intakeY, 90, 0, Math.PI * 2);
      ctx.fill();
    }

    const emRatio = Math.min(1, state.chutes.ember.charge / 100);
    if (emRatio > 0.72) {
      const intakeX = CONFIG.ARENA_X + CONFIG.ARENA_WIDTH - CONFIG.CELL_SIZE;
      const intakeY = CONFIG.CANVAS_HEIGHT / 2;
      const emGrad = ctx.createRadialGradient(intakeX, intakeY, 8, intakeX, intakeY, 90);
      emGrad.addColorStop(0, `rgba(255, 120, 40, ${(emRatio - 0.65) * 0.8})`);
      emGrad.addColorStop(1, 'rgba(255, 120, 40, 0)');
      ctx.fillStyle = emGrad;
      ctx.beginPath();
      ctx.arc(intakeX, intakeY, 90, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  renderStartingBeacon(ctx, state) {
    const startGx = Math.floor(CONFIG.GRID_COLS / 2);
    const startGy = 0;
    const pos = LevelManager.gridToWorldCenter(startGx, startGy);
    const pulse = 0.75 + 0.25 * Math.sin(state.elapsedTime * 3.2);

    ctx.save();
    ctx.translate(pos.x, pos.y);

    // Glowing gold-cyan safe origin diamond
    ctx.shadowColor = PALETTE.nodeGold;
    ctx.shadowBlur = 12 * pulse;
    ctx.strokeStyle = PALETTE.nodeGold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(10, 0);
    ctx.lineTo(0, 10);
    ctx.lineTo(-10, 0);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 209, 102, 0.35)';
    ctx.fill();

    // Micro label above the starting pad on the safe rim
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 9px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('START', 0, -16);
    ctx.restore();

    // Highlight safe return anchor while carving an open boundary trail
    if (state.player.isTrailing) {
      const anchor = LevelManager.gridToWorldCenter(state.player.safeAnchor.gx, state.player.safeAnchor.gy);
      const ringR = 11 + Math.sin(state.elapsedTime * 7) * 2.5;
      ctx.save();
      ctx.strokeStyle = '#6fffe9';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.arc(anchor.x, anchor.y, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  },

  renderPlanimeterArrays(ctx, state) {
    const midX = CONFIG.ARENA_X + CONFIG.ARENA_WIDTH * 0.5;
    const midY = CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT * 0.5;

    // Subtle planimeter quadrant divider lines along the outer border ticks
    ctx.save();
    ctx.strokeStyle = 'rgba(130, 245, 235, 0.25)';
    ctx.lineWidth = 1;
    for (let gx = 4; gx < CONFIG.GRID_COLS; gx += 4) {
      const tx = CONFIG.ARENA_X + gx * CONFIG.CELL_SIZE;
      ctx.beginPath();
      ctx.moveTo(tx, CONFIG.ARENA_Y - 7);
      ctx.lineTo(tx, CONFIG.ARENA_Y - 3);
      ctx.moveTo(tx, CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT + 3);
      ctx.lineTo(tx, CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT + 7);
      ctx.stroke();
    }
    ctx.setLineDash([4, 8]);
    ctx.strokeStyle = 'rgba(165, 243, 252, 0.12)';
    ctx.beginPath();
    ctx.moveTo(CONFIG.ARENA_X + 16, midY);
    ctx.lineTo(CONFIG.ARENA_X + CONFIG.ARENA_WIDTH - 16, midY);
    ctx.stroke();

    const level = LEVELS[state.currentLevelIndex];
    if (level && level.complexArrays) {
      // Complex Planimeter Harmonic Diamond Lattice across the arena interior
      ctx.strokeStyle = 'rgba(16, 232, 155, 0.24)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(midX, CONFIG.ARENA_Y + 12);
      ctx.lineTo(CONFIG.ARENA_X + CONFIG.ARENA_WIDTH - 12, midY);
      ctx.lineTo(midX, CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT - 12);
      ctx.lineTo(CONFIG.ARENA_X + 12, midY);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();

    // Render each of the 4 Crystal-Facet Planimeter Array panels
    for (let i = 0; i < state.planimeterArrays.length; i++) {
      const arr = state.planimeterArrays[i];
      const { panelX: x, panelY: y, panelW: w, panelH: h } = arr;
      const cx = x + w * 0.5;
      const geomY = y + 66;
      const fillNorm = Math.min(1, arr.currentPct / arr.requiredPct);
      const isActivating = arr.animTimer > 0;

      ctx.save();

      // Energy link connecting array panel to its monitored quadrant corner
      ctx.strokeStyle = arr.hue;
      ctx.globalAlpha = arr.activated ? 0.65 : 0.28;
      ctx.lineWidth = arr.activated ? 2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, y + h * 0.5);
      ctx.lineTo(arr.anchorX, arr.anchorY);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Glowing Crystal Frame around the Array
      ctx.fillStyle = arr.activated ? 'rgba(16, 36, 76, 0.92)' : 'rgba(11, 20, 48, 0.88)';
      ctx.strokeStyle = arr.hue;
      ctx.shadowColor = arr.hue;
      ctx.shadowBlur = arr.activated ? 18 : 9;
      ctx.lineWidth = arr.activated ? 2.2 : 1.5;
      this.drawRoundedTilePath(ctx, x, y, w, h, 14);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Corner crystal frame bevel ticks
      ctx.strokeStyle = arr.core;
      ctx.globalAlpha = arr.activated ? 0.85 : 0.4;
      ctx.lineWidth = 1.2;
      this.drawRoundedTilePath(ctx, x + 4, y + 4, w - 8, h - 8, 10);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Array Title Header
      ctx.fillStyle = arr.core;
      ctx.font = '700 10px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(arr.title, cx, y + 18);

      // Animated Geometric Patterns, Rotating Crystal Facets & Magical Symbols
      ctx.save();
      ctx.translate(cx, geomY);

      // Outer sacred geometry octagon + dashed reticle
      ctx.save();
      ctx.rotate(arr.spinAngle);
      ctx.strokeStyle = arr.hue;
      ctx.globalAlpha = arr.activated ? 0.9 : 0.55;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Rotating geometric hexagram triangles (+ complex lattice ring when level.complexArrays)
      for (let tri = 0; tri < (arr.isComplex ? 3 : 2); tri++) {
        ctx.save();
        ctx.rotate((tri * Math.PI) / (arr.isComplex ? 4 : 3));
        ctx.strokeStyle = tri === 0 ? arr.hue : arr.core;
        ctx.globalAlpha = arr.activated ? 0.72 : 0.35;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        const verts = arr.isComplex && tri === 2 ? 4 : 3;
        for (let v = 0; v < verts; v++) {
          const a = (v * Math.PI * 2) / verts;
          const r = verts === 4 ? 27 : 24;
          if (v === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // Counter-rotating Crystal Facet Core
      ctx.save();
      ctx.rotate(-arr.spinAngle * 1.4);
      ctx.shadowColor = arr.hue;
      ctx.shadowBlur = arr.activated ? 16 : 8;
      for (let f = 0; f < 6; f++) {
        const a0 = (f * Math.PI) / 3;
        const a1 = a0 + Math.PI / 3;
        ctx.fillStyle = f % 2 === 0 ? arr.hue : arr.core;
        ctx.globalAlpha = arr.activated ? 0.88 : 0.48;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a0) * 14, Math.sin(a0) * 14);
        ctx.lineTo(Math.cos(a1) * 14, Math.sin(a1) * 14);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Magical Symbol Glyph at center + 4 orbiting rune pips
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 13px "Segoe UI Symbol", "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(arr.symbol, 0, 1);

      const nodeCount = arr.isComplex ? 8 : 4;
      for (let r = 0; r < nodeCount; r++) {
        const ra = arr.spinAngle * (r % 2 === 0 ? 0.8 : -0.95) + (r * Math.PI * 2) / nodeCount;
        ctx.fillStyle = arr.activated ? '#ffffff' : arr.hue;
        ctx.beginPath();
        ctx.arc(Math.cos(ra) * 30, Math.sin(ra) * 30, arr.activated ? 2.4 : 1.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Beautiful Activation Burst Ring when array reaches required territory
      if (isActivating) {
        const t = arr.animTimer / 1.4;
        const burstR = 26 + (1 - t) * 44;
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = t * 0.9;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, burstR, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Activation Status Pill
      const statusText = arr.activated ? 'ACTIVE ✓' : 'SCANNING';
      ctx.fillStyle = arr.activated ? 'rgba(6, 214, 160, 0.24)' : 'rgba(20, 34, 72, 0.85)';
      ctx.strokeStyle = arr.activated ? '#6ee7b7' : 'rgba(148, 185, 235, 0.35)';
      ctx.lineWidth = 1;
      this.drawRoundedTilePath(ctx, cx - 38, y + 106, 76, 17, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = arr.activated ? '#6ee7b7' : '#cbdcf5';
      ctx.font = '700 9px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(statusText, cx, y + 118);

      // Current vs Required Capture Percentage
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 11.5px "Consolas", monospace';
      ctx.fillText(`${arr.currentPct.toFixed(0)}% / ${arr.requiredPct}%`, cx, y + 139);

      // Crystal Progress Bar
      const barW = w - 24;
      const barX = x + 12;
      const barY = y + 146;
      ctx.fillStyle = '#081028';
      this.drawRoundedTilePath(ctx, barX, barY, barW, 7, 3.5);
      ctx.fill();

      if (fillNorm > 0.01) {
        ctx.fillStyle = arr.activated ? '#6ee7b7' : arr.hue;
        this.drawRoundedTilePath(ctx, barX + 1, barY + 1, (barW - 2) * fillNorm, 5, 2.5);
        ctx.fill();
      }

      // Area Measurement Readout (captured vs total region cells)
      ctx.fillStyle = '#9db7da';
      ctx.font = '600 9.5px "Consolas", monospace';
      ctx.fillText(`AREA ${arr.capturedCells}/${arr.totalCells} u²`, cx, y + 170);

      // Quadrant highlight corner bracket inside the arena when array is active
      if (arr.activated) {
        const qx = arr.x1 === 1 ? CONFIG.ARENA_X + 6 : CONFIG.ARENA_X + CONFIG.ARENA_WIDTH - 24;
        const qy = arr.y1 === 1 ? CONFIG.ARENA_Y + 6 : CONFIG.ARENA_Y + CONFIG.ARENA_HEIGHT - 24;
        ctx.strokeStyle = arr.hue;
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = 2;
        ctx.strokeRect(qx, qy, 18, 18);
      }

      ctx.restore();
    }
  },

  renderAmbientMotes(ctx, state) {
    for (let i = 0; i < state.ambientMotes.length; i++) {
      const m = state.ambientMotes[i];
      ctx.globalAlpha = m.alpha;
      if (m.isBubble) {
        // Blue crystal underwater bubble with crisp highlight
        ctx.strokeStyle = m.hue;
        ctx.lineWidth = 1.1;
        ctx.shadowColor = '#60a5fa';
        ctx.shadowBlur = 7;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
        ctx.beginPath();
        ctx.arc(m.x - m.r * 0.34, m.y - m.r * 0.34, Math.max(0.8, m.r * 0.28), 0, Math.PI * 2);
        ctx.fill();
      } else if (m.isSpark) {
        // Golden/ember spark with bright diamond twinkle
        const twinkle = 0.55 + 0.45 * Math.sin(state.elapsedTime * 7 + (m.phase || 0));
        ctx.globalAlpha = m.alpha * twinkle;
        ctx.shadowColor = '#fbbf24';
        ctx.shadowBlur = 11;
        ctx.fillStyle = m.hue;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y - m.r * 1.45);
        ctx.lineTo(m.x + m.r * 0.75, m.y);
        ctx.lineTo(m.x, m.y + m.r * 1.45);
        ctx.lineTo(m.x - m.r * 0.75, m.y);
        ctx.closePath();
        ctx.fill();
      } else {
        if (m.glow) {
          ctx.shadowColor = m.hue;
          ctx.shadowBlur = 10;
        } else {
          ctx.shadowBlur = 0;
        }
        ctx.fillStyle = m.hue;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  },

  renderActiveTrail(ctx, state) {
    if (state.trailCells.length === 0) return;

    const energy = BoundaryWheelSystem.getEnergyProfile(state);
    const cs = CONFIG.CELL_SIZE;
    const pulse = 0.72 + 0.28 * Math.sin(state.elapsedTime * 9);

    ctx.save();
    ctx.shadowColor = energy.glow;
    ctx.shadowBlur = 16;

    // Energy-colored rounded trail tiles
    for (let i = 0; i < state.trailCells.length; i++) {
      const c = state.trailCells[i];
      const rx = CONFIG.ARENA_X + c.gx * cs;
      const ry = CONFIG.ARENA_Y + c.gy * cs;

      this.drawRoundedTilePath(ctx, rx + 1.5, ry + 1.5, cs - 3, cs - 3, 3.5);
      ctx.fillStyle = energy.tileFill;
      ctx.fill();

      this.drawRoundedTilePath(ctx, rx + 4.5, ry + 4.5, cs - 9, cs - 9, 2);
      ctx.fillStyle = energy.core;
      ctx.globalAlpha = 0.85;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Build path from safeAnchor -> trailCells -> Boundary Wheel
    const anchorPos = LevelManager.gridToWorldCenter(state.player.safeAnchor.gx, state.player.safeAnchor.gy);
    const buildPath = () => {
      ctx.beginPath();
      ctx.moveTo(anchorPos.x, anchorPos.y);
      for (let i = 0; i < state.trailCells.length; i++) {
        const p = LevelManager.gridToWorldCenter(state.trailCells[i].gx, state.trailCells[i].gy);
        ctx.lineTo(p.x, p.y);
      }
      ctx.lineTo(state.player.px, state.player.py);
    };

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Outer luminous energy aura along the boundary trail
    buildPath();
    ctx.strokeStyle = energy.glow;
    ctx.globalAlpha = 0.42 * pulse;
    ctx.lineWidth = 8.5;
    ctx.stroke();

    // Primary energy-colored boundary line
    buildPath();
    ctx.strokeStyle = energy.line;
    ctx.globalAlpha = 0.96;
    ctx.lineWidth = 3.4;
    ctx.stroke();

    // Animated traveling arcane energy pulses flowing toward the wheel
    buildPath();
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([8, 14]);
    ctx.lineDashOffset = -state.elapsedTime * 72;
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  },

  renderCompetingChutes(ctx, state) {
    this.drawChuteUnit(ctx, state, state.chutes.azure, {
      side: 'left',
      kind: 'azure',
      label: 'AZURE CHUTE',
      primary: '#38f2d8',
      secondary: '#0284c7',
      housingBg: 'rgba(12, 34, 72, 0.92)'
    });

    this.drawChuteUnit(ctx, state, state.chutes.ember, {
      side: 'right',
      kind: 'ember',
      label: 'EMBER CHUTE',
      primary: '#ffb703',
      secondary: '#f94144',
      housingBg: 'rgba(48, 20, 32, 0.92)'
    });
  },

  drawChuteUnit(ctx, state, chute, style) {
    const isLeft = style.side === 'left';
    const isAzure = style.kind === 'azure';
    const jitterX = chute.unstable ? (Math.random() - 0.5) * 3 : 0;
    const jitterY = chute.unstable ? (Math.random() - 0.5) * 3 : 0;
    const x = chute.x + jitterX;
    const y = chute.y + jitterY;
    const dir = isLeft ? 1 : -1;
    const fillRatio = Math.max(0, Math.min(1, chute.charge / 100));
    const accent = chute.unstable ? '#ff2e88' : style.primary;

    ctx.save();

    // Conduit pipe connecting chute to arena wall
    const pipeStartX = isLeft ? x + 32 : CONFIG.ARENA_X + CONFIG.ARENA_WIDTH;
    const pipeWidth = isLeft ? CONFIG.ARENA_X - (x + 32) : x - 32 - (CONFIG.ARENA_X + CONFIG.ARENA_WIDTH);

    const pipeGrad = ctx.createLinearGradient(pipeStartX, y - 24, pipeStartX, y + 24);
    pipeGrad.addColorStop(0, isAzure ? '#0f254d' : '#3d1924');
    pipeGrad.addColorStop(0.5, isAzure ? '#1e4a8a' : '#7a2e2e');
    pipeGrad.addColorStop(1, isAzure ? '#0f254d' : '#3d1924');
    ctx.fillStyle = pipeGrad;
    ctx.fillRect(pipeStartX, y - 24, pipeWidth, 48);

    // Animated energy flow wave inside conduit
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3.2 + chute.pulse * 3;
    ctx.globalAlpha = 0.55 + fillRatio * 0.42;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = (isLeft ? 1 : -1) * state.elapsedTime * (45 + fillRatio * 55);
    ctx.beginPath();
    ctx.moveTo(pipeStartX, y);
    ctx.lineTo(pipeStartX + pipeWidth, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // Distinct Intake Nozzle shape (Cryo-octagonal for Azure, Flared Flame-horn for Ember)
    const nozzleX = isLeft ? CONFIG.ARENA_X - 2 : CONFIG.ARENA_X + CONFIG.ARENA_WIDTH + 2;
    ctx.fillStyle = accent;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 14 + chute.pulse * 12;
    ctx.beginPath();
    if (isAzure) {
      ctx.moveTo(nozzleX, y - 34);
      ctx.lineTo(nozzleX - dir * 16, y - 22);
      ctx.lineTo(nozzleX - dir * 16, y + 22);
      ctx.lineTo(nozzleX, y + 34);
    } else {
      ctx.moveTo(nozzleX, y - 38);
      ctx.lineTo(nozzleX - dir * 18, y - 16);
      ctx.lineTo(nozzleX - dir * 12, y);
      ctx.lineTo(nozzleX - dir * 18, y + 16);
      ctx.lineTo(nozzleX, y + 38);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;

    // Distinct Chute Housing Capsule + Decorative Fins
    const boxW = 74;
    const boxH = 248;
    const boxX = x - boxW / 2;
    const boxY = y - boxH / 2;

    // Side cryo/furnace fins
    ctx.fillStyle = style.secondary;
    ctx.globalAlpha = 0.65;
    for (let f = -1; f <= 1; f += 2) {
      const fy = y + f * 72;
      ctx.beginPath();
      ctx.moveTo(x - dir * 36, fy - 12);
      ctx.lineTo(x - dir * 46, fy);
      ctx.lineTo(x - dir * 36, fy + 12);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = style.housingBg;
    ctx.strokeStyle = accent;
    ctx.shadowColor = accent;
    ctx.shadowBlur = chute.unstable ? 20 : 12;
    ctx.lineWidth = chute.unstable ? 2.6 : 2;
    this.drawRoundedTilePath(ctx, boxX, boxY, boxW, boxH, isAzure ? 16 : 8);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Segmented Throughput Meter Column + Optimal Balanced Band Markers
    const meterW = 26;
    const meterH = 124;
    const meterX = x - meterW / 2;
    const meterY = y - 62;

    ctx.fillStyle = '#090f24';
    this.drawRoundedTilePath(ctx, meterX, meterY, meterW, meterH, 6);
    ctx.fill();

    // Optimal zone tick markers (25% - 75%)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fillRect(meterX - 4, meterY + meterH * 0.25, meterW + 8, 1.5);
    ctx.fillRect(meterX - 4, meterY + meterH * 0.75, meterW + 8, 1.5);

    const fillH = meterH * fillRatio;
    const meterGrad = ctx.createLinearGradient(0, meterY + meterH, 0, meterY);
    meterGrad.addColorStop(0, style.secondary);
    meterGrad.addColorStop(1, accent);
    ctx.fillStyle = meterGrad;
    if (fillH > 2) {
      this.drawRoundedTilePath(ctx, meterX + 2, meterY + meterH - fillH, meterW - 4, fillH, 4);
      ctx.fill();
    }

    // Distinct Spinning Turbine (6-point Cryo-Prism for Azure, 4-blade Solar-Flame for Ember)
    ctx.save();
    ctx.translate(x, boxY + 28);
    ctx.rotate(state.elapsedTime * (1.2 + fillRatio * 4.2) * dir);
    ctx.fillStyle = accent;
    ctx.beginPath();
    if (isAzure) {
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
        ctx.lineTo(Math.cos(a + Math.PI / 6) * 4.5, Math.sin(a + Math.PI / 6) * 4.5);
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.lineTo(Math.cos(a) * 13, Math.sin(a) * 13);
        ctx.lineTo(Math.cos(a + 0.35) * 6, Math.sin(a + 0.35) * 6);
        ctx.lineTo(Math.cos(a + 0.75) * 3.5, Math.sin(a + 0.75) * 3.5);
      }
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Chute Name, Throughput (MW), Saturation %, & Efficiency Indicator
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e7f4ff';
    ctx.font = '700 9.5px "Segoe UI", sans-serif';
    ctx.fillText(style.label, x, boxY + boxH - 46);

    ctx.fillStyle = accent;
    ctx.font = '700 13px "Consolas", monospace';
    ctx.fillText(`${Math.floor(chute.charge)}%`, x, boxY + boxH - 31);

    ctx.fillStyle = '#cbdcf5';
    ctx.font = '700 10px "Consolas", monospace';
    ctx.fillText(`${chute.throughput} MW`, x, boxY + boxH - 18);

    const effColor = chute.unstable ? '#ff5ea8' : chute.efficiency >= 75 ? '#6ee7b7' : '#fde68a';
    ctx.fillStyle = effColor;
    ctx.font = '700 9.5px "Consolas", monospace';
    ctx.fillText(chute.unstable ? 'UNSTABLE!' : `EFF ${chute.efficiency}%`, x, boxY + boxH - 6);

    ctx.restore();
  },

  renderActivePowerupBadges(ctx, state) {
    const p = state.player;
    const badges = [];
    if (p.azureSpeedTimer > 0) {
      badges.push({ text: `AZURE SPEED ${p.azureSpeedTimer.toFixed(1)}s`, color: '#38bdf8' });
    }
    if (p.prismShieldTimer > 0) {
      badges.push({ text: `PRISM SHIELD ${p.prismShieldTimer.toFixed(1)}s`, color: '#ff70d9' });
    }
    if (p.waveDampenTimer > 0) {
      badges.push({ text: `WAVE DRAG ${p.waveDampenTimer.toFixed(1)}s`, color: '#34d399' });
    }
    if (p.pressureTimer > 0) {
      const isHeavy = p.pressureMod < 1;
      badges.push({
        text: `${p.pressureLabel} ${p.pressureTimer.toFixed(1)}s`,
        color: isHeavy ? '#60a5fa' : '#38bdf8'
      });
    }
    if (p.scorchHeat > 0.2) {
      const pct = Math.min(100, Math.round((p.scorchHeat / 1.8) * 100));
      badges.push({ text: `RIM HEAT ${pct}%`, color: '#fb923c' });
    }
    if (badges.length === 0) return;

    ctx.save();
    for (let i = 0; i < badges.length; i++) {
      const b = badges[i];
      const bx = CONFIG.ARENA_X + 8 + i * 130;
      const by = CONFIG.ARENA_Y - 38;
      ctx.fillStyle = 'rgba(12, 24, 58, 0.9)';
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 1.4;
      this.drawRoundedTilePath(ctx, bx, by, 124, 22, 9);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = b.color;
      ctx.font = '700 9.5px "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(b.text, bx + 62, by + 14.5);
    }
    ctx.restore();
  },

  renderCrystalNodes(ctx, state) {
    for (let i = 0; i < state.crystalNodes.length; i++) {
      const item = state.crystalNodes[i];
      if (item.captured) continue;

      const spec = COLLECTIBLE_CATALOG[item.type] || COLLECTIBLE_CATALOG.amethyst;
      const bobY = Math.sin(state.elapsedTime * 3.2 + item.phase) * 4.2;
      const pulse = 1 + Math.sin(state.elapsedTime * 4.1 + item.phase) * 0.1;

      ctx.save();

      // Soft floating shadow ellipse beneath collectible
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(item.x, item.y + 11, 8 - bobY * 0.25, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(item.x, item.y + bobY);
      ctx.scale(pulse, pulse);

      // Glowing outer aura halo
      ctx.shadowColor = spec.glow;
      ctx.shadowBlur = 18;

      if (item.type === COLLECTIBLE_TYPE.AMETHYST) {
        // 1. Amethyst Shard: Elongated faceted violet crystal shard
        ctx.fillStyle = spec.color;
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(7, -2);
        ctx.lineTo(4.5, 9);
        ctx.lineTo(0, 11);
        ctx.lineTo(-4.5, 9);
        ctx.lineTo(-7, -2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = spec.outline;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else if (item.type === COLLECTIBLE_TYPE.AZURE) {
        // 2. Azure Crystal: Sleek speed-chevron sapphire crystal
        ctx.fillStyle = spec.color;
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(9.5, 1);
        ctx.lineTo(3.5, 10);
        ctx.lineTo(0, 6.5);
        ctx.lineTo(-3.5, 10);
        ctx.lineTo(-9.5, 1);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = spec.outline;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (item.type === COLLECTIBLE_TYPE.EMERALD) {
        // 3. Emerald Crystal: Hexagonal jade energy gem
        ctx.fillStyle = spec.color;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 + Math.PI / 6;
          const r = 9.5;
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = spec.outline;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (item.type === COLLECTIBLE_TYPE.GOLDEN) {
        // 4. Golden Geode: Ornate hollow gold geode ring with crystal facets
        ctx.rotate(state.elapsedTime * 0.7);
        ctx.fillStyle = spec.color;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4;
          const r = k % 2 === 0 ? 11 : 7.5;
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = spec.outline;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = '#78350f';
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 5. Prism Crystal: Iridescent rotating octahedron with rainbow halo
        const prismHue = (state.elapsedTime * 140) % 360;
        ctx.strokeStyle = `hsl(${prismHue}, 95%, 72%)`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.rotate(state.elapsedTime * 1.4);
        ctx.fillStyle = `hsl(${(prismHue + 45) % 360}, 90%, 68%)`;
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(9, 0);
        ctx.lineTo(0, 10);
        ctx.lineTo(-9, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Luminous inner crystal glint
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  },

  renderResonantShards(ctx, state) {
    for (let i = 0; i < state.shards.length; i++) {
      const s = state.shards[i];
      if (s.neutralized) continue;

      const isDormant = s.phase === HAZARD_PHASE.DORMANT;
      const isWarning = s.phase === HAZARD_PHASE.WARNING;

      // 1. Animated Energy Waves (Pulsating Crystals & Guardians)
      for (let w = 0; w < s.waves.length; w++) {
        const wave = s.waves[w];
        ctx.save();
        if (wave.affectsDrawing) {
          ctx.strokeStyle = wave.r <= 58 ? '#2dd4bf' : '#10e89b';
          ctx.shadowColor = '#10e89b';
          ctx.shadowBlur = 12;
          ctx.lineWidth = wave.r <= 58 ? 2.8 : 2.2;
        } else {
          ctx.strokeStyle = s.type === HAZARD_TYPE.PULSATING ? '#ff4fa8' : '#c084fc';
          ctx.lineWidth = s.type === HAZARD_TYPE.PULSATING ? 2.6 : 1.8;
        }
        ctx.globalAlpha = wave.alpha * 0.82;
        ctx.beginPath();
        ctx.arc(s.x, s.y, wave.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 2. Crystal Vibration Effect during WARNING & ACTIVE phases
      const vibX = s.vibration > 0 ? (Math.random() - 0.5) * s.vibration * 2 : 0;
      const vibY = s.vibration > 0 ? (Math.random() - 0.5) * s.vibration * 2 : 0;

      ctx.save();
      ctx.translate(s.x + vibX, s.y + vibY);
      ctx.globalAlpha = isDormant ? 0.52 : 1.0;

      const primary = isDormant
        ? '#7c6ff2'
        : isWarning
          ? '#fbbf24'
          : s.type === HAZARD_TYPE.PULSATING
            ? '#e848d8'
            : s.type === HAZARD_TYPE.ROTATING
              ? '#ff5470'
              : s.type === HAZARD_TYPE.STATIONARY
                ? '#ff3b8d'
                : '#c084fc';
      const core = isDormant ? '#ddd6fe' : isWarning ? '#fef3c7' : '#ffffff';

      ctx.shadowColor = primary;
      ctx.shadowBlur = isDormant ? 6 : isWarning ? 14 : 18;

      if (s.type === HAZARD_TYPE.STATIONARY) {
        // 1. Stationary Crystal Shard: 6-point hexagonal crystal spire cluster
        ctx.fillStyle = primary;
        ctx.beginPath();
        for (let p = 0; p < 12; p++) {
          const a = (p * Math.PI) / 6;
          const r = p % 2 === 0 ? s.radius * 1.12 : s.radius * 0.58;
          if (p === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = core;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (s.type === HAZARD_TYPE.ROTATING) {
        // 2. Rotating Crystal Shard: 3-blade spinning crystal rotor
        ctx.rotate(s.angle);
        const bladeLen = isDormant ? s.radius * 1.15 : isWarning ? s.radius * 1.45 : s.bladeLength;
        ctx.fillStyle = primary;
        for (let b = 0; b < 3; b++) {
          ctx.save();
          ctx.rotate((b * Math.PI * 2) / 3);
          ctx.beginPath();
          ctx.moveTo(0, -4.2);
          ctx.lineTo(bladeLen, 0);
          ctx.lineTo(0, 4.2);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = core;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }
      } else if (s.type === HAZARD_TYPE.PULSATING) {
        // 3. Pulsating Resonant Crystal: Harmonic concentric crystal core
        const throb = 1 + Math.sin(state.elapsedTime * (isWarning ? 16 : 8)) * 0.14;
        ctx.scale(throb, throb);
        ctx.rotate(s.angle * 0.5);
        ctx.fillStyle = primary;
        ctx.beginPath();
        for (let p = 0; p < 8; p++) {
          const a = (p * Math.PI) / 4;
          const r = p % 2 === 0 ? s.radius * 1.15 : s.radius * 0.72;
          if (p === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = core;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else {
        // 4. Moving Crystal Guardian: Agile 4-pointed faceted shard
        ctx.rotate(s.angle);
        ctx.fillStyle = primary;
        ctx.beginPath();
        for (let p = 0; p < 8; p++) {
          const a = (p * Math.PI) / 4;
          const r = p % 2 === 0 ? s.radius * 1.2 : s.radius * 0.48;
          if (p === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = core;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Luminous central crystal heart
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  },

  renderBoundaryWheel(ctx, state) {
    const p = state.player;
    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 14) % 2 === 0) {
      return;
    }

    const energy = BoundaryWheelSystem.getEnergyProfile(state);

    // 1. Subtle grid-snap reticle on the current snapped cell
    const snapCellX = CONFIG.ARENA_X + p.gx * CONFIG.CELL_SIZE;
    const snapCellY = CONFIG.ARENA_Y + p.gy * CONFIG.CELL_SIZE;
    ctx.save();
    ctx.strokeStyle = p.isTrailing ? energy.line : 'rgba(111, 255, 233, 0.45)';
    ctx.lineWidth = 1.4;
    this.drawRoundedTilePath(ctx, snapCellX + 1, snapCellY + 1, CONFIG.CELL_SIZE - 2, CONFIG.CELL_SIZE - 2, 3);
    ctx.stroke();
    ctx.restore();

    // 2. Glowing energy-colored player motion wake trail
    if (p.wakePoints.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < p.wakePoints.length; i++) {
        const a = p.wakePoints[i - 1];
        const b = p.wakePoints[i];
        const ratio = Math.max(0, b.life / b.maxLife);
        ctx.strokeStyle = `rgba(${energy.wakeRgba}, ${ratio * (p.isTrailing ? 0.78 : 0.56)})`;
        ctx.lineWidth = 2.5 + ratio * (p.isTrailing ? 8.5 : 6.5);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.px, p.py);

    // 3. Soft radial magical aura around the circular wheel
    const auraRadius = p.isTrailing ? 32 : 24;
    const auraGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, auraRadius);
    auraGrad.addColorStop(0, `rgba(${energy.wakeRgba}, ${p.isTrailing ? 0.52 : 0.32})`);
    auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(0, 0, auraRadius, 0, Math.PI * 2);
    ctx.fill();

    // 4. Clear visual indication of active drawing (pulsing dashed rune ring + orbiting gems)
    if (p.isTrailing) {
      const drawPulse = 1 + Math.sin(state.elapsedTime * 10) * 0.08;
      ctx.save();
      ctx.rotate(-state.elapsedTime * 2.8);
      ctx.strokeStyle = energy.core;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 18.5 * drawPulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Twin orbiting arcane micro-crystals when actively carving
      for (let orb = 0; orb < 2; orb++) {
        const oa = orb * Math.PI;
        ctx.fillStyle = energy.core;
        ctx.beginPath();
        ctx.arc(Math.cos(oa) * 18.5, Math.sin(oa) * 18.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 4B. Active Power-up Visual Auras around Boundary Wheel (Prism Shield & Azure Speed)
    if (p.prismShieldTimer > 0) {
      const hue = (state.elapsedTime * 160) % 360;
      ctx.save();
      ctx.rotate(state.elapsedTime * 2.2);
      ctx.strokeStyle = `hsl(${hue}, 95%, 72%)`;
      ctx.shadowColor = `hsl(${hue}, 95%, 65%)`;
      ctx.shadowBlur = 16;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const r = 21;
        if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    if (p.azureSpeedTimer > 0) {
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.lineDashOffset = -state.elapsedTime * 48;
      ctx.beginPath();
      ctx.arc(0, 0, 16.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 5. Expanding grid-snap pulse ring on turns & stops
    if (p.snapPulse > 0) {
      ctx.save();
      ctx.strokeStyle = energy.line;
      ctx.globalAlpha = p.snapPulse * 0.7;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 13 + (1 - p.snapPulse) * 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Subtle movement scale breathing
    const scale = 1 + p.movePulse * 0.09 + p.snapPulse * 0.08;
    ctx.scale(scale, scale);

    ctx.shadowColor = energy.glow;
    ctx.shadowBlur = p.isTrailing ? 24 : 16;

    // 6. Glowing Circular Crystal Wheel Outer Ring
    ctx.strokeStyle = energy.core;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
    ctx.stroke();

    // 7. Animated Spinning Crystal Segments (6 faceted arc-wedges)
    ctx.save();
    ctx.rotate(p.wheelAngle);
    for (let i = 0; i < 6; i++) {
      const a0 = (i * Math.PI) / 3 + 0.08;
      const a1 = a0 + Math.PI / 3 - 0.16;
      ctx.fillStyle = i % 2 === 0 ? energy.line : energy.segmentAlt;
      ctx.globalAlpha = p.isTrailing ? 0.85 : 0.65;
      ctx.beginPath();
      ctx.arc(0, 0, 12.2, a0, a1);
      ctx.arc(0, 0, 7.6, a1, a0, true);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // 8. Counter-rotating inner crystal prism mandala
    ctx.save();
    ctx.rotate(p.innerAngle);
    ctx.fillStyle = energy.core;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const r = i % 2 === 0 ? 7.4 : 3.6;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 9. Smoothly pivoted directional crystal chevron
    ctx.rotate(p.visualHeading);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(11, -4.4);
    ctx.lineTo(12.6, 0);
    ctx.lineTo(11, 4.4);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  },

  renderCrystalExpansions(ctx, state) {
    if (state.crystalExpansions.length === 0) return;

    ctx.save();
    for (let i = 0; i < state.crystalExpansions.length; i++) {
      const ex = state.crystalExpansions[i];
      const alpha = Math.max(0, ex.life / ex.maxLife);

      ctx.save();
      ctx.translate(ex.x, ex.y);
      ctx.shadowColor = ex.glow;
      ctx.shadowBlur = 18;

      // Outer circular crystal shockwave
      ctx.strokeStyle = ex.color;
      ctx.globalAlpha = alpha * 0.72;
      ctx.lineWidth = 3 * alpha + 1;
      ctx.beginPath();
      ctx.arc(0, 0, ex.radius, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating 8-pointed crystal mandala expansion ring
      ctx.save();
      ctx.rotate(ex.rotation);
      ctx.strokeStyle = ex.core;
      ctx.globalAlpha = alpha * 0.85;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k < 16; k++) {
        const a = (k * Math.PI) / 8;
        const r = k % 2 === 0 ? ex.radius * 0.92 : ex.radius * 0.62;
        if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();

      // Radiating faceted crystal diamond shards
      for (let rIdx = 0; rIdx < ex.rays.length; rIdx++) {
        const ray = ex.rays[rIdx];
        const dist = ex.radius * ray.speedScale;
        const sx = Math.cos(ray.angle) * dist;
        const sy = Math.sin(ray.angle) * dist;
        const sz = ray.size * (0.45 + alpha * 0.7);

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(ray.angle);
        ctx.globalAlpha = alpha * 0.9;
        ctx.fillStyle = rIdx % 2 === 0 ? ex.core : ex.color;
        ctx.beginPath();
        ctx.moveTo(sz * 1.4, 0);
        ctx.lineTo(0, sz * 0.65);
        ctx.lineTo(-sz, 0);
        ctx.lineTo(0, -sz * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }
    ctx.restore();
  },

  renderParticlesAndPopups(ctx, state) {
    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;

      if (p.shape === 'crystal') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle || 0);
        ctx.beginPath();
        ctx.moveTo(p.size * 1.35, 0);
        ctx.lineTo(0, p.size * 0.65);
        ctx.lineTo(-p.size, 0);
        ctx.lineTo(0, -p.size * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    ctx.font = '700 13px "Consolas", monospace';
    ctx.textAlign = 'center';
    for (let i = 0; i < state.floatingTexts.length; i++) {
      const ft = state.floatingTexts[i];
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
  },

  updateHud(state, dom) {
    const level = LEVELS[state.currentLevelIndex];
    const pctDisplay = state.capturedPercent.toFixed(1);
    const goalMet = state.capturedPercent >= level.targetPercent;

    // Top Section: Chamber number, Chamber name, Score
    dom.hudLevel.textContent = `0${level.id}`;
    dom.hudLevelName.textContent = level.name;
    dom.hudScore.textContent = String(state.score).padStart(5, '0');

    // Left Section: Territory Capture % & Required Indicator
    dom.hudTerritory.textContent = `${pctDisplay}%`;
    dom.hudRequired.textContent = `${level.targetPercent}%`;
    dom.hudTerritoryBar.style.width = `${Math.min(100, (state.capturedPercent / level.targetPercent) * 100)}%`;
    dom.hudTerritoryTargetMark.style.left = '96%';
    dom.hudObjectiveText.textContent = level.objective.label;

    const blockedReason = goalMet ? UpdateSystem.getObjectiveBlockedReason(state) : null;
    if (goalMet && !blockedReason) {
      dom.hudGoalStatus.textContent = 'GOAL SEALED ✓';
      dom.hudGoalStatus.classList.add('ready');
    } else if (goalMet && blockedReason) {
      dom.hudGoalStatus.textContent = blockedReason;
      dom.hudGoalStatus.classList.remove('ready');
    } else {
      const rem = Math.max(0, level.targetPercent - state.capturedPercent).toFixed(1);
      dom.hudGoalStatus.textContent = `${rem}% Remaining`;
      dom.hudGoalStatus.classList.remove('ready');
    }

    // Right Section: Azure Chute, Ember Chute & Energy Balance Meter
    const az = state.chutes.azure;
    const em = state.chutes.ember;
    const azurePct = Math.floor(az.charge);
    const emberPct = Math.floor(em.charge);

    dom.hudChuteA.textContent = `${azurePct}%`;
    dom.hudChuteB.textContent = `${emberPct}%`;
    dom.hudChuteABar.style.width = `${azurePct}%`;
    dom.hudChuteBBar.style.width = `${emberPct}%`;
    dom.hudEffA.textContent = `EFF ${az.efficiency}%`;
    dom.hudEffB.textContent = `EFF ${em.efficiency}%`;

    const isUnstable = az.unstable || em.unstable;
    dom.hudBalanceBadge.textContent = isUnstable ? 'UNSTABLE' : state.chutes.isBalanced ? 'BALANCED' : 'IMBALANCE';
    dom.hudBalanceBadge.className = `hud-balance-badge ${isUnstable ? 'unstable' : state.chutes.isBalanced ? 'balanced' : 'warning'}`;
    dom.hudChutesCard.classList.toggle('imbalance-alert', state.chutes.isWarning);

    // Move equilibrium needle smoothly: -100% (Azure) -> 50% (Balanced) -> +100% (Ember)
    const diffSigned = em.charge - az.charge;
    const needlePct = Math.max(6, Math.min(94, 50 + diffSigned * 0.72));
    dom.hudBalanceNeedle.style.left = `${needlePct.toFixed(1)}%`;
    dom.hudBalanceDelta.textContent = `Δ ${Math.round(state.chutes.imbalanceDiff)}%`;

    // Bottom Section: Player Energy & Active Power-Up Indicators
    if (dom.hudLives.dataset.lastLives !== String(state.lives)) {
      dom.hudLives.dataset.lastLives = String(state.lives);
      dom.hudLives.setAttribute('aria-label', `${state.lives} shields remaining`);
      dom.hudLives.innerHTML = '';
      for (let i = 0; i < CONFIG.INITIAL_LIVES; i++) {
        const gem = document.createElement('span');
        gem.className = i < state.lives ? 'shield-gem' : 'shield-gem lost';
        dom.hudLives.appendChild(gem);
      }
      dom.hudEnergyCount.textContent = `${state.lives} / ${CONFIG.INITIAL_LIVES}`;
    }

    const p = state.player;
    const pills = [];
    if (p.azureSpeedTimer > 0) {
      pills.push(`<span class="powerup-pill" style="color:#38bdf8">AZURE SPEED ${p.azureSpeedTimer.toFixed(1)}s</span>`);
    }
    if (p.prismShieldTimer > 0) {
      pills.push(`<span class="powerup-pill" style="color:#ff70d9">PRISM SHIELD ${p.prismShieldTimer.toFixed(1)}s</span>`);
    }
    if (p.waveDampenTimer > 0) {
      pills.push(`<span class="powerup-pill" style="color:#34d399">WAVE DRAG ${p.waveDampenTimer.toFixed(1)}s</span>`);
    }
    if (p.pressureTimer > 0) {
      const col = p.pressureMod < 1 ? '#60a5fa' : '#38bdf8';
      pills.push(`<span class="powerup-pill" style="color:${col}">${p.pressureLabel} ${p.pressureTimer.toFixed(1)}s</span>`);
    }
    if (p.scorchHeat > 0.2) {
      const pct = Math.min(100, Math.round((p.scorchHeat / 1.8) * 100));
      pills.push(`<span class="powerup-pill" style="color:#fb923c">RIM HEAT ${pct}%</span>`);
    }
    const powerupSig = pills.length > 0 ? pills.join('') : 'IDLE';
    if (dom.hudPowerups.dataset.lastSig !== powerupSig) {
      dom.hudPowerups.dataset.lastSig = powerupSig;
      dom.hudPowerups.innerHTML = pills.length > 0
        ? pills.join('')
        : '<span class="powerup-idle-pill">No Active Modifiers</span>';
    }
  }
};

/* ============================================================================
 * 8B. MENU BACKDROP SYSTEM (Magical Crystal Cave Title Scene)
 * ========================================================================== */

const MenuBackdropSystem = {
  canvas: null,
  ctx: null,
  width: 1280,
  height: 720,
  time: 0,
  mouseOffsetX: 0,
  mouseOffsetY: 0,
  geodes: [],
  floatingCrystals: [],
  particles: [],
  fogPlumes: [],
  formations: [],

  init(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
    this.seedScene();

    window.addEventListener('pointermove', (e) => {
      if (!this.width || !this.height) return;
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      this.mouseOffsetX = nx * 18;
      this.mouseOffsetY = ny * 12;
    });
  },

  resize() {
    if (!this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.max(1, Math.floor(this.width * dpr));
    this.canvas.height = Math.max(1, Math.floor(this.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  },

  seedScene() {
    // Slowly rotating background geodes
    this.geodes = [
      { rx: 0.16, ry: 0.28, radius: 108, teeth: 14, angle: 0.2, speed: 0.08, hueA: '#38f2d8', hueB: '#7c4dff', alpha: 0.34 },
      { rx: 0.84, ry: 0.34, radius: 132, teeth: 18, angle: 1.4, speed: -0.06, hueA: '#f472b6', hueB: '#8b5cf6', alpha: 0.32 },
      { rx: 0.5, ry: 0.58, radius: 185, teeth: 22, angle: 0.8, speed: 0.04, hueA: '#22d3ee', hueB: '#a855f7', alpha: 0.18 }
    ];

    // Floating glowing crystals
    const hues = ['#38f2d8', '#a855f7', '#f472b6', '#38bdf8', '#fbbf24', '#34d399'];
    this.floatingCrystals = [];
    for (let i = 0; i < 20; i++) {
      const depth = 0.35 + Math.random() * 0.65;
      this.floatingCrystals.push({
        rx: 0.05 + Math.random() * 0.9,
        ry: 0.08 + Math.random() * 0.84,
        size: (11 + Math.random() * 20) * depth,
        depth,
        phase: Math.random() * Math.PI * 2,
        bobSpeed: 0.7 + Math.random() * 0.9,
        bobAmp: 8 + Math.random() * 14,
        driftX: (Math.random() - 0.5) * 0.008,
        angle: (Math.random() - 0.5) * 0.7,
        spin: (Math.random() - 0.5) * 0.22,
        hue: hues[i % hues.length]
      });
    }

    // Soft magical fog plumes
    this.fogPlumes = [
      { rx: 0.2, ry: 0.82, rad: 0.32, speed: 0.015, phase: 0.0, color: 'rgba(56, 242, 216, 0.11)' },
      { rx: 0.55, ry: 0.86, rad: 0.36, speed: -0.012, phase: 1.8, color: 'rgba(139, 92, 246, 0.12)' },
      { rx: 0.82, ry: 0.78, rad: 0.3, speed: 0.014, phase: 3.1, color: 'rgba(244, 114, 182, 0.09)' },
      { rx: 0.36, ry: 0.42, rad: 0.28, speed: -0.009, phase: 4.5, color: 'rgba(34, 211, 238, 0.07)' },
      { rx: 0.7, ry: 0.36, rad: 0.26, speed: 0.01, phase: 2.4, color: 'rgba(168, 85, 247, 0.08)' }
    ];

    // Crystal spire formations along edges & floor
    this.formations = [
      { rx: 0.04, ry: 1.02, scale: 1.35, tilt: 0.18, hue: '#7c4dff', top: false },
      { rx: 0.11, ry: 1.03, scale: 1.05, tilt: 0.32, hue: '#38f2d8', top: false },
      { rx: 0.21, ry: 1.04, scale: 0.8, tilt: 0.12, hue: '#ec4899', top: false },
      { rx: 0.79, ry: 1.04, scale: 0.85, tilt: -0.14, hue: '#38bdf8', top: false },
      { rx: 0.89, ry: 1.03, scale: 1.15, tilt: -0.28, hue: '#a855f7', top: false },
      { rx: 0.96, ry: 1.02, scale: 1.4, tilt: -0.16, hue: '#2dd4bf', top: false },
      { rx: 0.08, ry: -0.02, scale: 1.0, tilt: 2.85, hue: '#8b5cf6', top: true },
      { rx: 0.18, ry: -0.03, scale: 0.75, tilt: 2.95, hue: '#2dd4bf', top: true },
      { rx: 0.82, ry: -0.03, scale: 0.78, tilt: -2.95, hue: '#f472b6', top: true },
      { rx: 0.92, ry: -0.02, scale: 1.05, tilt: -2.85, hue: '#38bdf8', top: true }
    ];

    // Animated rising arcane particles
    this.particles = [];
    for (let i = 0; i < 95; i++) {
      this.particles.push(this.createParticle(true));
    }
  },

  createParticle(randomY = false) {
    const palette = ['#8ffef0', '#d8b4fe', '#f9a8d4', '#7dd3fc', '#fde68a'];
    return {
      x: Math.random() * (this.width || 1280),
      y: randomY ? Math.random() * (this.height || 720) : (this.height || 720) + 12,
      r: 0.9 + Math.random() * 2.4,
      vy: -(16 + Math.random() * 34),
      vx: (Math.random() - 0.5) * 16,
      alpha: 0.25 + Math.random() * 0.7,
      twinklePhase: Math.random() * Math.PI * 2,
      color: palette[Math.floor(Math.random() * palette.length)]
    };
  },

  updateAndRender(dt, fxHigh) {
    if (!this.ctx) return;
    this.time += dt;
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    // 1. Deep Luminous Cavern Gradient
    const sky = ctx.createRadialGradient(w * 0.5, h * 0.38, 30, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    sky.addColorStop(0, '#181442');
    sky.addColorStop(0.45, '#0c102d');
    sky.addColorStop(0.8, '#07091b');
    sky.addColorStop(1, '#03040c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // 2. Aurora-Like Lighting Curtains
    this.renderAurora(ctx, w, h, fxHigh);

    // 3. Slowly Rotating Hollow Geodes
    this.renderRotatingGeodes(ctx, w, h, dt);

    // 4. Crystal Cave Formations (Stalagmites & Stalactites)
    this.renderCrystalFormations(ctx, w, h);

    // 5. Floating Glowing Crystals
    this.renderFloatingCrystals(ctx, w, h, dt);

    // 6. Soft Magical Fog
    if (fxHigh) {
      this.renderMagicalFog(ctx, w, h);
    }

    // 7. Animated Arcane Particles
    this.renderParticles(ctx, w, h, dt, fxHigh);
  },

  renderAurora(ctx, w, h, fxHigh) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const ribbons = [
      { baseY: h * 0.22, amp: 38, freq: 0.0032, speed: 0.45, height: h * 0.28, colorA: 'rgba(45, 242, 216, 0.22)', colorB: 'rgba(56, 189, 248, 0.0)' },
      { baseY: h * 0.28, amp: 46, freq: 0.0026, speed: -0.35, height: h * 0.32, colorA: 'rgba(168, 85, 247, 0.20)', colorB: 'rgba(168, 85, 247, 0.0)' },
      { baseY: h * 0.18, amp: 28, freq: 0.0041, speed: 0.55, height: h * 0.24, colorA: 'rgba(244, 63, 142, 0.15)', colorB: 'rgba(244, 63, 142, 0.0)' }
    ];

    const count = fxHigh ? ribbons.length : 2;
    const step = Math.max(24, Math.floor(w / 32));

    for (let r = 0; r < count; r++) {
      const rb = ribbons[r];
      const grad = ctx.createLinearGradient(0, rb.baseY - rb.amp, 0, rb.baseY + rb.height);
      grad.addColorStop(0, rb.colorB);
      grad.addColorStop(0.28, rb.colorA);
      grad.addColorStop(1, rb.colorB);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, rb.baseY);
      for (let x = 0; x <= w + step; x += step) {
        const wave = Math.sin(x * rb.freq + this.time * rb.speed + r * 1.4) * rb.amp
          + Math.cos(x * rb.freq * 0.6 - this.time * 0.3) * (rb.amp * 0.45);
        ctx.lineTo(x, rb.baseY + wave);
      }
      ctx.lineTo(w, rb.baseY + rb.height);
      ctx.lineTo(0, rb.baseY + rb.height);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  },

  renderRotatingGeodes(ctx, w, h, dt) {
    for (let i = 0; i < this.geodes.length; i++) {
      const g = this.geodes[i];
      g.angle += g.speed * dt;

      const cx = g.rx * w + this.mouseOffsetX * (0.25 + i * 0.12);
      const cy = g.ry * h + this.mouseOffsetY * (0.25 + i * 0.12);
      const rad = g.radius * Math.min(1.15, Math.max(0.65, w / 1200));

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(g.angle);
      ctx.globalAlpha = g.alpha;

      // Outer geode aura ring
      const halo = ctx.createRadialGradient(0, 0, rad * 0.15, 0, 0, rad * 1.25);
      halo.addColorStop(0, g.hueA);
      halo.addColorStop(0.55, g.hueB);
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, rad * 1.25, 0, Math.PI * 2);
      ctx.fill();

      // Geode outer mineral rim
      ctx.strokeStyle = g.hueA;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = g.hueB;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.88, 0, Math.PI * 2);
      ctx.stroke();

      // Inward-pointing crystal teeth around the hollow ring
      for (let t = 0; t < g.teeth; t++) {
        const a = (t / g.teeth) * Math.PI * 2;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = t % 2 === 0 ? g.hueA : g.hueB;
        ctx.beginPath();
        ctx.moveTo(rad * 0.87, -8);
        ctx.lineTo(rad * 0.54, 0);
        ctx.lineTo(rad * 0.87, 8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Inner prismatic core
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.12, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  },

  renderCrystalFormations(ctx, w, h) {
    const scaleBase = Math.min(1.25, Math.max(0.65, Math.min(w / 1100, h / 680)));
    for (let i = 0; i < this.formations.length; i++) {
      const f = this.formations[i];
      const fx = f.rx * w + this.mouseOffsetX * 0.45;
      const fy = f.ry * h;
      this.drawSpireCluster(ctx, fx, fy, f.tilt, f.scale * scaleBase, f.hue);
    }
  },

  drawSpireCluster(ctx, x, y, angle, scale, hue) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    const spires = [
      { ox: -28, w: 26, h: 115, rot: -0.22 },
      { ox: 28, w: 24, h: 105, rot: 0.24 },
      { ox: 0, w: 34, h: 155, rot: 0 }
    ];

    for (let i = 0; i < spires.length; i++) {
      const s = spires[i];
      ctx.save();
      ctx.translate(s.ox, 0);
      ctx.rotate(s.rot);

      const grad = ctx.createLinearGradient(0, -s.h, 0, 12);
      grad.addColorStop(0, '#eefcff');
      grad.addColorStop(0.24, hue);
      grad.addColorStop(1, 'rgba(8, 12, 32, 0.94)');

      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.82;
      ctx.beginPath();
      ctx.moveTo(0, -s.h);
      ctx.lineTo(s.w * 0.58, -s.h * 0.32);
      ctx.lineTo(s.w * 0.42, 14);
      ctx.lineTo(-s.w * 0.42, 14);
      ctx.lineTo(-s.w * 0.58, -s.h * 0.32);
      ctx.closePath();
      ctx.fill();

      // Facet ridge highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.beginPath();
      ctx.moveTo(0, -s.h);
      ctx.lineTo(0, 14);
      ctx.lineTo(-s.w * 0.42, 14);
      ctx.lineTo(-s.w * 0.58, -s.h * 0.32);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  },

  renderFloatingCrystals(ctx, w, h, dt) {
    for (let i = 0; i < this.floatingCrystals.length; i++) {
      const c = this.floatingCrystals[i];
      c.rx += c.driftX * dt;
      if (c.rx < -0.05) c.rx = 1.05;
      if (c.rx > 1.05) c.rx = -0.05;
      c.angle += c.spin * dt;

      const x = c.rx * w + this.mouseOffsetX * c.depth;
      const y = c.ry * h + Math.sin(this.time * c.bobSpeed + c.phase) * c.bobAmp + this.mouseOffsetY * c.depth;
      const s = c.size;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(c.angle);
      ctx.globalAlpha = 0.42 + c.depth * 0.48;
      ctx.shadowColor = c.hue;
      ctx.shadowBlur = 18 * c.depth;

      const grad = ctx.createLinearGradient(0, -s, 0, s);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, c.hue);
      grad.addColorStop(1, 'rgba(15, 23, 52, 0.85)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.52, -s * 0.12);
      ctx.lineTo(s * 0.36, s * 0.88);
      ctx.lineTo(0, s * 1.1);
      ctx.lineTo(-s * 0.36, s * 0.88);
      ctx.lineTo(-s * 0.52, -s * 0.12);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();
    }
  },

  renderMagicalFog(ctx, w, h) {
    ctx.save();
    for (let i = 0; i < this.fogPlumes.length; i++) {
      const f = this.fogPlumes[i];
      const cx = ((f.rx + Math.sin(this.time * f.speed * 8 + f.phase) * 0.08) * w);
      const cy = f.ry * h + Math.cos(this.time * 0.25 + f.phase) * 14;
      const rad = f.rad * Math.max(w, h);

      const grad = ctx.createRadialGradient(cx, cy, rad * 0.05, cx, cy, rad);
      grad.addColorStop(0, f.color);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },

  renderParticles(ctx, w, h, dt, fxHigh) {
    const activeCount = fxHigh ? this.particles.length : Math.floor(this.particles.length * 0.55);
    ctx.save();
    for (let i = 0; i < activeCount; i++) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y < -12 || p.x < -20 || p.x > w + 20) {
        this.particles[i] = this.createParticle(false);
        continue;
      }

      const twinkle = 0.55 + 0.45 * Math.sin(this.time * 3.2 + p.twinklePhase);
      ctx.globalAlpha = p.alpha * twinkle;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
};

/* ============================================================================
 * 9. GAME CONTROLLER (Bootstrap, Resize, & Main Loop)
 * ========================================================================== */

const GameController = {
  dom: null,
  ctx: null,
  state: null,
  lastTimestamp: 0,

  currentMenuView: 'home',

  init() {
    this.dom = this.queryDom();
    this.ctx = this.dom.canvas.getContext('2d');
    this.state = createGameState();
    this.state.unlockedMaxLevel = LevelManager.loadUnlockedProgress();
    this.state.levelRecords = LevelManager.loadRecords();

    const savedSettings = LevelManager.loadSettings();
    if (savedSettings) {
      if (typeof savedSettings.fxHigh === 'boolean') this.state.settings.fxHigh = savedSettings.fxHigh;
      if (typeof savedSettings.screenShake === 'boolean') this.state.settings.screenShake = savedSettings.screenShake;
      if (typeof savedSettings.speedMultiplier === 'number') this.state.settings.speedMultiplier = savedSettings.speedMultiplier;
      if (typeof savedSettings.sfxEnabled === 'boolean') AudioSystem.enabled = savedSettings.sfxEnabled;
      if (typeof savedSettings.musicEnabled === 'boolean') AudioSystem.musicEnabled = savedSettings.musicEnabled;
      if (typeof savedSettings.masterVolume === 'number') AudioSystem.masterVolume = savedSettings.masterVolume;
    }

    MenuBackdropSystem.init(this.dom.menuBgCanvas);
    this.buildLevelButtons();
    this.bindUiEvents();
    this.syncSettingsUi();
    this.resizeCanvas();

    LevelManager.loadLevel(this.state, 0, true);
    GameStateManager.setState(this.state, GAME_STATES.MENU, this.dom);
    this.showMenuView('home');

    InputHandler.init(
      () => GameStateManager.togglePause(this.state, this.dom),
      () => this.toggleAudio(),
      () => {
        if (this.state.phase === GAME_STATES.MENU && this.currentMenuView !== 'home') {
          AudioSystem.playUiClick();
          this.showMenuView('home');
          return true;
        }
        return false;
      }
    );
    InputHandler.bindTouchButtons(this.dom.touchButtons);

    // Unlock audio context & start ethereal background music cleanly on first gesture
    const unlockMusic = () => {
      AudioSystem.ensureContext(true);
      if (AudioSystem.musicEnabled) {
        AudioSystem.startMusic();
      }
      window.removeEventListener('pointerdown', unlockMusic);
      window.removeEventListener('keydown', unlockMusic);
    };
    window.addEventListener('pointerdown', unlockMusic, { passive: true });
    window.addEventListener('keydown', unlockMusic, { passive: true });

    window.addEventListener('resize', () => this.resizeCanvas());

    this.lastTimestamp = performance.now();
    requestAnimationFrame((ts) => this.loop(ts));
  },

  queryDom() {
    return {
      canvas: document.getElementById('game-canvas'),
      menuBgCanvas: document.getElementById('menu-bg-canvas'),
      hudLevel: document.getElementById('hud-level'),
      hudLevelName: document.getElementById('hud-level-name'),
      hudTerritory: document.getElementById('hud-territory'),
      hudRequired: document.getElementById('hud-required'),
      hudTerritoryBar: document.getElementById('hud-territory-bar'),
      hudTerritoryTargetMark: document.getElementById('hud-territory-target-mark'),
      hudGoalStatus: document.getElementById('hud-goal-status'),
      hudObjectiveText: document.getElementById('hud-objective-text'),
      hudChutesCard: document.getElementById('hud-chutes-card'),
      hudBalanceBadge: document.getElementById('hud-balance-badge'),
      hudBalanceNeedle: document.getElementById('hud-balance-needle'),
      hudBalanceDelta: document.getElementById('hud-balance-delta'),
      hudChuteA: document.getElementById('hud-chute-a'),
      hudChuteB: document.getElementById('hud-chute-b'),
      hudChuteABar: document.getElementById('hud-chute-a-bar'),
      hudChuteBBar: document.getElementById('hud-chute-b-bar'),
      hudEffA: document.getElementById('hud-eff-a'),
      hudEffB: document.getElementById('hud-eff-b'),
      hudScore: document.getElementById('hud-score'),
      hudLives: document.getElementById('hud-lives'),
      hudEnergyCount: document.getElementById('hud-energy-count'),
      hudPowerups: document.getElementById('hud-powerups'),
      btnAudio: document.getElementById('btn-audio'),
      audioIcon: document.getElementById('audio-icon'),
      btnMusic: document.getElementById('btn-music'),
      musicIcon: document.getElementById('music-icon'),
      btnPause: document.getElementById('btn-pause'),
      btnPauseSfx: document.getElementById('btn-pause-sfx'),
      btnPauseBgm: document.getElementById('btn-pause-bgm'),
      overlayMenu: document.getElementById('overlay-menu'),
      overlayPause: document.getElementById('overlay-pause'),
      overlayLevelComplete: document.getElementById('overlay-level-complete'),
      overlayGameOver: document.getElementById('overlay-gameover'),
      overlayVictory: document.getElementById('overlay-victory'),
      menuViewHome: document.getElementById('menu-view-home'),
      menuViewLevels: document.getElementById('menu-view-levels'),
      menuViewHowto: document.getElementById('menu-view-howto'),
      menuViewSettings: document.getElementById('menu-view-settings'),
      menuViewCredits: document.getElementById('menu-view-credits'),
      menuActiveChamber: document.getElementById('menu-active-chamber'),
      levelButtons: document.getElementById('level-buttons'),
      btnStart: document.getElementById('btn-start'),
      btnMenuLevels: document.getElementById('btn-menu-levels'),
      btnMenuHowto: document.getElementById('btn-menu-howto'),
      btnMenuSettings: document.getElementById('btn-menu-settings'),
      btnMenuCredits: document.getElementById('btn-menu-credits'),
      btnLaunchSelected: document.getElementById('btn-launch-selected'),
      btnResetProgress: document.getElementById('btn-reset-progress'),
      menuBackButtons: document.querySelectorAll('[data-menu-back]'),
      settingSfx: document.getElementById('setting-sfx'),
      settingMusic: document.getElementById('setting-music'),
      settingVolume: document.getElementById('setting-volume'),
      settingVolumeVal: document.getElementById('setting-volume-val'),
      settingFx: document.getElementById('setting-fx'),
      settingShake: document.getElementById('setting-shake'),
      settingSpeed: document.getElementById('setting-speed'),
      btnResume: document.getElementById('btn-resume'),
      btnRestartLevel: document.getElementById('btn-restart-level'),
      btnQuitMenu: document.getElementById('btn-quit-menu'),
      btnNextLevel: document.getElementById('btn-next-level'),
      btnCompleteMenu: document.getElementById('btn-complete-menu'),
      btnRetry: document.getElementById('btn-retry'),
      btnGameoverMenu: document.getElementById('btn-gameover-menu'),
      btnVictoryReplay: document.getElementById('btn-victory-replay'),
      btnVictoryMenu: document.getElementById('btn-victory-menu'),
      pauseChamberName: document.getElementById('pause-chamber-name'),
      summaryCaptured: document.getElementById('summary-captured'),
      summaryAether: document.getElementById('summary-aether'),
      summaryScore: document.getElementById('summary-score'),
      gameoverEyebrow: document.getElementById('gameover-eyebrow'),
      gameoverHeading: document.getElementById('gameover-heading'),
      gameoverDesc: document.getElementById('gameover-desc'),
      gameoverLevel: document.getElementById('gameover-level'),
      gameoverCaptured: document.getElementById('gameover-captured'),
      gameoverScore: document.getElementById('gameover-score'),
      victoryChambers: document.getElementById('victory-chambers'),
      victoryCapture: document.getElementById('victory-capture'),
      victoryScore: document.getElementById('victory-score'),
      touchButtons: document.querySelectorAll('.touch-btn')
    };
  },

  showMenuView(viewKey) {
    this.currentMenuView = viewKey;
    const map = {
      home: this.dom.menuViewHome,
      levels: this.dom.menuViewLevels,
      howto: this.dom.menuViewHowto,
      settings: this.dom.menuViewSettings,
      credits: this.dom.menuViewCredits
    };
    Object.values(map).forEach((el) => el.classList.remove('active'));
    if (map[viewKey]) {
      map[viewKey].classList.add('active');
    }
  },

  buildLevelButtons() {
    this.dom.levelButtons.innerHTML = '';
    LEVELS.forEach((lvl, idx) => {
      const unlocked = lvl.id <= this.state.unlockedMaxLevel;
      const card = document.createElement('button');
      card.type = 'button';
      card.disabled = !unlocked;
      card.className = 'chamber-card';
      if (idx === this.state.selectedLevelIndex && unlocked) card.classList.add('selected');
      if (!unlocked) card.classList.add('locked');
      card.style.setProperty('--chamber-accent', lvl.accentColor);

      const rec = this.state.levelRecords[String(lvl.id)];
      const lockTag = unlocked ? (rec ? ' • CLEARED ✓' : '') : ' • LOCKED';
      const statsExtra = rec ? ` • Best ${rec.bestScore.toLocaleString()}` : '';
      card.innerHTML = `
        <div class="chamber-card-top">
          <span class="chamber-num">Chamber 0${lvl.id}${lockTag}</span>
          <span class="chamber-gem" aria-hidden="true"></span>
        </div>
        <div class="chamber-name">${lvl.name}</div>
        <div class="chamber-stats">${lvl.gridCols}&times;${lvl.gridRows} Grid &bull; Goal ${lvl.targetPercent}% &bull; ${lvl.shardCount} Shards${statsExtra}</div>
        <div class="chamber-objective">${unlocked ? lvl.objective.label : `Complete Chamber 0${lvl.id - 1} to unlock`}</div>
      `;
      if (unlocked) {
        card.addEventListener('click', () => {
          AudioSystem.playTrailStep();
          this.state.selectedLevelIndex = idx;
          this.dom.levelButtons.querySelectorAll('.chamber-card').forEach((el, i) => {
            el.classList.toggle('selected', i === idx);
          });
          this.dom.menuActiveChamber.textContent = `Chamber 0${lvl.id} \u2022 ${lvl.name}`;
          LevelManager.loadLevel(this.state, idx, true);
        });
      }
      this.dom.levelButtons.appendChild(card);
    });

    const selectedLvl = LEVELS[this.state.selectedLevelIndex] || LEVELS[0];
    this.dom.menuActiveChamber.textContent = `Chamber 0${selectedLvl.id} \u2022 ${selectedLvl.name}`;
  },

  bindUiEvents() {
    const startSelectedChamber = () => {
      AudioSystem.ensureContext(true);
      if (AudioSystem.musicEnabled) AudioSystem.startMusic();
      AudioSystem.playCapture(0.15);
      LevelManager.loadLevel(this.state, this.state.selectedLevelIndex, true);
      GameStateManager.setState(this.state, GAME_STATES.PLAYING, this.dom);
    };

    this.dom.btnStart.addEventListener('click', startSelectedChamber);
    this.dom.btnLaunchSelected.addEventListener('click', startSelectedChamber);
    this.dom.btnResetProgress.addEventListener('click', () => {
      AudioSystem.playUiClick();
      LevelManager.resetUnlockedProgress(this.state);
      this.buildLevelButtons();
      LevelManager.loadLevel(this.state, 0, true);
    });

    this.dom.btnMenuLevels.addEventListener('click', () => { AudioSystem.playUiClick(); this.showMenuView('levels'); });
    this.dom.btnMenuHowto.addEventListener('click', () => { AudioSystem.playUiClick(); this.showMenuView('howto'); });
    this.dom.btnMenuSettings.addEventListener('click', () => { AudioSystem.playUiClick(); this.showMenuView('settings'); });
    this.dom.btnMenuCredits.addEventListener('click', () => { AudioSystem.playUiClick(); this.showMenuView('credits'); });
    this.dom.menuBackButtons.forEach((btn) => {
      btn.addEventListener('click', () => { AudioSystem.playUiClick(); this.showMenuView('home'); });
    });

    this.dom.settingSfx.addEventListener('click', () => this.toggleAudio());
    this.dom.settingMusic.addEventListener('click', () => this.toggleMusic());
    this.dom.settingVolume.addEventListener('input', (e) => {
      AudioSystem.masterVolume = Math.max(0, Math.min(1, Number(e.target.value) / 100));
      this.syncSettingsUi();
    });
    this.dom.settingFx.addEventListener('click', () => {
      AudioSystem.playUiClick();
      this.state.settings.fxHigh = !this.state.settings.fxHigh;
      this.syncSettingsUi();
    });
    this.dom.settingShake.addEventListener('click', () => {
      AudioSystem.playUiClick();
      this.state.settings.screenShake = !this.state.settings.screenShake;
      this.syncSettingsUi();
    });
    this.dom.settingSpeed.addEventListener('click', () => {
      AudioSystem.playUiClick();
      this.state.settings.speedMultiplier = this.state.settings.speedMultiplier === 1.0 ? 1.25 : 1.0;
      this.syncSettingsUi();
    });

    this.dom.btnPause.addEventListener('click', () => {
      AudioSystem.playUiClick();
      GameStateManager.togglePause(this.state, this.dom);
    });
    this.dom.btnPauseSfx.addEventListener('click', () => this.toggleAudio());
    this.dom.btnPauseBgm.addEventListener('click', () => this.toggleMusic());

    this.dom.btnResume.addEventListener('click', () => {
      AudioSystem.playUiClick();
      GameStateManager.setState(this.state, GAME_STATES.PLAYING, this.dom);
    });

    this.dom.btnRestartLevel.addEventListener('click', () => {
      AudioSystem.playUiClick();
      LevelManager.loadLevel(this.state, this.state.currentLevelIndex, false);
      GameStateManager.setState(this.state, GAME_STATES.PLAYING, this.dom);
    });

    const returnToMenu = () => {
      AudioSystem.playUiClick();
      LevelManager.loadLevel(this.state, this.state.selectedLevelIndex, true);
      this.showMenuView('home');
      GameStateManager.setState(this.state, GAME_STATES.MENU, this.dom);
    };

    this.dom.btnQuitMenu.addEventListener('click', returnToMenu);
    this.dom.btnCompleteMenu.addEventListener('click', returnToMenu);
    this.dom.btnGameoverMenu.addEventListener('click', returnToMenu);
    this.dom.btnVictoryMenu.addEventListener('click', returnToMenu);

    this.dom.btnNextLevel.addEventListener('click', () => {
      AudioSystem.playUiClick();
      LevelManager.advanceLevel(this.state, this.dom);
    });

    this.dom.btnRetry.addEventListener('click', () => {
      AudioSystem.playUiClick();
      LevelManager.loadLevel(this.state, this.state.currentLevelIndex, true);
      GameStateManager.setState(this.state, GAME_STATES.PLAYING, this.dom);
    });

    this.dom.btnVictoryReplay.addEventListener('click', () => {
      AudioSystem.playCapture(0.2);
      LevelManager.loadLevel(this.state, 0, true);
      GameStateManager.setState(this.state, GAME_STATES.PLAYING, this.dom);
    });

    this.dom.btnAudio.addEventListener('click', () => this.toggleAudio());
    this.dom.btnMusic.addEventListener('click', () => this.toggleMusic());
  },

  syncSettingsUi() {
    const s = this.state.settings;
    this.dom.audioIcon.textContent = AudioSystem.enabled ? 'SFX: ON' : 'SFX: OFF';
    this.dom.musicIcon.textContent = AudioSystem.musicEnabled ? 'BGM: ON' : 'BGM: OFF';

    this.dom.settingSfx.textContent = AudioSystem.enabled ? 'ON' : 'OFF';
    this.dom.settingSfx.classList.toggle('active', AudioSystem.enabled);
    this.dom.btnPauseSfx.textContent = AudioSystem.enabled ? 'SFX: ON' : 'SFX: OFF';
    this.dom.btnPauseSfx.classList.toggle('active', AudioSystem.enabled);

    this.dom.settingMusic.textContent = AudioSystem.musicEnabled ? 'ON' : 'OFF';
    this.dom.settingMusic.classList.toggle('active', AudioSystem.musicEnabled);
    this.dom.btnPauseBgm.textContent = AudioSystem.musicEnabled ? 'BGM: ON' : 'BGM: OFF';
    this.dom.btnPauseBgm.classList.toggle('active', AudioSystem.musicEnabled);

    this.dom.settingFx.textContent = s.fxHigh ? 'HIGH' : 'BALANCED';
    this.dom.settingFx.classList.toggle('active', s.fxHigh);

    this.dom.settingShake.textContent = s.screenShake ? 'ON' : 'OFF';
    this.dom.settingShake.classList.toggle('active', s.screenShake);

    const isSwift = s.speedMultiplier > 1.0;
    this.dom.settingSpeed.textContent = isSwift ? 'SWIFT' : 'STANDARD';
    this.dom.settingSpeed.classList.toggle('active', true);

    const volPct = Math.round(AudioSystem.masterVolume * 100);
    this.dom.settingVolume.value = String(volPct);
    this.dom.settingVolumeVal.textContent = `${volPct}%`;

    LevelManager.saveSettings(s, AudioSystem.enabled, AudioSystem.musicEnabled, AudioSystem.masterVolume);
  },

  toggleAudio() {
    AudioSystem.toggle();
    if (AudioSystem.enabled) AudioSystem.playUiClick();
    this.syncSettingsUi();
  },

  toggleMusic() {
    AudioSystem.toggleMusic();
    AudioSystem.playUiClick();
    this.syncSettingsUi();
  },

  resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dom.canvas.width = CONFIG.CANVAS_WIDTH * dpr;
    this.dom.canvas.height = CONFIG.CANVAS_HEIGHT * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    MenuBackdropSystem.resize();
  },

  loop(timestamp) {
    const dt = Math.min(CONFIG.MAX_DT, Math.max(0, (timestamp - this.lastTimestamp) / 1000));
    this.lastTimestamp = timestamp;

    if (this.state.phase === GAME_STATES.MENU) {
      MenuBackdropSystem.updateAndRender(dt, this.state.settings.fxHigh);
    } else {
      UpdateSystem.updateGame(this.state, dt, this.dom);
      RenderSystem.renderGame(this.ctx, this.state, this.dom);
    }

    requestAnimationFrame((ts) => this.loop(ts));
  }
};

document.addEventListener('DOMContentLoaded', () => {
  GameController.init();
});
