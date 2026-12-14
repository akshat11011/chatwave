import { useEffect } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Provider } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import NetInfo from '@react-native-community/netinfo';
import { onlineChanged, store, useAppDispatch, useAppSelector } from '@/store';
import { bootstrap, flushOutbox, loadConversations } from '@/store/actions';
import { useTheme } from '@/theme';

export default function RootLayout() {
  return (
    // Required once at the root so gestures (swipe-to-reply) work anywhere in the app.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Provider store={store}>
        <SafeAreaProvider>
          <RootNavigator />
        </SafeAreaProvider>
      </Provider>
    </GestureHandlerRootView>
  );
}

function RootNavigator() {
  const dispatch = useAppDispatch();
  const status = useAppSelector((s) => s.auth.status);
  const t = useTheme();

  useEffect(() => {
    void dispatch(bootstrap());
  }, [dispatch]);

  // Back online → send everything waiting in the outbox.
  useEffect(
    () =>
      NetInfo.addEventListener((state) => {
        const online = state.isConnected === true && state.isInternetReachable !== false;
        const wasOnline = store.getState().connection.online;
        dispatch(onlineChanged(online));
        if (online && !wasOnline) void dispatch(flushOutbox());
      }),
    [dispatch],
  );

  // Returning to the app → refresh the chat list (we may have missed events in the background).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && store.getState().auth.status === 'signedIn') {
        void dispatch(loadConversations());
        void dispatch(flushOutbox());
      }
    });
    return () => sub.remove();
  }, [dispatch]);

  if (status === 'checking') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}>
        <ActivityIndicator size="large" color={t.primary} />
      </View>
    );
  }

  const signedIn = status === 'signedIn';
  return (
    <>
      <StatusBar style={t.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: t.card },
          headerTintColor: t.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: t.bg },
        }}
      >
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="index" options={{ title: 'Chats' }} />
          <Stack.Screen name="chat/[id]" options={{ title: '' }} />
          <Stack.Screen name="new-chat" options={{ presentation: 'modal', title: 'New chat' }} />
          <Stack.Screen name="profile" options={{ title: 'Profile' }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
