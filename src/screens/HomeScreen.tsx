import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { characterService } from '../services/characterService';
import { ApiError } from '../services/apiClient';
import type { Character } from '../types/character';
import { useStyles, useTheme } from '../theme/ThemeContext';
import type { Colors } from '../theme/colors';
import Text from '../theme/ThemedText';
import ThemeToggle from '../theme/ThemeToggle';

export default function HomeScreen() {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const navigation = useNavigation<any>();
  const { user, token, logout } = useAuth();

  const [characters, setCharacters] = useState<Character[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCharacters = useCallback(async () => {
    if (!token) return;
    setError(null);
    try {
      const list = await characterService.list(token);
      setCharacters(list);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Erro ao carregar personagens.'
      );
    }
  }, [token]);

  // Recarrega a lista sempre que a tela ganha foco (inclui o retorno
  // da tela de criação, mostrando o personagem recém-criado).
  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        setLoading(true);
        await loadCharacters();
        if (active) setLoading(false);
      })();
      return () => {
        active = false;
      };
    }, [loadCharacters])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadCharacters();
    setRefreshing(false);
  }, [loadCharacters]);

  function handleCreateCharacter() {
    navigation.navigate('CreateCharacter');
  }

  function renderCharacter({ item }: { item: Character }) {
    return (
      <Pressable
        style={styles.card}
        onPress={() =>
          navigation.navigate('CharacterSheet', { characterId: item.id })
        }
      >
        <Text style={styles.cardName}>{item.name}</Text>
        <Text style={styles.cardMeta}>Nível {item.level}</Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Olá, {user?.name}</Text>
        </View>
        <View style={styles.headerActions}>
          <ThemeToggle />
          <Pressable onPress={logout} hitSlop={8}>
            <Text style={styles.logout}>Sair</Text>
          </Pressable>
        </View>
      </View>

      <Pressable style={styles.createButton} onPress={handleCreateCharacter}>
        <Text style={styles.createButtonText}>+ Criar personagem</Text>
      </Pressable>

      <Text style={styles.sectionTitle}>Meus personagens</Text>

      {loading ? (
        <ActivityIndicator style={styles.loading} size="large" />
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.error}>{error}</Text>
          <Pressable onPress={onRefresh}>
            <Text style={styles.retry}>Tentar novamente</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={characters}
          keyExtractor={(c) => String(c.id)}
          renderItem={renderCharacter}
          contentContainerStyle={
            characters.length === 0 ? styles.emptyWrapper : styles.listContent
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.textMuted}
            />
          }
          ListEmptyComponent={
            <Text style={styles.empty}>
              Você ainda não tem personagens. Crie o primeiro!
            </Text>
          }
        />
      )}
    </View>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: c.bg, paddingTop: 60, paddingHorizontal: 20 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  greeting: { fontSize: 20, fontWeight: 'bold' },
  email: { fontSize: 13, color: c.textMuted },
  logout: { color: c.danger, fontSize: 14, fontWeight: '600' },
  createButton: {
    backgroundColor: c.primary,
    borderRadius: 10,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 24,
  },
  createButtonText: { color: c.onPrimary, fontSize: 16, fontWeight: '700' },
  sectionTitle: { fontSize: 16, fontWeight: '600', marginBottom: 12, color: c.text },
  loading: { marginTop: 40 },
  center: { alignItems: 'center', marginTop: 40 },
  error: { color: c.danger, marginBottom: 12, textAlign: 'center' },
  retry: { color: c.link, fontWeight: '600' },
  listContent: { paddingBottom: 24 },
  emptyWrapper: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { color: c.textMuted, textAlign: 'center', fontSize: 15 },
  card: {
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 10,
    padding: 16,
    marginBottom: 12,
    backgroundColor: c.surface,
  },
  cardName: { fontSize: 17, fontWeight: '600' },
  cardMeta: { fontSize: 13, color: c.textMuted, marginTop: 4 },
});
