import { AppUserDTO, UserRole, BackendUserRole, toBackendRole, toFrontendRole } from './api';

export type { UserRole, BackendUserRole, AppUserDTO };
export { toBackendRole, toFrontendRole };

export interface CreateUserDTO {
    name: string;
    username: string;
    identifier: string;
    email: string;
    role: UserRole;
    class?: string;
    subject: string;
    status: 'active' | 'inactive';
    password?: string;
    avatar?: string;
    tarif_per_sesi?: number;
    mitra?: string;
    bank?: string;
    no_rekening?: string;
}

export interface UpdateUserDTO extends Partial<CreateUserDTO> {
    id: string;
}

export interface UserFilterParams {
    role?: UserRole | 'all';
    subject?: string;
    search?: string;
    status?: 'active' | 'inactive' | 'all';
    page?: number;
    per_page?: number;
}
