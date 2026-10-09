/**
 * Configuração central da API.
 *
 * Para alternar entre a API local e a de produção, mude APENAS `USE_LOCAL`:
 *   - USE_LOCAL = true  → usa LOCAL_URL (desenvolvimento na sua rede)
 *   - USE_LOCAL = false → usa PROD_URL (Render)
 *
 * LOCAL (Expo): no celular/emulador "localhost" aponta para o próprio
 * dispositivo, não para o seu Mac — use o IP da máquina na rede local
 * (confirme com `ipconfig getifaddr en0`).
 *
 * PROD: no plano free do Render o serviço "dorme" após inatividade; a primeira
 * requisição pode levar ~30s para acordar — por isso o timeout é mais alto.
 */

// 👉 Troque para `true` para usar a API local; `false` para produção.
const USE_LOCAL = false;

const LOCAL_URL = 'http://192.168.1.111:3000';
const PROD_URL = 'https://sheetforge-api.onrender.com';

export const API_CONFIG = {
  BASE_URL: USE_LOCAL ? LOCAL_URL : PROD_URL,
  TIMEOUT_MS: USE_LOCAL ? 15000 : 45000,
} as const;
