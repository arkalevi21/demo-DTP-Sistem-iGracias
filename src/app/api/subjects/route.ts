import { NextResponse } from 'next/server';
import { demoApiStore, DemoSubjectStoreItem } from '@/lib/demoApiStore';
import { guardLocalApiRoute } from '@/lib/apiDemoGuard';

// GET /api/subjects
export async function GET(request: Request) {
    const blocked = guardLocalApiRoute(request, { requireAuth: true });
    if (blocked) return blocked;
    const activeSubjects = demoApiStore.subjects.filter((s) => !s.deleted_at);
    return NextResponse.json({
        success: true,
        message: 'Daftar bidang berhasil dimuat',
        data: activeSubjects,
    });
}

// POST /api/subjects
export async function POST(request: Request) {
    const blocked = guardLocalApiRoute(request, { requireAdmin: true });
    if (blocked) return blocked;
    try {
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

        const isDuplicate = demoApiStore.subjects.some(
            (s) => !s.deleted_at && s.name.toLowerCase() === name.toLowerCase()
        );
        if (isDuplicate) {
            return NextResponse.json(
                {
                    message: 'Nama Bidang sudah terdaftar',
                    errors: { name: ['Nama Bidang sudah terdaftar'] },
                    code: 'AF2.3',
                },
                { status: 422 }
            );
        }

        const mentorId = typeof body.mentorId === 'string' && body.mentorId ? body.mentorId : null;

        const newSubject: DemoSubjectStoreItem = {
            id: `sub-${Date.now()}`,
            code: code || `BD-0${demoApiStore.subjects.length + 1}`,
            name,
            description,
            mentorId,
            studentIds: [],
            deleted_at: null,
        };

        demoApiStore.subjects = [newSubject, ...demoApiStore.subjects];

        return NextResponse.json(
            {
                success: true,
                message: 'Data Berhasil Disimpan',
                data: newSubject,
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
