import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useAppDispatch, useAppSelector } from '@/store';
import { openChatWith } from '@/store/actions';
import { request } from '@/lib/api';
import { useTheme } from '@/theme';
import { Avatar } from '@/components/Avatar';
import { Empty, Input } from '@/components/ui';
import type { User } from '@/types';

export default function NewChatScreen() {
  const t = useTheme();
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<(User & { online: boolean })[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [opening, setOpening] = useState<string | null>(null);

  // Debounced search; the cleanup ignores responses that arrive after a newer query.
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await request<{ items: (User & { online: boolean })[] }>(`/users/search?q=${encodeURIComponent(q)}`, { token });
        if (!cancelled) {
          setResults(res.items);
          setError('');
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Search failed');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, token]);

  async function start(user: User) {
    setOpening(user.id);
    try {
      const id = await dispatch(openChatWith(user.id));
      router.dismiss();
      router.push({ pathname: '/chat/[id]', params: { id } });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open chat');
      setOpening(null);
    }
  }

  return (
    <View style={{ flex: 1, padding: 16, gap: 12 }}>
      <Input placeholder="Search by name or email" value={query} onChangeText={setQuery} autoFocus autoCapitalize="none" autoCorrect={false} />
      {error ? <Text style={{ color: t.expense }}>{error}</Text> : null}
      {loading && <ActivityIndicator color={t.primary} />}
      <FlatList
        data={results}
        keyExtractor={(u) => u.id}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Pressable onPress={() => start(item)} style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]} disabled={opening !== null}>
            <Avatar name={item.name} color={item.avatarColor} online={item.online} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{item.name}</Text>
              <Text style={{ color: t.muted }}>{item.email}</Text>
            </View>
            {opening === item.id && <ActivityIndicator color={t.primary} />}
          </Pressable>
        )}
        ListEmptyComponent={query.trim() && !loading ? <Empty icon="search" text="No one found. Ask your friend to sign up first." /> : undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
});
