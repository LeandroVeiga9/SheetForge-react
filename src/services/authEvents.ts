/**
 * Canal de coordenação entre o apiClient e o AuthContext, mantendo o
 * apiClient desacoplado do contexto (evita dependência circular).
 *
 * - Refresh de token: ao receber 401 em uma requisição autenticada, o
 *   apiClient pede ao AuthContext para renovar o access token via refresh
 *   token. Se obtiver um novo token, repete a requisição original.
 * - Sessão expirada: se o refresh falhar, o apiClient notifica para limpar
 *   a sessão (volta à tela de login).
 */

// Renova a sessão e resolve com o novo access token, ou null se não for
// possível (sem refresh token, refresh inválido/expirado, etc.).
type RefreshTokenProvider = () => Promise<string | null>;
type UnauthorizedHandler = () => void;

let refreshProvider: RefreshTokenProvider | null = null;
let unauthorizedHandler: UnauthorizedHandler | null = null;

// Garante que apenas um refresh ocorra por vez; chamadas concorrentes
// aguardam a mesma promessa.
let inFlightRefresh: Promise<string | null> | null = null;

export function setRefreshTokenProvider(fn: RefreshTokenProvider | null): void {
  refreshProvider = fn;
}

export function setUnauthorizedHandler(fn: UnauthorizedHandler | null): void {
  unauthorizedHandler = fn;
}

export function notifyUnauthorized(): void {
  unauthorizedHandler?.();
}

// Dispara (ou reaproveita) uma tentativa de refresh. Retorna o novo access
// token, ou null se não houver provider ou o refresh falhar.
export function requestTokenRefresh(): Promise<string | null> {
  if (!refreshProvider) return Promise.resolve(null);

  if (!inFlightRefresh) {
    inFlightRefresh = refreshProvider().finally(() => {
      inFlightRefresh = null;
    });
  }
  return inFlightRefresh;
}
