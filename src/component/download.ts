/** Saves a file from the browser (RD-09, RD-11). */
export function downloadFile(name: string, content: Blob | string): void {
  const isCsv = typeof content === 'string';
  const blob = isCsv ? new Blob([content], { type: 'text/csv;charset=utf-8' }) : content;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name}.${isCsv ? 'csv' : 'xlsx'}`;
  document.body.append(link);
  link.click();
  link.remove();
  // Some browsers start the download after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
