import { apiRequest } from './apiClient';
import type { Character } from '../types/character';

export interface CreateCharacterPayload {
  name: string;
  race_id: number;
  subrace_id?: number | null;
  character_class_id: number;
  subclass_id?: number | null;
  background_id?: number | null;
  alignment_id?: number | null;
  level?: number;
  ability_score_method: 'standard_array' | 'point_buy' | 'manual';
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  // Incrementos de ASI (Ability Score Improvement) por atributo.
  asi_strength?: number;
  asi_dexterity?: number;
  asi_constitution?: number;
  asi_intelligence?: number;
  asi_wisdom?: number;
  asi_charisma?: number;
  // IDs das magias escolhidas (apenas classes conjuradoras).
  spell_ids?: number[];
  // IDs de feats, perícias, idiomas e ferramentas/instrumentos escolhidos.
  feat_ids?: number[];
  skill_ids?: number[];
  language_ids?: number[];
  proficiency_ids?: number[];
  // IDs das opções de feature escolhidas (ex.: estilo de combate).
  feature_option_ids?: number[];
  // IDs de equipamentos/armas escolhidos (vão para o inventário).
  equipment_ids?: number[];
  // URI local da imagem escolhida (expo-image-picker). Quando presente,
  // o envio é feito como multipart/form-data.
  avatarUri?: string | null;
}

// Converte o payload em FormData para suportar upload de imagem (multipart).
function toFormData(payload: CreateCharacterPayload): FormData {
  const form = new FormData();
  form.append('name', payload.name);
  form.append('race_id', String(payload.race_id));
  if (payload.subrace_id != null) form.append('subrace_id', String(payload.subrace_id));
  form.append('character_class_id', String(payload.character_class_id));
  if (payload.subclass_id != null) form.append('subclass_id', String(payload.subclass_id));
  if (payload.background_id != null) form.append('background_id', String(payload.background_id));
  if (payload.alignment_id != null) form.append('alignment_id', String(payload.alignment_id));
  if (payload.level != null) form.append('level', String(payload.level));
  form.append('ability_score_method', payload.ability_score_method);
  form.append('strength', String(payload.strength));
  form.append('dexterity', String(payload.dexterity));
  form.append('constitution', String(payload.constitution));
  form.append('intelligence', String(payload.intelligence));
  form.append('wisdom', String(payload.wisdom));
  form.append('charisma', String(payload.charisma));

  // Incrementos de ASI (0 por padrão quando ausentes).
  form.append('asi_strength', String(payload.asi_strength ?? 0));
  form.append('asi_dexterity', String(payload.asi_dexterity ?? 0));
  form.append('asi_constitution', String(payload.asi_constitution ?? 0));
  form.append('asi_intelligence', String(payload.asi_intelligence ?? 0));
  form.append('asi_wisdom', String(payload.asi_wisdom ?? 0));
  form.append('asi_charisma', String(payload.asi_charisma ?? 0));

  (payload.spell_ids ?? []).forEach((id) => {
    form.append('spell_ids[]', String(id));
  });
  (payload.feat_ids ?? []).forEach((id) => {
    form.append('feat_ids[]', String(id));
  });
  (payload.skill_ids ?? []).forEach((id) => {
    form.append('skill_ids[]', String(id));
  });
  (payload.language_ids ?? []).forEach((id) => {
    form.append('language_ids[]', String(id));
  });
  (payload.proficiency_ids ?? []).forEach((id) => {
    form.append('proficiency_ids[]', String(id));
  });
  (payload.feature_option_ids ?? []).forEach((id) => {
    form.append('feature_option_ids[]', String(id));
  });
  (payload.equipment_ids ?? []).forEach((id) => {
    form.append('equipment_ids[]', String(id));
  });

  if (payload.avatarUri) {
    const uri = payload.avatarUri;
    const name = uri.split('/').pop() || 'avatar.jpg';
    const ext = name.split('.').pop()?.toLowerCase();
    const type = ext === 'png' ? 'image/png' : 'image/jpeg';
    // React Native: o objeto { uri, name, type } é aceito pelo FormData.
    form.append('avatar', { uri, name, type } as any);
  }

  return form;
}

export const characterService = {
  // GET /characters — lista os personagens do usuário autenticado.
  list(token: string): Promise<Character[]> {
    return apiRequest<Character[]>('/characters', { token });
  },

  // GET /characters/:id
  get(token: string, id: number): Promise<Character> {
    return apiRequest<Character>(`/characters/${id}`, { token });
  },

  // POST /characters
  // Usa multipart/form-data quando há imagem; JSON caso contrário.
  create(token: string, payload: CreateCharacterPayload): Promise<Character> {
    const useMultipart = Boolean(payload.avatarUri);
    const body = useMultipart ? toFormData(payload) : jsonBody(payload);
    return apiRequest<Character>('/characters', {
      method: 'POST',
      body,
      token,
    });
  },

  // PATCH /characters/:id — atualiza o personagem (usado no Level Up).
  // Envia JSON (sem avatar). Reusa o shape de criação.
  update(
    token: string,
    id: number,
    payload: Partial<CreateCharacterPayload>
  ): Promise<Character> {
    const { avatarUri, ...rest } = payload;
    return apiRequest<Character>(`/characters/${id}`, {
      method: 'PATCH',
      body: rest,
      token,
    });
  },

  // PATCH /characters/:id/state — atualiza HP atual/temp e death saves.
  updateState(
    token: string,
    id: number,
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
  ): Promise<Character> {
    return apiRequest<Character>(`/characters/${id}/state`, {
      method: 'PATCH',
      body: state,
      token,
    });
  },

  // POST /characters/:id/rest — descanso curto ("short") ou longo ("long"):
  // recupera recursos de classe e espaços de magia gastos.
  rest(token: string, id: number, type: 'short' | 'long'): Promise<Character> {
    return apiRequest<Character>(`/characters/${id}/rest`, {
      method: 'POST',
      body: { type },
      token,
    });
  },

  // POST /characters/:id/items — adiciona um item ao inventário.
  addItem(token: string, id: number, equipmentId: number, quantity = 1): Promise<Character> {
    return apiRequest<Character>(`/characters/${id}/items`, {
      method: 'POST',
      body: { equipment_id: equipmentId, quantity },
      token,
    });
  },

  // DELETE /characters/:id/items/:equipmentId — remove um item do inventário.
  removeItem(token: string, id: number, equipmentId: number): Promise<Character> {
    return apiRequest<Character>(`/characters/${id}/items/${equipmentId}`, {
      method: 'DELETE',
      token,
    });
  },
};

// Monta o corpo JSON (sem avatarUri, que não vai no JSON).
function jsonBody(payload: CreateCharacterPayload) {
  const { avatarUri, ...rest } = payload;
  return rest;
}
