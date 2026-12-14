import * as SecureStore from 'expo-secure-store';
import type { User } from '../types';

/**
 * The JWT is stored in the phone's encrypted keychain/keystore (not plain AsyncStorage),
 * because anyone with the token can act as the user.
 */
const TOKEN_KEY = 'chatwave.token';
const USER_KEY = 'chatwave.user';

export async function saveSession(token: string, user: User) {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
}

export async function loadSession(): Promise<{ token: string; user: User } | null> {
  const [token, user] = await Promise.all([SecureStore.getItemAsync(TOKEN_KEY), SecureStore.getItemAsync(USER_KEY)]);
  if (!token || !user) return null;
  try {
    return { token, user: JSON.parse(user) as User };
  } catch {
    return null;
  }
}

export async function clearSession() {
  await Promise.all([SecureStore.deleteItemAsync(TOKEN_KEY), SecureStore.deleteItemAsync(USER_KEY)]);
}
