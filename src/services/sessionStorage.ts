import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '../types/auth';

const TOKEN_KEY = '@sheetforge/token';
const REFRESH_KEY = '@sheetforge/refresh_token';
const USER_KEY = '@sheetforge/user';

export interface StoredSession {
  token: string;
  refreshToken: string;
  user: User;
}

export const sessionStorage = {
  async save(session: StoredSession): Promise<void> {
    await AsyncStorage.multiSet([
      [TOKEN_KEY, session.token],
      [REFRESH_KEY, session.refreshToken],
      [USER_KEY, JSON.stringify(session.user)],
    ]);
  },

  async load(): Promise<StoredSession | null> {
    const [[, token], [, refreshToken], [, userJson]] =
      await AsyncStorage.multiGet([TOKEN_KEY, REFRESH_KEY, USER_KEY]);
    if (!token || !userJson) return null;
    try {
      return {
        token,
        refreshToken: refreshToken ?? '',
        user: JSON.parse(userJson) as User,
      };
    } catch {
      return null;
    }
  },

  async clear(): Promise<void> {
    await AsyncStorage.multiRemove([TOKEN_KEY, REFRESH_KEY, USER_KEY]);
  },
};
