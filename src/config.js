// Central tuning values. Units: metres, seconds, radians.

export const SIM_HZ = 120;
export const SIM_DT = 1 / SIM_HZ;
// the whole world (players, bots, shots in flight) runs at this share of real time: 0.9 is a touch calmer than
// before with exactly the same moves, jumps and slides, just unhurried. Clocks and fire rates stay in real time.
export const GAME_PACE = 0.9;
// characters are drawn this much bigger in a match, and their shot hitboxes grow with them, so the body
// you see is the body you hit. Movement (PLAYER below) keeps its own collision box and is not affected.
export const CHAR_SCALE = 1.3;
// and this much broader in the body, arms and legs (hitboxes too, so a solid-looking body is a solid target)
export const CHAR_BULK = 1.12;

export const PLAYER = {
  radius: 0.38,          // half-width of player box
  height: 1.8,
  crouchHeight: 1.15,
  eye: 1.62,
  crouchEye: 1.0,
  stepHeight: 0.5,
  mantleHeight: 0.9,
  maxHealth: 100,
  regenDelay: 4.0,       // seconds after last damage before regen
  regenRate: 25,         // hp per second
  spawnProtect: 1.5,
  respawnTime: 3.0,
};

export const MOVE = {
  gravity: 19,
  groundSpeed: 7.6,
  crouchSpeed: 3.6,
  adsSpeedMul: 0.72,
  groundAccel: 12,
  friction: 5.6,
  stopSpeed: 2.5,
  airWishCap: 1.15,      // quake-style air control cap -> enables air strafing
  airAccel: 70,
  airControlFwd: 6,      // gentle forward air control so W-only still steers
  maxHorizSpeed: 17,
  jumpVel: 6.6,
  doubleJumpVel: 6.2,
  doubleJumpBoost: 2.2,  // horizontal push in wish dir on double jump
  slideBoost: 4.2,
  slideMinSpeed: 5.0,
  slideFriction: 0.9,
  slideEndSpeed: 3.2,
  slideCooldown: 0.9,
  slideMaxTime: 1.1,
  jumpPadVel: 15.5,
};

