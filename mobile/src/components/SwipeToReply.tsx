import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';

const MAX = 80; // how far the bubble can be dragged
const TRIGGER = 56; // drag past this to reply

/**
 * Swipe a message to the right to reply (like WhatsApp).
 * - activeOffsetX: only starts after a clear horizontal move, so vertical scrolling still works
 * - failOffsetY: cancels if the finger moves vertically first
 * - The drag runs on the UI thread (worklets); only the final "reply" call hops to JS via scheduleOnRN.
 */
export function SwipeToReply({ children, onReply, enabled = true }: { children: ReactNode; onReply: () => void; enabled?: boolean }) {
  const t = useTheme();
  const x = useSharedValue(0);

  const pan = usePanGesture({
    enabled,
    activeOffsetX: 12,
    failOffsetY: [-12, 12],
    onUpdate: (e) => {
      'worklet';
      // Resistance: the further you drag, the slower it moves.
      x.value = Math.max(0, Math.min(MAX, e.translationX * 0.6));
    },
    onDeactivate: () => {
      'worklet';
      if (x.value >= TRIGGER) scheduleOnRN(onReply);
      x.value = withSpring(0, { damping: 18, stiffness: 220 });
    },
  });

  const bubbleStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const iconStyle = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, [0, TRIGGER], [0, 1], 'clamp'),
    transform: [{ scale: interpolate(x.value, [0, TRIGGER, MAX], [0.5, 1, 1.15], 'clamp') }],
  }));

  return (
    <View>
      <Animated.View style={[styles.icon, iconStyle]} pointerEvents="none">
        <Ionicons name="arrow-undo" size={20} color={t.primary} />
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={bubbleStyle}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { position: 'absolute', left: 16, top: 0, bottom: 0, justifyContent: 'center' },
});
