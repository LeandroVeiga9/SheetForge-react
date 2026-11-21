import React from 'react';
import { TextInput, type TextInputProps } from 'react-native';
import { useTheme } from './ThemeContext';

/**
 * TextInput que já aplica cor de texto, placeholder e teclado conforme o tema.
 * Substitui o TextInput do react-native em todo o app.
 */
export default function ThemedTextInput({ style, ...props }: TextInputProps) {
  const { colors, isDark } = useTheme();
  return (
    <TextInput
      placeholderTextColor={colors.textMuted}
      keyboardAppearance={isDark ? 'dark' : 'light'}
      selectionColor={colors.link}
      {...props}
      style={[{ color: colors.text }, style]}
    />
  );
}
