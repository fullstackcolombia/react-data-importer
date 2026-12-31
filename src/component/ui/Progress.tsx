/** Progress of a long task, with a way to stop it (RD-09). */
interface Props {
  label: string;
  value: number;
  stopLabel: string;
  onStop: () => void;
}

export function Progress({ label, value, stopLabel, onStop }: Props) {
  return (
    <div className="rdi-progress">
      <span>{label}</span>
      <progress max={1} value={value} aria-label={label} />
      <button type="button" className="rdi-button" onClick={onStop}>
        {stopLabel}
      </button>
    </div>
  );
}
