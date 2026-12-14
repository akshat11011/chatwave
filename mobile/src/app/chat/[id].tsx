import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, StyleSheet, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useAppDispatch, useAppSelector } from '@/store';
import { chatActions } from '@/store/chatSlice';
import { discardMessage, loadMessages, markRead, retryMessage, sendImage, sendText } from '@/store/actions';
import { buildChatItems, lastSeenLabel, type ChatItem } from '@/lib/format';
import { useTheme } from '@/theme';
import { Avatar } from '@/components/Avatar';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { Composer } from '@/components/Composer';
import { MessageBubble } from '@/components/MessageBubble';
import { TypingDots } from '@/components/TypingDots';
import type { Message } from '@/types';

export default function ChatScreen() {
  const t = useTheme();
  const dispatch = useAppDispatch();
  const headerHeight = useHeaderHeight();
  const { id } = useLocalSearchParams<{ id: string }>();
  const myId = useAppSelector((s) => s.auth.user?.id);
  const conv = useAppSelector((s) => s.chat.conversations[id]);
  const thread = useAppSelector((s) => s.chat.threads[id]);
  const typing = useAppSelector((s) => !!s.chat.typing[id]);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const openedAt = useRef(new Date().toISOString()).current; // messages newer than this animate in

  // Mark this chat as "on screen" (so new messages count as read, not unread).
  useEffect(() => {
    dispatch(chatActions.activeConversationChanged(id));
    void dispatch(loadMessages(id)).then(() => dispatch(markRead(id)));
    return () => {
      dispatch(chatActions.activeConversationChanged(null));
    };
  }, [dispatch, id]);

  const messages = useMemo(() => (thread ? thread.keys.map((k) => thread.byKey[k]) : []), [thread]);
  const items = useMemo(() => buildChatItems(messages), [messages]);
  const other = conv?.otherUser;
  const authorName = useCallback((senderId: string) => (senderId === myId ? 'You' : other?.name ?? ''), [myId, other?.name]);

  const onReply = useCallback((m: Message) => setReplyTo(m), []);
  const onPressFailed = useCallback(
    (m: Message) =>
      Alert.alert('Message not sent', undefined, [
        { text: 'Retry', onPress: () => void dispatch(retryMessage(m)) },
        { text: 'Remove', style: 'destructive', onPress: () => void dispatch(discardMessage(m)) },
        { text: 'Cancel', style: 'cancel' },
      ]),
    [dispatch],
  );

  const renderItem = useCallback(
    ({ item }: { item: ChatItem }) => {
      if (item.kind === 'day') {
        return (
          <View style={[styles.day, { backgroundColor: t.card, borderColor: t.border }]}>
            <Text style={{ color: t.muted, fontSize: 12, fontWeight: '600' }}>{item.label}</Text>
          </View>
        );
      }
      const m = item.message;
      return (
        <MessageBubble
          message={m}
          mine={m.senderId === myId}
          firstInGroup={item.firstInGroup}
          animate={m.createdAt > openedAt}
          replyAuthor={m.replyTo ? authorName(m.replyTo.senderId) : undefined}
          onReply={onReply}
          onPressFailed={onPressFailed}
        />
      );
    },
    [t, myId, openedAt, authorName, onReply, onPressFailed],
  );

  const reply = replyTo?.id
    ? { messageId: replyTo.id, text: replyTo.text, type: replyTo.type, senderId: replyTo.senderId }
    : null;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      // Android is edge-to-edge in SDK 58: the window no longer resizes for the keyboard,
      // so we pad on both platforms and offset by the header above us.
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
    >
      <Stack.Screen
        options={{
          headerTitle: () =>
            other ? (
              <View style={styles.header}>
                <Avatar name={other.name} color={other.avatarColor} size={36} online={other.online} />
                <View>
                  <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{other.name}</Text>
                  <Text style={{ color: typing ? t.primary : t.muted, fontSize: 12 }}>
                    {typing ? 'typing…' : lastSeenLabel(other.online, other.lastSeen)}
                  </Text>
                </View>
              </View>
            ) : null,
        }}
      />
      <ConnectionBanner />

      {/* Inverted list: newest at the bottom, and scrolling UP loads older messages (infinite scroll). */}
      <FlatList
        inverted
        data={items}
        keyExtractor={(i) => i.key}
        renderItem={renderItem}
        onEndReached={() => void dispatch(loadMessages(id, true))}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={typing ? <TypingDots /> : undefined}
        ListFooterComponent={
          thread?.loadingOlder ? (
            <ActivityIndicator style={{ margin: 16 }} color={t.primary} />
          ) : thread && !thread.hasMore && messages.length > 0 ? (
            <Text style={[styles.start, { color: t.muted }]}>This is the start of your chat with {other?.name}</Text>
          ) : undefined
        }
        ListEmptyComponent={
          thread?.loaded ? (
            <Text style={[styles.start, { color: t.muted, transform: [{ scaleY: -1 }] }]}>No messages yet. Say hi 👋</Text>
          ) : (
            <ActivityIndicator style={{ margin: 24 }} color={t.primary} />
          )
        }
        contentContainerStyle={{ paddingVertical: 8 }}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        maxToRenderPerBatch={15}
        windowSize={11}
      />

      <Composer
        conversationId={id}
        replyTo={replyTo}
        replyAuthor={replyTo ? authorName(replyTo.senderId) : ''}
        onCancelReply={() => setReplyTo(null)}
        onSendText={(text) => {
          void dispatch(sendText(id, text, reply));
          setReplyTo(null);
        }}
        onSendImage={(asset) => {
          void dispatch(sendImage(id, asset, reply));
          setReplyTo(null);
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  day: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, borderWidth: 1, marginVertical: 10 },
  start: { textAlign: 'center', padding: 16, fontSize: 13 },
});
