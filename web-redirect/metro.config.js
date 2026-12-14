// Resolve expo / expo-router from the main app's node_modules (one folder up).
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const config = getDefaultConfig(__dirname);
const repoRoot = path.resolve(__dirname, '..');
config.watchFolders = [repoRoot];
config.resolver.nodeModulesPaths = [path.join(repoRoot, 'node_modules')];
module.exports = config;
