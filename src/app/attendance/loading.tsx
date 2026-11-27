export default function AttendanceLoading() {
    return (
        <div className="min-h-screen bg-neutral-50 p-6 space-y-4 animate-pulse">
            {/* Header */}
            <div className="h-8 w-56 bg-neutral-200 rounded-lg" />
            <div className="h-4 w-72 bg-neutral-100 rounded" />

            {/* Filter bar */}
            <div className="flex flex-wrap gap-3 mt-4">
                <div className="h-10 w-36 bg-neutral-200 rounded-xl" />
                <div className="h-10 w-36 bg-neutral-200 rounded-xl" />
                <div className="h-10 w-36 bg-neutral-200 rounded-xl" />
            </div>

            {/* Stats row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="bg-white rounded-2xl border border-neutral-100 p-4 space-y-2">
                        <div className="h-3 w-16 bg-neutral-200 rounded" />
                        <div className="h-8 w-12 bg-neutral-200 rounded" />
                        <div className="h-2 w-20 bg-neutral-100 rounded-full" />
                    </div>
                ))}
            </div>

            {/* Attendance grid/table */}
            <div className="bg-white rounded-2xl border border-neutral-100 overflow-hidden">
                <div className="h-12 bg-neutral-50 border-b border-neutral-100" />
                {Array.from({ length: 7 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-4 px-6 py-3.5 border-b border-neutral-50 last:border-0">
                        <div className="h-8 w-8 rounded-full bg-neutral-200 shrink-0" />
                        <div className="flex-1 space-y-1">
                            <div className="h-3.5 w-32 bg-neutral-200 rounded" />
                            <div className="h-3 w-20 bg-neutral-100 rounded" />
                        </div>
                        {Array.from({ length: 5 }).map((_, j) => (
                            <div key={j} className="h-7 w-9 bg-neutral-100 rounded-lg" />
                        ))}
                    </div>
                ))}
            </div>
        </div>
    );
}
