import type { Patch } from "~/features/vulnerabilities/server/patches";
import type {
  FixStep,
  FixTab,
} from "~/features/vulnerabilities/vulnerabilities";

const cmd = (c: string): FixStep => ({ cmd: c });
const apt = (packages: string) =>
  cmd(`sudo apt update && sudo apt install --only-upgrade ${packages}`);

// "nginx 1.24.0-2ubuntu7.20, openssl 3.0.13" -> ["nginx", "openssl"].
function packageNames(fix?: string) {
  return (fix ?? "")
    .split(", ")
    .map((p) => p.split(" ")[0] ?? "")
    .filter(Boolean);
}

function npm(packages: string, fix?: string): FixTab {
  return {
    tab: "Code",
    steps: [
      fix
        ? `Bump to ${fix} or newer.`
        : "No fixed version yet. Watch the advisory.",
      cmd(`bun update ${packages}`),
      `Check what the lockfile holds: \`bun pm ls | grep ${packages.split(" ")[0] ?? packages}\`. Commit the lockfile and push: Soroi Deploy deploys the app again.`,
    ],
  };
}

// Steps per watched product. App servers run Ubuntu 24.04 with Docker; apps build in containers.
const PLAYBOOKS: Record<string, (p: Patch) => FixTab[]> = {
  PHP: (p) => [
    {
      tab: "SSH",
      steps: [
        `Upstream fixed it in ${p.fix ?? "the next release"}. Ubuntu ships the fix under its own version number.`,
        apt("'php8.*'"),
        cmd("sudo systemctl restart php8.3-fpm"),
        "Use your PHP version in the service name. `php -v` shows it.",
      ],
    },
    {
      tab: "Code",
      steps: [
        "An app that builds PHP into its image gets the fix from a new base image.",
        "Bump the PHP base image tag in the Dockerfile, or deploy again to pull the newest one.",
      ],
    },
  ],
  Laravel: (p) => [
    {
      tab: "Code",
      steps: [
        p.fix
          ? `Bump laravel/framework to ${p.fix} or newer.`
          : "Bump the affected package to the fixed version.",
        cmd("composer update laravel/framework --with-all-dependencies"),
        "Check with `composer show laravel/framework`. Commit composer.lock and push: Soroi Deploy deploys the app again.",
      ],
    },
  ],
  nginx: () => [
    {
      tab: "SSH",
      steps: [
        "Most nginx CVEs need a module or directive (HTTP/2, HTTP/3, mp4, mail). Not using it means not affected.",
        apt("nginx"),
        cmd("sudo nginx -t && sudo systemctl restart nginx"),
      ],
    },
  ],
  "Node.js": (p) => [
    {
      tab: "Code",
      steps: [
        `Fixed in ${p.fix ?? "the next security release"}.`,
        "Bump the Node version in the app: `.nvmrc`, `engines.node` or the Dockerfile base image. Push: Soroi Deploy builds it again.",
      ],
    },
    {
      tab: "SSH",
      steps: ["Node installed on the server itself:", apt("nodejs")],
    },
  ],
  Bun: (p) => [
    {
      tab: "Code",
      steps: [
        `Fixed in ${p.fix ?? "a newer release"}.`,
        "Bump the Bun version in the Dockerfile base image or `packageManager`, then push.",
      ],
    },
    { tab: "SSH", steps: [cmd("bun upgrade"), cmd("bun --version")] },
  ],
  React: (p) => [npm("react react-dom", p.fix)],
  Vite: (p) => {
    const tab = npm("vite", p.fix);
    return [
      {
        ...tab,
        steps: [
          ...tab.steps,
          "Most Vite CVEs hit the dev server only. Never expose `vite dev --host` to the internet.",
        ],
      },
    ];
  },
  TanStack: (p) => [npm("@tanstack/react-router @tanstack/react-start", p.fix)],
  Rust: () => [
    {
      tab: "Code",
      steps: [
        cmd("rustup update stable"),
        "In Docker, bump the rust image tag and deploy again.",
      ],
    },
  ],
  Docker: () => [
    {
      tab: "SSH",
      steps: [
        "Soroi Deploy app servers install Docker patch releases of their major version by themselves, with the daily security updates.",
        apt("docker-ce docker-ce-cli containerd.io"),
        "Docker from Ubuntu instead of docker.com: upgrade `docker.io containerd runc`.",
        cmd("sudo systemctl restart docker"),
        "The restart stops the app containers for a moment.",
      ],
    },
  ],
  Caddy: (p) => [
    {
      tab: "SSH",
      steps: [
        `Fixed in ${p.fix ?? "the next release"}. Soroi Deploy app servers install Caddy patch releases by themselves, with the daily security updates.`,
        apt("caddy"),
        cmd("caddy version"),
      ],
    },
  ],
  Redis: () => [
    {
      tab: "SSH",
      steps: [apt("redis-server"), cmd("sudo systemctl restart redis-server")],
    },
    {
      tab: "Code",
      steps: ["In Docker, bump the redis image tag and deploy again."],
    },
  ],
  OpenSSH: () => [
    {
      tab: "SSH",
      steps: [
        apt("openssh-server openssh-client"),
        cmd("sudo systemctl restart ssh"),
        "Keep this session open. Test a new login in a second terminal before you log out.",
      ],
    },
  ],
  OpenSSL: () => [
    {
      tab: "SSH",
      steps: [
        apt("openssl libssl3t64"),
        "Running services keep the old library until they restart. needrestart lists them:",
        cmd("sudo needrestart -r a"),
      ],
    },
  ],
  PostgreSQL: () => [
    {
      tab: "SSH",
      steps: [
        "Minor releases need no dump or restore.",
        apt("'postgresql-16*'"),
        cmd("sudo systemctl restart postgresql"),
      ],
    },
    {
      tab: "Code",
      steps: [
        "In Docker, bump the postgres image to the fixed minor version and deploy again.",
      ],
    },
  ],
  "Ubuntu 24.04": (p) => {
    const names = packageNames(p.lead.fix);
    const kernel = names.some((n) => n.startsWith("linux"));
    return [
      {
        tab: "SSH",
        steps: kernel
          ? [
              "A kernel fix needs a reboot to apply.",
              cmd("sudo apt update && sudo apt full-upgrade"),
              cmd("sudo reboot"),
            ]
          : [
              apt(names.join(" ") || "<package>"),
              "Restart what uses it. `sudo needrestart -r a` restarts the rest.",
            ],
      },
    ];
  },
  Arch: (p) => [
    {
      tab: "SSH",
      steps: [
        cmd("sudo pacman -Syu"),
        ...(packageNames(p.lead.fix).some((n) => n.startsWith("linux"))
          ? [cmd("reboot")]
          : []),
        "`arch-audit` lists what is still open.",
      ],
    },
  ],
};

