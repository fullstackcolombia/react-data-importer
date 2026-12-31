/** Input of the cell being edited (RD-11): a list for choices, text for the rest. */
import type { ImportField } from '../../core/types';
import type { EditorActions } from '../hooks/useCellEditing';
import type { Labels } from '../labels';

interface Props {
  field: ImportField;
  draft: string;
  actions: EditorActions;
  label: string;
  labels: Labels;
}

function choicesOf(field: ImportField, labels: Labels) {
  if (field.type === 'select') return field.options ?? [];
  if (field.type !== 'boolean') return null;
  return [
    { value: 'true', label: labels.yes },
    { value: 'false', label: labels.no },
  ];
}

export function CellEditor({ field, draft, actions, label, labels }: Props) {
  const choices = choicesOf(field, labels);
  const shared = {
    className: 'rdi-editor',
    value: draft,
    autoFocus: true,
    'aria-label': label,
    onBlur: actions.commit,
  };
  if (!choices) {
    return <input {...shared} type="text" onChange={(e) => actions.change(e.target.value)} />;
  }
  // A value that is not a choice stays visible until another one is picked.
  const unknown = draft !== '' && !choices.some((choice) => choice.value === draft);
  return (
    <select {...shared} onChange={(e) => actions.change(e.target.value)}>
      <option value="">{labels.empty}</option>
      {unknown && <option value={draft}>{draft}</option>}
      {choices.map((choice) => (
        <option key={choice.value} value={choice.value}>
          {choice.label}
        </option>
      ))}
    </select>
  );
}
