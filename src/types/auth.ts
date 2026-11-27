import { AppUserDTO, UserRole } from './api';

export interface LoginPayload {
    username?: string;
    email?: string;
    password?: string;
    remember?: boolean;
}

export interface AuthResponse {
    token: string;
    token_type: string;
    expires_in?: number;
    user: AppUserDTO;
}

export interface UserSession {
    isAuthenticated: boolean;
    token: string | null;
    user: AppUserDTO | null;
    role: UserRole;
}

