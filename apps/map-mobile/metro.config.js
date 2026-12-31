// The shared navigation package lives outside this app. Metro must watch it and resolve
// its imports from this app's node_modules.
const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.watchFolders = [
  path.resolve(__dirname, "../../packages/map-nav"),
  path.resolve(__dirname, "../../packages/phone-report"),
  path.resolve(__dirname, "../../packages/sdk/src"),
];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, "node_modules")];
module.exports = config;
