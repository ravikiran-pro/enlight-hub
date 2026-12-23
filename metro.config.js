const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('wasm');

// Browser preview only: replace expo-sqlite with an in-memory sql.js shim (see preview-web/).
// Normal builds are untouched because the flag is not set.
if (process.env.RETURN_WEB_PREVIEW === '1') {
  const original = config.resolver.resolveRequest;
  const shim = path.join(__dirname, 'preview-web', 'sqlite-shim.js');
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    if (moduleName === 'expo-sqlite') return { type: 'sourceFile', filePath: shim };
    if (original) return original(context, moduleName, platform);
    return context.resolveRequest(context, moduleName, platform);
  };
}

module.exports = config;
