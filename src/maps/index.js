// Map registry.
import * as garden from './garden.js';
import * as desk from './desk.js';
import * as maple from './maple.js';
import * as sunstone from './sunstone.js';
import * as drill from './drill.js';
import * as saltworks from './saltworks.js';
import { STAIR_LOG } from '../mapkit.js';

export const MAPS = { garden, desk, maple, sunstone, drill, saltworks };
export const MAP_LIST = [garden.info, desk.info, maple.info, sunstone.info, drill.info, saltworks.info];

// maps that came with the first release (and the only ones the deployed on-chain leaderboard accepts)
export const CLASSIC_MAPS = ['maple', 'sunstone', 'drill', 'saltworks'];
// maps with capture zones, for TAKEOVER
export const ZONE_MAPS = ['garden', 'desk'];

export function buildMap(id, world, scene, opts) {
  const m = MAPS[id] || MAPS.garden;
  STAIR_LOG.length = 0;
  const built = m.build(world, scene, opts);
  built.stairs = STAIR_LOG.slice();
  built.id = m.info.id; built.info = m.info;
  return built;
}

// maps that have plant sites (the first is the default for plant & defuse)
export const PLANT_MAPS = ['saltworks', 'sunstone'];
