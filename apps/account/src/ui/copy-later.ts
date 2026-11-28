// Copies text that a request still has to load. ClipboardItem with a promise keeps the click's
// user gesture, which Safari needs. Browsers without it fall back to writeText.
export async function copyLater(text: Promise<string>) {
  if (typeof ClipboardItem !== "undefined" && "write" in navigator.clipboard) {
    const blob = text.then(
      (value) => new Blob([value], { type: "text/plain" }),
    );
    await navigator.clipboard.write([
      new ClipboardItem({ "text/plain": blob }),
    ]);
    return;
  }
  await navigator.clipboard.writeText(await text);
}
