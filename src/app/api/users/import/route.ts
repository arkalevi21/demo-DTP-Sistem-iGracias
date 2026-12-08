import { NextResponse } from 'next/server';
import { demoApiStore, DemoUserStoreItem } from '@/lib/demoApiStore';
import { parseSpreadsheetBuffer } from '@/utils/excelExport';
import { guardLocalApiRoute } from '@/lib/apiDemoGuard';

// POST /api/users/import (Mendukung .xlsx, .xls, dan .csv)
export async function POST(request: Request) {
    const blocked = guardLocalApiRoute(request, { requireAdmin: true });
    if (blocked) return blocked;
    try {
        const formData = await request.formData().catch(() => null);
        const file = formData ? formData.get('file') : null;

        if (!file || typeof (file as Blob).arrayBuffer !== 'function') {
            return NextResponse.json(
                {
                    message: 'Berkas Excel (.xlsx) atau CSV wajib diunggah',
                    errors: { file: ['Berkas tidak ditemukan'] },
                    code: 'AF3.6_NO_FILE',
                },
                { status: 422 }
            );
        }

        const buffer = new Uint8Array(await (file as Blob).arrayBuffer());
        const rows = await parseSpreadsheetBuffer(buffer);

        if (rows.length <= 1) {
            return NextResponse.json(
                {
                    message: 'Berkas kosong atau tidak memiliki baris data siswa',
                    errors: { file: ['Berkas tidak memuat data siswa'] },
                    code: 'AF3.6_EMPTY',
                },
                { status: 422 }
            );
        }

        const importedUsers: DemoUserStoreItem[] = [];
        for (let i = 1; i < rows.length; i++) {
            const cols = rows[i];
            const name = (cols[0] || '').trim();
            const identifier = (cols[1] || '').trim();
            if (!name || !identifier) continue;

            const baseUsername = name
                .toLowerCase()
                .replace(/[^a-z0-9]/g, '.')
                .replace(/\.+/g, '.')
                .replace(/^\.|\.$/g, '');

            const maybeEmail = (cols[2] || '').includes('@') ? cols[2] : (cols[4] || '').includes('@') ? cols[4] : '';
            const kelas = (cols[3] && !cols[3].includes('@') ? cols[3] : cols[2] && !cols[2].includes('@') ? cols[2] : '') || 'XI DTP 1';
            const bidang = cols[4] && !cols[4].includes('@') ? cols[4] : cols[3] || 'Programmer';

            importedUsers.push({
                id: `import-${Date.now()}-${i}`,
                name,
                username: `${baseUsername}.${identifier.slice(-3)}`,
                identifier,
                email: maybeEmail || `${baseUsername}@student.smktelkom-sda.sch.id`,
                role: 'student',
                class: kelas,
                subject: bidang,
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
