// pm2 app for Orbit. The deploy runs: pm2 startOrReload ops/pm2.config.cjs --only orbit
// Node loads .env itself (--env-file), so a reload always picks up the current .env.
const path = require("node:path");

const root = path.resolve(__dirname, "..");

module.exports = {
  apps: [
    {
      name: "orbit",
      cwd: root,
      script: ".output/server/index.mjs",
      node_args: ["--env-file=.env"],
      // One process: the Hetzner rate limiters, auth rate limits and live subscriptions live in memory.
      exec_mode: "fork",
      instances: 1,
      // server-plugins/exit-on-shutdown.ts exits 7 s after SIGTERM. pm2 waits a little longer before SIGKILL.
      kill_timeout: 8000,
      max_restarts: 20,
      restart_delay: 2000,
      env: {
        NODE_ENV: "production",
        PORT: "3020",
        // Only Caddy on the same host reaches the app.
        HOST: "127.0.0.1",
      },
    },
  ],
};
