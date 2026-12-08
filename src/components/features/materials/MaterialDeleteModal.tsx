'use client';

import React from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';

interface MaterialDeleteModalProps {
    isOpen: boolean;
    title: string;
    isDeleting: boolean;
    onClose: () => void;
    onConfirm: () => void;
}

/**
 * Dialog konfirmasi penghapusan materi pembelajaran.
 */
export function MaterialDeleteModal({
    isOpen,
    title,
    isDeleting,
    onClose,
    onConfirm,
}: MaterialDeleteModalProps) {
    return (
        <Modal
            isOpen={isOpen}
            onClose={() => {
                if (!isDeleting) onClose();
            }}
            title="Hapus Materi?"
            size="sm"
            footer={
                <>
                    <button
                        type="button"
                        disabled={isDeleting}
                        onClick={onClose}
                        className="h-11 sm:h-9 px-4 rounded-xl text-[13px] sm:text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 transition-colors cursor-pointer disabled:opacity-50"
                    >
                        Batal
                    </button>
                    <button
                        type="button"
                        onClick={onConfirm}
                        disabled={isDeleting}
                        className="h-11 sm:h-9 px-4 rounded-xl text-[13px] sm:text-xs font-bold text-white bg-[#D6001C] hover:bg-[#A30015] active:scale-95 transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-2xs disabled:opacity-50"
                    >
                        {isDeleting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                        )}
                        <span>{isDeleting ? 'Menghapus...' : 'Hapus'}</span>
                    </button>
                </>
            }
        >
            <p className="text-[13px] sm:text-xs text-neutral-600 leading-relaxed">
                Yakin ingin menghapus materi{' '}
                <strong className="font-semibold text-neutral-900">{title}</strong>? Tindakan ini
                tidak dapat dibatalkan.
            </p>
        </Modal>
    );
}
