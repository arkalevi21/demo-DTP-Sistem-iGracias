import { NextResponse } from 'next/server';
import { demoApiStore } from '@/lib/demoApiStore';
import { guardLocalApiRoute } from '@/lib/apiDemoGuard';

// PUT /api/users/[id]
export async function PUT(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const blocked = guardLocalApiRoute(request, { requireAdmin: true });
    if (blocked) return blocked;
    try {
        const { id } = await params;
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
        const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : '';

        // AF3.2: Semua field wajib diisi
        if (!name || !username || !identifier) {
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

        const existingIndex = demoApiStore.users.findIndex((u) => u.id === id);
        const existing = existingIndex !== -1 ? demoApiStore.users[existingIndex] : null;
        const updatedUser = {
            ...(existing || {}),
            id,
            name,
            username,
            identifier,
            email: typeof body.email === 'string' ? body.email : existing?.email || `${username}@dtp.sch.id`,
            role: typeof body.role === 'string' ? body.role : existing?.role || 'student',
            class: typeof body.class === 'string' ? body.class : existing?.class || '',
            subject: typeof body.subject === 'string' ? body.subject : existing?.subject || '',
            status: typeof body.status === 'string' ? body.status : existing?.status || 'active',
            avatar: existing?.avatar || name.split(' ').join('+'),
        };

        if (existingIndex !== -1) {
            demoApiStore.users[existingIndex] = updatedUser;
        } else {
            demoApiStore.users.unshift(updatedUser);
        }

        return NextResponse.json({
            success: true,
            message: 'Data Berhasil Disimpan',
            data: updatedUser,
        });
    } catch {
        return NextResponse.json({ message: 'Terjadi kesalahan pada server' }, { status: 500 });
    }
}

// DELETE /api/users/[id]
export async function DELETE(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const blocked = guardLocalApiRoute(request, { requireAdmin: true });
    if (blocked) return blocked;
    const { id } = await params;
    demoApiStore.users = demoApiStore.users.filter((u) => u.id !== id);
    return NextResponse.json({
        success: true,
        message: 'Data Berhasil Dihapus',
        data: { id },
    });
}
