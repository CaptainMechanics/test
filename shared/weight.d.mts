export type WeightUnit = 'kg' | 't' | 'jin' | 'g';
export const DEFAULT_WEIGHT_UNIT: WeightUnit;
export const WEIGHT_UNITS: Array<{
  value: WeightUnit;
  label: string;
  symbol: string;
  factor: number;
  precision: number;
}>;
export function toMilligrams(value: string | number, unit?: WeightUnit): number;
export function milligramsToDecimal(value: number | bigint, unit?: WeightUnit): string;
export function formatWeight(value: number | bigint | null | undefined, unit?: WeightUnit): string;
export function convertWeight(value: string | number, from?: WeightUnit, to?: WeightUnit): string;
export function sumMilligrams(values: Array<number | null | undefined>): bigint;
