import Constants from 'expo-constants';

/**
 * Where the backend lives.
 * 1. EXPO_PUBLIC_API_URL in mobile/.env wins (e.g. a deployed server).
 * 2. In development, reuse the IP of the computer running `expo start`, so a real
 *    phone on the same Wi-Fi reaches the backend without editing any config.
 */
function resolveApiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, '');

  const hostUri = Constants.expoConfig?.hostUri; // e.g. "192.168.1.5:8081"
  const host = hostUri?.split(':')[0];
  return `http://${host ?? 'localhost'}:4100`;
}

export const API_URL = resolveApiUrl();
