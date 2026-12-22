// Positions in Tunisia: distance, the Tunisia check and the governorate of a position.
// Both the Tunisia check and the governorate are APPROXIMATE (no border data in the repo): read the
// comments of tunisia.ts and governorates.ts before relying on them near a border.
export { haversineKm, type Point } from './distance';
export {
  GOVERNORATES,
  governorateInfo,
  isGovernorate,
  placeOf,
  REFERENCE_POINTS,
  type GovernorateInfo,
  type Place,
} from './governorates';
export { isInTunisia, outsideTunisiaResponse, TUNISIA_BOUNDS } from './tunisia';
