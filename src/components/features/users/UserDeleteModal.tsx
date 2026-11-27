'use client';

import { Trash2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';

export interface UserDeleteModalProps {
    isOpen: boolean;
    userName: string;
    onCancel: () => void;
    onConfirm: () => void;
}

/**
 * Confirmation dialog before permanently deleting a user account.
 */
export function UserDeleteModal({
    isOpen,
    userName,
    onCancel,
    onConfirm,
}: UserDeleteModalProps) {
    return (
        <Modal
            isOpen={isOpen}
            onClose={onCancel}
            title="Hapus Pengguna?"
            size="sm"
            footer={
                <>
                    <button
                        type="button"
                        onClick={onCancel}
                        className="h-9 px-4 text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors cursor-pointer"
                    >
                        Batal
                    </button>
                    <button
                        type="button"
                        onClick={onConfirm}
                        className="h-9 px-4 text-xs font-bold text-white bg-[#D6001C] hover:bg-[#A30015] active:scale-[0.98] rounded-xl shadow-2xs transition-all cursor-pointer"
                    >
                        Hapus
                    </button>
                </>
            }
        >
            <div className="flex items-start gap-3">
                <div className="h-9 w-9 rounded-xl bg-red-50 border border-red-100 text-[#D6001C] flex items-center justify-center shrink-0">
                    <Trash2 className="w-4 h-4" />
                </div>
                <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed pt-0.5">
                    Yakin ingin menghapus{' '}
                    <strong className="font-semibold text-neutral-900">{userName}</strong>? Tindakan
                    ini tidak dapat dibatalkan.
                </p>
            </div>
        </Modal>
    );
}
