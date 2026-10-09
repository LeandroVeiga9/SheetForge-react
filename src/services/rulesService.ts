import { apiRequest } from './apiClient';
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
} from '../types/rules';

// Endpoints de dados de regras (somente leitura, públicos).
export const rulesService = {
  races(): Promise<Race[]> {
    return apiRequest<Race[]>('/races');
  },

  classes(): Promise<CharacterClass[]> {
    return apiRequest<CharacterClass[]>('/classes');
  },

  // GET /spells?class_id=:id[&level=:n] — magias disponíveis para a classe.
  spells(classId: number, level?: number): Promise<Spell[]> {
    const params = new URLSearchParams({ class_id: String(classId) });
    if (level !== undefined) params.set('level', String(level));
    return apiRequest<Spell[]>(`/spells?${params.toString()}`);
  },

  alignments(): Promise<Alignment[]> {
    return apiRequest<Alignment[]>('/alignments');
  },

  backgrounds(): Promise<Background[]> {
    return apiRequest<Background[]>('/backgrounds');
  },

  feats(): Promise<Feat[]> {
    return apiRequest<Feat[]>('/feats');
  },

  skills(): Promise<Skill[]> {
    return apiRequest<Skill[]>('/skills');
  },

  languages(): Promise<Language[]> {
    return apiRequest<Language[]>('/languages');
  },

  proficiencies(): Promise<Proficiency[]> {
    return apiRequest<Proficiency[]>('/proficiencies');
  },

  // GET /equipments[?category=weapon|armor|...]
  equipments(category?: string): Promise<Equipment[]> {
    const q = category ? `?category=${encodeURIComponent(category)}` : '';
    return apiRequest<Equipment[]>(`/equipments${q}`);
  },

  // GET /features?class_id=:id&level=:n — features da classe até o nível.
  // Inclui choice_count/options para montar as escolhas (ex.: Fighting Style).
  features(classId: number, level: number): Promise<RuleFeature[]> {
    const params = new URLSearchParams({
      class_id: String(classId),
      level: String(level),
    });
    return apiRequest<RuleFeature[]>(`/features?${params.toString()}`);
  },
};
