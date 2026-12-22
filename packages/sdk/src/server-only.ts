// Bundlers pick this file for @soroi/sdk/email and @soroi/sdk/issues in browser builds. Both need the secret key.
throw new Error(
  "@soroi/sdk/email and @soroi/sdk/issues are for server code: they need the secret key.",
);
