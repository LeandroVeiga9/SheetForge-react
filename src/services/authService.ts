import { apiRequest, ApiError } from './apiClient';
import type {
  AuthResponse,
  LoginPayload,
  RegisterPayload,
} from '../types/auth';

/**
 * Serviço de autenticação. Fala com a API Rails (SheetForge-api).
 */
export const authService = {
  login(payload: LoginPayload): Promise<AuthResponse> {
    return apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: payload,
    });
  },

  register(payload: RegisterPayload): Promise<AuthResponse> {
    return apiRequest<AuthResponse>('/auth/register', {
      method: 'POST',
      body: payload,
    });
  },

  // POST /auth/refresh — troca o refresh token por um novo par de tokens.
  refresh(refreshToken: string): Promise<AuthResponse> {
    return apiRequest<AuthResponse>('/auth/refresh', {
      method: 'POST',
      body: { refresh_token: refreshToken },
    });
  },
};

export { ApiError };
