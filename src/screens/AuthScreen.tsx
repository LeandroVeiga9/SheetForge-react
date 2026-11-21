import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../services/authService';
import { useStyles } from '../theme/ThemeContext';
import ThemedTextInput from '../theme/ThemedTextInput';
import Text from '../theme/ThemedText';
import ThemeToggle from '../theme/ThemeToggle';
import type { Colors } from '../theme/colors';

type Mode = 'login' | 'register';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AuthScreen() {
  const styles = useStyles(createStyles);
  const { login, register } = useAuth();

  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isLogin = mode === 'login';

  function switchMode() {
    setMode(isLogin ? 'register' : 'login');
    setError(null);
  }

  function validate(): string | null {
    if (!isLogin && name.trim().length < 2) {
      return 'Informe seu nome.';
    }
    if (!EMAIL_REGEX.test(email.trim())) {
      return 'Informe um e-mail válido.';
    }
    if (password.length < 6) {
      return 'A senha deve ter pelo menos 6 caracteres.';
    }
    if (!isLogin && password !== confirmPassword) {
      return 'As senhas não coincidem.';
    }
    return null;
  }

  async function handleSubmit() {
    setError(null);
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      if (isLogin) {
        await login({ email: email.trim(), password });
      } else {
        await register({ name: name.trim(), email: email.trim(), password });
      }
      // Em caso de sucesso, o AuthProvider troca a tela automaticamente.
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Ocorreu um erro inesperado. Tente novamente.';
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.toggleWrap}>
          <ThemeToggle />
        </View>
        <Text style={styles.title}>SheetForge</Text>
        <Text style={styles.subtitle}>
          {isLogin ? 'Entrar na sua conta' : 'Criar uma nova conta'}
        </Text>

        {!isLogin && (
          <View style={styles.field}>
            <Text style={styles.label}>Nome</Text>
            <ThemedTextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Seu nome"
              autoCapitalize="words"
              editable={!submitting}
            />
          </View>
        )}

        <View style={styles.field}>
          <Text style={styles.label}>E-mail</Text>
          <ThemedTextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="voce@exemplo.com"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            editable={!submitting}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Senha</Text>
          <ThemedTextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="••••••"
            secureTextEntry
            editable={!submitting}
          />
        </View>

        {!isLogin && (
          <View style={styles.field}>
            <Text style={styles.label}>Confirmar senha</Text>
            <ThemedTextInput
              style={styles.input}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="••••••"
              secureTextEntry
              editable={!submitting}
            />
          </View>
        )}

        {error && <Text style={styles.error}>{error}</Text>}

        <Pressable
          style={[styles.button, submitting && styles.buttonDisabled]}
          onPress={handleSubmit}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>
              {isLogin ? 'Entrar' : 'Registrar'}
            </Text>
          )}
        </Pressable>

        <Pressable onPress={switchMode} disabled={submitting}>
          <Text style={styles.switchText}>
            {isLogin
              ? 'Não tem conta? Registre-se'
              : 'Já tem conta? Entrar'}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: c.bg,
  },
  toggleWrap: { position: 'absolute', top: 56, right: 24 },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    textAlign: 'center',
    color: c.textSecondary,
    marginBottom: 32,
  },
  field: { marginBottom: 16 },
  label: { fontSize: 14, marginBottom: 6, color: c.text },
  input: {
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  error: {
    color: c.danger,
    marginBottom: 12,
    textAlign: 'center',
  },
  button: {
    backgroundColor: c.primary,
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: c.onPrimary, fontSize: 16, fontWeight: '600' },
  switchText: {
    textAlign: 'center',
    marginTop: 20,
    color: c.link,
    fontSize: 14,
  },
});
