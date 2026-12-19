// Map registry.
import * as garden from './garden.js';
import * as desk from './desk.js';
import * as maple from './maple.js';
import * as sunstone from './sunstone.js';
import * as drill from './drill.js';
import * as saltworks from './saltworks.js';
import * as sandpit from './sandpit.js';
import { STAIR_LOG } from '../mapkit.js';
import { stretchMap, raiseHeadroom, DEFAULT_STRETCH } from './stretch.js';

export const MAPS = { garden, desk, maple, sunstone, drill, saltworks, sandpit };
export const MAP_LIST = [garden.info, desk.info, maple.info, sunstone.info, drill.info, saltworks.info, sandpit.info];

// All 7 maps (Garden, Desk, Maple, Sunstone, Drill, Saltworks, Sandpit) are supported on-chain in emerge v3
export const CLASSIC_MAPS = ['maple', 'sunstone', 'drill', 'saltworks', 'sandpit'];
// maps big enough for Battle Royale (they carry a storm plan and loot crates)
export const ROYALE_MAPS = ['sandpit'];
// maps with capture zones, for TAKEOVER
export const ZONE_MAPS = ['garden', 'desk'];

export function buildMap(id, world, scene, opts) {
  const m = MAPS[id] || MAPS.garden;
  STAIR_LOG.length = 0;
  const built = m.build(world, scene, opts);
  built.stairs = STAIR_LOG.slice();
  built.id = m.info.id; built.info = m.info;
  // every map is spread out wider than it was drawn (see stretch.js); ?stretch=1 shows the original size
  const q = typeof location !== 'undefined' && /[?&]stretch=([\d.]+)/.exec(location.search);
  return raiseHeadroom(stretchMap(built, world, q ? +q[1] : (m.info.stretch || DEFAULT_STRETCH)), world);
}

// maps that have plant sites (the first is the default for plant & defuse)
export const PLANT_MAPS = ['saltworks', 'sunstone'];
