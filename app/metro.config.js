const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Avoid macOS Watchman "Operation not permitted" errors when running inside ~/Downloads
config.resolver.useWatchman = false;

module.exports = config;
