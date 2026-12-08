// MS-02: getSentryExpoConfig wraps expo's default Metro config and adds Debug IDs to every bundle, so the source maps
// uploaded after `eas update` (ci.yml, publish-update) match the stack traces of OTA bundles in Sentry.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const { withNativeWind } = require('nativewind/metro');

const config = getSentryExpoConfig(__dirname);

module.exports = withNativeWind(config, { input: './global.css' });
