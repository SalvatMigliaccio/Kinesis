import { Image, StyleSheet } from 'react-native';

const LOGO = require('../../../assets/logo.png') as number;

/** Logo di Kinesis (calendario e croce su blu). */
export function AppLogo({ size = 40 }: { size?: number }) {
  return (
    <Image
      source={LOGO}
      accessibilityIgnoresInvertColors
      accessible={false}
      style={[styles.logo, { width: size, height: size }]}
    />
  );
}

const styles = StyleSheet.create({ logo: { resizeMode: 'contain' } });
