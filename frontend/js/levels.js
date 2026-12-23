// Level definitions for FRESNEL THEODOLITE (virtual coordinate space: 1280 x 720).

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;

export const LEVELS = {
  1: {
    id: 1,
    name: 'Lighthouse Calibration',
    subtitle: 'Level 1 · Coastal Tutorial',
    difficulty: 'Easy',
    timeLimit: 180,
    fogEnabled: false,
    initialFog: 0,
    fogRiseRate: 0,
    spotlightDarkness: 0.08,
    lighthouse: {
      x: 132,
      y: 196,
      baseAngle: 0.14,
      sweepAmp: 0.42,
      sweepSpeed: 0.42,
      beamLength: 1080,
      beamHalfWidth: 0.22,
    },
    objective: 'Calibrate the central theodolite and lock both beacon prisms (WEST & EAST) to form a laser viaduct across the chasm.',
    hints: [
      'Use A/D (or drag mouse) to aim at Beacon A — press SPACE to lock!',
      'Rotate to Beacon B and press SPACE to bridge the chasm.',
    ],
    // Terrain polygons forming rocky cliffs & central sea-stack pillar
    cliffs: [
      // Left West Cliff
      [
        { x: 0, y: 448 }, { x: 245, y: 442 }, { x: 385, y: 452 }, { x: 432, y: 505 },
        { x: 456, y: 635 }, { x: 472, y: 720 }, { x: 0, y: 720 },
      ],
      // Central Sea-Stack Pillar for the theodolite
      [
        { x: 562, y: 525 }, { x: 640, y: 516 }, { x: 718, y: 525 },
        { x: 742, y: 610 }, { x: 760, y: 720 }, { x: 520, y: 720 }, { x: 538, y: 610 },
      ],
      // Right East Cliff
      [
        { x: 848, y: 505 }, { x: 892, y: 452 }, { x: 1060, y: 440 }, { x: 1280, y: 450 },
        { x: 1280, y: 720 }, { x: 808, y: 720 }, { x: 824, y: 635 },
      ],
    ],
    chasms: [
      { x: 432, y: 605, width: 130, label: 'WEST CHASM' },
      { x: 718, y: 605, width: 130, label: 'EAST CHASM' },
    ],
    stations: [
      { x: 640, y: 486, label: 'CENTRAL PIER' },
    ],
    initialAngle: -2.85,
    beacons: [
      { id: 'A', label: 'BEACON A', x: 318, y: 392, radius: 24, plinthHeight: 54 },
      { id: 'B', label: 'BEACON B', x: 962, y: 392, radius: 24, plinthHeight: 54 },
    ],
    requiredConnections: [
      ['A', 'B'],
    ],
    fogBands: [],
  },

  2: {
    id: 2,
    name: 'Sea-Fog Navigation',
    subtitle: 'Level 2 · Medium Challenge',
    difficulty: 'Medium',
    timeLimit: 150,
    fogEnabled: true,
    initialFog: 0.16,
    fogRiseRate: 0.0046, // reaches 100% critical in ~182s unless player finishes faster
    spotlightDarkness: 0.44,
    lighthouse: {
      x: 112,
      y: 182,
      baseAngle: 0.24,
      sweepAmp: 0.56,
      sweepSpeed: 0.58,
      beamLength: 1260,
      beamHalfWidth: 0.21,
    },
    objective: 'Reposition the theodolite across survey pads, compensate for moving sea-fog refraction, and link A→B→C→D before fog turns critical!',
    hints: [
      'Click survey pads (or press Q/E) to reposition the theodolite!',
      'Compensate for bending laser rays inside the drifting sea-fog bands.',
    ],
    cliffs: [
      // West headland
      [
        { x: 0, y: 465 }, { x: 205, y: 455 }, { x: 295, y: 472 },
        { x: 325, y: 585 }, { x: 340, y: 720 }, { x: 0, y: 720 },
      ],
      // Pad 1 / Sea-Stack West
      [
        { x: 350, y: 548 }, { x: 452, y: 538 }, { x: 562, y: 422 }, { x: 602, y: 432 },
        { x: 625, y: 565 }, { x: 642, y: 720 }, { x: 336, y: 720 },
      ],
      // Center Stack / Pad 2
      [
        { x: 655, y: 558 }, { x: 748, y: 545 }, { x: 840, y: 458 }, { x: 892, y: 472 },
        { x: 912, y: 595 }, { x: 924, y: 720 }, { x: 646, y: 720 },
      ],
      // East Headland
      [
        { x: 942, y: 538 }, { x: 1030, y: 528 }, { x: 1085, y: 398 }, { x: 1280, y: 406 },
        { x: 1280, y: 720 }, { x: 932, y: 720 },
      ],
    ],
    chasms: [
      { x: 295, y: 618, width: 65, label: 'RIFT I' },
      { x: 610, y: 618, width: 55, label: 'RIFT II' },
      { x: 895, y: 618, width: 55, label: 'RIFT III' },
    ],
    stations: [
      { x: 404, y: 510, label: 'PAD 1 · WEST' },
      { x: 706, y: 518, label: 'PAD 2 · MID' },
      { x: 985, y: 500, label: 'PAD 3 · EAST' },
    ],
    initialAngle: -2.4,
    beacons: [
      { id: 'A', label: 'BEACON A', x: 235, y: 406, radius: 22, plinthHeight: 44 },
      { id: 'B', label: 'BEACON B', x: 548, y: 368, radius: 22, plinthHeight: 50 },
      { id: 'C', label: 'BEACON C', x: 844, y: 406, radius: 22, plinthHeight: 48 },
      { id: 'D', label: 'BEACON D', x: 1126, y: 344, radius: 22, plinthHeight: 48 },
    ],
    requiredConnections: [
      ['A', 'B'],
      ['B', 'C'],
      ['C', 'D'],
    ],
    fogBands: [
      { id: 'fog1', x: 318, width: 62, top: 150, bottom: 630, driftAmp: 16, driftSpeed: 0.72, phase: 0.2, refraction: 0.14, oscSpeed: 0.9 },
      { id: 'fog2', x: 622, width: 72, top: 140, bottom: 635, driftAmp: 20, driftSpeed: 0.6, phase: 2.1, refraction: 0.16, oscSpeed: 0.78 },
      { id: 'fog3', x: 912, width: 64, top: 145, bottom: 630, driftAmp: 18, driftSpeed: 0.85, phase: 4.0, refraction: 0.15, oscSpeed: 1.05 },
    ],
  },
};
