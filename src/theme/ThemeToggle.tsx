import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from './ThemeContext';

/** Botão que alterna entre modo claro e escuro (ícone = tema para o qual vai). */
export default function ThemeToggle() {
  const { isDark, toggle, colors } = useTheme();
  return (
    <Pressable
      onPress={toggle}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
      style={[styles.button, { borderColor: colors.borderStrong }]}
    >
      <Text style={styles.icon}>{isDark ? '☀️' : '🌙'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { fontSize: 16 },
});
