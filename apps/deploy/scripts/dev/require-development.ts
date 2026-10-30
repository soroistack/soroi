// Dev seeds write fake servers, apps and backups. They must never touch a production database.
export function requireDevelopment(appEnv: string) {
  if (appEnv !== "development") {
    throw new Error("This seed runs only with APP_ENV=development.");
  }
}
