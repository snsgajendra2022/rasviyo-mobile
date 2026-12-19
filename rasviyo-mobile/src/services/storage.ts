import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export async function setSecureItem(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      await AsyncStorage.setItem(`secure_${key}`, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  } catch {
    await AsyncStorage.setItem(`secure_${key}`, value).catch(() => {});
  }
}

export async function getSecureItem(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      return await AsyncStorage.getItem(`secure_${key}`);
    }
    return await SecureStore.getItemAsync(key);
  } catch {
    return AsyncStorage.getItem(`secure_${key}`).catch(() => null);
  }
}

export async function deleteSecureItem(key: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      await AsyncStorage.removeItem(`secure_${key}`);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  } catch {
    await AsyncStorage.removeItem(`secure_${key}`).catch(() => {});
  }
}

export const storage = {
  getItem: async (key: string) => AsyncStorage.getItem(key).catch(() => null),
  setItem: async (key: string, value: string) => AsyncStorage.setItem(key, value).catch(() => {}),
  removeItem: async (key: string) => AsyncStorage.removeItem(key).catch(() => {}),
};
