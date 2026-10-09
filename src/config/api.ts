/**
 * Configuração central da API.
 *
 * O backend é a API Rails separada (SheetForge-api), que roda na porta 3000.
 *
 * IMPORTANTE (Expo): no celular/emulador "localhost" aponta para o próprio
 * dispositivo, não para o seu Mac. Use o IP da máquina na rede local.
 *   - Simulador iOS:        http://localhost:3000 funciona
 *   - Celular / emulador:   use o IP da máquina, ex. http://192.168.1.111:3000
 *     (ajuste conforme o IP atual da sua máquina na rede)
 */
export const API_CONFIG = {
  // Troque para o IP da sua máquina ao testar em dispositivo físico/emulador.
  BASE_URL: 'http://192.168.1.111:3000',
  TIMEOUT_MS: 15000,
} as const;
