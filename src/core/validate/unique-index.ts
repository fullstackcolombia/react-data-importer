/**
 * Which rows share a value in a `unique` field (RD-07). Updates report the other rows whose
 * repeated state changed, so only those need to be looked at again.
 */
import type { CellValue } from '../types';
import { isBlank } from '../values';

export interface UniqueIndex {
  /** Sets the value of a row, or removes the row when blank; returns other affected rows. */
  set(id: number, value: CellValue): number[];
  isRepeated(id: number): boolean;
}

/** Text is compared ignoring case and surrounding spaces. */
const keyOf = (value: CellValue) =>
  isBlank(value) ? null : `${typeof value}:${String(value).trim().toLowerCase()}`;

export function createUniqueIndex(): UniqueIndex {
  const groups = new Map<string, Set<number>>();
  const keys = new Map<number, string>();

  return {
    set(id, value) {
      const next = keyOf(value);
      const previous = keys.get(id) ?? null;
      if (next === previous) return [];
      const affected: number[] = [];
      if (previous !== null) {
        const group = groups.get(previous) as Set<number>;
        group.delete(id);
        keys.delete(id);
        // The one left alone is no longer repeated.
        if (group.size === 1) affected.push(...group);
        if (group.size === 0) groups.delete(previous);
      }
      if (next !== null) {
        const group = groups.get(next) ?? new Set<number>();
        groups.set(next, group);
        // A lone row becomes repeated.
        if (group.size === 1) affected.push(...group);
        group.add(id);
        keys.set(id, next);
      }
      return affected;
    },
    isRepeated(id) {
      const key = keys.get(id);
      return key !== undefined && (groups.get(key) as Set<number>).size > 1;
    },
  };
}
