'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';

export default function GalleryDetailPage() {
    const { id } = useParams();
    const router = useRouter();

    useEffect(() => {
        if (id) {
            router.replace(`/gallery?project=${id}`);
        } else {
            router.replace('/gallery');
        }
    }, [id, router]);

    return (
        <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-[#D6001C]" />
            <p className="text-xs text-neutral-500 font-mono">Mengarahkan ke galeri karya...</p>
        </div>
    );
}
