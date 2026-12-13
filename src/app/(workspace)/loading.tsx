export default function WorkspaceLoading() {
  return (
    <div className="space-y-4 animate-pulse pt-1" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-48 rounded-full bg-[var(--bg-muted)]" />
      <div className="grid gap-4 xl:grid-cols-[0.9fr_1.55fr]">
        <div className="h-64 rounded-[1.75rem] bg-[var(--bg-muted)]" />
        <div className="h-64 rounded-[1.75rem] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-20 rounded-[1.35rem] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]" />
        ))}
      </div>
      <div className="h-48 rounded-[1.75rem] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]" />
    </div>
  );
}
