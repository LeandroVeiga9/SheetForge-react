import React from 'react';
import { Text, type TextProps } from 'react-native';
import { useTheme } from './ThemeContext';

/**
 * Text com a cor padrão do tema (colors.text). Estilos com `color` explícito
 * continuam sobrescrevendo. Importado como `Text` nas telas.
 */
export default function ThemedText({ style, ...props }: TextProps) {
  const { colors } = useTheme();
  return <Text {...props} style={[{ color: colors.text }, style]} />;
}
