export default function UsersLoading() {
    return (
        <div className="min-h-screen bg-neutral-50 p-3.5 sm:p-6 space-y-4 animate-pulse">
            {/* Header skeleton */}
            <div className="h-8 w-48 max-w-full bg-neutral-200 rounded-lg" />
            <div className="h-4 w-72 max-w-full bg-neutral-100 rounded" />

            {/* Search + filter bar */}
            <div className="flex flex-wrap sm:flex-nowrap gap-2 sm:gap-3 mt-4">
                <div className="h-10 w-full sm:flex-1 bg-neutral-200 rounded-xl" />
                <div className="h-10 w-28 sm:w-32 bg-neutral-200 rounded-xl" />
                <div className="h-10 w-28 sm:w-32 bg-neutral-200 rounded-xl" />
            </div>

            {/* Table skeleton */}
            <div className="bg-white rounded-2xl border border-neutral-100 overflow-hidden">
                <div className="h-12 bg-neutral-50 border-b border-neutral-100" />
                {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-3 sm:gap-4 px-4 sm:px-6 py-4 border-b border-neutral-50 last:border-0">
                        <div className="h-9 w-9 rounded-full bg-neutral-200 shrink-0" />
                        <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="h-3.5 w-32 sm:w-40 max-w-full bg-neutral-200 rounded" />
                            <div className="h-3 w-44 sm:w-56 max-w-full bg-neutral-100 rounded" />
                        </div>
                        <div className="h-6 w-16 sm:w-20 bg-neutral-100 rounded-full shrink-0" />
                    </div>
                ))}
            </div>
        </div>
    );
}
