import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { API_URL } from '../lib/config';
import { formatTime } from '../lib/format';
import { useTheme } from '../theme';
import { SwipeToReply } from './SwipeToReply';
import type { Message } from '../types';

interface Props {
  message: Message;
  mine: boolean;
  firstInGroup: boolean;
  animate: boolean; // only messages that arrive while the chat is open slide in
  replyAuthor?: string;
  onReply: (m: Message) => void;
  onPressFailed: (m: Message) => void;
}

const MAX_IMAGE = 230;

function StatusIcon({ message }: { message: Message }) {
  const t = useTheme();
  if (message.status === 'failed') return <Ionicons name="alert-circle" size={14} color={t.expense} accessibilityLabel="Not sent" />;
  if (message.status === 'sending') return <Ionicons name="time-outline" size={13} color="#ffffffaa" accessibilityLabel="Sending" />;
  if (message.readAt) return <Ionicons name="checkmark-done" size={15} color="#7dd3fc" accessibilityLabel="Read" />;
  return <Ionicons name="checkmark" size={15} color="#ffffffaa" accessibilityLabel="Sent" />;
}

function MessageBubbleBase({ message: m, mine, firstInGroup, animate, replyAuthor, onReply, onPressFailed }: Props) {
  const t = useTheme();
  const bg = mine ? t.primary : t.card;
  const fg = mine ? '#fff' : t.text;
  const meta = mine ? '#ffffffaa' : t.muted;

  const ratio = m.image && m.image.width > 0 && m.image.height > 0 ? m.image.width / m.image.height : 4 / 3;
  const imgW = ratio >= 1 ? MAX_IMAGE : MAX_IMAGE * ratio;
  const imgH = imgW / ratio;
  const imageSource = m.localUri ?? (m.image?.url ? `${API_URL}${m.image.url}` : undefined);

  const bubble = (
    <Pressable
      disabled={m.status !== 'failed'}
      onPress={() => onPressFailed(m)}
      style={[
        styles.bubble,
        mine ? styles.mine : styles.theirs,
        { backgroundColor: bg, borderColor: mine ? bg : t.border },
        firstInGroup && (mine ? styles.mineTail : styles.theirsTail),
        m.type === 'image' && styles.imageBubble,
      ]}
      accessibilityLabel={`${mine ? 'You' : 'They'}: ${m.type === 'image' ? 'photo' : m.text}`}
    >
      {m.replyTo && (
        <View style={[styles.reply, { borderLeftColor: mine ? '#fff' : t.primary, backgroundColor: mine ? '#ffffff22' : t.bg }]}>
          <Text style={{ color: mine ? '#fff' : t.primary, fontWeight: '700', fontSize: 12 }}>{replyAuthor ?? 'Reply'}</Text>
          <Text style={{ color: fg, opacity: 0.8, fontSize: 13 }} numberOfLines={2}>
            {m.replyTo.type === 'image' ? '📷 Photo' : m.replyTo.text}
          </Text>
        </View>
      )}

      {m.type === 'image' && imageSource ? (
        <Image
          source={imageSource}
          style={{ width: imgW, height: imgH, borderRadius: 14 }}
          contentFit="cover"
          transition={200}
          accessibilityLabel="Photo"
        />
      ) : null}

      {m.text ? <Text style={[styles.text, { color: fg }, m.type === 'image' && { paddingHorizontal: 6, paddingTop: 6 }]}>{m.text}</Text> : null}

      <View style={[styles.meta, m.type === 'image' && styles.metaOnImage]}>
        <Text style={{ color: m.type === 'image' ? '#fff' : meta, fontSize: 11 }}>{formatTime(m.createdAt)}</Text>
        {mine && <StatusIcon message={m} />}
      </View>
    </Pressable>
  );

  return (
    <Animated.View entering={animate ? FadeInDown.duration(220) : undefined} style={{ marginTop: firstInGroup ? 8 : 2 }}>
      <SwipeToReply onReply={() => onReply(m)} enabled={m.id !== null}>
        {bubble}
      </SwipeToReply>
      {m.status === 'failed' && (
        <Text style={[styles.failed, { color: t.expense }]}>Not sent. Tap to retry or remove</Text>
      )}
    </Animated.View>
  );
}

/** memo: typing in the composer or new messages elsewhere don't re-render every bubble. */
export const MessageBubble = memo(MessageBubbleBase);

const styles = StyleSheet.create({
  bubble: { maxWidth: '80%', borderRadius: 18, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, marginHorizontal: 12 },
  mine: { alignSelf: 'flex-end' },
  theirs: { alignSelf: 'flex-start' },
  mineTail: { borderBottomRightRadius: 4 },
  theirsTail: { borderBottomLeftRadius: 4 },
  imageBubble: { padding: 4 },
  text: { fontSize: 16, lineHeight: 21 },
  meta: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 4, marginTop: 2 },
  metaOnImage: {
    position: 'absolute', right: 10, bottom: 8, backgroundColor: '#00000055', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2,
  },
  reply: { borderLeftWidth: 3, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, marginBottom: 6 },
  failed: { alignSelf: 'flex-end', fontSize: 12, marginRight: 14, marginTop: 2 },
});
