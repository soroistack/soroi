// Bundlers pick this file for soroi/email and soroi/issues in browser builds. Both need the secret key.
throw new Error(
  "soroi/email and soroi/issues are for server code: they need the secret key.",
);
