const projectId = process.env.EXPO_PUBLIC_PROJECT_ID
module.exports = {
  name: 'FuelGo',
  slug: 'fuelgo',
  version: '1.0.0',
  scheme: 'fuelgo',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  ios: { bundleIdentifier: 'lk.fuelgo.mobile', supportsTablet: true },
  android: {
    package: 'lk.fuelgo.mobile',
    googleServicesFile: process.env.GOOGLE_SERVICES_FILE,
    config: { googleMaps: { apiKey: process.env.GOOGLE_MAPS_ANDROID_KEY } },
  },
  extra: { eas: { projectId } },
  plugins: [
    'expo-secure-store',
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'Use your position to choose a delivery address or share an active delivery.',
      },
    ],
    'expo-notifications',
  ],
}
