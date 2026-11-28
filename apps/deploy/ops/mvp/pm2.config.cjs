// pm2 app for Dokkr on its app server (root, nvm, the agent's Caddy in front). ops/mvp/deploy.sh starts it.
// DOKKR_NODE is the Node 22 binary from nvm.
const path = require("node:path");

const root = path.resolve(__dirname, "../..");

module.exports = {
  apps: [
    {
      name: "dokkr",
      cwd: root,
      script: ".output/server/index.mjs",
      interpreter: process.env.DOKKR_NODE || "node",
      node_args: ["--env-file=.env"],
      // One process: rate limiters, auth rate limits and live subscriptions live in memory.
      exec_mode: "fork",
      instances: 1,
      kill_timeout: 8000,
      max_restarts: 20,
      restart_delay: 2000,
      env: {
        NODE_ENV: "production",
        PORT: "3009",
        // Only Caddy on the same host reaches the app.
        HOST: "127.0.0.1",
      },
    },
  ],
};
