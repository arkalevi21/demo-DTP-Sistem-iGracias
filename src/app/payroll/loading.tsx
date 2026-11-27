export default function PayrollLoading() {
    return (
        <div className="min-h-screen bg-neutral-50 p-6 space-y-4 animate-pulse">
            {/* Header */}
            <div className="h-8 w-52 bg-neutral-200 rounded-lg" />
            <div className="h-4 w-80 bg-neutral-100 rounded" />

            {/* Month selector */}
            <div className="flex gap-2 mt-4">
                {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="h-9 w-24 bg-neutral-200 rounded-xl" />
                ))}
            </div>

            {/* Summary cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="bg-white rounded-2xl border border-neutral-100 p-4 space-y-2">
                        <div className="h-3 w-20 bg-neutral-200 rounded" />
                        <div className="h-7 w-28 bg-neutral-200 rounded" />
                    </div>
                ))}
            </div>

            {/* Table */}
            <div className="bg-white rounded-2xl border border-neutral-100 overflow-hidden">
                <div className="h-12 bg-neutral-50 border-b border-neutral-100" />
                {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-4 px-6 py-4 border-b border-neutral-50 last:border-0">
                        <div className="h-9 w-9 rounded-full bg-neutral-200 shrink-0" />
                        <div className="flex-1 space-y-1.5">
                            <div className="h-3.5 w-36 bg-neutral-200 rounded" />
                            <div className="h-3 w-24 bg-neutral-100 rounded" />
                        </div>
                        <div className="h-5 w-24 bg-neutral-200 rounded" />
                        <div className="h-7 w-20 bg-neutral-100 rounded-full" />
                    </div>
                ))}
            </div>
        </div>
    );
}
