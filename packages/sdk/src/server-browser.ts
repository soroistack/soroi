// Bundlers pick this file for browser builds, so a server import fails loudly instead of shipping the secret key.
throw new Error(
  "@soroi/sdk/server is for server code. In the browser, use createSoroi from @soroi/sdk/client with the public key.",
);
