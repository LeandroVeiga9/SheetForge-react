import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useHeaderHeight } from '@react-navigation/elements';
import { useAuth } from '../context/AuthContext';
import { rulesService } from '../services/rulesService';
import {
  characterService,
  type CreateCharacterPayload,
} from '../services/characterService';
import { ApiError } from '../services/apiClient';
import type {
  Race,
  CharacterClass,
  Spell,
  Alignment,
  Background,
  Feat,
  Skill,
  Language,
  Proficiency,
  Equipment,
  RuleFeature,
  SubraceSummary,
} from '../types/rules';
import { useStyles } from '../theme/ThemeContext';
import ThemedTextInput from '../theme/ThemedTextInput';
import Text from '../theme/ThemedText';
import type { Colors } from '../theme/colors';
import { describeSubclass } from '../utils/describeSubclass';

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

// Sigla do atributo (como vem do backend) para a chave usada no estado.
const ABILITY_BY_ABBR: Record<string, string> = {
  str: 'strength',
  dex: 'dexterity',
  con: 'constitution',
  int: 'intelligence',
  wis: 'wisdom',
  cha: 'charisma',
};

const METHOD_LABELS: Record<Method, string> = {
  standard_array: 'Standard Array',
  point_buy: 'Point Buy',
  manual: 'Manual / Rolagem',
};

// Valores fixos do Standard Array (D&D 5e). Cada valor é usado uma única vez.
const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];

// Teto de cada atributo após aplicar ASI (D&D 5e).
const ABILITY_CAP = 20;
// Cada ASI concede 2 pontos para distribuir.
const POINTS_PER_ASI = 2;

// Conta quantos ASIs a classe concede até o nível informado, a partir dos
// níveis de ASI vindos do backend (ex.: [4,6,8,12,14,16,19] para Fighter).
function asiPointsFor(asiLevels: number[] | undefined, level: number): number {
  if (!asiLevels) return 0;
  const count = asiLevels.filter((lvl) => level >= lvl).length;
  return count * POINTS_PER_ASI;
}

// Modificador de atributo (D&D 5e): floor((valor - 10) / 2).
function abilityModifier(value: number): number {
  return Math.floor((value - 10) / 2);
}

