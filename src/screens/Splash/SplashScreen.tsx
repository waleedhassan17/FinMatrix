// ═══════════════════════════════════════════════════════
// FinMatrix — Splash
// ═══════════════════════════════════════════════════════
// The logo on the header navy while the app starts, then a short fade to the
// screen beneath. It used to be a three-and-a-half-second sequence of a glow,
// floating shapes, a green accent line and a "breathing" loader: a show the
// user had to sit through on every cold start and every sign-out.
//
// Rendered over the navigator by AppContainer, which removes it on onFinish.

import React, { useEffect, useState } from 'react';
import { Animated, Easing, StatusBar, StyleSheet, Text, View } from 'react-native';
import { THEME } from '../../utils/theme';
import { HEADER_BG } from '../../theme';
import BrandMark from '../../Custom-Components/BrandMark';

/** How long the logo holds before the fade, and the fade itself (ms). */
const HOLD = 700;
const FADE = 250;

interface SplashOverlayProps {
  onFinish: () => void;
}

const SplashOverlay: React.FC<SplashOverlayProps> = ({ onFinish }) => {
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const t = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 0,
        duration: FADE,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) onFinish();
      });
    }, HOLD);
    return () => clearTimeout(t);
    // onFinish is the shell's setter; the splash runs once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View style={[styles.root, { opacity }]} accessible accessibilityLabel="FinMatrix is starting">
      <StatusBar barStyle="light-content" backgroundColor={HEADER_BG} />
      <View style={styles.brand}>
        <BrandMark size={64} color={THEME.colors.neutral0} />
        <Text style={styles.wordmark}>FinMatrix</Text>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: HEADER_BG,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  brand: { alignItems: 'center', gap: THEME.spacing.md },
  wordmark: { ...THEME.typography.h2, color: THEME.colors.neutral0 },
});

export default SplashOverlay;