export const WEAPONS = {
  rifle: {
    id: 'rifle', name: 'VX-9 Rifle', kind: 'primary', auto: true,
    interval: 0.092, damage: 22, headMul: 1.65, falloffStart: 28, falloffEnd: 55, minDamage: 15,
    mag: 30, reload: 1.85, spreadHip: 0.016, spreadAds: 0.003, bloomPerShot: 0.0016, bloomMax: 0.014,
    recoilPitch: 0.0042, recoilYaw: 0.0016, adsFov: 0.72, moveSpread: 0.025, airSpread: 0.05,
    pattern: true, sprayReset: 0.32,
  },
  sniper: {
    id: 'sniper', name: 'LR-7 Longbolt', kind: 'primary', auto: false, bolt: true, scope: true,
    interval: 0.95, damage: 80, headMul: 2.5, falloffStart: 999, falloffEnd: 1000, minDamage: 80,
    mag: 5, reload: 2.2, spreadHip: 0.085, spreadAds: 0.0004, bloomPerShot: 0, bloomMax: 0,
    recoilPitch: 0.03, recoilYaw: 0.004, adsFov: 0.27, moveSpread: 0.022, airSpread: 0.09, speedMul: 0.93,
  },
  pistol: {
    id: 'pistol', name: 'K-12 Sidearm', kind: 'secondary', auto: false,
    interval: 0.15, damage: 31, headMul: 1.8, falloffStart: 18, falloffEnd: 40, minDamage: 20,
    mag: 12, reload: 1.15, spreadHip: 0.011, spreadAds: 0.003, bloomPerShot: 0.006, bloomMax: 0.025,
    recoilPitch: 0.009, recoilYaw: 0.0022, adsFov: 0.85, moveSpread: 0.012, airSpread: 0.03,
  },
  smg: {
    id: 'smg', name: 'Hornet SMG', kind: 'primary', auto: true,
    interval: 0.066, damage: 18, headMul: 1.5, falloffStart: 14, falloffEnd: 34, minDamage: 11,
    mag: 32, reload: 1.6, spreadHip: 0.02, spreadAds: 0.0065, bloomPerShot: 0.0011, bloomMax: 0.015,
    recoilPitch: 0.003, recoilYaw: 0.0016, adsFov: 0.8, moveSpread: 0.007, airSpread: 0.028, speedMul: 1.05,
    pattern: true, patternScale: 0.62, sprayReset: 0.26,
  },
  shotgun: {
    id: 'shotgun', name: 'Breacher-8', kind: 'primary', auto: false, pump: true, shells: true,
    interval: 0.8, damage: 13, pellets: 9, pelletCone: 0.062, headMul: 1.35, falloffStart: 7, falloffEnd: 22, minDamage: 3,
    mag: 6, reload: 0.42, reloadStart: 0.28, reloadEnd: 0.42, spreadHip: 0.012, spreadAds: 0.004, bloomPerShot: 0, bloomMax: 0,
    recoilPitch: 0.042, recoilYaw: 0.006, adsFov: 0.88, moveSpread: 0.004, airSpread: 0.012, speedMul: 0.98,
  },
  hcannon: {
    id: 'hcannon', name: 'Hammer .50', kind: 'secondary', auto: false, heavy: true,
    interval: 0.4, damage: 45, headMul: 2.25, falloffStart: 16, falloffEnd: 40, minDamage: 28,
    mag: 7, reload: 1.55, spreadHip: 0.014, spreadAds: 0.0015, bloomPerShot: 0.024, bloomMax: 0.05,
    recoilPitch: 0.032, recoilYaw: 0.006, adsFov: 0.82, moveSpread: 0.03, airSpread: 0.06, speedMul: 0.97,
  },
  // lightning carbine: each hit jumps on to one more enemy standing close by
  volt: {
    id: 'volt', name: 'Volt Carbine', kind: 'primary', auto: true, arc: { range: 5, mul: 0.45 },
    interval: 0.15, damage: 24, headMul: 1.4, falloffStart: 16, falloffEnd: 32, minDamage: 12,
    mag: 22, reload: 1.75, spreadHip: 0.012, spreadAds: 0.004, bloomPerShot: 0.0018, bloomMax: 0.012,
    recoilPitch: 0.0036, recoilYaw: 0.0024, adsFov: 0.78, moveSpread: 0.012, airSpread: 0.035,
    fx: { kind: 'bolt', color: '#6fe9ff' },
  },
  // belt-fed feel: a huge drum, slow feet, and it settles the longer you hold it
  lmg: {
    id: 'lmg', name: 'Bramble MG', kind: 'primary', auto: true,
    interval: 0.105, damage: 20, headMul: 1.5, falloffStart: 30, falloffEnd: 60, minDamage: 13,
    mag: 60, reload: 3.4, spreadHip: 0.03, spreadAds: 0.006, bloomPerShot: -0.004, bloomMax: 0, bloomMin: -0.016,
    recoilPitch: 0.0046, recoilYaw: 0.0026, adsFov: 0.78, moveSpread: 0.035, airSpread: 0.07, speedMul: 0.88,
    pattern: true, patternScale: 0.8, sprayReset: 0.4, fx: { kind: 'tracer', color: '#ff9d3c', hot: true },
  },
  // one bright beam that goes through everyone in line, weaker after each body: always two hits, never one
  rail: {
    id: 'rail', name: 'Comet Rail', kind: 'primary', auto: false, pierce: 0.65, heavy: true,
    interval: 1.2, damage: 60, headMul: 1.5, falloffStart: 45, falloffEnd: 90, minDamage: 50,
    mag: 4, reload: 2.5, spreadHip: 0.05, spreadAds: 0.0008, bloomPerShot: 0, bloomMax: 0,
    recoilPitch: 0.034, recoilYaw: 0.005, adsFov: 0.55, moveSpread: 0.02, airSpread: 0.05, speedMul: 0.95,
    fx: { kind: 'beam', color: '#c18bff' },
  },
  firefly: {
    id: 'firefly', name: 'Firefly', kind: 'secondary', auto: true,
    interval: 0.075, damage: 14, headMul: 1.5, falloffStart: 10, falloffEnd: 26, minDamage: 8,
    mag: 18, reload: 1.25, spreadHip: 0.022, spreadAds: 0.009, bloomPerShot: 0.0022, bloomMax: 0.026,
    recoilPitch: 0.0042, recoilYaw: 0.0026, adsFov: 0.87, moveSpread: 0.008, airSpread: 0.025, speedMul: 1.03,
    fx: { kind: 'tracer', color: '#b8ff5c' },
  },
  knife: {
    id: 'knife', name: 'Arc Knife', kind: 'melee', melee: true, auto: false, interval: 0.5, mag: 0, reload: 0,
    spreadHip: 0, spreadAds: 0, bloomPerShot: 0, bloomMax: 0, recoilPitch: 0, recoilYaw: 0, adsFov: 1, moveSpread: 0, airSpread: 0,
  },
};

