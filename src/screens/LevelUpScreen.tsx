import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { characterService } from '../services/characterService';
import { rulesService } from '../services/rulesService';
import { ApiError } from '../services/apiClient';
import type { Character } from '../types/character';
import type { CharacterClass, Feat, RuleFeature, Spell } from '../types/rules';
import { useStyles } from '../theme/ThemeContext';
import type { Colors } from '../theme/colors';
import { describeSubclass } from '../utils/describeSubclass';
import Text from '../theme/ThemedText';

type Method = 'standard_array' | 'point_buy' | 'manual';

const ABILITIES = [
  'strength',
  'dexterity',
  'constitution',
  'intelligence',
  'wisdom',
  'charisma',
] as const;

const ABILITY_LABELS: Record<string, string> = {
  strength: 'Força',
  dexterity: 'Destreza',
  constitution: 'Constituição',
  intelligence: 'Inteligência',
  wisdom: 'Sabedoria',
  charisma: 'Carisma',
};

const ABILITY_BY_ABBR: Record<string, string> = {
  str: 'strength',
  dex: 'dexterity',
  con: 'constitution',
  int: 'intelligence',
  wis: 'wisdom',
  cha: 'charisma',
};

const ABILITY_CAP = 20;
const POINTS_PER_ASI = 2;

function abilityModifier(value: number): number {
  return Math.floor((value - 10) / 2);
}

