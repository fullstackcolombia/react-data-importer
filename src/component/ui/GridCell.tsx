/** One value of the table, with its error shown by colour, icon and accessible text (RD-11). */
import { useId, useRef, type ReactNode } from 'react';

interface Props {
  column: number;
  active: boolean;
  error?: string;
  onActivate: () => void;
  onEdit?: () => void;
  role?: 'gridcell' | 'rowheader';
  children: ReactNode;
}

export function GridCell(props: Props) {
  const { column, active, error, onActivate, onEdit, role = 'gridcell', children } = props;
  const errorId = useId();
  /** The press that focuses a cell must not also edit it. */
  const wasFocused = useRef(false);
  return (
    <div
      role={role}
      data-col={column}
      aria-colindex={column + 1}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
      className="rdi-cell"
      tabIndex={active ? 0 : -1}
      onMouseDown={(event) => {
        wasFocused.current = document.activeElement === event.currentTarget;
      }}
      // A tap on the focused cell edits it, since double taps zoom on touch screens.
      onClick={() => (wasFocused.current && onEdit ? onEdit() : onActivate())}
      onDoubleClick={onEdit}
      title={error}
    >
      {error && (
        <span className="rdi-mark" aria-hidden="true">
          !
        </span>
      )}
      {children}
      {error && (
        <span id={errorId} className="rdi-sr-only">
          {error}
        </span>
      )}
    </div>
  );
}
