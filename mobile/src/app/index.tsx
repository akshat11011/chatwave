import { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAppDispatch, useAppSelector } from '@/store';
import { loadConversations } from '@/store/actions';
import { sortConversations } from '@/store/chatSlice';
import { listTime } from '@/lib/format';
import { useTheme } from '@/theme';
import { Avatar } from '@/components/Avatar';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { Button, Empty } from '@/components/ui';
import type { Conversation } from '@/types';

const ROW_HEIGHT = 76;

export default function ChatsScreen() {
  const t = useTheme();
  const dispatch = useAppDispatch();
  const conversations = useAppSelector((s) => s.chat.conversations);
  const loaded = useAppSelector((s) => s.chat.conversationsLoaded);
  const typing = useAppSelector((s) => s.chat.typing);
  const myId = useAppSelector((s) => s.auth.user?.id);
  const [refreshing, setRefreshing] = useState(false);

  const data = useMemo(() => sortConversations(conversations), [conversations]);
  const open = useCallback((c: Conversation) => router.push({ pathname: '/chat/[id]', params: { id: c.id } }), []);

  async function refresh() {
    setRefreshing(true);
    await dispatch(loadConversations());
    setRefreshing(false);
  }

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 18 }}>
              <Pressable onPress={() => router.push('/new-chat')} hitSlop={10} accessibilityLabel="New chat">
                <Ionicons name="create-outline" size={24} color={t.primary} />
              </Pressable>
              <Pressable onPress={() => router.push('/profile')} hitSlop={10} accessibilityLabel="Profile">
                <Ionicons name="person-circle-outline" size={26} color={t.primary} />
              </Pressable>
            </View>
          ),
        }}
      />
      <ConnectionBanner />
      <FlatList
        data={data}
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => <ChatRow conv={item} myId={myId} typing={!!typing[item.id]} onPress={open} />}
        getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.primary} />}
        ListEmptyComponent={
          loaded ? (
            <View style={{ padding: 24, gap: 16 }}>
              <Empty icon="chatbubbles-outline" text="No chats yet. Find someone by name or email to start one." />
              <Button title="Start a chat" icon="create-outline" onPress={() => router.push('/new-chat')} />
            </View>
          ) : undefined
        }
      />
    </View>
  );
}

const ChatRow = memo(function ChatRow({ conv, myId, typing, onPress }: { conv: Conversation; myId?: string; typing: boolean; onPress: (c: Conversation) => void }) {
  const t = useTheme();
  const last = conv.lastMessage;
  const preview = typing ? 'typing…' : last ? `${last.senderId === myId ? 'You: ' : ''}${last.text}` : 'Say hi 👋';
  return (
    <Pressable
      onPress={() => onPress(conv)}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? t.border : 'transparent' }]}
      accessibilityLabel={`Chat with ${conv.otherUser.name}${conv.unreadCount ? `, ${conv.unreadCount} unread` : ''}`}
    >
      <Avatar name={conv.otherUser.name} color={conv.otherUser.avatarColor} online={conv.otherUser.online} />
      <View style={[styles.body, { borderBottomColor: t.border }]}>
        <View style={styles.line}>
          <Text style={[styles.name, { color: t.text }]} numberOfLines={1}>{conv.otherUser.name}</Text>
          {last && (
            <Text style={{ color: conv.unreadCount ? t.primary : t.muted, fontSize: 12 }}>{listTime(last.createdAt)}</Text>
          )}
        </View>
        <View style={styles.line}>
          <Text style={{ color: typing ? t.primary : t.muted, flex: 1, fontStyle: typing ? 'italic' : 'normal' }} numberOfLines={1}>
            {preview}
          </Text>
          {conv.unreadCount > 0 && (
            <View style={[styles.badge, { backgroundColor: t.primary }]}>
              <Text style={styles.badgeText}>{conv.unreadCount > 99 ? '99+' : conv.unreadCount}</Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { height: ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', paddingLeft: 16, gap: 12 },
  body: { flex: 1, height: '100%', justifyContent: 'center', gap: 4, paddingRight: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { fontSize: 16, fontWeight: '700', flex: 1 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
});