// Formata o modificador com sinal: 3 -> "+3", -1 -> "-1", 0 -> "+0".
function formatModifier(value: number): string {
  const mod = abilityModifier(value);
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

const ABILITY_ABBR_LABEL: Record<string, string> = {
  str: 'FOR',
  dex: 'DES',
  con: 'CON',
  int: 'INT',
  wis: 'SAB',
  cha: 'CAR',
};

// Monta uma descrição resumida da raça a partir dos dados mecânicos.
function describeRace(r: Race): string {
  const parts: string[] = [];
  if (r.size) parts.push(`Tamanho ${r.size}`);
  if (r.speed != null) parts.push(`deslocamento ${r.speed} ft`);
  const header = parts.join(', ');

  const bonuses = r.ability_bonuses
    .map((b) => `${formatBonus(b.bonus)} ${ABILITY_ABBR_LABEL[b.ability] ?? b.ability}`)
    .join(', ');
  const langs = r.languages.map((l) => l.name).join(', ');
  const traits = r.traits.map((t) => t.name).join(', ');

  const lines: string[] = [];
  if (header) lines.push(header + '.');
  if (bonuses) lines.push(`Atributos: ${bonuses}.`);
  if (langs) lines.push(`Idiomas: ${langs}.`);
  if (traits) lines.push(`Traços: ${traits}.`);
  return lines.join('\n');
}

function formatBonus(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}

// Monta uma descrição resumida da classe a partir dos dados mecânicos.
function describeClass(c: CharacterClass): string {
  const lines: string[] = [];
  if (c.hit_die) lines.push(`Dado de vida: d${c.hit_die}.`);
  if (c.saving_throws.length > 0) {
    const saves = c.saving_throws
      .map((s) => ABILITY_ABBR_LABEL[s] ?? s.toUpperCase())
      .join(', ');
    lines.push(`Salvamentos: ${saves}.`);
  }
  lines.push(
    c.spellcaster
      ? `Conjurador (${(ABILITY_ABBR_LABEL[c.spellcasting_ability ?? ''] ?? c.spellcasting_ability ?? '').toString()}).`
      : 'Não conjurador.'
  );
  if (c.skill_choices.count > 0) {
    lines.push(`Escolhe ${c.skill_choices.count} perícia(s).`);
  }
  return lines.join('\n');
}

// Descrição mecânica de uma subraça (bônus de atributo).
function describeSubrace(sr: SubraceSummary): string {
  const bonuses = (sr.ability_bonuses ?? [])
    .map((b) => `${formatBonus(b.bonus)} ${ABILITY_ABBR_LABEL[b.ability] ?? b.ability}`)
    .join(', ');
  return bonuses ? `Atributos: ${bonuses}.` : 'Sem bônus de atributo adicionais.';
}

// Descrição mecânica de um background (perícias, ferramentas, característica).
function describeBackground(b: Background): string {
  const lines: string[] = [];
  const skills = b.skills.map((s) => s.name).join(', ');
  if (skills) lines.push(`Perícias: ${skills}.`);
  const profs = (b.proficiencies ?? []).map((p) => p.name).join(', ');
  if (profs) lines.push(`Proficiências: ${profs}.`);
  if (b.language_choice_count > 0) {
    lines.push(`Idiomas adicionais: ${b.language_choice_count}.`);
  }
  if (b.feature_name) lines.push(`Característica: ${b.feature_name}.`);
  if (b.feature_description) lines.push(b.feature_description);
  return lines.join('\n');
}

// Point Buy (D&D 5e): orçamento de 27 pontos, atributos de 8 a 15.
const POINT_BUY_BUDGET = 27;
const POINT_BUY_MIN = 8;
const POINT_BUY_MAX = 15;
const POINT_BUY_COST: Record<number, number> = {
  8: 0,
  9: 1,
  10: 2,
  11: 3,
  12: 4,
  13: 5,
  14: 7,
  15: 9,
};

export default function CreateCharacterScreen({ navigation }: any) {
  const styles = useStyles(createStyles);
  const { token } = useAuth();
  const headerHeight = useHeaderHeight();

  const [loadingRules, setLoadingRules] = useState(true);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [races, setRaces] = useState<Race[]>([]);
  const [classes, setClasses] = useState<CharacterClass[]>([]);
  const [alignments, setAlignments] = useState<Alignment[]>([]);
  const [backgrounds, setBackgrounds] = useState<Background[]>([]);
  const [feats, setFeats] = useState<Feat[]>([]);
  const [allSkills, setAllSkills] = useState<Skill[]>([]);
  const [allLanguages, setAllLanguages] = useState<Language[]>([]);
  const [allProficiencies, setAllProficiencies] = useState<Proficiency[]>([]);
  const [equipments, setEquipments] = useState<Equipment[]>([]);

  const [name, setName] = useState('');
  const [level, setLevel] = useState(1);
  const [levelText, setLevelText] = useState('1');
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [raceId, setRaceId] = useState<number | null>(null);
  const [subraceId, setSubraceId] = useState<number | null>(null);
  const [classId, setClassId] = useState<number | null>(null);
  const [subclassId, setSubclassId] = useState<number | null>(null);
  const [backgroundId, setBackgroundId] = useState<number | null>(null);
  const [alignmentId, setAlignmentId] = useState<number | null>(null);
  const [selectedFeatIds, setSelectedFeatIds] = useState<number[]>([]);
  const [selectedSkillIds, setSelectedSkillIds] = useState<number[]>([]);
  const [selectedLanguageIds, setSelectedLanguageIds] = useState<number[]>([]);
  const [selectedToolIds, setSelectedToolIds] = useState<number[]>([]);
  const [selectedEquipmentIds, setSelectedEquipmentIds] = useState<number[]>([]);
  const [equipmentQuery, setEquipmentQuery] = useState('');
  const [equipmentCategory, setEquipmentCategory] = useState<string | null>(null);

  // Features de classe que exigem escolha (ex.: Fighting Style) e as opções
  // selecionadas pelo jogador. Carregadas por classe + nível.
  const [selectableFeatures, setSelectableFeatures] = useState<RuleFeature[]>([]);
  const [selectedFeatureOptionIds, setSelectedFeatureOptionIds] = useState<number[]>([]);

  // Slot de magia cuja descrição está expandida (ex.: "cantrip-0", "spell-1").
  const [expandedSpellSlot, setExpandedSpellSlot] = useState<string | null>(null);
  function toggleSpellDescription(key: string) {
    setExpandedSpellSlot((prev) => (prev === key ? null : key));
  }

  // Descrição mecânica (raça/classe) atualmente expandida ("race" | "class").
  const [expandedInfo, setExpandedInfo] = useState<string | null>(null);
  function toggleInfo(key: string) {
    setExpandedInfo((prev) => (prev === key ? null : key));
  }

  // Magias (apenas para classes conjuradoras).
  const [spells, setSpells] = useState<Spell[]>([]);
  const [loadingSpells, setLoadingSpells] = useState(false);
  const [spellsError, setSpellsError] = useState<string | null>(null);
  const [selectedSpellIds, setSelectedSpellIds] = useState<number[]>([]);

  // Alocações de ASI (incrementos por atributo).
  const [asi, setAsi] = useState<Record<string, number>>({
    strength: 0,
    dexterity: 0,
    constitution: 0,
    intelligence: 0,
    wisdom: 0,
    charisma: 0,
  });
  const [method, setMethod] = useState<Method>('standard_array');
  const [scores, setScores] = useState<Record<string, string>>({
    strength: '',
    dexterity: '',
    constitution: '',
    intelligence: '',
    wisdom: '',
    charisma: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [r, c, al, bg, ft, sk, lg, pf, eq] = await Promise.all([
          rulesService.races(),
          rulesService.classes(),
          rulesService.alignments(),
          rulesService.backgrounds(),
          rulesService.feats(),
          rulesService.skills(),
          rulesService.languages(),
          rulesService.proficiencies(),
          rulesService.equipments(),
        ]);
        setRaces(r);
        setClasses(c);
        setAlignments(al);
        setBackgrounds(bg);
        setFeats(ft);
        setAllSkills(sk);
        setAllLanguages(lg);
        setAllProficiencies(pf);
        setEquipments(eq);
      } catch (err) {
        setRulesError(
          err instanceof ApiError ? err.message : 'Erro ao carregar regras.'
        );
      } finally {
        setLoadingRules(false);
      }
    })();
  }, []);

  const selectedRace = useMemo(
    () => races.find((r) => r.id === raceId) ?? null,
    [races, raceId]
  );
  const selectedClass = useMemo(
    () => classes.find((c) => c.id === classId) ?? null,
    [classes, classId]
  );
  const selectedSubclass = useMemo(
    () => selectedClass?.subclasses.find((sc) => sc.id === subclassId) ?? null,
    [selectedClass, subclassId]
  );
  // Conjuração EFETIVA: a da classe (se conjuradora) ou a da subclasse escolhida
  // (ex.: Eldritch Knight), esta só a partir do 1º nível da sua tabela (nv 3).
  // `castingSource` é o nome de quem concede a conjuração (classe ou subclasse).
  const casting = useMemo(() => {
    if (selectedClass?.spellcasting) return selectedClass.spellcasting;
    const sub = selectedSubclass?.spellcasting;
    if (sub && sub.levels.some((l) => l.level === level)) return sub;
    return null;
  }, [selectedClass, selectedSubclass, level]);
  const castingSource = selectedClass?.spellcasting
    ? selectedClass.name
    : (selectedSubclass?.name ?? '');
  // Restrição de escola da subclasse (ex.: Eldritch Knight só abjuração/evocação,
  // com algumas magias livres liberadas nos níveis 3/8/14/20). Truques não contam.
  const schoolRule = useMemo(() => {
    const restricted = casting?.restricted_schools ?? [];
    if (restricted.length === 0) return null;
    const allowedOff = (casting?.unrestricted_levels ?? []).filter((l) => l <= level).length;
    return { restricted, allowedOff };
  }, [casting, level]);
  const isOffSchool = (sp: { level: number; school: string }) =>
    !!schoolRule && sp.level > 0 && !schoolRule.restricted.includes(sp.school);
  const selectedBackground = useMemo(
    () => backgrounds.find((b) => b.id === backgroundId) ?? null,
    [backgrounds, backgroundId]
  );

  // Perícias que a classe permite escolher (lista + quantidade).
  const skillChoiceCount = selectedClass?.skill_choices.count ?? 0;
  const skillOptions = selectedClass?.skill_choices.options ?? [];

  // Ferramentas/instrumentos que a classe permite escolher.
  const toolChoiceCount = selectedClass?.tool_choice_count ?? 0;

  // Idiomas adicionais a escolher (raça + background).
  const languageChoiceCount =
    (selectedRace?.language_choice_count ?? 0) +
    (selectedBackground?.language_choice_count ?? 0);
  // Idiomas já concedidos pela raça (não precisam ser escolhidos).
  const racialLanguageIds = useMemo(
    () => new Set((selectedRace?.languages ?? []).map((l) => l.id)),
    [selectedRace]
  );

  // Ao trocar de classe, limpa escolhas dependentes da classe.
  useEffect(() => {
    setSelectedSkillIds([]);
    setSelectedToolIds([]);
  }, [classId]);

  // Remove feats selecionados cujo pré-requisito deixou de ser atendido
  // quando os atributos (base/ASI) ou a raça/subraça mudam.
  useEffect(() => {
    setSelectedFeatIds((prev) => {
      const stillValid = prev.filter((id) => {
        const feat = feats.find((f) => f.id === id);
        return feat ? featPrereqMet(feat) : false;
      });
      return stillValid.length === prev.length ? prev : stillValid;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scores, asi, feats, raceId, subraceId]);

  // Reconcilia os idiomas escolhidos quando a raça/background muda:
  // - remove os que a raça passou a conceder (ficam fora da lista de escolha);
  // - remove ids que não existem mais na lista de idiomas;
  // - corta o excesso se a quantidade permitida diminuiu.
  // Evita o estado "preso" em que um idioma selecionado some da lista.
  useEffect(() => {
    setSelectedLanguageIds((prev) => {
      const validIds = new Set(allLanguages.map((l) => l.id));
      const filtered = prev.filter(
        (id) => validIds.has(id) && !racialLanguageIds.has(id)
      );
      const capped = filtered.slice(0, languageChoiceCount);
      // Só atualiza se mudou, para não disparar re-render à toa.
      if (
        capped.length === prev.length &&
        capped.every((id, i) => id === prev[i])
      ) {
        return prev;
      }
      return capped;
    });
  }, [racialLanguageIds, languageChoiceCount, allLanguages]);

  function toggleFromList(
    id: number,
    setFn: React.Dispatch<React.SetStateAction<number[]>>
  ) {
    setFn((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  // Alterna uma opção de feature respeitando o choice_count da feature:
  // - se já estava marcada, desmarca;
  // - senão, marca; se exceder o limite da feature, remove a opção mais antiga
  //   DESSA feature (comportamento natural para choice_count = 1: substitui).
  function toggleFeatureOption(feature: RuleFeature, optionId: number) {
    setSelectedFeatureOptionIds((prev) => {
      if (prev.includes(optionId)) {
        return prev.filter((id) => id !== optionId);
      }
      const featureOptionIds = new Set(feature.options.map((o) => o.id));
      const chosenInThisFeature = prev.filter((id) => featureOptionIds.has(id));
      let next = [...prev, optionId];
      if (chosenInThisFeature.length + 1 > feature.choice_count) {
        // Remove a opção mais antiga desta feature para abrir espaço.
        const toRemove = chosenInThisFeature[0];
        next = next.filter((id) => id !== toRemove);
      }
      return next;
    });
  }

  // Rótulos amigáveis das categorias de equipamento.
  const EQUIP_CATEGORY_LABELS: Record<string, string> = {
    weapon: 'Armas',
    armor: 'Armaduras/Escudos',
    'adventuring-gear': 'Aventura',
    tools: 'Ferramentas',
    'mounts-and-vehicles': 'Montarias',
  };
  const EQUIP_CATEGORY_ORDER = [
    'weapon',
    'armor',
    'adventuring-gear',
    'tools',
    'mounts-and-vehicles',
  ];

  // Máximo de resultados renderizados por vez (evita renderizar os 237 itens).
  const EQUIPMENT_RESULT_LIMIT = 30;

  // Mapa id -> equipamento, para resolver os selecionados rapidamente.
  const equipmentById = useMemo(() => {
    const m = new Map<number, Equipment>();
    for (const e of equipments) m.set(e.id, e);
    return m;
  }, [equipments]);

  // Categorias presentes nos dados (para os filtros).
  const equipmentCategories = useMemo(() => {
    const present = new Set(equipments.map((e) => e.category));
    return EQUIP_CATEGORY_ORDER.filter((c) => present.has(c));
  }, [equipments]);

  // Resultados filtrados por busca e categoria, limitados.
  const equipmentResults = useMemo(() => {
    const q = equipmentQuery.trim().toLowerCase();
    // Só filtra quando há busca ou categoria selecionada (evita listar tudo).
    if (!q && !equipmentCategory) return [];
    let list = equipments;
    if (equipmentCategory) list = list.filter((e) => e.category === equipmentCategory);
    if (q) list = list.filter((e) => e.name.toLowerCase().includes(q));
    return list.slice(0, EQUIPMENT_RESULT_LIMIT);
  }, [equipments, equipmentQuery, equipmentCategory]);

  // Total de itens que casam com o filtro (para avisar quando truncado).
  const equipmentMatchCount = useMemo(() => {
    const q = equipmentQuery.trim().toLowerCase();
    if (!q && !equipmentCategory) return 0;
    let list = equipments;
    if (equipmentCategory) list = list.filter((e) => e.category === equipmentCategory);
    if (q) list = list.filter((e) => e.name.toLowerCase().includes(q));
    return list.length;
  }, [equipments, equipmentQuery, equipmentCategory]);

  function equipmentDetail(e: Equipment): string {
    if (e.weapon?.damage_dice) return ` (${e.weapon.damage_dice})`;
    if (e.armor) return ` (CA ${e.armor.base})`;
    return '';
  }

  // Verifica se o personagem atende ao pré-requisito de atributo de um feat,
  // usando o valor final (base + ASI). Feats sem pré-requisito sempre passam.
  function featPrereqMet(feat: Feat): boolean {
    // Pré-requisito de atributo (valor final = base + ASI).
    if (feat.prerequisite) {
      const key = ABILITY_BY_ABBR[feat.prerequisite.ability];
      const finalScore = (Number(scores[key]) || 0) + (asi[key] ?? 0);
      if (finalScore < feat.prerequisite.min_score) return false;
    }
    // Pré-requisito de raça: satisfeito se a raça OU a subraça selecionada
    // estiver na lista de raças aceitas pelo feat.
    if (feat.prerequisite_races && feat.prerequisite_races.length > 0) {
      const raceName = selectedRace?.name ?? null;
      const subraceName =
        selectedRace?.subraces.find((sr) => sr.id === subraceId)?.name ?? null;
      const ok = [raceName, subraceName].some(
        (n) => n != null && feat.prerequisite_races.includes(n)
      );
      if (!ok) return false;
    }
    return true;
  }

  // O feat tem pré-requisito de raça?
  function featHasRacePrereq(feat: Feat): boolean {
    return (feat.prerequisite_races?.length ?? 0) > 0;
  }

  // Feats disponíveis para o SELECT de adicionar:
  // - oculta feats com pré-requisito de raça não atendido (só aparecem depois
  //   de selecionar a raça necessária);
  // - oculta feats com pré-requisito de atributo não atendido;
  // - oculta os já escolhidos.
  const availableFeats = useMemo(
    () =>
      feats.filter(
        (f) => !selectedFeatIds.includes(f.id) && featPrereqMet(f)
      ),
    // featPrereqMet depende de scores/asi/raça; incluímos as dependências reais.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [feats, selectedFeatIds, scores, asi, raceId, subraceId]
  );

  // Carrega as magias da classe quando ela é conjuradora. Ao trocar de
  // classe, limpa a seleção anterior para não enviar magias de outra classe.
  useEffect(() => {
    setSelectedSpellIds([]);
    setSpells([]);
    setSpellsError(null);

    if (!casting) return;

    let cancelled = false;
    setLoadingSpells(true);
    (async () => {
      try {
        const result = await rulesService.spells(casting.spell_list_class_id);
        if (!cancelled) setSpells(result);
      } catch (err) {
        if (!cancelled) {
          setSpellsError(
            err instanceof ApiError ? err.message : 'Erro ao carregar magias.'
          );
        }
      } finally {
        if (!cancelled) setLoadingSpells(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [casting?.spell_list_class_id]);

  // Carrega as features de classe que exigem escolha (ex.: Fighting Style),
  // filtrando por classe e nível. Ao trocar de classe/nível, limpa as escolhas
  // anteriores para não enviar opções inválidas.
  useEffect(() => {
    setSelectableFeatures([]);
    setSelectedFeatureOptionIds([]);

    if (!classId) return;

    let cancelled = false;
    (async () => {
      try {
        const all = await rulesService.features(classId, level);
        if (cancelled) return;
        // Apenas features com escolha (choice_count > 0) e com opções.
        setSelectableFeatures(
          all.filter((f) => f.choice_count > 0 && f.options.length > 0)
        );
      } catch {
        // Silencioso: sem features selecionáveis, a seção simplesmente não aparece.
        if (!cancelled) setSelectableFeatures([]);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [classId, level]);

  // Abre a galeria para escolher a imagem do personagem.
  async function pickAvatar() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Permissão necessária',
        'Precisamos de acesso à galeria para escolher uma imagem.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });

    if (!result.canceled) {
      setAvatarUri(result.assets[0].uri);
    }
  }

  // IDs selecionados que são truques (nível 0) e magias (nível>=1), na ordem.
  const selectedCantripIds = useMemo(
    () =>
      selectedSpellIds.filter(
        (id) => spells.find((s) => s.id === id)?.level === 0
      ),
    [selectedSpellIds, spells]
  );
  const selectedLeveledIds = useMemo(
    () =>
      selectedSpellIds.filter((id) => {
        const lvl = spells.find((s) => s.id === id)?.level;
        return lvl !== undefined && lvl > 0;
      }),
    [selectedSpellIds, spells]
  );

  // Define (ou limpa) a magia de um "slot". `current` é o id atualmente no slot
  // (para substituir) e `next` o id escolhido (ou null para limpar).
  function setSpellInSlot(current: number | null, next: number | null) {
    setSelectedSpellIds((prev) => {
      let list = current != null ? prev.filter((id) => id !== current) : [...prev];
      if (next != null && !list.includes(next)) list = [...list, next];
      return list;
    });
  }

  // Define (ou limpa) a ferramenta/instrumento de um "slot".
  function setToolInSlot(current: number | null, next: number | null) {
    setSelectedToolIds((prev) => {
      let list = current != null ? prev.filter((id) => id !== current) : [...prev];
      if (next != null && !list.includes(next)) list = [...list, next];
      return list;
    });
  }

  // Modificador do atributo de conjuração (base + ASI), usado para o limite
  // de magias preparadas (Clérigo/Druida/Paladino/Mago).
  const spellcastingModifier = useMemo(() => {
    const ability = casting?.ability;
    if (!ability) return 0;
    const key = ABILITY_BY_ABBR[ability];
    const score = (Number(scores[key]) || 0) + (asi[key] ?? 0);
    return abilityModifier(score);
  }, [casting, scores, asi]);

  // Bônus raciais (raça + subraça selecionada) por sigla: { str: 2, dex: 1, ... }.
  const racialBonuses = useMemo(() => {
    const acc: Record<string, number> = {};
    const add = (list?: { ability: string; bonus: number }[]) =>
      (list ?? []).forEach((b) => {
        acc[b.ability] = (acc[b.ability] ?? 0) + b.bonus;
      });
    add(selectedRace?.ability_bonuses);
    add(selectedRace?.subraces.find((sr) => sr.id === subraceId)?.ability_bonuses);
    return acc;
  }, [selectedRace, subraceId]);

  // Valor FINAL de um atributo (base + ASI + racial) — igual ao que a ficha mostra.
  // `a` é a chave longa ("strength"); mapeia para a sigla ("str") do bônus racial.
  function finalScoreFor(a: string): number {
    const abbr = Object.keys(ABILITY_BY_ABBR).find((k) => ABILITY_BY_ABBR[k] === a);
    const racial = abbr ? (racialBonuses[abbr] ?? 0) : 0;
    return (Number(scores[a]) || 0) + (asi[a] ?? 0) + racial;
  }

  // Limites de conjuração para a classe/nível atuais:
  // - cantrips: truques conhecidos (tabela);
  // - spells: magias (nível>=1) — known usa spells_known; prepared = mod +
  //   nível de conjuração (metade p/ half caster, mínimo 1);
  // - maxSpellLevel: maior nível de magia disponível.
  const spellLimits = useMemo(() => {
    const sc = casting;
    if (!sc) return null;
    const row = sc.levels.find((l) => l.level === level);
    const cantrips = row?.cantrips_known ?? 0;
    const maxSpellLevel = row?.max_spell_level ?? 0;

    let spellsLimit: number;
    if (sc.prepared) {
      const casterLevel = sc.half_caster ? Math.floor(level / 2) : level;
      spellsLimit = Math.max(spellcastingModifier + casterLevel, 1);
    } else {
      spellsLimit = row?.spells_known ?? 0;
    }
    return { cantrips, spells: spellsLimit, maxSpellLevel, prepared: sc.prepared };
  }, [casting, level, spellcastingModifier]);

  // Contagem atual de truques e magias (nível>=1) selecionados.
  const selectedSpellCounts = useMemo(() => {
    let cantrips = 0;
    let leveled = 0;
    for (const id of selectedSpellIds) {
      const spell = spells.find((s) => s.id === id);
      if (!spell) continue;
      if (spell.level === 0) cantrips += 1;
      else leveled += 1;
    }
    return { cantrips, leveled };
  }, [selectedSpellIds, spells]);

  // Remove magias selecionadas que deixaram de ser válidas quando o limite muda
  // (ex.: trocou de classe/nível, ou o nível máximo de magia diminuiu).
  useEffect(() => {
    if (!spellLimits) return;
    setSelectedSpellIds((prev) => {
      const filtered = prev.filter((id) => {
        const spell = spells.find((s) => s.id === id);
        if (!spell) return false;
        return spell.level <= spellLimits.maxSpellLevel;
      });
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [spellLimits, spells]);

  // Pontos de ASI disponíveis para a classe/nível atuais.
  const asiAvailable = useMemo(
    () => asiPointsFor(selectedClass?.asi_levels, level),
    [selectedClass, level]
  );
  const asiUsed = useMemo(
    () => ABILITIES.reduce((sum, a) => sum + (asi[a] ?? 0), 0),
    [asi]
  );
  const asiRemaining = asiAvailable - asiUsed;

  // Zera as alocações de ASI quando a classe muda (pontos podem mudar).
  useEffect(() => {
    setAsi({
      strength: 0,
      dexterity: 0,
      constitution: 0,
      intelligence: 0,
      wisdom: 0,
      charisma: 0,
    });
  }, [classId]);

  // Ajusta o ASI de um atributo respeitando: não-negativo, orçamento de
  // pontos e teto 20 sobre o valor base.
  function adjustAsi(ability: string, delta: number) {
    setAsi((prev) => {
      const current = prev[ability] ?? 0;
      const next = current + delta;
      if (next < 0) return prev;

      const base = Number(scores[ability]) || 0;
      if (base + next > ABILITY_CAP) return prev;

      const used = ABILITIES.reduce((sum, a) => sum + (prev[a] ?? 0), 0);
      if (used - current + next > asiAvailable) return prev;

      return { ...prev, [ability]: next };
    });
  }

  function setScore(ability: string, value: string) {
    // mantém apenas dígitos
    const clean = value.replace(/[^0-9]/g, '').slice(0, 2);
    setScores((prev) => ({ ...prev, [ability]: clean }));
  }

  // Nível: aceita digitação livre (até 2 dígitos) e mantém `level` sincronizado
  // quando o valor digitado é válido (1-20).
  function changeLevelText(value: string) {
    const clean = value.replace(/[^0-9]/g, '').slice(0, 2);
    setLevelText(clean);
    const n = Number(clean);
    if (clean !== '' && n >= 1 && n <= 20) setLevel(n);
  }

  // Ao sair do campo, normaliza para um valor válido entre 1 e 20.
  function commitLevel() {
    let n = Number(levelText);
    if (Number.isNaN(n) || n < 1) n = 1;
    if (n > 20) n = 20;
    setLevel(n);
    setLevelText(String(n));
  }

  // Ao trocar de método, zera os atributos para evitar estados inconsistentes
  // (ex.: valores de Standard Array ficarem presos ao mudar para manual).
  // - standard_array: começa vazio (usuário escolhe os valores do array).
  // - point_buy: todos começam no mínimo (8), consumindo 0 pontos.
  // - manual: começa vazio (digitação livre, ex.: rolagem de dados).
  function changeMethod(next: Method) {
    setMethod(next);
    let reset = '';
    if (next === 'point_buy') reset = String(POINT_BUY_MIN);
    setScores({
      strength: reset,
      dexterity: reset,
      constitution: reset,
      intelligence: reset,
      wisdom: reset,
      charisma: reset,
    });
  }

  // Valores do Standard Array já atribuídos a algum atributo.
  const usedArrayValues = useMemo(() => {
    if (method !== 'standard_array') return [];
    return ABILITIES.map((a) => scores[a]).filter((v) => v !== '');
  }, [method, scores]);

  // Pontos gastos no Point Buy (soma dos custos de cada atributo).
  const pointBuySpent = useMemo(() => {
    if (method !== 'point_buy') return 0;
    return ABILITIES.reduce((sum, a) => {
      const v = Number(scores[a]);
      return sum + (POINT_BUY_COST[v] ?? 0);
    }, 0);
  }, [method, scores]);

  const pointBuyRemaining = POINT_BUY_BUDGET - pointBuySpent;

  // Ajusta um atributo no Point Buy respeitando faixa (8-15) e orçamento.
  function adjustPointBuy(ability: string, delta: number) {
    setScores((prev) => {
      const current = Number(prev[ability]);
      const next = current + delta;
      if (next < POINT_BUY_MIN || next > POINT_BUY_MAX) return prev;

      // Verifica se há orçamento suficiente ao aumentar.
      const currentCost = POINT_BUY_COST[current] ?? 0;
      const nextCost = POINT_BUY_COST[next] ?? 0;
      const spent = ABILITIES.reduce(
        (sum, a) => sum + (POINT_BUY_COST[Number(prev[a])] ?? 0),
        0
      );
      const newSpent = spent - currentCost + nextCost;
      if (newSpent > POINT_BUY_BUDGET) return prev;

      return { ...prev, [ability]: String(next) };
    });
  }

  // Seleciona/limpa um valor do Standard Array para um atributo.
  // Se o valor já estava neste atributo, limpa; senão, atribui (removendo
  // de outro atributo que porventura tivesse o mesmo valor).
  function selectArrayValue(ability: string, value: number) {
    setScores((prev) => {
      const current = prev[ability];
      if (current === String(value)) {
        return { ...prev, [ability]: '' };
      }
      const next = { ...prev };
      for (const a of ABILITIES) {
        if (next[a] === String(value)) next[a] = '';
      }
      next[ability] = String(value);
      return next;
    });
  }

  function validate(): string | null {
    if (name.trim().length < 1) return 'Informe o nome do personagem.';
    if (!raceId) return 'Escolha uma raça.';
    if (!classId) return 'Escolha uma classe.';

    for (const a of ABILITIES) {
      if (scores[a] === '' || Number.isNaN(Number(scores[a]))) {
        return `Informe um valor válido para ${ABILITY_LABELS[a]}.`;
      }
    }

    if (method === 'standard_array') {
      // Cada valor do array deve ser usado exatamente uma vez.
      const assigned = ABILITIES.map((a) => Number(scores[a])).sort(
        (x, y) => y - x
      );
      const expected = [...STANDARD_ARRAY].sort((x, y) => y - x);
      const ok =
        assigned.length === expected.length &&
        assigned.every((v, i) => v === expected[i]);
      if (!ok) {
        return 'Atribua cada valor do Standard Array exatamente uma vez.';
      }
    }

    if (method === 'point_buy') {
      for (const a of ABILITIES) {
        const v = Number(scores[a]);
        if (v < POINT_BUY_MIN || v > POINT_BUY_MAX) {
          return `No Point Buy, os atributos devem ficar entre ${POINT_BUY_MIN} e ${POINT_BUY_MAX}.`;
        }
      }
      if (pointBuySpent > POINT_BUY_BUDGET) {
        return 'Você excedeu o orçamento de pontos do Point Buy.';
      }
    }

    // ASI (pontos extras por nível): exige distribuir todos e respeitar o teto.
    if (asiAvailable > 0) {
      if (asiRemaining > 0) {
        return `Distribua todos os pontos extras de atributo (${asiRemaining} restante${asiRemaining > 1 ? 's' : ''}).`;
      }
      for (const a of ABILITIES) {
        const base = Number(scores[a]) || 0;
        if (base + (asi[a] ?? 0) > ABILITY_CAP) {
          return `${ABILITY_LABELS[a]} ultrapassa o máximo de ${ABILITY_CAP}.`;
        }
      }
    }

    // Perícias da classe: quantidade exata.
    if (skillChoiceCount > 0 && selectedSkillIds.length !== skillChoiceCount) {
      return `Escolha exatamente ${skillChoiceCount} perícia(s) da classe (escolhidas: ${selectedSkillIds.length}).`;
    }

    // Idiomas adicionais: quantidade exata.
    if (languageChoiceCount > 0 && selectedLanguageIds.length !== languageChoiceCount) {
      return `Escolha exatamente ${languageChoiceCount} idioma(s) adicional(is) (escolhidos: ${selectedLanguageIds.length}).`;
    }

    // Ferramentas/instrumentos da classe: quantidade exata.
    if (toolChoiceCount > 0 && selectedToolIds.length !== toolChoiceCount) {
      return `Escolha exatamente ${toolChoiceCount} ferramenta(s)/instrumento(s) (escolhidos: ${selectedToolIds.length}).`;
    }

    // Escolhas de feature (ex.: Fighting Style): quantidade exata por feature.
    for (const feature of selectableFeatures) {
      const chosen = selectedFeatureOptionIds.filter((id) =>
        feature.options.some((o) => o.id === id)
      ).length;
      if (chosen !== feature.choice_count) {
        return `Escolha exatamente ${feature.choice_count} opção(ões) para ${feature.name} (escolhidas: ${chosen}).`;
      }
    }

    // Magias: respeita truques, magias (conhecidas/preparadas) e nível máximo.
    if (casting && spellLimits) {
      if (selectedSpellCounts.cantrips > spellLimits.cantrips) {
        return `Você escolheu ${selectedSpellCounts.cantrips} truque(s), mas o limite é ${spellLimits.cantrips}.`;
      }
      if (selectedSpellCounts.leveled > spellLimits.spells) {
        const verbo = spellLimits.prepared ? 'preparar' : 'conhecer';
        return `Você escolheu ${selectedSpellCounts.leveled} magia(s), mas pode ${verbo} no máximo ${spellLimits.spells}.`;
      }
      const invalidLevel = selectedSpellIds.some((id) => {
        const spell = spells.find((s) => s.id === id);
        return spell ? spell.level > spellLimits.maxSpellLevel : false;
      });
      if (invalidLevel) {
        return `Há magias acima do nível máximo disponível (${spellLimits.maxSpellLevel}).`;
      }
      // Subclasse com restrição de escola (Eldritch Knight): só algumas magias
      // (nível >= 1) podem ser de fora das escolas permitidas.
      if (casting.restricted_schools && casting.restricted_schools.length > 0) {
        const allowedOff = (casting.unrestricted_levels ?? []).filter((l) => l <= level).length;
        const offSchool = selectedSpellIds.filter((id) => {
          const spell = spells.find((s) => s.id === id);
          return (
            !!spell &&
            spell.level > 0 &&
            !casting.restricted_schools!.includes(spell.school)
          );
        }).length;
        if (offSchool > allowedOff) {
          return `${castingSource}: no máximo ${allowedOff} magia(s) podem ser de fora das escolas ${casting.restricted_schools.join(' e ')}.`;
        }
      }
    }

    // Feats com pré-requisito (atributo e/ou raça) não satisfeito.
    for (const featId of selectedFeatIds) {
      const feat = feats.find((f) => f.id === featId);
      if (!feat) continue;
      if (!featPrereqMet(feat)) {
        if (feat.prerequisite_text) {
          return `O feat ${feat.name} exige raça: ${feat.prerequisite_text}.`;
        }
        if (feat.prerequisite) {
          return `O feat ${feat.name} exige ${feat.prerequisite.ability.toUpperCase()} ${feat.prerequisite.min_score}+.`;
        }
        return `O feat ${feat.name} tem pré-requisito não atendido.`;
      }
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
    if (!token) {
      setError('Sessão expirada. Faça login novamente.');
      return;
    }

    const payload: CreateCharacterPayload = {
      name: name.trim(),
      level,
      race_id: raceId!,
      subrace_id: subraceId,
      character_class_id: classId!,
      subclass_id: subclassId,
      background_id: backgroundId,
      alignment_id: alignmentId,
      ability_score_method: method,
      strength: Number(scores.strength),
      dexterity: Number(scores.dexterity),
      constitution: Number(scores.constitution),
      intelligence: Number(scores.intelligence),
      wisdom: Number(scores.wisdom),
      charisma: Number(scores.charisma),
      asi_strength: asi.strength,
      asi_dexterity: asi.dexterity,
      asi_constitution: asi.constitution,
      asi_intelligence: asi.intelligence,
      asi_wisdom: asi.wisdom,
      asi_charisma: asi.charisma,
      spell_ids: casting ? selectedSpellIds : [],
      feat_ids: selectedFeatIds,
      skill_ids: selectedSkillIds,
      language_ids: selectedLanguageIds,
      proficiency_ids: selectedToolIds,
      feature_option_ids: selectedFeatureOptionIds,
      equipment_ids: selectedEquipmentIds,
      avatarUri,
    };

    setSubmitting(true);
    try {
      await characterService.create(token, payload);
      navigation.goBack();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Erro ao criar personagem. Tente novamente.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingRules) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (rulesError) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{rulesError}</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={headerHeight}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
      <Text style={styles.label}>Nome</Text>
      <ThemedTextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        placeholder="Nome do personagem"
        editable={!submitting}
      />

      <Text style={styles.label}>Imagem (opcional)</Text>
      <View style={styles.avatarRow}>
        <Pressable
          style={styles.avatarPicker}
          onPress={pickAvatar}
          disabled={submitting}
        >
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
          ) : (
            <Text style={styles.avatarPlaceholder}>+</Text>
          )}
        </Pressable>
        <View style={styles.avatarActions}>
          <Pressable
            style={styles.avatarBtn}
            onPress={pickAvatar}
            disabled={submitting}
          >
            <Text style={styles.avatarBtnText}>
              {avatarUri ? 'Trocar imagem' : 'Escolher imagem'}
            </Text>
          </Pressable>
          {avatarUri && (
            <Pressable
              style={[styles.avatarBtn, styles.avatarBtnGhost]}
              onPress={() => setAvatarUri(null)}
              disabled={submitting}
            >
              <Text style={styles.avatarBtnGhostText}>Remover</Text>
            </Pressable>
          )}
        </View>
      </View>

      <Text style={styles.label}>Nível</Text>
      <ThemedTextInput
        style={styles.levelInput}
        value={levelText}
        onChangeText={changeLevelText}
        onBlur={commitLevel}
        keyboardType="number-pad"
        maxLength={2}
        placeholder="1"
        editable={!submitting}
      />
      <Text style={styles.helper}>Entre 1 e 20.</Text>

      <Text style={styles.label}>Raça</Text>
      <Dropdown
        placeholder="Selecione uma raça"
        value={raceId}
        options={races.map((r) => ({ id: r.id, label: r.name }))}
        onSelect={(id) => {
          setRaceId(id);
          setSubraceId(null);
        }}
        disabled={submitting}
      />
      {selectedRace && (
        <>
          <Pressable
            style={styles.descToggle}
            onPress={() => toggleInfo('race')}
          >
            <Text style={styles.descToggleText}>
              {expandedInfo === 'race' ? 'Ocultar detalhes' : 'Ver detalhes'}
            </Text>
            <Text style={styles.chevron}>
              {expandedInfo === 'race' ? '▾' : '▸'}
            </Text>
          </Pressable>
          {expandedInfo === 'race' && (
            <Text style={styles.description}>{describeRace(selectedRace)}</Text>
          )}
        </>
      )}

      {selectedRace && selectedRace.subraces.length > 0 && (
        <>
          <Text style={styles.label}>Subraça (opcional)</Text>
          <Dropdown
            placeholder="Selecione uma subraça"
            value={subraceId}
            options={selectedRace.subraces.map((sr) => ({ id: sr.id, label: sr.name }))}
            onSelect={(id) => setSubraceId(id)}
            onClear={() => setSubraceId(null)}
            disabled={submitting}
          />
          {(() => {
            const sr = selectedRace.subraces.find((x) => x.id === subraceId);
            if (!sr) return null;
            return (
              <>
                <Pressable
                  style={styles.descToggle}
                  onPress={() => toggleInfo('subrace')}
                >
                  <Text style={styles.descToggleText}>
                    {expandedInfo === 'subrace' ? 'Ocultar detalhes' : 'Ver detalhes'}
                  </Text>
                  <Text style={styles.chevron}>
                    {expandedInfo === 'subrace' ? '▾' : '▸'}
                  </Text>
                </Pressable>
                {expandedInfo === 'subrace' && (
                  <Text style={styles.description}>{describeSubrace(sr)}</Text>
                )}
              </>
            );
          })()}
        </>
      )}

      <Text style={styles.label}>Classe</Text>
      <Dropdown
        placeholder="Selecione uma classe"
        value={classId}
        options={classes.map((c) => ({ id: c.id, label: c.name }))}
        onSelect={(id) => {
          setClassId(id);
          setSubclassId(null);
        }}
        disabled={submitting}
      />
      {selectedClass && (
        <>
          <Pressable
            style={styles.descToggle}
            onPress={() => toggleInfo('class')}
          >
            <Text style={styles.descToggleText}>
              {expandedInfo === 'class' ? 'Ocultar detalhes' : 'Ver detalhes'}
            </Text>
            <Text style={styles.chevron}>
              {expandedInfo === 'class' ? '▾' : '▸'}
            </Text>
          </Pressable>
          {expandedInfo === 'class' && (
            <Text style={styles.description}>{describeClass(selectedClass)}</Text>
          )}
        </>
      )}

      {selectedClass && selectedClass.subclasses.length > 0 && (
        <>
          <Text style={styles.label}>Subclasse (opcional)</Text>
          <Dropdown
            placeholder="Selecione uma subclasse"
            value={subclassId}
            options={selectedClass.subclasses.map((sc) => ({ id: sc.id, label: sc.name }))}
            onSelect={(id) => setSubclassId(id)}
            onClear={() => setSubclassId(null)}
            disabled={submitting}
          />
          {selectedSubclass && (
            <>
              <Pressable
                style={styles.descToggle}
                onPress={() => toggleInfo('subclass')}
              >
                <Text style={styles.descToggleText}>
                  {expandedInfo === 'subclass' ? 'Ocultar detalhes' : 'Ver detalhes'}
                </Text>
                <Text style={styles.chevron}>
                  {expandedInfo === 'subclass' ? '▾' : '▸'}
                </Text>
              </Pressable>
              {expandedInfo === 'subclass' && (
                <Text style={styles.description}>
                  {describeSubclass(selectedSubclass)}
                </Text>
              )}
            </>
          )}
        </>
      )}

      {casting && (
        <>
          <Text style={styles.label}>Magias de {castingSource}</Text>
          {casting.restricted_schools && casting.restricted_schools.length > 0 && (
            <Text style={styles.helper}>
              Escolas: a maioria das magias deve ser de{' '}
              {casting.restricted_schools.join(' ou ')}. Livres (qualquer escola):{' '}
              {(casting.unrestricted_levels ?? []).filter((l) => l <= level).length}.
              Truques não têm restrição.
            </Text>
          )}
          {loadingSpells && <ActivityIndicator style={{ marginTop: 8 }} />}
          {spellsError && <Text style={styles.error}>{spellsError}</Text>}
          {!loadingSpells && !spellsError && spells.length === 0 && (
            <Text style={styles.helper}>
              Nenhuma magia disponível para esta classe.
            </Text>
          )}

          {!loadingSpells && !spellsError && spells.length > 0 && spellLimits && (
            <>
              {/* Truques (nível 0): um select por truque conhecido. */}
              {spellLimits.cantrips > 0 && (
                <View style={styles.spellGroup}>
                  <Text style={styles.spellGroupTitle}>
                    Truques ({selectedCantripIds.length}/{spellLimits.cantrips})
                  </Text>
                  {Array.from({ length: spellLimits.cantrips }).map((_, i) => {
                    const currentId = selectedCantripIds[i] ?? null;
                    const taken = new Set(
                      selectedCantripIds.filter((_, j) => j !== i)
                    );
                    const options = spells
                      .filter((s) => s.level === 0 && !taken.has(s.id))
                      .map((s) => ({ id: s.id, label: s.name }));
                    const chosen = spells.find((s) => s.id === currentId) ?? null;
                    const key = `cantrip-${i}`;
                    const open = expandedSpellSlot === key;
                    return (
                      <View key={key} style={styles.spellSlot}>
                        <Dropdown
                          placeholder={`Truque ${i + 1}`}
                          value={currentId}
                          options={options}
                          onSelect={(id) => setSpellInSlot(currentId, id)}
                          onClear={() => setSpellInSlot(currentId, null)}
                          disabled={submitting}
                        />
                        {chosen?.description && (
                          <>
                            <Pressable
                              style={styles.descToggle}
                              onPress={() => toggleSpellDescription(key)}
                            >
                              <Text style={styles.descToggleText}>
                                {open ? 'Ocultar descrição' : 'Ver descrição'}
                              </Text>
                              <Text style={styles.chevron}>{open ? '▾' : '▸'}</Text>
                            </Pressable>
                            {open && (
                              <Text style={styles.description}>
                                {chosen.description}
                              </Text>
                            )}
                          </>
                        )}
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Magias (nível >= 1): um select por magia conhecida/preparada. */}
              {spellLimits.spells > 0 && spellLimits.maxSpellLevel > 0 && (
                <View style={styles.spellGroup}>
                  <Text style={styles.spellGroupTitle}>
                    {spellLimits.prepared ? 'Magias preparadas' : 'Magias conhecidas'}{' '}
                    ({selectedLeveledIds.length}/{spellLimits.spells})
                  </Text>
                  <Text style={styles.helper}>
                    Até o nível {spellLimits.maxSpellLevel}.
                  </Text>
                  {Array.from({ length: spellLimits.spells }).map((_, i) => {
                    const currentId = selectedLeveledIds[i] ?? null;
                    const taken = new Set(
                      selectedLeveledIds.filter((_, j) => j !== i)
                    );
                    // Magias de fora da escola só ficam disponíveis enquanto houver
                    // cota "livre" (as outras vagas já ocupadas contam).
                    const othersOffSchool = selectedLeveledIds.filter((id, j) => {
                      if (j === i) return false;
                      const sp = spells.find((x) => x.id === id);
                      return !!sp && isOffSchool(sp);
                    }).length;
                    const freeQuotaLeft = !schoolRule || othersOffSchool < schoolRule.allowedOff;
                    const options = spells
                      .filter(
                        (s) =>
                          s.level > 0 &&
                          s.level <= spellLimits.maxSpellLevel &&
                          !taken.has(s.id) &&
                          (freeQuotaLeft || !isOffSchool(s))
                      )
                      .map((s) => ({
                        id: s.id,
                        label: `${s.name} (Nv ${s.level})`,
                      }));
                    const chosen = spells.find((s) => s.id === currentId) ?? null;
                    const key = `spell-${i}`;
                    const open = expandedSpellSlot === key;
                    return (
                      <View key={key} style={styles.spellSlot}>
                        <Dropdown
                          placeholder={`Magia ${i + 1}`}
                          value={currentId}
                          options={options}
                          onSelect={(id) => setSpellInSlot(currentId, id)}
                          onClear={() => setSpellInSlot(currentId, null)}
                          disabled={submitting}
                        />
                        {chosen?.description && (
                          <>
                            <Pressable
                              style={styles.descToggle}
                              onPress={() => toggleSpellDescription(key)}
                            >
                              <Text style={styles.descToggleText}>
                                {open ? 'Ocultar descrição' : 'Ver descrição'}
                              </Text>
                              <Text style={styles.chevron}>{open ? '▾' : '▸'}</Text>
                            </Pressable>
                            {open && (
                              <Text style={styles.description}>
                                {chosen.description}
                              </Text>
                            )}
                          </>
                        )}
                      </View>
                    );
                  })}
                </View>
              )}
            </>
          )}
        </>
      )}

      {selectableFeatures.length > 0 &&
        selectableFeatures.map((feature) => {
          const chosen = selectedFeatureOptionIds.filter((id) =>
            feature.options.some((o) => o.id === id)
          ).length;
          const selectedOption = feature.options.find((o) =>
            selectedFeatureOptionIds.includes(o.id)
          );
          return (
            <View key={feature.id} style={styles.spellGroup}>
              <Text style={styles.label}>
                {feature.name} ({chosen}/{feature.choice_count})
              </Text>
              <View style={styles.chips}>
                {feature.options.map((o) => (
                  <Chip
                    key={o.id}
                    label={o.name}
                    selected={selectedFeatureOptionIds.includes(o.id)}
                    onPress={() => toggleFeatureOption(feature, o.id)}
                  />
                ))}
              </View>
              {selectedOption?.description && (
                <Text style={styles.helper}>{selectedOption.description}</Text>
              )}
            </View>
          );
        })}

      <Text style={styles.label}>Background (opcional)</Text>
      <Dropdown
        placeholder="Selecione um background"
        value={backgroundId}
        options={backgrounds.map((b) => ({ id: b.id, label: b.name }))}
        onSelect={(id) => setBackgroundId(id)}
        onClear={() => setBackgroundId(null)}
        disabled={submitting}
      />
      {selectedBackground && (
        <>
          <Pressable
            style={styles.descToggle}
            onPress={() => toggleInfo('background')}
          >
            <Text style={styles.descToggleText}>
              {expandedInfo === 'background' ? 'Ocultar detalhes' : 'Ver detalhes'}
            </Text>
            <Text style={styles.chevron}>
              {expandedInfo === 'background' ? '▾' : '▸'}
            </Text>
          </Pressable>
          {expandedInfo === 'background' && (
            <Text style={styles.description}>
              {describeBackground(selectedBackground)}
            </Text>
          )}
        </>
      )}

      <Text style={styles.label}>Alinhamento (opcional)</Text>
      <Dropdown
        placeholder="Selecione um alinhamento"
        value={alignmentId}
        options={alignments.map((al) => ({ id: al.id, label: al.name }))}
        onSelect={(id) => setAlignmentId(id)}
        onClear={() => setAlignmentId(null)}
        disabled={submitting}
      />

      {skillChoiceCount > 0 && (
        <>
          <Text style={styles.label}>
            Perícias da classe ({selectedSkillIds.length}/{skillChoiceCount})
          </Text>
          <View style={styles.chips}>
            {skillOptions.map((s) => {
              const sel = selectedSkillIds.includes(s.id);
              const full = selectedSkillIds.length >= skillChoiceCount;
              return (
                <Chip
                  key={s.id}
                  label={s.name}
                  selected={sel}
                  onPress={() => {
                    if (!sel && full) return;
                    toggleFromList(s.id, setSelectedSkillIds);
                  }}
                />
              );
            })}
          </View>
        </>
      )}

      {languageChoiceCount > 0 && (
        <>
          <Text style={styles.label}>
            Idiomas adicionais ({selectedLanguageIds.length}/{languageChoiceCount})
          </Text>
          <View style={styles.chips}>
            {allLanguages
              .filter((l) => !racialLanguageIds.has(l.id))
              .map((l) => {
                const sel = selectedLanguageIds.includes(l.id);
                const full = selectedLanguageIds.length >= languageChoiceCount;
                return (
                  <Chip
                    key={l.id}
                    label={l.name}
                    selected={sel}
                    onPress={() => {
                      if (!sel && full) return;
                      toggleFromList(l.id, setSelectedLanguageIds);
                    }}
                  />
                );
              })}
          </View>
        </>
      )}

      {toolChoiceCount > 0 && (
        <>
          <Text style={styles.label}>
            Ferramentas/Instrumentos ({selectedToolIds.length}/{toolChoiceCount})
          </Text>
          {Array.from({ length: toolChoiceCount }).map((_, i) => {
            const currentId = selectedToolIds[i] ?? null;
            const taken = new Set(selectedToolIds.filter((_, j) => j !== i));
            const options = allProficiencies
              .filter((p) => !taken.has(p.id))
              .map((p) => ({ id: p.id, label: p.name }));
            return (
              <View key={`tool-${i}`} style={styles.spellSlot}>
                <Dropdown
                  placeholder={`Ferramenta/Instrumento ${i + 1}`}
                  value={currentId}
                  options={options}
                  onSelect={(id) => setToolInSlot(currentId, id)}
                  onClear={() => setToolInSlot(currentId, null)}
                  disabled={submitting}
                />
              </View>
            );
          })}
        </>
      )}

      <Text style={styles.label}>Método de atributos</Text>
      <View style={styles.chips}>
        {(Object.keys(METHOD_LABELS) as Method[]).map((m) => (
          <Chip
            key={m}
            label={METHOD_LABELS[m]}
            selected={method === m}
            onPress={() => changeMethod(m)}
          />
        ))}
      </View>

      <Text style={styles.label}>Atributos (valores base)</Text>
      <Text style={styles.helper}>
        O valor ao lado de cada atributo é o TOTAL final (base + ASI + bônus
        racial), igual ao que aparecerá na ficha.
      </Text>

      {method === 'standard_array' && (
        <View>
          <Text style={styles.helper}>
            Atribua cada valor do array a um atributo. Cada valor só pode ser
            usado uma vez.
          </Text>

          {ABILITIES.map((a) => (
            <View key={a} style={styles.arrayAbilityBlock}>
              <View style={styles.abilityHeader}>
                <Text style={styles.abilityLabel}>{ABILITY_LABELS[a]}</Text>
                {scores[a] !== '' && (
                  <Text style={styles.modifier}>
                    {finalScoreFor(a)} ({formatModifier(finalScoreFor(a))})
                  </Text>
                )}
              </View>
              <View style={styles.arrayValues}>
                {STANDARD_ARRAY.map((val, idx) => {
                  const isSelectedHere = Number(scores[a]) === val;
                  // valor usado por OUTRO atributo => bloqueado aqui
                  const sameBefore = STANDARD_ARRAY.slice(0, idx).filter(
                    (v) => v === val
                  ).length;
                  const usedCount = usedArrayValues.filter(
                    (v) => Number(v) === val
                  ).length;
                  const usedSomewhere = sameBefore < usedCount;
                  const blocked = usedSomewhere && !isSelectedHere;
                  return (
                    <Pressable
                      key={`${a}-${val}-${idx}`}
                      disabled={blocked || submitting}
                      style={[
                        styles.valueChip,
                        isSelectedHere && styles.valueChipSelected,
                        blocked && styles.valueChipBlocked,
                      ]}
                      onPress={() => selectArrayValue(a, val)}
                    >
                      <Text
                        style={[
                          styles.valueChipText,
                          isSelectedHere && styles.valueChipTextSelected,
                          blocked && styles.valueChipTextBlocked,
                        ]}
                      >
                        {val}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      )}

      {method === 'point_buy' && (
        <View>
          <Text
            style={[
              styles.helper,
              pointBuyRemaining < 0 && styles.helperError,
            ]}
          >
            Pontos restantes: {pointBuyRemaining} / {POINT_BUY_BUDGET}
          </Text>
          {ABILITIES.map((a) => {
            const v = Number(scores[a]);
            const canInc =
              v < POINT_BUY_MAX &&
              pointBuySpent -
                (POINT_BUY_COST[v] ?? 0) +
                (POINT_BUY_COST[v + 1] ?? 0) <=
                POINT_BUY_BUDGET;
            const canDec = v > POINT_BUY_MIN;
            return (
              <View key={a} style={styles.abilityRow}>
                <View style={styles.abilityLabelGroup}>
                  <Text style={styles.abilityLabel}>{ABILITY_LABELS[a]}</Text>
                  <Text style={styles.modifier}>
                    {finalScoreFor(a)} ({formatModifier(finalScoreFor(a))})
                  </Text>
                </View>
                <View style={styles.stepper}>
                  <Pressable
                    disabled={!canDec || submitting}
                    style={[styles.stepBtn, !canDec && styles.stepBtnDisabled]}
                    onPress={() => adjustPointBuy(a, -1)}
                  >
                    <Text style={styles.stepBtnText}>−</Text>
                  </Pressable>
                  <Text style={styles.stepValue}>{scores[a]}</Text>
                  <Pressable
                    disabled={!canInc || submitting}
                    style={[styles.stepBtn, !canInc && styles.stepBtnDisabled]}
                    onPress={() => adjustPointBuy(a, 1)}
                  >
                    <Text style={styles.stepBtnText}>+</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {method === 'manual' && (
        <View>
          <Text style={styles.helper}>
            Digite os valores (ex.: resultado de rolagem de dados).
          </Text>
          {ABILITIES.map((a) => (
            <View key={a} style={styles.abilityRow}>
              <View style={styles.abilityLabelGroup}>
                <Text style={styles.abilityLabel}>{ABILITY_LABELS[a]}</Text>
                {scores[a] !== '' && (
                  <Text style={styles.modifier}>
                    {finalScoreFor(a)} ({formatModifier(finalScoreFor(a))})
                  </Text>
                )}
              </View>
              <ThemedTextInput
                style={styles.abilityInput}
                value={scores[a]}
                onChangeText={(v) => setScore(a, v)}
                keyboardType="number-pad"
                maxLength={2}
                editable={!submitting}
              />
            </View>
          ))}
        </View>
      )}

      {asiAvailable > 0 && (
        <>
          <Text style={styles.label}>Pontos extras de atributo (nível {level})</Text>
          <Text
            style={[styles.helper, asiRemaining < 0 && styles.helperError]}
          >
            Sua classe ganha melhorias de atributo pelo nível. Distribua{' '}
            {asiAvailable} ponto{asiAvailable > 1 ? 's' : ''} — restante:{' '}
            {asiRemaining}. Máximo {ABILITY_CAP} por atributo.
          </Text>
          {ABILITIES.map((a) => {
            const base = Number(scores[a]) || 0;
            const extra = asi[a] ?? 0;
            const final = base + extra;
            const canInc = asiRemaining > 0 && final < ABILITY_CAP;
            const canDec = extra > 0;
            return (
              <View key={a} style={styles.abilityRow}>
                <Text style={styles.abilityLabel}>
                  {ABILITY_LABELS[a]}{' '}
                  <Text style={styles.asiFinal}>
                    {base}
                    {extra > 0 ? ` +${extra} = ${final}` : ''} (
                    {formatModifier(final)})
                  </Text>
                </Text>
                <View style={styles.stepper}>
                  <Pressable
                    disabled={!canDec || submitting}
                    style={[styles.stepBtn, !canDec && styles.stepBtnDisabled]}
                    onPress={() => adjustAsi(a, -1)}
                  >
                    <Text style={styles.stepBtnText}>−</Text>
                  </Pressable>
                  <Text style={styles.stepValue}>{extra}</Text>
                  <Pressable
                    disabled={!canInc || submitting}
                    style={[styles.stepBtn, !canInc && styles.stepBtnDisabled]}
                    onPress={() => adjustAsi(a, 1)}
                  >
                    <Text style={styles.stepBtnText}>+</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </>
      )}

      {feats.length > 0 && (
        <>
          <Text style={styles.label}>
            Feats (opcional)
            {selectedFeatIds.length > 0 ? ` (${selectedFeatIds.length})` : ''}
          </Text>
          <Text style={styles.helper}>
            Feats específicos de raça só aparecem após escolher a raça exigida.
          </Text>

          {/* Select para adicionar um feat dentre os disponíveis. */}
          <Dropdown
            placeholder={
              availableFeats.length > 0
                ? 'Adicionar feat...'
                : 'Nenhum feat disponível'
            }
            value={null}
            options={availableFeats.map((f) => ({
              id: f.id,
              label: f.prerequisite
                ? `${f.name} (${f.prerequisite.ability.toUpperCase()} ${f.prerequisite.min_score}+)`
                : featHasRacePrereq(f)
                  ? `${f.name} (${f.prerequisite_text})`
                  : f.name,
            }))}
            onSelect={(id) => toggleFromList(id, setSelectedFeatIds)}
            disabled={submitting || availableFeats.length === 0}
          />

          {/* Feats escolhidos: linha clicável mostra/esconde a descrição;
              o botão ✕ remove o feat. */}
          {selectedFeatIds.length > 0 && (
            <View style={{ marginTop: 10 }}>
              {selectedFeatIds.map((id) => {
                const f = feats.find((x) => x.id === id);
                if (!f) return null;
                const key = `feat-${id}`;
                const open = expandedInfo === key;
                return (
                  <View key={id} style={styles.featRow}>
                    <Pressable
                      style={styles.featHeader}
                      onPress={() => toggleInfo(key)}
                    >
                      <Text style={styles.featName}>{f.name}</Text>
                      <View style={styles.featHeaderRight}>
                        <Text style={styles.chevron}>{open ? '▾' : '▸'}</Text>
                        <Pressable
                          hitSlop={8}
                          onPress={() => toggleFromList(id, setSelectedFeatIds)}
                        >
                          <Text style={styles.featRemove}>✕</Text>
                        </Pressable>
                      </View>
                    </Pressable>
                    {open && (
                      <Text style={styles.description}>
                        {f.description || 'Sem descrição disponível.'}
                      </Text>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </>
      )}

      <Text style={styles.label}>
        Equipamentos / Armas (opcional)
        {selectedEquipmentIds.length > 0
          ? ` — ${selectedEquipmentIds.length} selecionado(s)`
          : ''}
      </Text>
      <Text style={styles.helper}>
        O equipamento inicial fixo da classe já é incluído automaticamente.
        Busque e selecione itens adicionais.
      </Text>

      {selectedEquipmentIds.length > 0 && (
        <View style={[styles.chips, { marginBottom: 10 }]}>
          {selectedEquipmentIds.map((id) => {
            const e = equipmentById.get(id);
            if (!e) return null;
            return (
              <Chip
                key={id}
                label={`${e.name} ✕`}
                selected
                onPress={() => toggleFromList(id, setSelectedEquipmentIds)}
              />
            );
          })}
        </View>
      )}

      <View style={styles.chips}>
        {equipmentCategories.map((cat) => (
          <Chip
            key={cat}
            label={EQUIP_CATEGORY_LABELS[cat] ?? cat}
            selected={equipmentCategory === cat}
            onPress={() =>
              setEquipmentCategory(equipmentCategory === cat ? null : cat)
            }
          />
        ))}
      </View>

      <ThemedTextInput
        style={[styles.input, { marginTop: 10 }]}
        value={equipmentQuery}
        onChangeText={setEquipmentQuery}
        placeholder="Buscar equipamento..."
        autoCapitalize="none"
        editable={!submitting}
      />

      {equipmentQuery.trim() === '' && !equipmentCategory ? (
        <Text style={styles.helper}>
          Digite para buscar ou escolha uma categoria.
        </Text>
      ) : equipmentResults.length === 0 ? (
        <Text style={styles.helper}>Nenhum equipamento encontrado.</Text>
      ) : (
        <>
          <View style={[styles.chips, { marginTop: 10 }]}>
            {equipmentResults.map((e) => (
              <Chip
                key={e.id}
                label={`${e.name}${equipmentDetail(e)}`}
                selected={selectedEquipmentIds.includes(e.id)}
                onPress={() => toggleFromList(e.id, setSelectedEquipmentIds)}
              />
            ))}
          </View>
          {equipmentMatchCount > equipmentResults.length && (
            <Text style={styles.helper}>
              Mostrando {equipmentResults.length} de {equipmentMatchCount}.
              Refine a busca para ver mais.
            </Text>
          )}
        </>
      )}

      {error && <Text style={styles.error}>{error}</Text>}

      <Pressable
        style={[styles.submit, submitting && styles.submitDisabled]}
        onPress={handleSubmit}
        disabled={submitting}
      >
        {submitting ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.submitText}>Salvar personagem</Text>
        )}
      </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Chip({
  label,
  selected,
  onPress,
  disabled,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  const styles = useStyles(createStyles);
  return (
    <Pressable
      style={[
        styles.chip,
        selected && styles.chipSelected,
        disabled && styles.chipDisabled,
      ]}
      onPress={onPress}
      disabled={disabled}
    >
      <Text
        style={[
          styles.chipText,
          selected && styles.chipTextSelected,
          disabled && styles.chipTextDisabled,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

interface DropdownOption {
  id: number;
  label: string;
}

// Select em estilo "dropdown de navegador": um campo que abre um modal com a
// lista de opções. Permite limpar a seleção quando opcional.
function Dropdown({
  placeholder,
  value,
  options,
  onSelect,
  onClear,
  disabled,
}: {
  placeholder: string;
  value: number | null;
  options: DropdownOption[];
  onSelect: (id: number) => void;
  onClear?: () => void;
  disabled?: boolean;
}) {
  const styles = useStyles(createStyles);
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.id === value) ?? null;

  return (
    <>
      <Pressable
        style={[styles.select, disabled && styles.selectDisabled]}
        onPress={() => !disabled && setOpen(true)}
      >
        <Text style={selected ? styles.selectValue : styles.selectPlaceholder}>
          {selected ? selected.label : placeholder}
        </Text>
        <Text style={styles.selectCaret}>▾</Text>
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setOpen(false)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <FlatList
              data={options}
              keyExtractor={(o) => String(o.id)}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const isSel = item.id === value;
                return (
                  <Pressable
                    style={[styles.optionRow, isSel && styles.optionRowSelected]}
                    onPress={() => {
                      onSelect(item.id);
                      setOpen(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        isSel && styles.optionTextSelected,
                      ]}
                    >
                      {item.label}
                    </Text>
                    {isSel && <Text style={styles.optionCheck}>✓</Text>}
                  </Pressable>
                );
              }}
            />
            {onClear && value != null && (
              <Pressable
                style={styles.clearRow}
                onPress={() => {
                  onClear();
                  setOpen(false);
                }}
              >
                <Text style={styles.clearText}>Limpar seleção</Text>
              </Pressable>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: c.bg },
  container: { flex: 1, backgroundColor: c.bg },
  content: { padding: 20, paddingBottom: 120 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.bg,
  },
  label: { fontSize: 14, fontWeight: '600', marginTop: 20, marginBottom: 8, color: c.text },
  input: {
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  select: {
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: c.bg,
  },
  selectDisabled: { opacity: 0.6 },
  selectValue: { fontSize: 16, color: c.text },
  selectPlaceholder: { fontSize: 16, color: c.textMuted },
  selectCaret: { fontSize: 14, color: c.textMuted },
  modalOverlay: {
    flex: 1,
    backgroundColor: c.overlay,
    justifyContent: 'center',
    padding: 24,
  },
  modalSheet: {
    backgroundColor: c.bg,
    borderRadius: 12,
    maxHeight: '70%',
    overflow: 'hidden',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.border,
  },
  optionRowSelected: { backgroundColor: c.linkSoft },
  optionText: { fontSize: 16, color: c.text },
  optionTextSelected: { color: c.link, fontWeight: '700' },
  optionCheck: { fontSize: 16, color: c.link, fontWeight: '700' },
  clearRow: {
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: c.surface,
  },
  clearText: { color: c.danger, fontWeight: '600' },
  chip: {
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  chipSelected: { backgroundColor: c.primary, borderColor: c.primary },
  chipDisabled: { backgroundColor: c.surfaceAlt, borderColor: c.border },
  chipText: { color: c.text, fontSize: 14 },
  chipTextSelected: { color: c.onPrimary },
  chipTextDisabled: { color: c.textDisabled },
  abilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  abilityLabel: { fontSize: 15, color: c.text },
  abilityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  abilityLabelGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  modifier: {
    fontSize: 14,
    fontWeight: '700',
    color: c.link,
    minWidth: 32,
    textAlign: 'center',
  },
  asiFinal: { fontSize: 13, color: c.link, fontWeight: '700' },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatarPicker: {
    width: 88,
    height: 88,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: c.surface,
  },
  avatarImage: { width: '100%', height: '100%' },
  avatarPlaceholder: { fontSize: 32, color: c.textMuted },
  avatarActions: { flex: 1, gap: 8 },
  avatarBtn: {
    borderWidth: 1,
    borderColor: c.primary,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  avatarBtnText: { color: c.text, fontWeight: '600' },
  avatarBtnGhost: { borderColor: c.danger },
  avatarBtnGhostText: { color: c.danger, fontWeight: '600' },
  levelInput: {
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    width: 80,
    textAlign: 'center',
  },
  spellGroup: { marginTop: 12 },
  spellGroupTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: c.textSecondary,
    marginBottom: 8,
  },
  spellSlot: { marginBottom: 10 },
  descToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  descToggleText: { fontSize: 13, color: c.link, fontWeight: '600' },
  chevron: { fontSize: 13, color: c.textMuted },
  featRow: {
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 8,
    marginBottom: 8,
    backgroundColor: c.surface,
  },
  featHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  featHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  featName: { fontSize: 14, fontWeight: '600', color: c.text, flex: 1 },
  featRemove: { fontSize: 15, color: c.danger, fontWeight: '700' },
  helper: { fontSize: 13, color: c.textMuted, marginBottom: 12 },
  description: {
    fontSize: 13,
    color: c.textSecondary,
    lineHeight: 19,
    marginTop: 8,
    padding: 10,
    backgroundColor: c.surface,
    borderRadius: 8,
  },
  helperError: { color: c.danger, fontWeight: '700' },
  arrayAbilityBlock: { marginBottom: 14 },
  arrayValues: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  valueChip: {
    minWidth: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  valueChipSelected: { backgroundColor: c.primary, borderColor: c.primary },
  valueChipBlocked: { backgroundColor: c.surfaceAlt, borderColor: c.border },
  valueChipText: { fontSize: 15, color: c.text },
  valueChipTextSelected: { color: c.onPrimary, fontWeight: '700' },
  valueChipTextBlocked: { color: c.textDisabled },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnDisabled: { backgroundColor: c.surfaceAlt },
  stepBtnText: { color: c.onPrimary, fontSize: 20, fontWeight: '700' },
  stepValue: {
    minWidth: 28,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
    color: c.text,
  },
  abilityInput: {
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 16,
    width: 64,
    textAlign: 'center',
  },
  error: { color: c.danger, marginTop: 16, textAlign: 'center' },
  submit: {
    backgroundColor: c.primary,
    borderRadius: 10,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 28,
  },
  submitDisabled: { opacity: 0.6 },
  submitText: { color: c.onPrimary, fontSize: 16, fontWeight: '700' },
});
