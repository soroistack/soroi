// What the vulnerabilities page watches: the common web stack, plus Ubuntu and Arch security updates.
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
  // npm packages whose OSV records count too: advisories without a CVE, and malware reports.
  npm?: string[];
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
    npm: [
      "@tanstack/react-router",
      "@tanstack/router-core",
      "@tanstack/router-plugin",
      "@tanstack/react-start",
      "@tanstack/start-server-core",
      "@tanstack/start-client-core",
      "@tanstack/react-query",
      "@tanstack/query-core",
      "@tanstack/history",
    ],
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
    /^(linux|linux-lts|nginx|php|php-legacy|nodejs|nodejs-lts-.*|openssh|openssl|sudo|systemd|glibc|curl|bun|postgresql|docker|containerd|runc|redis|valkey)$/,
};
