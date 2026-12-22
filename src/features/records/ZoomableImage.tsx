/**
 * Immagine con zoom a due dita, doppio tocco e trascinamento (RF-DOC-05 CA1). A dimensione normale
 * lo scorrimento laterale passa al file precedente o successivo.
 */
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

const MAX_SCALE = 6;
const SWIPE = 60;

export function ZoomableImage({
  uri,
  label,
  onSwipe,
}: {
  uri: string;
  label: string;
  onSwipe: (step: 1 | -1) => void;
}) {
  const scale = useSharedValue(1);
  const startScale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  const pinch = Gesture.Pinch()
    .onStart(() => {
      startScale.set(scale.get());
    })
    .onUpdate((g) => {
      scale.set(Math.min(MAX_SCALE, Math.max(1, startScale.get() * g.scale)));
    })
    .onEnd(() => {
      if (scale.get() <= 1.02) {
        scale.set(withTiming(1));
        x.set(withTiming(0));
        y.set(withTiming(0));
      }
    });
  const pan = Gesture.Pan()
    .onStart(() => {
      startX.set(x.get());
      startY.set(y.get());
    })
    .onUpdate((g) => {
      if (scale.get() <= 1) return;
      x.set(startX.get() + g.translationX);
      y.set(startY.get() + g.translationY);
    })
    .onEnd((g) => {
      if (scale.get() > 1 || Math.abs(g.translationX) < SWIPE) return;
      if (Math.abs(g.translationX) > Math.abs(g.translationY))
        scheduleOnRN(onSwipe, g.translationX < 0 ? 1 : -1);
    });
  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      scale.set(withTiming(scale.get() <= 1 ? 2.5 : 1));
      x.set(withTiming(0));
      y.set(withTiming(0));
    });

  const animated = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }],
  }));

  return (
    <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, doubleTap)}>
      <View style={styles.box}>
        <Animated.View style={[styles.fill, animated]}>
          <Image
            source={{ uri }}
            cachePolicy="none"
            contentFit="contain"
            accessibilityLabel={label}
            style={styles.fill}
          />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, overflow: 'hidden' },
  fill: { flex: 1 },
});
