import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Armazenamento cifrado (Android Keystore / iOS Keychain). Na web, usada só em
 * desenvolvimento, os valores ficam apenas em memória: navegador não tem equivalente seguro.
 */
const memory = new Map<string, string>();
const web = Platform.OS === 'web';

export type SecureKey = 'geminiKey' | 'visionKey' | 'braveKey' | 'transparencyKey' | 'datajudKey' | 'hibpKey' | 'dbKey' | 'basesKey';

export const secure = {
  get: async (key: SecureKey): Promise<string | null> =>
    web ? (memory.get(key) ?? null) : SecureStore.getItemAsync(key),
  set: async (key: SecureKey, value: string): Promise<void> => {
    if (web) memory.set(key, value);
    else await SecureStore.setItemAsync(key, value, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  },
  remove: async (key: SecureKey): Promise<void> => {
    if (web) memory.delete(key);
    else await SecureStore.deleteItemAsync(key);
  },
};
