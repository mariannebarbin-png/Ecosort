/**
 * bins.js - the four bins: colors, where they stand, and their labels.
 *
 * Bin colors follow the DENR draft order (Sec. 5), which RECOMMENDS:
 * green = biodegradable, blue = recyclable, black = residual,
 * red = household toxic and hazardous waste.
 */
import { BIN_IDS } from '../shared/scoring.js';
import { t } from './strings.js';

export const BIN_STYLE = Object.freeze({
  biodegradable: { hex: '#3BB273', dark: '#23804F', icon: 'leaf' },
  recyclable: { hex: '#2F80ED', dark: '#1E5BB0', icon: 'recycle' },
  residual: { hex: '#3A3F4B', dark: '#20232A', icon: 'bag' },
  hazardous: { hex: '#E5484D', dark: '#B0262B', icon: 'hazard' }
});

/** The sorting station sits at the village plaza, in front of the spawn point. */
export const STATION = Object.freeze({
  z: -1.6,
  xs: [-2.1, -0.7, 0.7, 2.1],
  width: 0.95,
  depth: 0.8
});

export function binPosition(binId) {
  return { x: STATION.xs[BIN_IDS.indexOf(binId)], z: STATION.z };
}

/** Everything the UI needs to describe a bin in words. */
export function binInfo(binId) {
  return {
    id: binId,
    name: t(`bins.${binId}.name`),
    color: t(`bins.${binId}.color`),
    rule: t(`bins.${binId}.rule`),
    examples: t(`bins.${binId}.sign`),
    hex: BIN_STYLE[binId].hex
  };
}

/** "GREEN bin" style label used in the report. */
export function binShortLabel(binId) {
  return `${t(`bins.${binId}.color`)} (${t(`bins.${binId}.name`)})`;
}

export { BIN_IDS };
