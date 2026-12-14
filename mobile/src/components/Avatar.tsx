import { StyleSheet, Text, View } from 'react-native';
import { initials } from '../lib/format';
import { useTheme } from '../theme';

export function Avatar({ name, color, size = 48, online }: { name: string; color: string; size?: number; online?: boolean }) {
  const t = useTheme();
  const dot = Math.max(10, size * 0.26);
  return (
    <View style={{ width: size, height: size }} accessibilityLabel={`${name}${online ? ', online' : ''}`}>
      <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: color }]}>
        <Text style={[styles.text, { fontSize: size * 0.38 }]}>{initials(name)}</Text>
      </View>
      {online && (
        <View
          testID="online-dot"
          style={[styles.dot, { width: dot, height: dot, borderRadius: dot / 2, backgroundColor: t.income, borderColor: t.bg }]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
  text: { color: '#fff', fontWeight: '700' },
  dot: { position: 'absolute', right: 0, bottom: 0, borderWidth: 2 },
});
