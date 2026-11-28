// "Linux x86-64", like the Go server's download labels.
export function platformName() {
  const arch =
    { x64: "x86-64", arm64: "ARM64" }[process.arch as string] ?? process.arch;
  const os =
    { linux: "Linux", darwin: "macOS", win32: "Windows" }[
      process.platform as string
    ] ?? process.platform;
  return `${os} ${arch}`;
}
