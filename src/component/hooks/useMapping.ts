/** Controlled or uncontrolled column mapping (RD-10). */
import { useCallback, useMemo, useState } from 'react';
import { suggestMapping } from '../../core/match/suggest-mapping';
import type { ColumnMapping, ImportField } from '../../core/types';
import type { Table } from '../table';

interface MappingProps {
  fields: ImportField[];
  mapping?: ColumnMapping;
  defaultMapping?: ColumnMapping;
  onMappingChange?: (mapping: ColumnMapping) => void;
}

/** Keeps one entry per field, with columns that exist. */
function normalize(mapping: ColumnMapping, fields: ImportField[], width: number): ColumnMapping {
  return Object.fromEntries(
    fields.map(({ key }) => {
      const column = mapping[key];
      return [key, typeof column === 'number' && column >= 0 && column < width ? column : null];
    }),
  );
}

/** The suggestion, with `defaults` taking over their fields and columns. */
function initial(table: Table, fields: ImportField[], defaults: ColumnMapping = {}) {
  const taken = new Set(Object.values(defaults));
  const suggested = Object.entries(suggestMapping(table.headers, fields)).map(
    ([key, column]) => [key, taken.has(column) ? null : column] as const,
  );
  return { ...Object.fromEntries(suggested), ...defaults };
}

export function useMapping(props: MappingProps, table: Table | null) {
  const { fields, mapping: controlled, defaultMapping, onMappingChange } = props;
  const [own, setOwn] = useState<{ key: string; mapping: ColumnMapping } | null>(null);
  const width = table?.headers.length ?? 0;

  // A new file, sheet or header row starts over; going back and forth does not.
  if (table && own?.key !== table.key) {
    setOwn({ key: table.key, mapping: initial(table, fields, defaultMapping) });
  }

  const mapping = useMemo(
    () => normalize(controlled ?? own?.mapping ?? {}, fields, width),
    [controlled, own, fields, width],
  );

  const assign = useCallback(
    (key: string, column: number | null) => {
      const next = { ...mapping };
      // A column feeds one field only.
      for (const other of Object.keys(next)) {
        if (column !== null && next[other] === column) next[other] = null;
      }
      next[key] = column;
      setOwn((previous) => previous && { ...previous, mapping: next });
      onMappingChange?.(next);
    },
    [mapping, onMappingChange],
  );

  return { mapping, assign };
}
