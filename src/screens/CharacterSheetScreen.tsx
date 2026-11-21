import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useFocusEffect } from '@react-navigation/native';
import { characterService } from '../services/characterService';
import { rulesService } from '../services/rulesService';
import { ApiError } from '../services/apiClient';
import type { Character } from '../types/character';
import type { CharacterSpell } from '../types/character';
import type { Equipment } from '../types/rules';
import { useStyles } from '../theme/ThemeContext';
import ThemedTextInput from '../theme/ThemedTextInput';
import Text from '../theme/ThemedText';
import type { Colors } from '../theme/colors';

const ABILITY_ORDER = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
const ABILITY_LABELS: Record<string, string> = {
  str: 'FOR',
  dex: 'DES',
  con: 'CON',
  int: 'INT',
  wis: 'SAB',
  cha: 'CAR',
};

type CoinKey = 'gold' | 'silver' | 'copper';
const COINS: { key: CoinKey; label: string }[] = [
  { key: 'gold', label: '🪙 Ouro' },
  { key: 'silver', label: '⚪ Prata' },
  { key: 'copper', label: '🟤 Bronze (cobre)' },
];

function fmt(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}

// Divide uma lista em grupos de tamanho `size` (para linhas de stat boxes).
function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

// Nome curto do recurso para caber no stat box (label pequeno).
function shortResource(name: string): string {
  const map: Record<string, string> = {
    'Pontos de Ki': 'Ki',
    'Fúrias (Rage)': 'Fúrias',
    'Dano de Fúria': 'Dano Fúria',
    'Inspiração de Bardo': 'Inspiração',
    'Pontos de Feitiçaria': 'Feitiçaria',
    'Canalizar Divindade': 'Canal. Div.',
    'Impor as Mãos (PV)': 'Impor Mãos',
    'Surto de Ação': 'Surto Ação',
    'Indomável': 'Indomável',
    'Transformação Selvagem': 'Forma Selv.',
    'Lampejo de Genialidade': 'Lampejo',
  };
  return map[name] ?? name;
}

// Descrição explicativa (genérica) de uma proficiência, inferida pelo nome.
// O catálogo não guarda texto; esta função dá contexto útil ao jogador.
function proficiencyDescription(name: string): string {
  const n = name.toLowerCase();
  if (n.includes('saving throw')) {
    return 'Você adiciona seu bônus de proficiência aos testes de resistência deste atributo.';
  }
  if (n.includes('armor') || n.includes('shield')) {
    return 'Você sabe usar este tipo de armadura/escudo sem penalidades por falta de proficiência.';
  }
  if (
    n.includes('weapon') ||
    n.includes('sword') ||
    n.includes('axe') ||
    n.includes('bow') ||
    n.includes('crossbow') ||
    n.includes('dagger') ||
    n.includes('hammer') ||
    n.includes('mace') ||
    n.includes('spear') ||
    n.includes('staff') ||
    n.includes('club') ||
    n.includes('dart') ||
    n.includes('sling') ||
    n.includes('javelin') ||
    n.includes('rapier') ||
    n.includes('scimitar') ||
    n.includes('sickle') ||
    n.includes('quarterstaff')
  ) {
    return 'Você adiciona seu bônus de proficiência às jogadas de ataque com esta(s) arma(s).';
  }
  if (
    n.includes('tools') ||
    n.includes('kit') ||
    n.includes('supplies') ||
    n.includes('utensils') ||
    n.includes("instrument")
  ) {
    return 'Você adiciona seu bônus de proficiência aos testes feitos com esta ferramenta/instrumento.';
  }
  return 'Você é proficiente neste item e adiciona seu bônus de proficiência quando aplicável.';
}

