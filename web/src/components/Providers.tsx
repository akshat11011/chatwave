'use client';

import { useEffect, useState } from 'react';
import { Provider } from 'react-redux';
import { makeStore, type AppStore } from '@/store';
import { bootstrap, flushPending, loadConversations } from '@/store/actions';

/** Client-side app state: Redux store + session start-up + network listeners. */
export function Providers({ children }: { children: React.ReactNode }) {
  // One store per browser tab (created lazily, never shared between server requests).
  const [store] = useState<AppStore>(makeStore);

  useEffect(() => {
    void store.dispatch(bootstrap());

    // Back online → send anything that was waiting, and refresh the list.
    const onOnline = () => {
      void store.dispatch(flushPending());
      void store.dispatch(loadConversations());
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [store]);

  return <Provider store={store}>{children}</Provider>;
}
