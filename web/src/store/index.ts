import { combineReducers, configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import chat from './chatSlice';
import type { User } from '@/types';

interface AuthState {
  status: 'checking' | 'signedIn' | 'signedOut';
  token: string | null;
  user: User | null;
}

const authInitial: AuthState = { status: 'checking', token: null, user: null };

const authSlice = createSlice({
  name: 'auth',
  initialState: authInitial,
  reducers: {
    signedIn: (_s, a: PayloadAction<{ token: string; user: User }>): AuthState => ({ status: 'signedIn', ...a.payload }),
    signedOut: (): AuthState => ({ status: 'signedOut', token: null, user: null }),
  },
});

/** `live` = the WebSocket is connected. */
const connectionSlice = createSlice({
  name: 'connection',
  initialState: { live: false },
  reducers: {
    liveChanged(s, a: PayloadAction<boolean>) {
      s.live = a.payload;
    },
  },
});

export const { signedIn, signedOut } = authSlice.actions;
export const { liveChanged } = connectionSlice.actions;

const rootReducer = combineReducers({ auth: authSlice.reducer, connection: connectionSlice.reducer, chat });

export const makeStore = () => configureStore({ reducer: rootReducer });

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<typeof rootReducer>;
export type AppDispatch = AppStore['dispatch'];
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
