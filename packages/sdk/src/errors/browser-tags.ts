import { cleanAddresses } from "../shared.js";

// What the browser says about itself, for errors and feedback.
export function browserTags() {
  const ua = navigator.userAgent;
  const browser = /(Firefox|Edg|OPR|Chrome|Safari)\/(\d+)/.exec(ua);
  const names: Record<string, string> = { Edg: "Edge", OPR: "Opera" };
  const os = /(Windows|Mac OS X|Android|iPhone OS|iPad|Linux)/.exec(ua)?.[1];
  return {
    browser: browser
      ? `${names[browser[1] ?? ""] ?? browser[1]} ${browser[2]}`
      : "Unknown",
    os: (os ?? "Unknown")
      .replace("Mac OS X", "macOS")
      .replace("iPhone OS", "iOS"),
    url: cleanAddresses(location.pathname),
  };
}