export default function LevelUpScreen({ route, navigation }: any) {
  const styles = useStyles(createStyles);
  const { token } = useAuth();
  const characterId: number = route.params.characterId;

  const [character, setCharacter] = useState<Character | null>(null);
  const [klass, setKlass] = useState<CharacterClass | null>(null);
  const [feats, setFeats] = useState<Feat[]>([]);
  const [newFeatures, setNewFeatures] = useState<RuleFeature[]>([]);
  const [spells, setSpells] = useState<Spell[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Escolhas do level up.
  const [asiMode, setAsiMode] = useState<'asi' | 'feat'>('asi');
  const [asi, setAsi] = useState<Record<string, number>>({});
  const [selectedFeatId, setSelectedFeatId] = useState<number | null>(null);
  const [expandedFeatId, setExpandedFeatId] = useState<number | null>(null);
  const [showSubclassInfo, setShowSubclassInfo] = useState(false);
  const [subclassId, setSubclassId] = useState<number | null>(null);
  const [newSpellIds, setNewSpellIds] = useState<number[]>([]);
  const [newFeatureOptionIds, setNewFeatureOptionIds] = useState<number[]>([]);

  const newLevel = useMemo(
    () => (character ? Math.min(character.level + 1, 20) : 1),
    [character]
  );

  useEffect(() => {
    (async () => {
      if (!token) return;
      try {
        const c = await characterService.get(token, characterId);
        const classes = await rulesService.classes();
        const cls = classes.find((k) => k.id === c.character_class_id) ?? null;
        setCharacter(c);
        setKlass(cls);
        const target = Math.min(c.level + 1, 20);
        const [ft, fes] = await Promise.all([
          rulesService.feats(),
          cls ? rulesService.features(cls.id, target) : Promise.resolve([]),
        ]);
        setFeats(ft);
        setNewFeatures(fes);
      } catch (err) {
        setLoadError(
          err instanceof ApiError ? err.message : 'Erro ao carregar personagem.'
        );
      } finally {
        setLoading(false);
      }
    })();
  }, [token, characterId]);

  // O novo nível concede um ASI/feat?
  const grantsAsi = useMemo(
    () => !!klass && klass.asi_levels.includes(newLevel),
    [klass, newLevel]
  );

  // Subclasse é desbloqueada agora (classe tem subclasses e ainda não escolhida)?
  const subclassUnlocked = useMemo(() => {
    if (!klass || !character) return false;
    return klass.subclasses.length > 0 && character.subclass_id == null;
  }, [klass, character]);

  // Subclasse atualmente escolhida (para exibir a descrição).
  const selectedSubclassInfo = useMemo(
    () => klass?.subclasses.find((sc) => sc.id === subclassId) ?? null,
    [klass, subclassId]
  );

  // Subclasse em vigor neste level up: a já escolhida pelo personagem ou a que
  // está sendo escolhida agora.
  const effectiveSubclass = useMemo(() => {
    if (!klass || !character) return null;
    const id = character.subclass_id ?? subclassId;
    return klass.subclasses.find((sc) => sc.id === id) ?? null;
  }, [klass, character, subclassId]);

  // Conjuração EFETIVA no NOVO nível: a da classe (se conjuradora) ou a da
  // subclasse (ex.: Eldritch Knight), que só vale a partir do 1º nível da sua
  // tabela (nv 3) — antes disso a seção de magias não aparece.
  const casting = useMemo(() => {
    if (klass?.spellcasting) return klass.spellcasting;
    const sub = effectiveSubclass?.spellcasting;
    if (sub && sub.levels.some((l) => l.level === newLevel)) return sub;
    return null;
  }, [klass, effectiveSubclass, newLevel]);

  // Carrega a lista de magias da fonte de conjuração (classe ou a de origem da subclasse).
  useEffect(() => {
    if (!casting) {
      setSpells([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const list = await rulesService.spells(casting.spell_list_class_id);
        if (!cancelled) setSpells(list);
      } catch {
        if (!cancelled) setSpells([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [casting?.spell_list_class_id]);

  // Modificador do atributo de conjuração considerando os valores atuais.
  const spellcastingMod = useMemo(() => {
    if (!casting || !character) return 0;
    const key = ABILITY_BY_ABBR[casting.ability];
    const base = (character.ability_scores as any)[key] ?? 0;
    const asiBonus = (character.asi_scores as any)[key] ?? 0;
    return abilityModifier(base + asiBonus);
  }, [casting, character]);

  // Limite de magias no NOVO nível (reaproveita regra de prepared/known).
  const spellLimits = useMemo(() => {
    const sc = casting;
    if (!sc) return null;
    const row = sc.levels.find((l) => l.level === newLevel);
    const cantrips = row?.cantrips_known ?? 0;
    const maxSpellLevel = row?.max_spell_level ?? 0;
    let spellsLimit: number;
    if (sc.prepared) {
      const casterLevel = sc.half_caster ? Math.ceil(newLevel / 2) : newLevel;
      spellsLimit = Math.max(spellcastingMod + casterLevel, 1);
    } else {
      spellsLimit = row?.spells_known ?? 0;
    }
    return { cantrips, spells: spellsLimit, maxSpellLevel, prepared: sc.prepared };
  }, [casting, newLevel, spellcastingMod]);

  // Features novas que exigem escolha e que aparecem exatamente no novo nível.
  const newSelectableFeatures = useMemo(
    () =>
      newFeatures.filter(
        (f) => f.choice_count > 0 && f.options.length > 0 && f.level === newLevel
      ),
    [newFeatures, newLevel]
  );

  // Quantas magias/truques o personagem já tem (do nível atual).
  const currentSpellCount = useMemo(() => {
    if (!character) return { cantrips: 0, leveled: 0 };
    let cantrips = 0;
    let leveled = 0;
    for (const id of character.spell_ids) {
      const s = spells.find((x) => x.id === id);
      if (!s) continue;
      if (s.level === 0) cantrips += 1;
      else leveled += 1;
    }
    return { cantrips, leveled };
  }, [character, spells]);

  // Quantas magias NOVAS ainda pode escolher neste level up.
  const spellRoom = useMemo(() => {
    if (!spellLimits) return { cantrips: 0, leveled: 0 };
    return {
      cantrips: Math.max(spellLimits.cantrips - currentSpellCount.cantrips, 0),
      leveled: Math.max(spellLimits.spells - currentSpellCount.leveled, 0),
    };
  }, [spellLimits, currentSpellCount]);

  const asiRemaining = useMemo(
    () => POINTS_PER_ASI - ABILITIES.reduce((s, a) => s + (asi[a] ?? 0), 0),
    [asi]
  );

  function adjustAsi(ability: string, delta: number) {
    if (!character) return;
    setAsi((prev) => {
      const current = prev[ability] ?? 0;
      const next = current + delta;
      if (next < 0) return prev;
      const used = ABILITIES.reduce((s, a) => s + (prev[a] ?? 0), 0);
      if (delta > 0 && used >= POINTS_PER_ASI) return prev;
      const base = (character.ability_scores as any)[ability] ?? 0;
      const existingAsi = (character.asi_scores as any)[ability] ?? 0;
      if (base + existingAsi + next > ABILITY_CAP) return prev;
      return { ...prev, [ability]: next };
    });
  }

  function toggleNewSpell(spell: Spell) {
    setNewSpellIds((prev) => {
      if (prev.includes(spell.id)) return prev.filter((x) => x !== spell.id);
      if (isOffSchool(spell) && offSchoolLeft <= 0) return prev;
      const chosenCantrips = prev.filter(
        (id) => spells.find((s) => s.id === id)?.level === 0
      ).length;
      const chosenLeveled = prev.length - chosenCantrips;
      if (spell.level === 0 && chosenCantrips >= spellRoom.cantrips) return prev;
      if (spell.level > 0 && chosenLeveled >= spellRoom.leveled) return prev;
      return [...prev, spell.id];
    });
  }

  function toggleFeatureOption(feature: RuleFeature, optionId: number) {
    setNewFeatureOptionIds((prev) => {
      if (prev.includes(optionId)) return prev.filter((x) => x !== optionId);
      const optionIds = new Set(feature.options.map((o) => o.id));
      const chosenHere = prev.filter((id) => optionIds.has(id));
      let next = [...prev, optionId];
      if (chosenHere.length + 1 > feature.choice_count) {
        next = next.filter((id) => id !== chosenHere[0]);
      }
      return next;
    });
  }

  // Restrição de escola da subclasse (Eldritch Knight): das magias (nível >= 1),
  // só `allowedOff` podem ser de fora das escolas permitidas (1 no nv 3, +1 nos
  // níveis 8/14/20). `offLeft` = quantas ainda podem ser escolhidas AGORA.
  const schoolRule = useMemo(() => {
    const restricted = casting?.restricted_schools ?? [];
    if (!casting || restricted.length === 0 || !character) return null;
    const allowedOff = (casting.unrestricted_levels ?? []).filter((l) => l <= newLevel).length;
    const existingOff = character.spells.filter(
      (sp) => sp.level > 0 && !restricted.includes(sp.school ?? '')
    ).length;
    return { restricted, allowedOff, existingOff };
  }, [casting, character, newLevel]);
  const newOffSchoolCount = newSpellIds.filter((id) => {
    const sp = spells.find((x) => x.id === id);
    return !!schoolRule && !!sp && sp.level > 0 && !schoolRule.restricted.includes(sp.school);
  }).length;
  const offSchoolLeft = schoolRule
    ? Math.max(schoolRule.allowedOff - schoolRule.existingOff - newOffSchoolCount, 0)
    : Infinity;
  const isOffSchool = (sp: Spell) =>
    !!schoolRule && sp.level > 0 && !schoolRule.restricted.includes(sp.school);

  // Novas magias disponíveis (agrupadas por nível), respeitando nível máximo e
  // excluindo as já conhecidas.
  const availableSpellsByLevel = useMemo(() => {
    if (!spellLimits || !character) return [] as [number, Spell[]][];
    const known = new Set(character.spell_ids);
    const groups = new Map<number, Spell[]>();
    for (const s of spells) {
      if (known.has(s.id)) continue;
      if (s.level > spellLimits.maxSpellLevel) continue;
      const arr = groups.get(s.level) ?? [];
      arr.push(s);
      groups.set(s.level, arr);
    }
    return Array.from(groups.entries()).sort((a, b) => a[0] - b[0]);
  }, [spells, spellLimits, character]);

  function validate(): string | null {
    if (grantsAsi) {
      if (asiMode === 'asi' && asiRemaining !== 0) {
        return `Distribua os ${POINTS_PER_ASI} pontos de atributo (${asiRemaining} restante${asiRemaining !== 1 ? 's' : ''}).`;
      }
      if (asiMode === 'feat' && selectedFeatId == null) {
        return 'Escolha um feat.';
      }
    }
    if (subclassUnlocked && subclassId == null) {
      return 'Escolha uma subclasse.';
    }
    for (const feature of newSelectableFeatures) {
      const chosen = newFeatureOptionIds.filter((id) =>
        feature.options.some((o) => o.id === id)
      ).length;
      if (chosen !== feature.choice_count) {
        return `Escolha ${feature.choice_count} opção(ões) para ${feature.name}.`;
      }
    }
    return null;
  }

  async function handleConfirm() {
    if (!token || !character) return;
    setError(null);
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    const base = character.ability_scores;
    const prevAsi = character.asi_scores;
    const addAsi = (k: string) => (grantsAsi && asiMode === 'asi' ? asi[k] ?? 0 : 0);

    const payload = {
      name: character.name,
      race_id: character.race_id,
      subrace_id: character.subrace_id,
      character_class_id: character.character_class_id,
      subclass_id: subclassUnlocked ? subclassId : character.subclass_id,
      background_id: character.background_id,
      alignment_id: character.alignment_id,
      level: newLevel,
      ability_score_method: character.ability_score_method as Method,
      strength: base.strength,
      dexterity: base.dexterity,
      constitution: base.constitution,
      intelligence: base.intelligence,
      wisdom: base.wisdom,
      charisma: base.charisma,
      asi_strength: prevAsi.strength + addAsi('strength'),
      asi_dexterity: prevAsi.dexterity + addAsi('dexterity'),
      asi_constitution: prevAsi.constitution + addAsi('constitution'),
      asi_intelligence: prevAsi.intelligence + addAsi('intelligence'),
      asi_wisdom: prevAsi.wisdom + addAsi('wisdom'),
      asi_charisma: prevAsi.charisma + addAsi('charisma'),
      spell_ids: [...character.spell_ids, ...newSpellIds],
      feat_ids:
        grantsAsi && asiMode === 'feat' && selectedFeatId != null
          ? [...character.feat_ids, selectedFeatId]
          : character.feat_ids,
      skill_ids: character.skill_ids,
      language_ids: character.language_ids,
      proficiency_ids: character.proficiency_ids,
      feature_option_ids: [...character.feature_option_ids, ...newFeatureOptionIds],
    };

    setSubmitting(true);
    try {
      await characterService.update(token, character.id, payload);
      navigation.goBack();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erro ao subir de nível.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }
  if (loadError || !character || !klass) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{loadError ?? 'Não foi possível carregar.'}</Text>
      </View>
    );
  }
  if (character.level >= 20) {
    return (
      <View style={styles.center}>
        <Text style={styles.body}>Este personagem já está no nível máximo (20).</Text>
      </View>
    );
  }

  const availableFeats = feats.filter((f) => {
    if (character.feat_ids.includes(f.id)) return false;
    if (f.prerequisite) {
      const key = ABILITY_BY_ABBR[f.prerequisite.ability];
      const score =
        ((character.ability_scores as any)[key] ?? 0) +
        ((character.asi_scores as any)[key] ?? 0);
      if (score < f.prerequisite.min_score) return false;
    }
    return true;
  });

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>
        {character.name}: nível {character.level} → {newLevel}
      </Text>

      {grantsAsi && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Incremento de Atributo (ASI)</Text>
          <View style={styles.toggleRow}>
            <Pressable
              style={[styles.toggle, asiMode === 'asi' && styles.toggleOn]}
              onPress={() => setAsiMode('asi')}
            >
              <Text style={[styles.toggleText, asiMode === 'asi' && styles.toggleTextOn]}>
                +2 Atributos
              </Text>
            </Pressable>
            <Pressable
              style={[styles.toggle, asiMode === 'feat' && styles.toggleOn]}
              onPress={() => setAsiMode('feat')}
            >
              <Text style={[styles.toggleText, asiMode === 'feat' && styles.toggleTextOn]}>
                Escolher Feat
              </Text>
            </Pressable>
          </View>

          {asiMode === 'asi' ? (
            <>
              <Text style={styles.helper}>
                Distribua 2 pontos (restantes: {asiRemaining}).
              </Text>
              {ABILITIES.map((a) => {
                const total =
                  ((character.ability_scores as any)[a] ?? 0) +
                  ((character.asi_scores as any)[a] ?? 0) +
                  (asi[a] ?? 0);
                return (
                  <View key={a} style={styles.abilityRow}>
                    <Text style={styles.abilityLabel}>
                      {ABILITY_LABELS[a]} ({total})
                    </Text>
                    <View style={styles.stepper}>
                      <Pressable style={styles.stepBtn} onPress={() => adjustAsi(a, -1)}>
                        <Text style={styles.stepBtnText}>−</Text>
                      </Pressable>
                      <Text style={styles.stepValue}>+{asi[a] ?? 0}</Text>
                      <Pressable style={styles.stepBtn} onPress={() => adjustAsi(a, 1)}>
                        <Text style={styles.stepBtnText}>+</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </>
          ) : (
            <View>
              {availableFeats.length === 0 ? (
                <Text style={styles.helper}>Nenhum feat disponível.</Text>
              ) : (
                availableFeats.map((f) => {
                  const selected = selectedFeatId === f.id;
                  const open = expandedFeatId === f.id;
                  return (
                    <View
                      key={f.id}
                      style={[styles.featRow, selected && styles.featRowOn]}
                    >
                      <Pressable
                        style={styles.featHeader}
                        onPress={() =>
                          setSelectedFeatId(selected ? null : f.id)
                        }
                      >
                        <Text style={styles.featRadio}>{selected ? '◉' : '○'}</Text>
                        <Text style={styles.featName}>{f.name}</Text>
                        <Pressable
                          hitSlop={8}
                          onPress={() =>
                            setExpandedFeatId(open ? null : f.id)
                          }
                        >
                          <Text style={styles.featToggle}>
                            {open ? 'Ocultar ▾' : 'Detalhes ▸'}
                          </Text>
                        </Pressable>
                      </Pressable>
                      {open && (
                        <Text style={styles.featDesc}>
                          {f.description || 'Sem descrição disponível.'}
                        </Text>
                      )}
                    </View>
                  );
                })
              )}
            </View>
          )}
        </View>
      )}

      {subclassUnlocked && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Subclasse</Text>
          <View style={styles.chips}>
            {klass.subclasses.map((sc) => (
              <Pressable
                key={sc.id}
                style={[styles.chip, subclassId === sc.id && styles.chipOn]}
                onPress={() => setSubclassId(subclassId === sc.id ? null : sc.id)}
              >
                <Text style={[styles.chipText, subclassId === sc.id && styles.chipTextOn]}>
                  {sc.name}
                </Text>
              </Pressable>
            ))}
          </View>
          {selectedSubclassInfo && (
            <>
              <Pressable
                style={styles.subclassToggle}
                onPress={() => setShowSubclassInfo((v) => !v)}
              >
                <Text style={styles.featToggle}>
                  {showSubclassInfo ? 'Ocultar detalhes' : 'Ver detalhes'}
                </Text>
                <Text style={styles.featToggle}>{showSubclassInfo ? '▾' : '▸'}</Text>
              </Pressable>
              {showSubclassInfo && (
                <Text style={styles.featDesc}>
                  {describeSubclass(selectedSubclassInfo)}
                </Text>
              )}
            </>
          )}
        </View>
      )}

      {newSelectableFeatures.map((feature) => {
        const chosen = newFeatureOptionIds.filter((id) =>
          feature.options.some((o) => o.id === id)
        ).length;
        return (
          <View key={feature.id} style={styles.section}>
            <Text style={styles.sectionTitle}>
              {feature.name} ({chosen}/{feature.choice_count})
            </Text>
            <View style={styles.chips}>
              {feature.options.map((o) => (
                <Pressable
                  key={o.id}
                  style={[
                    styles.chip,
                    newFeatureOptionIds.includes(o.id) && styles.chipOn,
                  ]}
                  onPress={() => toggleFeatureOption(feature, o.id)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      newFeatureOptionIds.includes(o.id) && styles.chipTextOn,
                    ]}
                  >
                    {o.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        );
      })}

      {casting && (spellRoom.cantrips > 0 || spellRoom.leveled > 0) && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Novas magias (truques: {spellRoom.cantrips}, magias: {spellRoom.leveled})
          </Text>
          {schoolRule && (
            <Text style={styles.helper}>
              Escolas: a maioria das magias deve ser de {schoolRule.restricted.join(' ou ')}.
              Livres (qualquer escola) restantes: {offSchoolLeft}. Truques não têm restrição.
            </Text>
          )}
          {availableSpellsByLevel.map(([lvl, list]) => (
            <View key={lvl} style={{ marginTop: 8 }}>
              <Text style={styles.helper}>{lvl === 0 ? 'Truques' : `Nível ${lvl}`}</Text>
              <View style={styles.chips}>
                {list
                  .filter((s) => newSpellIds.includes(s.id) || !isOffSchool(s) || offSchoolLeft > 0)
                  .map((s) => (
                  <Pressable
                    key={s.id}
                    style={[styles.chip, newSpellIds.includes(s.id) && styles.chipOn]}
                    onPress={() => toggleNewSpell(s)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        newSpellIds.includes(s.id) && styles.chipTextOn,
                      ]}
                    >
                      {s.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </View>
      )}

      {!grantsAsi &&
        !subclassUnlocked &&
        newSelectableFeatures.length === 0 &&
        !(casting && (spellRoom.cantrips > 0 || spellRoom.leveled > 0)) && (
          <Text style={styles.helper}>
            Nenhuma escolha necessária neste nível. As novas características de classe
            são aplicadas automaticamente.
          </Text>
        )}

      {error && <Text style={styles.error}>{error}</Text>}

      <Pressable
        style={[styles.confirm, submitting && styles.confirmDisabled]}
        onPress={handleConfirm}
        disabled={submitting}
      >
        {submitting ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.confirmText}>Confirmar nível {newLevel}</Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: c.bg },
  content: { padding: 20, paddingBottom: 60 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.bg,
    padding: 20,
  },
  title: { fontSize: 20, fontWeight: '700', color: c.text, marginBottom: 16 },
  section: { marginBottom: 20 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: c.text, marginBottom: 10 },
  helper: { fontSize: 13, color: c.textMuted, marginBottom: 8 },
  body: { fontSize: 15, color: c.textSecondary, textAlign: 'center' },
  toggleRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  toggle: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: c.borderStrong,
    alignItems: 'center',
    backgroundColor: c.surface,
  },
  toggleOn: { backgroundColor: c.accent, borderColor: c.accent },
  toggleText: { fontSize: 14, fontWeight: '600', color: c.text },
  toggleTextOn: { color: c.onPrimary },
  abilityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  abilityLabel: { fontSize: 14, color: c.text },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { color: c.onPrimary, fontSize: 18, fontWeight: '700' },
  stepValue: { fontSize: 16, fontWeight: '700', minWidth: 34, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.borderStrong,
    backgroundColor: c.surface,
  },
  chipOn: { backgroundColor: c.accent, borderColor: c.accent },
  chipText: { fontSize: 14, color: c.text },
  chipTextOn: { color: c.onPrimary },
  featRow: {
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 8,
    marginBottom: 8,
    backgroundColor: c.surface,
  },
  featRowOn: { borderColor: c.accent, backgroundColor: c.accentSoft },
  featHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  featRadio: { fontSize: 16, color: c.accent },
  featName: { flex: 1, fontSize: 14, fontWeight: '600', color: c.text },
  featToggle: { fontSize: 13, color: c.link, fontWeight: '600' },
  subclassToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  featDesc: {
    fontSize: 13,
    color: c.textSecondary,
    lineHeight: 19,
    paddingHorizontal: 12,
    paddingBottom: 10,
  },
  error: { color: c.danger, marginTop: 8, marginBottom: 8 },
  confirm: {
    backgroundColor: c.accent,
    borderRadius: 10,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 12,
  },
  confirmDisabled: { opacity: 0.6 },
  confirmText: { color: c.onPrimary, fontSize: 16, fontWeight: '700' },
});
