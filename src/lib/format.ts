/** Formats a size in bytes as B, KiB or MiB. */
export function formatSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const kib = bytes / 1024;
  // Compare the rounded value, so this never shows "1024.0 KiB"
  if (Number(kib.toFixed(1)) < 1024) {
    return `${kib.toFixed(1)} KiB`;
  }
  return `${(kib / 1024).toFixed(1)} MiB`;
}
