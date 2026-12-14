import { useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { emitTyping } from '../sync/realtime';
import { useTheme } from '../theme';
import type { Message } from '../types';

interface Props {
  conversationId: string;
  replyTo: Message | null;
  replyAuthor: string;
  onCancelReply: () => void;
  onSendText: (text: string) => void;
  onSendImage: (image: ImagePicker.ImagePickerAsset) => void;
}

const TYPING_IDLE_MS = 2500;

/** Bottom padding: clear the phone's navigation bar, but not when the keyboard is already covering it. */
function useBottomInset() {
  const { bottom } = useSafeAreaInsets();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return keyboardOpen ? 0 : bottom;
}

export function Composer({ conversationId, replyTo, replyAuthor, onCancelReply, onSendText, onSendImage }: Props) {
  const t = useTheme();
  const bottomInset = useBottomInset();
  const [text, setText] = useState('');
  const typingRef = useRef(false);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  // Tell the other person "typing…" at most once, then "stopped" after a short pause.
  function onChange(value: string) {
    setText(value);
    if (!typingRef.current && value.length > 0) {
      typingRef.current = true;
      emitTyping(conversationId, true);
    }
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(stopTyping, TYPING_IDLE_MS);
  }

  function stopTyping() {
    if (typingRef.current) emitTyping(conversationId, false);
    typingRef.current = false;
  }

  useEffect(() => () => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    stopTyping();
  }, []);

  // Focus the input when the user picks a message to reply to.
  useEffect(() => {
    if (replyTo) inputRef.current?.focus();
  }, [replyTo]);

  function send() {
    const value = text.trim();
    if (!value) return;
    onSendText(value);
    setText('');
    stopTyping();
  }

  async function pick(source: 'camera' | 'library') {
    const perm = source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', `Allow ${source === 'camera' ? 'camera' : 'photo'} access in Settings to send photos.`);
      return;
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7, allowsEditing: false };
    const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (!result.canceled && result.assets[0]) onSendImage(result.assets[0]);
  }

  function attach() {
    Alert.alert('Send a photo', undefined, [
      { text: 'Take photo', onPress: () => void pick('camera') },
      { text: 'Choose from gallery', onPress: () => void pick('library') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  const canSend = text.trim().length > 0;

  return (
    <View style={[styles.wrap, { backgroundColor: t.card, borderTopColor: t.border, paddingBottom: 8 + bottomInset }]}>
      {replyTo && (
        <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={[styles.reply, { borderLeftColor: t.primary, backgroundColor: t.bg }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.primary, fontWeight: '700', fontSize: 12 }}>Replying to {replyAuthor}</Text>
            <Text style={{ color: t.muted }} numberOfLines={1}>{replyTo.type === 'image' ? '📷 Photo' : replyTo.text}</Text>
          </View>
          <Pressable onPress={onCancelReply} hitSlop={10} accessibilityLabel="Cancel reply">
            <Ionicons name="close" size={20} color={t.muted} />
          </Pressable>
        </Animated.View>
      )}
      <View style={styles.row}>
        <Pressable onPress={attach} hitSlop={8} style={styles.iconBtn} accessibilityLabel="Attach photo">
          <Ionicons name="image-outline" size={26} color={t.primary} />
        </Pressable>
        <TextInput
          ref={inputRef}
          value={text}
          onChangeText={onChange}
          placeholder="Message"
          placeholderTextColor={t.muted}
          multiline
          maxLength={4000}
          style={[styles.input, { color: t.text, backgroundColor: t.bg, borderColor: t.border }]}
        />
        <Pressable
          onPress={send}
          disabled={!canSend}
          style={[styles.send, { backgroundColor: canSend ? t.primary : t.border }]}
          accessibilityLabel="Send message"
        >
          <Ionicons name="send" size={18} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 8, paddingTop: 8, paddingBottom: 8, gap: 8 },
  reply: { flexDirection: 'row', alignItems: 'center', gap: 8, borderLeftWidth: 3, borderRadius: 8, padding: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  iconBtn: { paddingBottom: 8, paddingHorizontal: 4 },
  input: { flex: 1, maxHeight: 120, minHeight: 42, borderWidth: 1, borderRadius: 21, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, fontSize: 16 },
  send: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
});
