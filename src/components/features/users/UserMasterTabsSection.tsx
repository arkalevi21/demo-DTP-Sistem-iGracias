'use client';

import React, { useMemo, useState } from 'react';
import {
    Download,
    History,
    Search,
    Users,
} from 'lucide-react';
import { AppUserDTO, SubjectDTO } from '@/types/api';
import {
    UserAuditLogEntry,
    getBidangQuotas,
    getDefaultQuotaForBidangName,
} from '@/utils/dtpMasterExtensions';
import { downloadExcel } from '@/utils/excelExport';

interface MappingPanelProps {
    subjects: SubjectDTO[];
    users: AppUserDTO[];
    onOpenUserDetail: (user: AppUserDTO) => void;
}

export function MappingTerpaduPanel({
    subjects,
    users,
    onOpenUserDetail,
}: MappingPanelProps) {
    const [search, setSearch] = useState('');
    const [expandedBidangIds, setExpandedBidangIds] = useState<Record<string, boolean>>({});
    const quotas = getBidangQuotas();

    const rowsByBidang = useMemo(() => {
        const q = search.trim().toLowerCase();
        return subjects
            .map((subject) => {
                const matchUserToSubject = (u: AppUserDTO) =>
                    u.bidang_id === subject.id ||
                    (u.subject && u.subject.trim().toLowerCase() === subject.name.trim().toLowerCase());

                const internalMentors = users.filter(
                    (u) => u.role === 'internal_mentor' && matchUserToSubject(u)
                );
                const industryMentors = users.filter(
                    (u) => u.role === 'industry_mentor' && matchUserToSubject(u)
                );
                const students = users.filter(
                    (u) => u.role === 'student' && matchUserToSubject(u)
                );
                const quota =
                    subject.kuota_siswa ?? quotas[subject.id] ?? getDefaultQuotaForBidangName(subject.name);

                return { subject, internalMentors, industryMentors, students, quota };
            })
            .filter(({ subject, internalMentors, industryMentors, students }) => {
                if (!q) return true;
                return (
                    subject.name.toLowerCase().includes(q) ||
                    subject.code.toLowerCase().includes(q) ||
                    internalMentors.some((m) => (m.name || '').toLowerCase().includes(q)) ||
                    industryMentors.some((m) => (m.name || '').toLowerCase().includes(q)) ||
                    students.some((s) => (s.name || '').toLowerCase().includes(q))
                );
            });
    }, [subjects, users, search, quotas]);

    const handleExportMappingExcel = async () => {
        const headers = [
            'Kode Bidang',
            'Nama Bidang',
            'Guru Internal (Rabu)',
            'Mentor Industri (Kamis)',
            'Mitra Industri',
            'Jumlah Siswa',
            'Kuota',
            'Daftar Siswa',
        ];
        const rows = rowsByBidang.map((r) => [
            r.subject.code,
            r.subject.name,
            r.internalMentors.map((m) => m.name).join('; ') || '-',
            r.industryMentors.map((m) => m.name).join('; ') || '-',
            Array.from(new Set(r.industryMentors.map((m) => m.mitra).filter(Boolean))).join('; ') || '-',
            r.students.length,
            r.quota,
            r.students.map((s) => `${s.name} (${s.class || '-'})`).join('; ') || '-',
        ]);
        const dateTag = new Date().toISOString().split('T')[0];
        await downloadExcel(`pemetaan-terpadu-dtp-${dateTag}.xlsx`, headers, rows, 'Mapping Terpadu');
    };

    return (
        <div className="space-y-0 !mt-0">
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 py-2 sm:py-2.5 border-b border-neutral-200/80 bg-white flex items-center justify-between gap-2">
                <div className="relative flex-1 min-w-0 sm:max-w-md flex items-center">
                    <Search className="h-3.5 w-3.5 text-neutral-400 shrink-0 pointer-events-none" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Cari bidang, guru, mentor, atau siswa..."
                        className="w-full h-9 sm:h-8 pl-2.5 pr-2 text-base sm:text-xs bg-transparent border-0 focus:outline-none text-neutral-900 placeholder:text-neutral-400"
                    />
                </div>
                <button
                    type="button"
                    onClick={handleExportMappingExcel}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 cursor-pointer shrink-0"
                >
                    <Download className="h-3.5 w-3.5 text-neutral-600" />
                    <span className="sm:hidden">.xlsx</span>
                    <span className="hidden sm:inline">Ekspor Mapping (.xlsx)</span>
                </button>
            </div>

            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 bg-white divide-y divide-neutral-200/80 border-b border-neutral-200/80">
                {rowsByBidang.length === 0 ? (
                    <div className="py-12 text-center text-xs text-neutral-400">
                        Tidak ada bidang atau anggota yang cocok dengan pencarian.
                    </div>
                ) : (
                    rowsByBidang.map(({ subject, internalMentors, industryMentors, students, quota }) => {
                        const isExpanded = Boolean(expandedBidangIds[subject.id]);
                        const visibleStudents = isExpanded ? students : students.slice(0, 4);
                        const hiddenCount = Math.max(0, students.length - visibleStudents.length);

                        return (
                        <div key={subject.id} className="px-3.5 sm:px-6 lg:px-7 2xl:px-9 py-3.5 sm:py-4 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                    <span className="font-mono text-[11px] font-bold text-neutral-500 shrink-0">
                                        {subject.code}
                                    </span>
                                    <h3 className="text-sm font-bold text-neutral-900 truncate">{subject.name}</h3>
                                </div>
                                <span className="text-xs font-mono font-semibold text-neutral-600 shrink-0">
                                    {students.length}/{quota} Siswa
                                </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 md:gap-6 text-xs">
                                {/* Guru Internal Rabu */}
                                <div className="space-y-1">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">
                                        Guru Internal (Rabu)
                                    </span>
                                    {internalMentors.length === 0 ? (
                                        <p className="text-neutral-400 italic">Belum ada guru internal</p>
                                    ) : (
                                        <div className="space-y-0.5">
                                            {internalMentors.map((m) => (
                                                <button
                                                    key={m.id}
                                                    type="button"
                                                    onClick={() => onOpenUserDetail(m)}
                                                    className="block text-left font-medium text-neutral-900 hover:text-[#D6001C] cursor-pointer"
                                                >
                                                    {m.name}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Mentor Industri Kamis */}
                                <div className="space-y-1">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">
                                        Mentor Industri (Kamis)
                                    </span>
                                    {industryMentors.length === 0 ? (
                                        <p className="text-neutral-400 italic">Belum ada mentor industri</p>
                                    ) : (
                                        <div className="space-y-0.5">
                                            {industryMentors.map((m) => (
                                                <button
                                                    key={m.id}
                                                    type="button"
                                                    onClick={() => onOpenUserDetail(m)}
                                                    className="block text-left font-medium text-neutral-900 hover:text-[#D6001C] cursor-pointer"
                                                >
                                                    {m.name}{' '}
                                                    {m.mitra && (
                                                        <span className="font-normal text-neutral-500">
                                                            ({m.mitra})
                                                        </span>
                                                    )}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Daftar Siswa */}
                                <div className="space-y-1">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">
                                        Peserta ({students.length})
                                    </span>
                                    {students.length === 0 ? (
                                        <p className="text-neutral-400 italic">Belum ada siswa terpetakan</p>
                                    ) : (
                                        <div className="space-y-0.5">
                                            {visibleStudents.map((st) => (
                                                <button
                                                    key={st.id}
                                                    type="button"
                                                    onClick={() => onOpenUserDetail(st)}
                                                    className="flex items-center justify-between gap-2 w-full text-left text-neutral-800 hover:text-[#D6001C] cursor-pointer py-0.5"
                                                >
                                                    <span className="font-medium truncate">{st.name}</span>
                                                    <span className="text-[10px] text-neutral-500 font-mono shrink-0">
                                                        {st.class || st.kelas || '-'}
                                                    </span>
                                                </button>
                                            ))}
                                            {(hiddenCount > 0 || isExpanded) && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setExpandedBidangIds((prev) => ({
                                                            ...prev,
                                                            [subject.id]: !isExpanded,
                                                        }))
                                                    }
                                                    className="text-[11px] font-semibold text-[#D6001C] hover:underline pt-0.5 cursor-pointer"
                                                >
                                                    {isExpanded
                                                        ? 'Tampilkan ringkas'
                                                        : `+ ${hiddenCount} siswa lainnya`}
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                        );
                    })
                )}
            </div>
        </div>
    );
}

interface AuditLogPanelProps {
    auditLogs: UserAuditLogEntry[];
}

const ACTION_LABELS: Record<UserAuditLogEntry['action'], string> = {
    create: 'Tambah Akun',
    update: 'Ubah Akun',
    delete: 'Hapus Akun',
    import: 'Impor Massal',
    mapping: 'Pemetaan',
};

export function AuditLogPanel({ auditLogs }: AuditLogPanelProps) {
    return (
        <div className="space-y-0 !mt-0">
            {/* Riwayat Perubahan / Audit Log */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 bg-white border-b border-neutral-200/80">
                <div className="px-3.5 sm:px-6 lg:px-7 2xl:px-9 py-3 border-b border-neutral-200/80 bg-neutral-50/60 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <History className="h-4 w-4 text-neutral-600 shrink-0" />
                        <div>
                            <h3 className="text-sm font-bold text-neutral-900">
                                Audit Log Perubahan Data
                            </h3>
                            <p className="text-[11px] text-neutral-500">
                                Riwayat penambahan, pembaruan, impor massal, penghapusan akun, dan pemetaan siswa oleh server.
                            </p>
                        </div>
                    </div>
                    <span className="font-mono text-xs text-neutral-500">
                        {auditLogs.length} Catatan
                    </span>
                </div>

                {auditLogs.length === 0 ? (
                    <div className="py-10 text-center text-xs text-neutral-400">
                        Belum ada aktivitas perubahan data pengguna yang tercatat.
                    </div>
                ) : (
                    <div className="divide-y divide-neutral-100 max-h-96 overflow-y-auto">
                        {auditLogs.map((log) => (
                            <div
                                key={log.id}
                                className="px-3.5 sm:px-6 lg:px-7 2xl:px-9 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                            >
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#D6001C]">
                                            {ACTION_LABELS[log.action]}
                                        </span>
                                        <span className="font-semibold text-neutral-900">{log.targetName}</span>
                                        {log.targetRole && (
                                            <span className="text-[11px] text-neutral-500">• {log.targetRole}</span>
                                        )}
                                    </div>
                                    <p className="text-[11px] text-neutral-600 mt-0.5">{log.detail}</p>
                                </div>
                                <div className="text-[11px] text-neutral-400 font-mono shrink-0 sm:text-right">
                                    {log.actorName} •{' '}
                                    {new Date(log.timestamp).toLocaleString('id-ID', {
                                        day: '2-digit',
                                        month: 'short',
                                        hour: '2-digit',
                                        minute: '2-digit',
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

export { Users };
