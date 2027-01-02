const MAX_WIDTH = 280;
const MAX_HEIGHT = 300;

/** The space an image takes before it loads, so the list never jumps. */
export function fitImage(width: number | null, height: number | null) {
  if (!width || !height) return { width: 200, aspectRatio: 1 };
  const scale = Math.min(1, MAX_WIDTH / width, MAX_HEIGHT / height);
  return { width: Math.round(width * scale), aspectRatio: width / height };
}
