export interface AuthUser {
  id: string;
  email: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string | null;
}

export interface AuthState {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}