const LOCKFILES = {
  npm: "--include=bun.lock --include=package-lock.json --include=pnpm-lock.yaml",
  rust: "--include=Cargo.lock",
  composer: "--include=composer.lock",
};

// A library of a package registry, by name.
function packageFix(p: Patch): FixTab[] {
  const ecosystem = p.lead.ecosystem;
  if (!ecosystem) return [];
  const name = p.watch;
  if (p.malware)
    return [
      {
        tab: "Code",
        steps: [
          "Search every lockfile for the version named in the report.",
          cmd(`grep -rn '${name}' ${LOCKFILES[ecosystem]} .`),
          "Found it? Delete the installed packages, pin a clean version, reinstall.",
          "Then rotate the secrets that machine held: GitHub and registry tokens, cloud keys, SSH keys.",
        ],
      },
    ];
  if (ecosystem === "npm") return [npm(name, p.fix)];
  const bump = p.fix
    ? `Bump ${name} to ${p.fix} or newer.`
    : "No fixed version yet. Watch the advisory.";
  if (ecosystem === "rust")
    return [
      {
        tab: "Code",
        steps: [
          bump,
          cmd(`cargo update -p ${name}`),
          `Check with \`cargo tree -i ${name}\`. Commit Cargo.lock and push.`,
        ],
      },
    ];
  return [
    {
      tab: "Code",
      steps: [
        bump,
        cmd(`composer update ${name} --with-all-dependencies`),
        `Check with \`composer show ${name}\`. Commit composer.lock and push: Soroi Deploy deploys the app again.`,
      ],
    },
  ];
}

export function fixTabsFor(p: Patch): FixTab[] {
  return PLAYBOOKS[p.watch]?.(p) ?? packageFix(p);
}
