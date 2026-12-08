const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');
const config = getDefaultConfig(__dirname);
const STUB = ['expo-sqlite', 'expo-file-system', 'expo-file-system/legacy', 'expo-image-manipulator',
  'expo-local-authentication', 'expo-sharing', 'expo-store-review', 'expo-text-extractor', 'expo-updates',
  'react-native-document-scanner-plugin', 'react-native-purchases', 'react-native-purchases-ui',
  'expo-mail-composer', 'expo-print'];
const orig = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  if (platform === 'web' && STUB.includes(name)) return { type: 'sourceFile', filePath: path.join(__dirname, 'stub-native.js') };
  return orig ? orig(context, name, platform) : context.resolveRequest(context, name, platform);
};
module.exports = config;
