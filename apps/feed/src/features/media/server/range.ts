// "bytes=100-" or "bytes=100-199". Browsers ask for ranges to seek in a video.
export function parseRange(header: string | null, size: number) {
  const match = header ? /^bytes=(\d*)-(\d*)$/.exec(header.trim()) : null;
  if (!match || (!match[1] && !match[2])) return null;
  let start = match[1] ? Number(match[1]) : size - Number(match[2]);
  let end = match[1] && match[2] ? Number(match[2]) : size - 1;
  start = Math.max(start, 0);
  end = Math.min(end, size - 1);
  return start <= end ? { start, end } : "invalid";
}
