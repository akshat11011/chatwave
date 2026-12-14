import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useTheme } from '../theme';

/** One bouncing dot. Each dot starts a little later than the previous one ("wave" effect). */
function Dot({ delay }: { delay: number }) {
  const t = useTheme();
  const y = useSharedValue(0);

  useEffect(() => {
    // Runs on the UI thread: smooth even if JavaScript is busy.
    y.value = withDelay(
      delay,
      withRepeat(withSequence(withTiming(-5, { duration: 250 }), withTiming(0, { duration: 250 })), -1),
    );
  }, [delay, y]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={[styles.dot, { backgroundColor: t.muted }, style]} />;
}

export function TypingDots() {
  const t = useTheme();
  return (
    <View style={[styles.bubble, { backgroundColor: t.card, borderColor: t.border }]} accessibilityLabel="Typing">
      <Dot delay={0} />
      <Dot delay={150} />
      <Dot delay={300} />
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    flexDirection: 'row', gap: 5, alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 14,
    borderRadius: 18, borderBottomLeftRadius: 4, borderWidth: 1, marginHorizontal: 12, marginVertical: 4,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
