export interface AbilityBonus {
  ability: string;
  bonus: number;
}

export interface SubraceSummary {
  id: number;
  name: string;
  ability_bonuses: AbilityBonus[];
}

export interface Race {
  id: number;
  name: string;
  speed: number;
  size: string;
  ability_bonuses: AbilityBonus[];
  languages: { id: number; name: string }[];
  language_choice_count: number;
  skills: { id: number; name: string }[];
  proficiencies: { id: number; name: string }[];
  traits: { id: number; name: string; description: string | null }[];
  subraces: SubraceSummary[];
}

export interface SubclassFeature {
  level: number;
  name: string;
  description: string | null;
}

export interface SubclassSummary {
  id: number;
  name: string;
  // Conjuração concedida pela subclasse (ex.: Eldritch Knight); null se não conjura.
  spellcasting: Spellcasting | null;
  features: SubclassFeature[];
}

export interface SkillOption {
  id: number;
  name: string;
}

// Tabela de conjuração por nível (para limitar a seleção de magias).
export interface SpellcastingLevel {
  level: number;
  cantrips_known: number;
  spells_known: number | null;
  max_spell_level: number;
}

export interface Spellcasting {
  ability: string;
  prepared: boolean;
  half_caster: boolean;
  // Classe de onde saem as magias (a própria classe, ou ex.: Wizard p/ Eldritch Knight).
  spell_list_class_id: number;
  // Só em conjuração vinda de subclasse: a maioria das magias deve ser destas
  // escolas; +1 pode ser de qualquer escola em cada nível de unrestricted_levels.
  restricted_schools?: string[];
  unrestricted_levels?: number[];
  levels: SpellcastingLevel[];
}

export interface CharacterClass {
  id: number;
  name: string;
  hit_die: number;
  spellcaster: boolean;
  spellcasting_ability: string | null;
  asi_levels: number[];
  saving_throws: string[];
  proficiencies: { id: number; name: string }[];
  skill_choices: { count: number; options: SkillOption[] };
  tool_choice_count: number;
  spellcasting: Spellcasting | null;
  starting_equipment: { equipment_id: number; name: string; quantity: number }[];
  subclasses: SubclassSummary[];
}

export interface Alignment {
  id: number;
  name: string;
  abbreviation: string;
}

export interface Background {
  id: number;
  name: string;
  feature_name: string | null;
  feature_description: string | null;
  skills: { id: number; name: string }[];
  proficiencies: { id: number; name: string }[];
  language_choice_count: number;
}

export interface Feat {
  id: number;
  name: string;
  description: string | null;
  prerequisite: { ability: string; min_score: number } | null;
  prerequisite_races: string[];
  prerequisite_text: string | null;
}

export interface Skill {
  id: number;
  name: string;
  ability: string;
  description: string | null;
}

export interface Language {
  id: number;
  name: string;
}

export interface Proficiency {
  id: number;
  name: string;
}

// Feature de classe/subclasse. choice_count>0 indica escolha do jogador.
export interface RuleFeatureOption {
  id: number;
  name: string;
  description: string | null;
}

export interface RuleFeature {
  id: number;
  name: string;
  level: number;
  description: string | null;
  character_class: { id: number; name: string };
  subclass: { id: number; name: string } | null;
  choice_count: number;
  options: RuleFeatureOption[];
}

export interface Equipment {
  id: number;
  name: string;
  category: string;
  cost: { quantity: number; unit: string } | null;
  weight: number | null;
  weapon: {
    category: string;
    range: string;
    damage_dice: string | null;
    damage_type: string | null;
  } | null;
  armor: {
    category: string;
    base: number;
    dex_bonus: boolean;
    max_dex_bonus: number | null;
    str_minimum: number | null;
    stealth_disadvantage: boolean;
  } | null;
}

export interface Spell {
  id: number;
  name: string;
  level: number;
  school: string;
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
  classes: { id: number; name: string }[];
}
