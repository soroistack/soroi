// OpenFreeMap: free vector tiles, no key and no sign-up.
export function mapStyleUrl(dark: boolean) {
  return `https://tiles.openfreemap.org/styles/${dark ? "dark" : "positron"}`;
}