export default function CharacterSheetScreen({ route, navigation }: any) {
  const styles = useStyles(createStyles);
  const { token } = useAuth();
  const characterId: number = route.params.characterId;

  const [character, setCharacter] = useState<Character | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Chave do item atualmente expandido (ex.: "feature-3", "trait-5", "prof-Shields").
  const [expanded, setExpanded] = useState<string | null>(null);
  // Estado de edição (Prioridade 2).
  const [saving, setSaving] = useState(false);
  const [equipments, setEquipments] = useState<Equipment[]>([]);
  const [itemQuery, setItemQuery] = useState('');
  // Texto digitado por moeda (só aplicado ao terminar a edição).
  const [coinDraft, setCoinDraft] = useState<Partial<Record<CoinKey, string>>>({});

  function toggleExpanded(key: string) {
    setExpanded((prev) => (prev === key ? null : key));
  }

  // Carrega o catálogo de equipamentos (para adicionar itens ao inventário).
  useEffect(() => {
    (async () => {
      try {
        setEquipments(await rulesService.equipments());
      } catch {
        // silencioso: sem catálogo, só não dá para adicionar via busca.
      }
    })();
  }, []);

  // Resultados filtrados da busca de equipamento (limite p/ não renderizar tudo).
  const itemResults = useMemo(() => {
    const q = itemQuery.trim().toLowerCase();
    if (!q) return [];
    return equipments.filter((e) => e.name.toLowerCase().includes(q)).slice(0, 20);
  }, [itemQuery, equipments]);

  // Aplica uma mudança de estado (HP/death saves) via API e atualiza a ficha.
  async function patchState(
    state: Partial<{
      current_hp: number;
      temp_hp: number;
      death_save_successes: number;
      death_save_failures: number;
      copper: number;
      silver: number;
      gold: number;
      resources_spent: Record<string, number>;
      spell_slots_spent: Record<string, number>;
    }>
  ) {
    if (!token || !character || saving) return;
    setSaving(true);
    try {
      const updated = await characterService.updateState(token, character.id, state);
      setCharacter(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erro ao atualizar estado.');
    } finally {
      setSaving(false);
    }
  }

  // Ajusta o HP atual por um delta, respeitando [0, máximo].
  function adjustHp(delta: number) {
    if (!character) return;
    const max = character.derived.max_hit_points;
    const next = Math.max(0, Math.min(character.current_hp + delta, max));
    if (next === character.current_hp) return;
    patchState({ current_hp: next });
  }

  // Define sucessos/falhas de death save por contagem.
  function setDeathSaves(kind: 'success' | 'fail', count: number) {
    patchState(
      kind === 'success'
        ? { death_save_successes: count }
        : { death_save_failures: count }
    );
  }

  // Valor atual exibido da moeda (considera o que foi digitado e ainda não salvo).
  function coinValue(key: CoinKey): number {
    const draft = coinDraft[key];
    if (draft !== undefined) return parseInt(draft, 10) || 0;
    return character ? character[key] : 0;
  }

  // Define a quantidade de uma moeda (inteiro >= 0).
  function setCoin(key: CoinKey, value: number) {
    if (!character) return;
    const next = Math.max(0, Math.floor(value) || 0);
    setCoinDraft((d) => ({ ...d, [key]: undefined }));
    if (next === character[key]) return;
    patchState({ [key]: next });
  }

  async function addItem(equipmentId: number) {
    if (!token || !character || saving) return;
    setSaving(true);
    try {
      const updated = await characterService.addItem(token, character.id, equipmentId);
      setCharacter(updated);
      setItemQuery('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erro ao adicionar item.');
    } finally {
      setSaving(false);
    }
  }

  async function removeItem(equipmentId: number) {
    if (!token || !character || saving) return;
    setSaving(true);
    try {
      const updated = await characterService.removeItem(token, character.id, equipmentId);
      setCharacter(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erro ao remover item.');
    } finally {
      setSaving(false);
    }
  }

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        if (!token) return;
        try {
          const c = await characterService.get(token, characterId);
          if (active) setCharacter(c);
        } catch (err) {
          if (active) {
            setError(
              err instanceof ApiError ? err.message : 'Erro ao carregar personagem.'
            );
          }
        } finally {
          if (active) setLoading(false);
        }
      })();
      return () => {
        active = false;
      };
    }, [token, characterId])
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (error || !character) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error ?? 'Personagem não encontrado.'}</Text>
      </View>
    );
  }

  const d = character.derived;
  const spellLevels = Object.keys(d.spell_slots)
    .map(Number)
    .sort((a, b) => a - b);

  // --- Controle de gasto e descansos (Prioridade 2) ---
  const trackableResources = d.resources.filter((r) => r.trackable);
  const slotsShortRest = d.spell_slots_recharge === 'short';
  const hasTracking = trackableResources.length > 0 || spellLevels.length > 0;
  // O que o descanso curto recupera (texto do aviso de confirmação).
  const shortRestList = [
    ...trackableResources.filter((r) => r.recharge === 'short').map((r) => r.name),
    ...(slotsShortRest && spellLevels.length > 0 ? ['espaços de magia'] : []),
  ];

  function spentOf(name: string): number {
    return character!.resources_spent[name] ?? 0;
  }
  function slotSpentOf(level: number): number {
    return character!.spell_slots_spent[String(level)] ?? 0;
  }
  function setResourceSpent(name: string, spent: number) {
    patchState({ resources_spent: { ...character!.resources_spent, [name]: spent } });
  }
  function setSlotSpent(level: number, spent: number) {
    patchState({
      spell_slots_spent: { ...character!.spell_slots_spent, [String(level)]: spent },
    });
  }
  function rechargeHint(recharge: 'short' | 'long'): string {
    return recharge === 'short'
      ? 'Recarrega no descanso curto ou longo'
      : 'Recarrega no descanso longo';
  }

  async function takeRest(kind: 'short' | 'long') {
    if (!token || saving) return;
    setSaving(true);
    try {
      const updated = await characterService.rest(token, character!.id, kind);
      setCharacter(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erro ao descansar.');
    } finally {
      setSaving(false);
    }
  }

  function confirmRest(kind: 'short' | 'long') {
    const title = kind === 'short' ? 'Descanso curto' : 'Descanso longo';
    const message =
      kind === 'short'
        ? shortRestList.length > 0
          ? `Recupera: ${shortRestList.join(', ')}.`
          : 'Nenhum recurso deste personagem recarrega no descanso curto.'
        : 'Recupera todos os recursos de classe e espaços de magia.';
    Alert.alert(title, message, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Descansar', onPress: () => takeRest(kind) },
    ]);
  }

  // Truques (nível 0) e magias (nível >= 1) do personagem, agrupados por nível.
  const cantrips = character.spells.filter((s) => s.level === 0);
  const leveledSpells = character.spells.filter((s) => s.level > 0);
  const spellsByLevel = leveledSpells.reduce<Record<number, typeof leveledSpells>>(
    (acc, s) => {
      (acc[s.level] ??= []).push(s);
      return acc;
    },
    {}
  );
  const spellGroupLevels = Object.keys(spellsByLevel)
    .map(Number)
    .sort((a, b) => a - b);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Voltar à tela inicial */}
      <Pressable
        style={styles.backButton}
        onPress={() => navigation.popToTop()}
      >
        <Text style={styles.backButtonText}>‹ Voltar ao início</Text>
      </Pressable>

      {/* Cabeçalho */}
      <View style={styles.header}>
        {character.avatar_url ? (
          <Image source={{ uri: character.avatar_url }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarPlaceholder]}>
            <Text style={styles.avatarInitial}>
              {character.name.charAt(0).toUpperCase()}
            </Text>
          </View>
        )}
        <View style={styles.headerInfo}>
          <Text style={styles.name}>{character.name}</Text>
          <Text style={styles.meta}>Nível {character.level}</Text>
        </View>
      </View>

      {/* Subir de nível (Prioridade 2) */}
      {character.level < 20 && (
        <Pressable
          style={styles.levelUpButton}
          onPress={() =>
            navigation.navigate('LevelUp', { characterId: character.id })
          }
        >
          <Text style={styles.levelUpButtonText}>⬆ Subir de nível</Text>
        </Pressable>
      )}

      {/* Estatísticas (combate + recursos de classe) em linhas de 3 */}
      {chunk(
        [
          { label: 'CA', value: String(d.armor_class) },
          { label: 'Inic.', value: fmt(d.initiative) },
          { label: 'Prof.', value: fmt(d.proficiency_bonus) },
          {
            label: 'Desloc.',
            value: character.speed != null ? `${character.speed} ft` : '—',
          },
          ...d.resources.map((res) => ({
            label: shortResource(res.name),
            value: res.trackable
              ? `${Math.max(Number(res.max) - spentOf(res.name), 0)}/${res.max}`
              : String(res.max),
          })),
        ],
        3
      ).map((group, gi) => (
        <View key={`stat-${gi}`} style={styles.statRow}>
          {group.map((box) => (
            <StatBox key={box.label} label={box.label} value={box.value} />
          ))}
          {group.length < 3 &&
            Array.from({ length: 3 - group.length }).map((_, i) => (
              <View key={`spacer-${i}`} style={styles.statSpacer} />
            ))}
        </View>
      ))}

      {/* Pontos de Vida (editável) */}
      <Text style={styles.section}>Pontos de Vida</Text>
      <View style={styles.hpRow}>
        <Pressable
          style={[styles.hpBtn, saving && styles.hpBtnDisabled]}
          disabled={saving}
          onPress={() => adjustHp(-1)}
        >
          <Text style={styles.hpBtnText}>−</Text>
        </Pressable>
        <View style={styles.hpCenter}>
          <Text style={styles.hpValue}>
            {character.current_hp} / {d.max_hit_points}
          </Text>
          <Text style={styles.hpSub}>HP atual / máximo</Text>
        </View>
        <Pressable
          style={[styles.hpBtn, saving && styles.hpBtnDisabled]}
          disabled={saving}
          onPress={() => adjustHp(1)}
        >
          <Text style={styles.hpBtnText}>+</Text>
        </Pressable>
      </View>
      <View style={styles.hpQuickRow}>
        {[-5, -1, +1, +5].map((delta) => (
          <Pressable
            key={delta}
            style={[styles.hpQuickBtn, saving && styles.hpBtnDisabled]}
            disabled={saving}
            onPress={() => adjustHp(delta)}
          >
            <Text style={styles.hpQuickText}>
              {delta > 0 ? `+${delta}` : delta}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Salvaguardas contra a morte (3 sucessos / 3 falhas) */}
      <Text style={styles.section}>Salvaguardas contra a morte</Text>
      <View style={styles.deathRow}>
        <Text style={styles.deathLabel}>Sucessos</Text>
        <View style={styles.pips}>
          {[1, 2, 3].map((n) => {
            const filled = character.death_save_successes >= n;
            return (
              <Pressable
                key={`s${n}`}
                disabled={saving}
                onPress={() =>
                  setDeathSaves(
                    'success',
                    character.death_save_successes === n ? n - 1 : n
                  )
                }
                style={[styles.pip, filled && styles.pipSuccess]}
              />
            );
          })}
        </View>
      </View>
      <View style={styles.deathRow}>
        <Text style={styles.deathLabel}>Falhas</Text>
        <View style={styles.pips}>
          {[1, 2, 3].map((n) => {
            const filled = character.death_save_failures >= n;
            return (
              <Pressable
                key={`f${n}`}
                disabled={saving}
                onPress={() =>
                  setDeathSaves(
                    'fail',
                    character.death_save_failures === n ? n - 1 : n
                  )
                }
                style={[styles.pip, filled && styles.pipFail]}
              />
            );
          })}
        </View>
      </View>

      {/* Descansos (recuperam recursos de classe e espaços de magia) */}
      {hasTracking && (
        <>
          <Text style={styles.section}>Descansos</Text>
          <View style={styles.restRow}>
            <Pressable
              style={[styles.restBtn, saving && styles.hpBtnDisabled]}
              disabled={saving}
              onPress={() => confirmRest('short')}
            >
              <Text style={styles.restBtnText}>☕ Descanso curto</Text>
            </Pressable>
            <Pressable
              style={[styles.restBtn, saving && styles.hpBtnDisabled]}
              disabled={saving}
              onPress={() => confirmRest('long')}
            >
              <Text style={styles.restBtnText}>🛌 Descanso longo</Text>
            </Pressable>
          </View>
          <Text style={styles.restHint}>
            Curto recupera: {shortRestList.length > 0 ? shortRestList.join(', ') : '—'}. Longo
            recupera tudo.
          </Text>
        </>
      )}

      {/* Recursos de classe (Ki, Fúrias, Canalizar Divindade...) com gasto */}
      {trackableResources.length > 0 && (
        <>
          <Text style={styles.section}>Recursos de classe</Text>
          <View style={styles.lineWrap}>
            {trackableResources.map((res) => (
              <UsageTracker
                key={res.name}
                label={res.name}
                hint={rechargeHint(res.recharge)}
                max={Number(res.max)}
                spent={spentOf(res.name)}
                disabled={saving}
                onChange={(spent) => setResourceSpent(res.name, spent)}
              />
            ))}
          </View>
        </>
      )}

      {/* Atributos */}
      <Text style={styles.section}>Atributos</Text>
      <View style={styles.abilityGrid}>
        {ABILITY_ORDER.map((ab) => (
          <View key={ab} style={styles.abilityCard}>
            <Text style={styles.abilityName}>{ABILITY_LABELS[ab]}</Text>
            <Text style={styles.abilityScore}>{d.ability_scores[ab]}</Text>
            <Text style={styles.abilityMod}>{fmt(d.modifiers[ab])}</Text>
          </View>
        ))}
      </View>

      {/* Salvamentos */}
      <Text style={styles.section}>Salvamentos</Text>
      <View style={styles.lineWrap}>
        {ABILITY_ORDER.map((ab) => {
          const st = d.saving_throws[ab];
          return (
            <View key={ab} style={styles.line}>
              <Text style={styles.lineLabel}>
                {st.proficient ? '● ' : '○ '}
                {ABILITY_LABELS[ab]}
              </Text>
              <Text style={styles.lineValue}>{fmt(st.modifier)}</Text>
            </View>
          );
        })}
      </View>

      {/* Magia (se conjurador) */}
      {d.spell_save_dc != null && (
        <>
          <Text style={styles.section}>Conjuração</Text>
          <View style={styles.statRow}>
            <StatBox label="CD" value={String(d.spell_save_dc)} />
            <StatBox label="Ataque" value={fmt(d.spell_attack_bonus ?? 0)} />
            {d.cantrips_known != null && (
              <StatBox label="Truques" value={String(d.cantrips_known)} />
            )}
          </View>
          {spellLevels.length > 0 && (
            <View style={styles.lineWrap}>
              {spellLevels.map((lvl) => (
                <UsageTracker
                  key={lvl}
                  label={`Espaços de nível ${lvl}`}
                  hint={rechargeHint(slotsShortRest ? 'short' : 'long')}
                  max={d.spell_slots[lvl]}
                  spent={slotSpentOf(lvl)}
                  disabled={saving}
                  onChange={(spent) => setSlotSpent(lvl, spent)}
                />
              ))}
            </View>
          )}
        </>
      )}

      {/* Ataques (armas equipadas) */}
      {d.attacks.length > 0 && (
        <>
          <Text style={styles.section}>Ataques</Text>
          <View style={styles.lineWrap}>
            {d.attacks.map((a) => {
              const dmg = a.damage_dice
                ? `${a.damage_dice}${a.damage_bonus >= 0 ? '+' : ''}${a.damage_bonus}`
                : '—';
              const versatile = a.versatile_damage_dice
                ? ` (${a.versatile_damage_dice}${a.damage_bonus >= 0 ? '+' : ''}${a.damage_bonus} vers.)`
                : '';
              const type = a.damage_type ? ` ${a.damage_type}` : '';
              return (
                <View key={a.equipment_id} style={styles.attackRow}>
                  <View style={styles.attackMain}>
                    <Text style={styles.lineLabel}>
                      {a.proficient ? '' : '○ '}
                      {a.name}
                    </Text>
                    <Text style={styles.attackDamage}>
                      {dmg}
                      {type}
                      {versatile}
                    </Text>
                  </View>
                  <Text style={styles.attackBonus}>{fmt(a.attack_bonus)}</Text>
                </View>
              );
            })}
          </View>
        </>
      )}

      {/* Perícias */}
      <Text style={styles.section}>Perícias</Text>
      <View style={styles.lineWrap}>
        {d.skills.map((sk) => (
          <View key={sk.id} style={styles.line}>
            <Text style={styles.lineLabel}>
              {sk.proficient ? '● ' : '○ '}
              {sk.name}
            </Text>
            <Text style={styles.lineValue}>{fmt(sk.modifier)}</Text>
          </View>
        ))}
      </View>

      {/* Proficiências */}
      <Text style={styles.section}>Proficiências</Text>
      {d.proficiencies.other.length === 0 ? (
        <Text style={styles.body}>—</Text>
      ) : (
        <View style={styles.lineWrap}>
          {d.proficiencies.other.map((name) => {
            const key = `prof-${name}`;
            const open = expanded === key;
            return (
              <View key={key}>
                <Pressable
                  style={styles.expandRow}
                  onPress={() => toggleExpanded(key)}
                >
                  <Text style={styles.lineLabel}>{name}</Text>
                  <Text style={styles.chevron}>{open ? '▾' : '▸'}</Text>
                </Pressable>
                {open && (
                  <Text style={styles.expandBody}>
                    {proficiencyDescription(name)}
                  </Text>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Idiomas */}
      <Text style={styles.section}>Idiomas</Text>
      <Text style={styles.body}>
        {character.languages.map((l) => l.name).join(', ') || '—'}
      </Text>

      {/* Características (features) */}
      <Text style={styles.section}>Características</Text>
      {character.features.length === 0 ? (
        <Text style={styles.body}>—</Text>
      ) : (
        <View style={styles.lineWrap}>
          {character.features.map((f) => {
            const key = `feature-${f.id}`;
            const open = expanded === key;
            return (
              <View key={key}>
                <Pressable
                  style={styles.expandRow}
                  onPress={() => toggleExpanded(key)}
                >
                  <Text style={styles.lineLabel}>{f.name}</Text>
                  <View style={styles.rowRight}>
                    <Text style={styles.lineValue}>Nv {f.level}</Text>
                    <Text style={styles.chevron}>{open ? '▾' : '▸'}</Text>
                  </View>
                </Pressable>
                {open && (
                  <Text style={styles.expandBody}>
                    {f.description || 'Sem descrição disponível.'}
                  </Text>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Truques e Magias (lista completa do personagem) */}
      {character.spells.length > 0 && (
        <>
          <Text style={styles.section}>Truques e Magias</Text>

          {cantrips.length > 0 && (
            <>
              <Text style={styles.spellGroupLabel}>Truques</Text>
              <View style={styles.lineWrap}>
                {cantrips.map((s) => (
                  <SpellRow
                    key={s.id}
                    spell={s}
                    open={expanded === `spell-${s.id}`}
                    onToggle={() => toggleExpanded(`spell-${s.id}`)}
                  />
                ))}
              </View>
            </>
          )}

          {spellGroupLevels.map((lvl) => (
            <React.Fragment key={`spell-group-${lvl}`}>
              <Text style={styles.spellGroupLabel}>Nível {lvl}</Text>
              <View style={styles.lineWrap}>
                {spellsByLevel[lvl].map((s) => (
                  <SpellRow
                    key={s.id}
                    spell={s}
                    open={expanded === `spell-${s.id}`}
                    onToggle={() => toggleExpanded(`spell-${s.id}`)}
                  />
                ))}
              </View>
            </React.Fragment>
          ))}
        </>
      )}

      {/* Características raciais */}
      {character.racial_traits.length > 0 && (
        <>
          <Text style={styles.section}>Características raciais</Text>
          <View style={styles.lineWrap}>
            {character.racial_traits.map((t) => {
              const key = `trait-${t.id}`;
              const open = expanded === key;
              return (
                <View key={key}>
                  <Pressable
                    style={styles.expandRow}
                    onPress={() => toggleExpanded(key)}
                  >
                    <Text style={styles.lineLabel}>{t.name}</Text>
                    <Text style={styles.chevron}>{open ? '▾' : '▸'}</Text>
                  </Pressable>
                  {open && (
                    <Text style={styles.expandBody}>
                      {t.description || 'Sem descrição disponível.'}
                    </Text>
                  )}
                </View>
              );
            })}
          </View>
        </>
      )}

      {/* Moedas (ouro, prata, cobre/bronze) */}
      <Text style={styles.section}>Moedas</Text>
      <View style={styles.lineWrap}>
        {COINS.map(({ key, label }) => (
          <View key={key} style={styles.coinRow}>
            <Text style={styles.lineLabel}>{label}</Text>
            <View style={styles.coinControls}>
              <Pressable
                style={[styles.coinBtn, saving && styles.hpBtnDisabled]}
                disabled={saving}
                onPress={() => setCoin(key, coinValue(key) - 1)}
              >
                <Text style={styles.hpQuickText}>−</Text>
              </Pressable>
              <ThemedTextInput
                style={styles.coinInput}
                value={coinDraft[key] ?? String(character[key])}
                onChangeText={(t) =>
                  setCoinDraft((d) => ({ ...d, [key]: t.replace(/[^0-9]/g, '') }))
                }
                onEndEditing={() => {
                  if (coinDraft[key] !== undefined) setCoin(key, coinValue(key));
                }}
                onBlur={() => {
                  if (coinDraft[key] !== undefined) setCoin(key, coinValue(key));
                }}
                keyboardType="number-pad"
                selectTextOnFocus
                editable={!saving}
              />
              <Pressable
                style={[styles.coinBtn, saving && styles.hpBtnDisabled]}
                disabled={saving}
                onPress={() => setCoin(key, coinValue(key) + 1)}
              >
                <Text style={styles.hpQuickText}>+</Text>
              </Pressable>
            </View>
          </View>
        ))}
      </View>

      {/* Inventário (editável) */}
      <Text style={styles.section}>Inventário</Text>
      <View style={styles.lineWrap}>
        {character.items.length === 0 ? (
          <Text style={styles.body}>—</Text>
        ) : (
          character.items.map((it) => (
            <View key={it.equipment_id} style={styles.invRow}>
              <Text style={styles.lineLabel}>
                {it.equipped ? '✓ ' : ''}
                {it.name}
              </Text>
              <View style={styles.invRight}>
                <Text style={styles.lineValue}>x{it.quantity}</Text>
                <Pressable
                  hitSlop={8}
                  disabled={saving}
                  onPress={() => removeItem(it.equipment_id)}
                >
                  <Text style={styles.invRemove}>✕</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </View>

      {/* Adicionar item ao inventário */}
      <ThemedTextInput
        style={styles.input}
        value={itemQuery}
        onChangeText={setItemQuery}
        placeholder="Buscar item para adicionar..."
        autoCapitalize="none"
        editable={!saving}
      />
      {itemResults.length > 0 && (
        <View style={styles.lineWrap}>
          {itemResults.map((e) => (
            <Pressable
              key={e.id}
              style={styles.addRow}
              disabled={saving}
              onPress={() => addItem(e.id)}
            >
              <Text style={styles.lineLabel}>{e.name}</Text>
              <Text style={styles.addPlus}>+ adicionar</Text>
            </Pressable>
          ))}
        </View>
      )}

      {error && <Text style={styles.error}>{error}</Text>}
    </ScrollView>
  );
}

// Controle de uso de um recurso/espaço: mostra restante/máximo (com bolinhas
// quando o máximo é pequeno) e botões para gastar (−) e recuperar (+).
// `spent` é o GASTO; onChange recebe o novo gasto (0..max).
function UsageTracker({
  label,
  hint,
  max,
  spent,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  max: number;
  spent: number;
  disabled?: boolean;
  onChange: (spent: number) => void;
}) {
  const styles = useStyles(createStyles);
  const remaining = Math.max(max - spent, 0);
  // Pools grandes (ex.: Impor as Mãos = 5×nível) ganham passos de 5.
  const big = max > 12;
  const steps = big ? [-5, -1, 1, 5] : [-1, 1];

  return (
    <View style={styles.trackerRow}>
      <View style={styles.trackerMain}>
        <Text style={styles.lineLabel}>{label}</Text>
        {hint ? <Text style={styles.trackerHint}>{hint}</Text> : null}
        {!big && (
          <View style={styles.pipsRow}>
            {Array.from({ length: max }).map((_, i) => (
              <View
                key={i}
                style={[styles.usagePip, i < remaining && styles.usagePipFull]}
              />
            ))}
          </View>
        )}
      </View>
      <View style={styles.trackerControls}>
        {steps
          .filter((st) => st < 0)
          .map((st) => (
            <TrackerButton
              key={st}
              label={String(st)}
              disabled={disabled || remaining === 0}
              onPress={() => onChange(max - Math.max(remaining + st, 0))}
            />
          ))}
        <Text style={styles.trackerValue}>
          {remaining}/{max}
        </Text>
        {steps
          .filter((st) => st > 0)
          .map((st) => (
            <TrackerButton
              key={st}
              label={`+${st}`}
              disabled={disabled || remaining === max}
              onPress={() => onChange(max - Math.min(remaining + st, max))}
            />
          ))}
      </View>
    </View>
  );
}

function TrackerButton({
  label,
  disabled,
  onPress,
}: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles(createStyles);
  return (
    <Pressable
      style={[styles.trackerBtn, disabled && styles.trackerBtnDisabled]}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
    >
      <Text style={styles.trackerBtnText}>{label}</Text>
    </Pressable>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.statBox}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

// Linha de magia: título (nome + nível/escola) + chevron; expande para mostrar
// tempo de conjuração, alcance, duração, componentes e descrição.
function SpellRow({
  spell,
  open,
  onToggle,
}: {
  spell: CharacterSpell;
  open: boolean;
  onToggle: () => void;
}) {
  const styles = useStyles(createStyles);
  const levelLabel = spell.level === 0 ? 'Truque' : `Nível ${spell.level}`;
  const schoolLabel = spell.school ? ` · ${spell.school}` : '';
  const comps = [
    spell.components.verbal ? 'V' : null,
    spell.components.somatic ? 'S' : null,
    spell.components.material ? 'M' : null,
  ]
    .filter(Boolean)
    .join(', ');
  const tags = [
    spell.concentration ? 'Concentração' : null,
    spell.ritual ? 'Ritual' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View>
      <Pressable style={styles.expandRow} onPress={onToggle}>
        <View style={styles.spellMain}>
          <Text style={styles.lineLabel}>{spell.name}</Text>
          <Text style={styles.spellMeta}>
            {levelLabel}
            {schoolLabel}
          </Text>
        </View>
        <Text style={styles.chevron}>{open ? '▾' : '▸'}</Text>
      </Pressable>
      {open && (
        <View style={styles.spellDetail}>
          {spell.casting_time != null && (
            <Text style={styles.spellAttr}>Conjuração: {spell.casting_time}</Text>
          )}
          {spell.range != null && (
            <Text style={styles.spellAttr}>Alcance: {spell.range}</Text>
          )}
          {spell.duration != null && (
            <Text style={styles.spellAttr}>Duração: {spell.duration}</Text>
          )}
          {comps.length > 0 && (
            <Text style={styles.spellAttr}>
              Componentes: {comps}
              {spell.components.material_description
                ? ` (${spell.components.material_description})`
                : ''}
            </Text>
          )}
          {tags.length > 0 && <Text style={styles.spellAttr}>{tags}</Text>}
          <Text style={styles.expandBody}>
            {spell.description || 'Sem descrição disponível.'}
          </Text>
        </View>
      )}
    </View>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: c.bg },
  content: { padding: 20, paddingBottom: 48 },
  backButton: { alignSelf: 'flex-start', paddingVertical: 6, marginBottom: 8 },
  backButtonText: { fontSize: 15, color: c.link, fontWeight: '600' },
  levelUpButton: {
    backgroundColor: c.accent,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 16,
  },
  levelUpButtonText: { color: c.onPrimary, fontSize: 15, fontWeight: '700' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.bg,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 20 },
  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: c.border },
  avatarPlaceholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary },
  avatarInitial: { color: c.onPrimary, fontSize: 28, fontWeight: '700' },
  headerInfo: { flex: 1 },
  name: { fontSize: 22, fontWeight: '700', color: c.text },
  meta: { fontSize: 14, color: c.textMuted, marginTop: 2 },
  statRow: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  statBox: {
    flex: 1,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: c.surface,
  },
  statValue: { fontSize: 20, fontWeight: '700', color: c.text },
  statLabel: { fontSize: 12, color: c.textMuted, marginTop: 2 },
  statSpacer: { flex: 1 },
  // HP editável
  hpRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hpBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hpBtnDisabled: { opacity: 0.5 },
  hpBtnText: { color: c.onPrimary, fontSize: 24, fontWeight: '700' },
  hpCenter: { flex: 1, alignItems: 'center' },
  hpValue: { fontSize: 24, fontWeight: '700', color: c.text },
  hpSub: { fontSize: 12, color: c.textMuted, marginTop: 2 },
  hpQuickRow: { flexDirection: 'row', gap: 8, marginTop: 10, justifyContent: 'center' },
  hpQuickBtn: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: c.borderStrong,
    backgroundColor: c.surface,
  },
  // Descansos e controle de uso (recursos/espaços de magia)
  restRow: { flexDirection: 'row', gap: 10 },
  restBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: c.primary,
  },
  restBtnText: { color: c.onPrimary, fontSize: 14, fontWeight: '700' },
  restHint: { fontSize: 12, color: c.textMuted, marginTop: 8, lineHeight: 17 },
  trackerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.border,
    gap: 8,
  },
  trackerMain: { flex: 1 },
  trackerHint: { fontSize: 11, color: c.textMuted, marginTop: 2 },
  pipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 6 },
  usagePip: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: c.borderStrong,
  },
  usagePipFull: { backgroundColor: c.link, borderColor: c.link },
  trackerControls: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  trackerBtn: {
    minWidth: 34,
    height: 34,
    paddingHorizontal: 6,
    borderRadius: 17,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackerBtnDisabled: { opacity: 0.35 },
  trackerBtnText: { color: c.onPrimary, fontSize: 14, fontWeight: '700' },
  trackerValue: {
    minWidth: 46,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '700',
    color: c.text,
  },
  hpQuickText: { fontSize: 14, fontWeight: '600', color: c.text },
  // Death saves
  deathRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  deathLabel: { fontSize: 14, color: c.text },
  pips: { flexDirection: 'row', gap: 10 },
  pip: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: c.borderStrong,
    backgroundColor: 'transparent',
  },
  pipSuccess: { backgroundColor: c.success, borderColor: c.success },
  pipFail: { backgroundColor: c.danger, borderColor: c.danger },
  // Moedas
  coinRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.border,
  },
  coinControls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  coinBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: c.borderStrong,
    backgroundColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coinInput: {
    minWidth: 70,
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 15,
    textAlign: 'center',
  },
  // Inventário editável
  invRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.border,
  },
  invRight: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  invRemove: { fontSize: 15, color: c.danger, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 10,
    fontSize: 14,
  },
  addRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.border,
  },
  addPlus: { fontSize: 13, color: c.link, fontWeight: '600' },
  section: {
    fontSize: 16,
    fontWeight: '700',
    color: c.text,
    marginTop: 24,
    marginBottom: 10,
  },
  abilityGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  abilityCard: {
    width: '30%',
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: c.surface,
  },
  abilityName: { fontSize: 12, color: c.textMuted, fontWeight: '600' },
  abilityScore: { fontSize: 20, fontWeight: '700', color: c.text },
  abilityMod: { fontSize: 14, color: c.link, fontWeight: '700' },
  lineWrap: { gap: 6 },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.border,
  },
  lineLabel: { fontSize: 14, color: c.text },
  lineValue: { fontSize: 14, color: c.textSecondary, fontWeight: '600' },
  attackRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.border,
  },
  attackMain: { flex: 1, paddingRight: 10 },
  attackDamage: { fontSize: 12, color: c.textMuted, marginTop: 2 },
  attackBonus: {
    fontSize: 16,
    fontWeight: '700',
    color: c.link,
    minWidth: 44,
    textAlign: 'right',
  },
  expandRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.border,
  },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chevron: { fontSize: 14, color: c.textMuted },
  spellGroupLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: c.accent,
    marginTop: 10,
    marginBottom: 4,
  },
  spellMain: { flex: 1, paddingRight: 10 },
  spellMeta: { fontSize: 12, color: c.textMuted, marginTop: 2 },
  spellDetail: { paddingBottom: 8 },
  spellAttr: {
    fontSize: 12,
    color: c.textSecondary,
    paddingHorizontal: 4,
    paddingTop: 4,
  },
  expandBody: {
    fontSize: 13,
    color: c.textSecondary,
    lineHeight: 19,
    paddingVertical: 8,
    paddingHorizontal: 4,
    backgroundColor: c.surface,
  },
  body: { fontSize: 14, color: c.textSecondary, lineHeight: 20 },
  error: { color: c.danger, textAlign: 'center' },
});
