import { DESKTOP_URL, desktopId, isArchOnly } from "@soroi/suite";

const REPO = "https://github.com/soroistack/soroi-desktop";

export function installCommands(desktopPackage: string): [system: string, command: string][] {
  const id = desktopId(desktopPackage);
  if (isArchOnly(desktopPackage)) return [["Arch Linux", `yay -S soroi-${id}-bin`]];
  const script = `curl -fsSL ${DESKTOP_URL}/install.sh | \\\n  sh -s --`;
  return [
    ["macOS", `brew tap soroistack/soroi-desktop \\\n  ${REPO}\nbrew install ${desktopPackage}`],
    ["Debian and Ubuntu", `${script} --deb ${id}`],
    ["Arch Linux", `yay -S soroi-${id}-bin`],
    ["Any other Linux", `${script} ${id}`],
  ];
}
