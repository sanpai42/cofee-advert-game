// Every gameplay tunable in one place, so balancing never means hunting
// through entity code. Distances are world units, times are seconds.

export const CONFIG = {
  // street: world units of road outside the top fence the camera may show;
  // edge: the walkway painted outside the other three hedges.
  world: { w: 1100, h: 1400, wall: 26, street: 200, edge: 72 },

  // The camera picks a zoom so roughly this many world units² are on screen,
  // whatever the viewport's shape: a phone sees a tall slice, desktop a wide one.
  camera: { targetArea: 320 * 560 * 1.2, minZoom: 0.8, maxZoom: 1.8, lerp: 7, lookAhead: 0.28, scoutZoom: 0.66, streetPeek: 60, edgePeek: 52 },

  // The clock is a fuse: a short start, and each bonk buys roughly the time
  // needed to reach the next nearest student. Weak runs end fast; good runs keep going.
  startTime: 16,
  bonusMin: 3,
  bonusMax: 7,
  timeCap: 18,
  // Bonus per bonk = bonusBase + (seconds to run to the next nearest student) * bonusPerRunSec
  bonusBase: 2.5,
  bonusPerRunSec: 1.2,
  fountainBonus: 10, // seconds from a sip at the fountain (may go past timeCap)
  studentCount: 10,
  clockStartDistance: 135, // world units (~13 m) from spawn before the clock starts
  assistBonus: 5, // seconds for a bonk landed with equipment (hoop, slide, see-saw)

  player: {
    radius: 17,
    speed: 190,
    accel: 1500,
    friction: 11,
    bonkRange: 54,
    bonkCooldown: 0.32,
    swingTime: 0.22,
    // Keep a student inside bonk range this long and Latte swings by herself.
    autoBonkDelay: 1.0,
    // ...but a student frozen in fright (an ambush) goes down after this.
    startledBonkDelay: 0.35,
    // Tapping a student this close moves Latte to them and bonks on arrival.
    tapAssistRange: 70
  },

  student: {
    radius: 13,
    wanderSpeed: 38,
    alertRadius: 190,
    calmRadius: 330,
    alertFreeze: 0.32,
    // Ambush: a student who first notices Latte this close (she crept up
    // from a bush, round a building or out of the fog) freezes in fright
    // for startleFreeze seconds, long enough for a quick player to bonk
    // them. In the open they spot her at alertRadius, so this needs stealth.
    startleRange: 120,
    startleFreeze: 0.9,
    // Students sense Latte this close even without line of sight; while
    // she's inside a bush or hedge, only when she's almost touching them.
    senseRadius: 90,
    senseRadiusInBush: 45,
    // Fleeing burns stamina; at zero a student is winded and slow for a while.
    // This is what makes cornering possible without a perfect chase.
    staminaMax: 100,
    staminaDrain: 21,
    staminaRegen: 14,
    windedTime: 2.5, // seconds; a tired student is your window to strike
    windedSpeed: 52,
    // Spotting Latte, they bolt: this much faster for the first panicBurst seconds.
    panicSpeed: 2,
    panicBurst: 1,
    jukeCooldown: 2.4,
    jukeRange: 70
  },

  // The alien girl from the swings. Rumble her hiding spot and she warps
  // back to her swing, up to `charges` times; after that her magic fizzles
  // and she runs like anyone else. She can still be bonked during the
  // wind-up, before she blinks out. Phase lengths in seconds.
  alien: { charges: 2, windup: 0.45, vanish: 0.16, fly: 0.5, appear: 0.32 },

  // The storm hammer, dug up in the sandbox: a short power-up. Its timer
  // pauses with the clock while Latte uses equipment.
  thunder: {
    duration: 16,
    autoBonkDelay: 0.1, // seconds in range before it bonks by itself
    cooldown: 0.12,
    rangeMul: 1.3 // a slightly bigger smash radius
  },

  // Scoring (see score.js for the balance reasoning).
  score: {
    bonk: 100,
    comboStep: 60, // per link in a combo
    comboCap: 4, // combos stop growing after x4
    assistFirst: 180, // first bonk with each tool
    assistRepeat: 80,
    par: 90, // seconds; a win scores perSecond for each second under par
    perSecond: 20
  },

  sandSlow: 0.58,
  bushSlow: 0.55,
  pathBoost: 1.1, // Latte on a footpath (students get no boost)
  hitstop: 0.09,
  comboWindow: 3.2
};
