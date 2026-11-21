export interface AbilityScores {
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
}

// Mapa de atributo (sigla) para valor/modificador: { str: 3, dex: 2, ... }
export type AbilityMap = Record<string, number>;

export interface SavingThrow {
  modifier: number;
  proficient: boolean;
}

export interface DerivedSkill {
  id: number;
  name: string;
  ability: string;
  proficient: boolean;
  modifier: number;
}

// Ataque de uma arma equipada, calculado pelo motor de regras.
export interface Attack {
  equipment_id: number;
  name: string;
  ability: string;
  attack_bonus: number;
  damage_dice: string | null;
  damage_bonus: number;
  damage_type: string | null;
  versatile_damage_dice: string | null;
  proficient: boolean;
  range: string | null;
  properties: string[];
}

// Recurso de classe derivado (Ki, Fúrias, Inspiração, etc.). max = quantidade.
export interface Resource {
  name: string;
  max: number | string;
  note: string | null;
  // Descanso que recupera o recurso: "short" (curto ou longo) ou "long" (só longo).
  recharge: 'short' | 'long';
  // false = valor passivo/ilimitado (ex.: Dano de Fúria): não tem controle de gasto.
  trackable: boolean;
}

export interface DerivedStats {
  ability_scores: AbilityMap;
  modifiers: AbilityMap;
  proficiency_bonus: number;
  armor_class: number;
  max_hit_points: number;
  initiative: number;
  spell_save_dc: number | null;
  spell_attack_bonus: number | null;
  spell_slots: Record<string, number>;
  // Descanso que recarrega os espaços de magia ("short" só no Warlock).
  spell_slots_recharge: 'short' | 'long';
  cantrips_known: number | null;
  saving_throws: Record<string, SavingThrow>;
  skills: DerivedSkill[];
  attacks: Attack[];
  resources: Resource[];
  proficiencies: {
    saving_throws: string[];
    skills: string[];
    other: string[];
  };
}

// Opção dentro de uma feature selecionável (ex.: estilo de combate).
export interface FeatureOption {
  id: number;
  name: string;
  description: string | null;
}

// Feature que exige escolha do jogador (ex.: Fighting Style).
export interface SelectableFeature {
  id: number;
  name: string;
  level: number;
  choice_count: number;
  options: FeatureOption[];
}

export interface CharacterFeatureRef {
  id: number;
  name: string;
  level: number;
  subclass_id: number | null;
  description: string | null;
}

export interface CharacterItemRef {
  equipment_id: number;
  name: string;
  quantity: number;
  equipped: boolean;
}

// Magia do personagem, com dados completos para exibição na ficha.
export interface CharacterSpell {
  id: number;
  name: string;
  level: number;
  school: string | null;
  casting_time: string | null;
  range: string | null;
  duration: string | null;
  components: {
    verbal: boolean;
    somatic: boolean;
    material: boolean;
    material_description: string | null;
  };
  ritual: boolean;
  concentration: boolean;
  description: string | null;
}

export interface Character {
  id: number;
  name: string;
  level: number;
  ability_score_method: string;
  race_id: number;
  subrace_id: number | null;
  character_class_id: number;
  subclass_id: number | null;
  background_id: number | null;
  alignment_id: number | null;
  speed: number | null;
  size: string | null;
  // Estado da ficha (Prioridade 2).
  current_hp: number;
  temp_hp: number;
  death_save_successes: number;
  death_save_failures: number;
  // Moedas: cobre (bronze), prata e ouro.
  copper: number;
  silver: number;
  gold: number;
  // GASTO (não o restante): restante = derived máximo − gasto. Só chaves com gasto > 0.
  resources_spent: Record<string, number>;
  spell_slots_spent: Record<string, number>;
  spell_ids: number[];
  spells: CharacterSpell[];
  feat_ids: number[];
  skill_ids: number[];
  language_ids: number[];
  proficiency_ids: number[];
  avatar_url: string | null;
  asi_points_available: number;
  ability_scores: AbilityScores;
  asi_scores: AbilityScores;
  final_scores: AbilityScores;
  languages: { id: number; name: string }[];
  racial_traits: { id: number; name: string; description: string | null }[];
  features: CharacterFeatureRef[];
  selectable_features: SelectableFeature[];
  feature_option_ids: number[];
  items: CharacterItemRef[];
  derived: DerivedStats;
  created_at: string;
  updated_at: string;
}