export const PRIMARIES = ['rifle', 'smg', 'shotgun', 'sniper', 'volt', 'lmg', 'rail'];
export const SECONDARIES = ['pistol', 'hcannon', 'firefly'];
export const GUNS = [...PRIMARIES, ...SECONDARIES];
export const ONCHAIN_GUN = { volt: 'rifle', lmg: 'rifle', rail: 'sniper', firefly: 'pistol' };   // the deployed realm only knows the first six guns
export const DEFAULT_LOADOUT = { primary: 'rifle', secondary: 'pistol' };

export const KNIFE = {
  id: 'knife', name: 'Arc Knife', slot: 4,
  range: 2.3, damage: 200, cooldown: 0.5, hitDelay: 0.07, cone: 0.55, speedMul: 1.08,
};

export const GRENADE = {
  max: 2, rechargeTime: 11, fuse: 1.5, throwSpeed: 19, upBoost: 4, radius: 6.8,
  maxDamage: 175, minFrac: 0.45, selfDamageMul: 0.5, restitution: 0.38, gravity: 19,
};

export const BLINK = {
  throwSpeed: 26, gravity: 7, life: 2.6, cooldown: 6,
};

export const MATCH = {
  killLimit: 20,
  roundTime: 240,   // seconds
  intermission: 12,
  warmup: 3,
  scoreKill: 100,
  scoreHeadshotBonus: 25,
  scoreStreakBonus: 10, // per kill while on streak >= 3
};

// Plant & defuse mode: timings, blast and economy.
export const PLANT = {
  warmup: 3, buyTime: 12, post: 5, plantTime: 3.2, defuseTime: 7, kitDefuseTime: 3.5, fuse: 40,
  blastRadius: 17, blastKill: 7, pickup: 1.5, defuseRange: 2.0,
  startMoney: 800, maxMoney: 9000, win: 3000, lossBase: 1900, lossStep: 500, lossMax: 2900,
  kill: 250, knifeKill: 600, plantBonus: 300, defuseBonus: 300, plantTeamBonus: 600,
  armourAbsorb: 0.5,
  prices: { rifle: 2700, smg: 1300, shotgun: 1500, sniper: 4200, volt: 2400, lmg: 3300, rail: 3900, hcannon: 700, firefly: 500, armour: 650, nade: 300, kit: 400 },
  maxNades: 2,
};

export const STREAKS = {
  3: 'KILLING SPREE',
  5: 'RAMPAGE',
  7: 'UNSTOPPABLE',
  10: 'GODLIKE',
  15: 'LEGENDARY',
};

export const COLORS = ['#ff5a5f', '#3ec1ff', '#ffd23f', '#7bdb6a', '#c77dff', '#ff9f43', '#4ef0d0', '#ff6fb5', '#a0a8ff', '#e8e8e8'];

// Online play. TURN relays let players behind strict NATs connect; add your own here, e.g.
// { urls: 'turn:global.relay.metered.ca:80', username: '…', credential: '…' } (free tiers exist).
export const NET = { turn: [] };

// Where the browser version is hosted, e.g. 'https://you.github.io/emerge/'. The Android app puts it in invite links;
// while it is empty the app shares the room code instead, which works on its own.
export const PUBLIC_URL = '';
