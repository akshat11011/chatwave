import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import chatReducer from './chatSlice';
import type { User } from '../types';

interface AuthState {
  status: 'checking' | 'signedOut' | 'signedIn';
  token: string | null;
  user: User | null;
}

export const authSlice = createSlice({
  name: 'auth',
  initialState: { status: 'checking', token: null, user: null } as AuthState,
  reducers: {
    signedIn: (_s, a: PayloadAction<{ token: string; user: User }>): AuthState => ({ status: 'signedIn', ...a.payload }),
    signedOut: (): AuthState => ({ status: 'signedOut', token: null, user: null }),
  },
});

export type ThemePref = 'system' | 'light' | 'dark';

export const settingsSlice = createSlice({
  name: 'settings',
  initialState: { theme: 'system' as ThemePref },
  reducers: { themeChanged: (s, a: PayloadAction<ThemePref>) => void (s.theme = a.payload) },
});

export const connectionSlice = createSlice({
  name: 'connection',
  initialState: { online: true, live: false },
  reducers: {
    onlineChanged: (s, a: PayloadAction<boolean>) => void (s.online = a.payload),
    liveChanged: (s, a: PayloadAction<boolean>) => void (s.live = a.payload),
  },
});

export function makeStore() {
  return configureStore({
    reducer: {
      auth: authSlice.reducer,
      chat: chatReducer,
      settings: settingsSlice.reducer,
      connection: connectionSlice.reducer,
    },
  });
}

export const store = makeStore();

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();

export const { signedIn, signedOut } = authSlice.actions;
export const { themeChanged } = settingsSlice.actions;
export const { onlineChanged, liveChanged } = connectionSlice.actions;
