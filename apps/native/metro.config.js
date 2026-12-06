const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const sharedRoot = path.resolve(projectRoot, "../../packages/shared");

const config = getDefaultConfig(projectRoot);
config.watchFolders = [sharedRoot];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, "node_modules")];

const upstream = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const rewritten =
    moduleName.endsWith(".ts") && !moduleName.endsWith(".d.ts") ? moduleName.slice(0, -3) : moduleName;
  if (typeof upstream === "function") return upstream(context, rewritten, platform);
  return context.resolveRequest(context, rewritten, platform);
};

module.exports = config;
