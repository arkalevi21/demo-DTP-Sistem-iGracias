import { NextResponse } from 'next/server';
import { demoApiStore, DemoUserStoreItem } from '@/lib/demoApiStore';

// POST /api/users/import
export async function POST(request: Request) {
    try {
        const formData = await request.formData().catch(() => null);
        const file = formData ? formData.get('file') : null;

        if (!file || typeof (file as Blob).text !== 'function') {
            return NextResponse.json(
                {
                    message: 'Berkas CSV/Excel wajib diunggah',
                    errors: { file: ['Berkas tidak ditemukan'] },
                    code: 'AF3.6_NO_FILE',
                },
                { status: 422 }
            );
        }

        const text = await (file as Blob).text();
        const lines = text
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter((l) => l.length > 0);

        if (lines.length <= 1) {
            return NextResponse.json(
                {
                    message: 'Berkas CSV kosong atau tidak memiliki baris data',
                    errors: { file: ['Berkas CSV tidak memuat data siswa'] },
                    code: 'AF3.6_EMPTY',
                },
                { status: 422 }
            );
        }

        const importedUsers: DemoUserStoreItem[] = [];
        for (let i = 1; i < lines.length; i++) {
            const cols = lines[i].split(',').map((c) => c.trim().replace(/^["']|["']$/g, ''));
            const name = cols[0];
            const identifier = cols[1];
            if (!name || !identifier) continue;

            const baseUsername = name
                .toLowerCase()
                .replace(/[^a-z0-9]/g, '.')
                .replace(/\.+/g, '.')
                .replace(/^\.|\.$/g, '');

            importedUsers.push({
                id: `import-${Date.now()}-${i}`,
                name,
                username: `${baseUsername}.${identifier.slice(-3)}`,
                identifier,
                email: cols[4] || `${baseUsername}@student.smktelkom-sda.sch.id`,
                role: 'student',
                class: cols[2] || 'XI DTP 1',
                subject: cols[3] || 'Fiber Optic',
                status: 'active',
                avatar: name.split(' ').join('+'),
            });
        }

        demoApiStore.users = [...importedUsers, ...demoApiStore.users];

        return NextResponse.json({
            success: true,
            message: `Berhasil mengimpor ${importedUsers.length} data siswa`,
            data: {
                imported_count: importedUsers.length,
                users: importedUsers,
            },
        });
    } catch {
        return NextResponse.json({ message: 'Gagal memproses berkas import' }, { status: 500 });
    }
}
