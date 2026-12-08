import { NextResponse } from 'next/server';
import { demoApiStore, DemoUserStoreItem } from '@/lib/demoApiStore';
import { guardLocalApiRoute } from '@/lib/apiDemoGuard';

// GET /api/users
export async function GET(request: Request) {
    const blocked = guardLocalApiRoute(request, { requireAdmin: true });
    if (blocked) return blocked;
    const { searchParams } = new URL(request.url);
    const role = searchParams.get('role');

    const result =
        role && role !== 'all'
            ? demoApiStore.users.filter((u) => u.role === role)
            : demoApiStore.users;

    return NextResponse.json({
        success: true,
        message: 'Daftar pengguna berhasil dimuat',
        data: result,
    });
}

// POST /api/users
export async function POST(request: Request) {
    const blocked = guardLocalApiRoute(request, { requireAdmin: true });
    if (blocked) return blocked;
    try {
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
        const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : '';
        const role = typeof body.role === 'string' ? body.role : 'student';
        const subject = typeof body.subject === 'string' ? body.subject : '';
        const email = typeof body.email === 'string' ? body.email.trim() : '';
        const studentClass = typeof body.class === 'string' ? body.class.trim() : '';

        // AF3.2 (Form Kosong): Jika field wajib kosong
        if (!name || !username || !identifier || !role) {
            return NextResponse.json(
                {
                    message: 'Semua field wajib diisi',
                    errors: {
                        name: !name ? ['Nama lengkap wajib diisi'] : [],
                        username: !username ? ['Username wajib diisi'] : [],
                        identifier: !identifier ? ['Nomor Induk / NIM wajib diisi'] : [],
                    },
                    code: 'AF3.2',
                },
                { status: 422 }
            );
        }

        // AF3.3 (Username Duplikat): Jika username terdaftar
        const isDuplicate = demoApiStore.users.some((u) => u.username.toLowerCase() === username);
        if (isDuplicate) {
            return NextResponse.json(
                {
                    message: 'Username sudah digunakan',
                    errors: {
                        username: ['Username sudah digunakan'],
                    },
                    code: 'AF3.3',
                },
                { status: 422 }
            );
        }

        const newUser: DemoUserStoreItem = {
            id: String(Date.now()),
            name,
            username,
            identifier,
            email: email || `${username}@dtp.sch.id`,
            role,
            class: studentClass,
            subject,
            status: typeof body.status === 'string' ? body.status : 'active',
            avatar: name.split(' ').join('+'),
        };

        demoApiStore.users = [newUser, ...demoApiStore.users];

        return NextResponse.json(
            {
                success: true,
                message: 'Data Berhasil Disimpan',
                data: newUser,
            },
            { status: 201 }
        );
    } catch {
        return NextResponse.json(
            { message: 'Terjadi kesalahan pada server' },
            { status: 500 }
        );
    }
}
