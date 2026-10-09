import { API_CONFIG } from '../config/api';
import { notifyUnauthorized, requestTokenRefresh } from './authEvents';

// LOG TEMPORÁRIO: mostra a URL base que o app está realmente usando.
console.log('[apiClient] BASE_URL em uso =', API_CONFIG.BASE_URL);

/** Erro padronizado das chamadas à API. */
export class ApiError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  // Access token JWT para endpoints protegidos.
  token?: string | null;
  // Uso interno: marca a chamada como repetição após refresh de token,
  // evitando laço infinito de refresh.
  _isRetry?: boolean;
}

/**
 * Cliente HTTP central da aplicação. Monta a URL, injeta o token quando
 * presente, trata timeout e normaliza os erros da API.
 *
 * Ao receber 401 em uma requisição autenticada, tenta renovar o access token
 * via refresh token e repete a requisição uma única vez. Se o refresh falhar,
 * notifica o app para limpar a sessão (volta à tela de login).
 */
export async function apiRequest<T>(
  path: string,
  { method = 'GET', body, token, _isRetry = false }: RequestOptions = {}
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), API_CONFIG.TIMEOUT_MS);

  const headers: Record<string, string> = {};
  const isFormData =
    typeof FormData !== 'undefined' && body instanceof FormData;
  // Para FormData, deixamos o fetch definir o Content-Type (com boundary).
  if (body !== undefined && !isFormData) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;

  // A própria rota de refresh não deve acionar o fluxo de refresh.
  const isRefreshRoute = path.startsWith('/auth/refresh');

  try {
    const response = await fetch(`${API_CONFIG.BASE_URL}${path}`, {
      method,
      headers,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? (body as FormData)
            : JSON.stringify(body),
      signal: controller.signal,
    });

    // 204 No Content não tem corpo.
    if (response.status === 204) return undefined as T;

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      // 401 em requisição autenticada = token inválido/expirado.
      if (response.status === 401 && token && !isRefreshRoute) {
        if (!_isRetry) {
          // Tenta renovar o token e repetir a requisição uma vez.
          const newToken = await requestTokenRefresh();
          if (newToken) {
            return apiRequest<T>(path, {
              method,
              body,
              token: newToken,
              _isRetry: true,
            });
          }
        }
        // Sem refresh possível (ou já era retry): encerra a sessão.
        notifyUnauthorized();
      }

      const message =
        data?.error ||
        (Array.isArray(data?.errors) ? data.errors.join('. ') : null) ||
        `Erro na requisição (${response.status})`;
      throw new ApiError(message, response.status);
    }

    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError('Tempo de conexão esgotado. Tente novamente.');
    }
    // LOG TEMPORÁRIO DE DIAGNÓSTICO — remover depois de resolver a conexão.
    console.log('[apiClient] falha de rede', {
      url: `${API_CONFIG.BASE_URL}${path}`,
      method,
      errorName: (err as any)?.name,
      errorMessage: (err as any)?.message,
      error: String(err),
    });
    throw new ApiError('Não foi possível conectar à API. Verifique sua conexão.');
  } finally {
    clearTimeout(timeout);
  }
}
