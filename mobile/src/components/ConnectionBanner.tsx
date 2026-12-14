import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppSelector } from '../store';
import { useTheme } from '../theme';

/** Shown when offline or when the live connection to the server drops. */
export function ConnectionBanner() {
  const t = useTheme();
  const { online, live } = useAppSelector((s) => s.connection);
  if (online && live) return null;
  return (
    <View style={[styles.banner, { backgroundColor: t.warn }]} accessibilityLiveRegion="polite">
      <Ionicons name={online ? 'sync' : 'cloud-offline'} size={15} color="#fff" />
      <Text style={styles.text}>{online ? 'Connecting…' : 'Offline: messages will send when you reconnect'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 6 },
  text: { color: '#fff', fontSize: 13, fontWeight: '600' },
});
