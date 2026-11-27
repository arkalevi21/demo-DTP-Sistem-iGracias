export interface DemoUserStoreItem {
    id: string;
    name: string;
    username: string;
    identifier: string;
    email: string;
    role: string;
    class: string;
    subject: string;
    status: string;
    avatar: string;
    bidang_id?: string | null;
    tarif_per_sesi?: number;
    mitra?: string | null;
    bank?: string | null;
    no_rekening?: string | null;
}

export interface DemoSubjectStoreItem {
    id: string;
    code: string;
    name: string;
    description: string;
    mentorId: string | null;
    studentIds: string[];
    deleted_at?: string | null;
}

interface GlobalDemoStore {
    users: DemoUserStoreItem[];
    subjects: DemoSubjectStoreItem[];
}

const globalForDemo = globalThis as typeof globalThis & {
    __dtpDemoStore?: GlobalDemoStore;
};

if (!globalForDemo.__dtpDemoStore) {
    globalForDemo.__dtpDemoStore = {
        users: [],
        subjects: [],
    };
}

export const demoApiStore: GlobalDemoStore = globalForDemo.__dtpDemoStore;
