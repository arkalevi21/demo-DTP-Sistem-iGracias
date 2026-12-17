import { NextResponse } from 'next/server';
import { demoApiStore } from '@/lib/demoApiStore';
import { guardLocalApiRoute } from '@/lib/apiDemoGuard';

export async function PUT(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const blocked = guardLocalApiRoute(request, { requireAdmin: true });
    if (blocked) return blocked;
    try {
        const { id } = await params;
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const name =
            typeof body.name === 'string'
                ? body.name.trim()
                : typeof body.nama_bidang === 'string'
                ? body.nama_bidang.trim()
                : '';
        const code =
            typeof body.code === 'string'
                ? body.code.trim().toUpperCase()
                : typeof body.kode_bidang === 'string'
                ? body.kode_bidang.trim().toUpperCase()
                : '';
        const description =
            typeof body.description === 'string'
                ? body.description.trim()
                : typeof body.deskripsi === 'string'
                ? body.deskripsi.trim()
                : '';

        if (!name) {
            return NextResponse.json(
                {
                    message: 'Nama Bidang wajib diisi',
                    errors: { name: ['Nama Bidang wajib diisi'] },
                    code: 'AF2.2',
                },
                { status: 422 }
            );
        }

        const isDuplicateInStore = demoApiStore.subjects.some(
            (s) => s.id !== id && !s.deleted_at && s.name.toLowerCase() === name.toLowerCase()
        );
        if (body.test_duplicate || name.toLowerCase() === 'duplikat' || isDuplicateInStore) {
            return NextResponse.json(
                {
                    message: 'Nama Bidang sudah terdaftar',
                    errors: { name: ['Nama Bidang sudah terdaftar'] },
                    code: 'AF2.3',
                },
                { status: 422 }
            );
        }

        const idx = demoApiStore.subjects.findIndex((s) => s.id === id);
        const existing = idx !== -1 ? demoApiStore.subjects[idx] : null;
        const mentorId =
            typeof body.mentorId === 'string' || body.mentorId === null
                ? (body.mentorId as string | null)
                : existing?.mentorId ?? null;

        const updatedSubject = {
            id,
            name,
            code: code || existing?.code || `BD-${id}`,
            description,
            mentorId,
            studentIds: existing?.studentIds || [],
            deleted_at: existing?.deleted_at ?? null,
        };

        if (idx !== -1) {
            demoApiStore.subjects[idx] = updatedSubject;
        } else {
            demoApiStore.subjects.unshift(updatedSubject);
        }

        return NextResponse.json({
            success: true,
            message: 'Data Berhasil Disimpan',
            data: updatedSubject,
        });
    } catch {
        return NextResponse.json({ message: 'Terjadi kesalahan pada server' }, { status: 500 });
    }
}

export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const blocked = guardLocalApiRoute(request, { requireAdmin: true });
    if (blocked) return blocked;
    const { id } = await params;
    const idx = demoApiStore.subjects.findIndex((s) => s.id === id);
    if (idx !== -1) {
        demoApiStore.subjects[idx] = { ...demoApiStore.subjects[idx], deleted_at: null };
    }
    return NextResponse.json({
        success: true,
        message: 'Data Bidang berhasil dipulihkan',
        data: idx !== -1 ? demoApiStore.subjects[idx] : { id },
    });
}

export async function DELETE(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const blocked = guardLocalApiRoute(request, { requireAdmin: true });
    if (blocked) return blocked;
    const { id } = await params;
    const idx = demoApiStore.subjects.findIndex((s) => s.id === id);
    if (idx !== -1) {
        demoApiStore.subjects[idx] = {
            ...demoApiStore.subjects[idx],
            deleted_at: new Date().toISOString(),
        };
    }
    return NextResponse.json({
        success: true,
        message: 'Data Berhasil Dihapus',
        data: { id },
    });
}
