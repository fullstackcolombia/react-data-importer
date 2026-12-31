/** Title of a step; it receives the focus when the step appears (RD-13). */
export function StepTitle({ children }: { children: string }) {
  return (
    <h2 className="rdi-title" tabIndex={-1} data-rdi-title>
      {children}
    </h2>
  );
}
