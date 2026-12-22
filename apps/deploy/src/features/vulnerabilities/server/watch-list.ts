import type { PackageEcosystem } from "~/providers/vulnerability-feeds/advisory-feeds";

// What the vulnerabilities page watches: the common web stack, plus Ubuntu and Arch security updates.
// Libraries need no list: every popular package of the stack's registries counts (PACKAGE_ECOSYSTEMS).
//
// `product` is tested against "vendor product" and the package name of each affected entry in a CVE record,
// and against "vendorProject product" in the CISA exploited list. All lower case, "n/a" removed.
// Matching uses product names only, never the description: many WordPress CVEs mention "PHP".
// `release` says where the release date of a fixed version is: a GitHub repo and its tag for that version.

export interface WatchedProduct {
  name: string;
  product: RegExp;
  // A GitHub repo whose own security advisories count too.
  github?: string;
  release?: { repo: string; tag: (version: string) => string };
}

export const WATCHED_PRODUCTS: WatchedProduct[] = [
  {
    name: "PHP",
    product: /^php( group)? (php|fastcgi)/,
    release: { repo: "php/php-src", tag: (v) => `php-${v}` },
  },
  {
    name: "Laravel",
    product: /^laravel /,
    release: { repo: "laravel/framework", tag: (v) => `v${v}` },
  },
  // NGINX Plus has its own version numbers (37.x). Its CVEs also list NGINX Open Source when they affect it.
  {
    name: "nginx",
    product: /^(f5 |nginx )?nginx( open source)?$/,
    release: { repo: "nginx/nginx", tag: (v) => `release-${v}` },
  },
  {
    name: "Node.js",
    product: /^(nodejs node|node\.js node\.js)$/,
    release: { repo: "nodejs/node", tag: (v) => `v${v}` },
  },
  // Bun publishes most advisories on GitHub without a CVE.
  {
    name: "Bun",
    product: /^oven(-sh)? bun$/,
    github: "oven-sh/bun",
    release: { repo: "oven-sh/bun", tag: (v) => `bun-v${v}` },
  },
  {
    name: "React",
    product:
      /^(meta|facebook) (react|react-dom|react-server|react server components)/,
    release: { repo: "facebook/react", tag: (v) => `v${v}` },
  },
  {
    name: "Vite",
    product: /^(vitejs|vite) (vite|vitejs)$/,
    release: { repo: "vitejs/vite", tag: (v) => `v${v}` },
  },
  {
    name: "TanStack",
    product: /^@?tanstack /,
  },
  {
    name: "Rust",
    product: /^rust-lang (rust|cargo|rustup)$/,
    release: { repo: "rust-lang/rust", tag: (v) => v },
  },
  // Docker Engine is "moby" in CVE records and is tagged docker-v29.x there. Docker Desktop versions do not resolve.
  {
    name: "Docker",
    product:
      /^(docker .+|moby moby|opencontainers runc|containerd containerd)$/,
    release: { repo: "moby/moby", tag: (v) => `docker-v${v}` },
  },
  // App servers run Caddy in front of every app. Dokkr installs its patch releases by itself.
  {
    name: "Caddy",
    product: /^(caddyserver|caddy) caddy$/,
    github: "caddyserver/caddy",
    release: { repo: "caddyserver/caddy", tag: (v) => `v${v}` },
  },
  {
    name: "Redis",
    product: /^redis (redis|debian-specific redis servers)$/,
    release: { repo: "redis/redis", tag: (v) => v },
  },
  // OpenSSH tags spell 10.6p2 as V_10_6_P2.
  {
    name: "OpenSSH",
    product: /(^| )openssh$/,
    release: {
      repo: "openssh/openssh-portable",
      tag: (v) => `V_${v.replace(/p(\d+)$/, "_P$1").replace(/\./g, "_")}`,
    },
  },
  {
    name: "OpenSSL",
    product: /^openssl openssl$/,
    release: { repo: "openssl/openssl", tag: (v) => `openssl-${v}` },
  },
  {
    name: "PostgreSQL",
    product: /^(postgresql( global development group)? )?postgresql$/,
    release: {
      repo: "postgres/postgres",
      tag: (v) => `REL_${v.replace(/\./g, "_")}`,
    },
  },
];

// Distro fixes: one alert when the distro ships the patched package. App servers run Ubuntu 24.04.
// The kernel comes only from here: the kernel CNA publishes hundreds of CVEs a month.
export const WATCHED_UBUNTU = {
  name: "Ubuntu 24.04",
  release: "noble",
  packages:
    /^(linux|nginx|php[\d.]*|openssh|openssl|nodejs|postgresql-\d+|sudo|systemd|glibc|curl|docker\.io(-app)?|containerd(-app)?|runc(-app)?|redis)$/,
};

export const WATCHED_ARCH = {
  name: "Arch",
  packages:
    /^(linux|linux-lts|nginx|php|php-legacy|nodejs|nodejs-lts-.*|rust|openssh|openssl|sudo|systemd|glibc|curl|bun|postgresql|docker|containerd|runc|redis|valkey)$/,
};

// Critical advisories and malware reports of these registries count for any package downloaded at least
// MIN_DOWNLOADS times, as each registry counts: npm per week, crates.io per 90 days, Packagist per month.
// So a small plugin or a typosquat never reaches the page.
export const PACKAGE_ECOSYSTEMS: PackageEcosystem[] = [
  "npm",
  "rust",
  "composer",
];
export const MIN_DOWNLOADS = 1_000_000;
