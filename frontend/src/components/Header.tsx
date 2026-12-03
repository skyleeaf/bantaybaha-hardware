import type { User } from "../lib/api";

function Mark() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" fill="none">
      <rect x="0.5" y="0.5" width="25" height="25" stroke="currentColor" />
      <path d="M4 16.5c2.2-2.6 4.4-2.6 6.6 0s4.4 2.6 6.6 0 3.4-1.7 4.8-.8" stroke="currentColor" strokeWidth="1.4" />
      <path d="M4 12c2.2-2.6 4.4-2.6 6.6 0s4.4 2.6 6.6 0 3.4-1.7 4.8-.8" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="13" cy="6.5" r="1.4" fill="currentColor" />
    </svg>
  );
}

export function Header({
  user,
  onOpenReport,
  onOpenAuth,
  onSignOut,
  onGoLive,
  onGoMethod,
  onGoAdmin,
  view,
}: {
  user: User | null;
  onOpenReport: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onGoLive: () => void;
  onGoMethod: () => void;
  onGoAdmin: () => void;
  view: "live" | "admin";
}) {
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-paper/95 backdrop-blur">
      <div className="shell flex min-h-[68px] flex-wrap items-center gap-x-6 gap-y-2 py-3">
        <button
          type="button"
          onClick={onGoLive}
          className="flex min-h-[44px] items-center gap-3 text-left"
          aria-label="BantayBaha home"
        >
          <span className="text-ink">
            <Mark />
          </span>
          <span className="leading-none">
            <span className="display block text-[25px] tracking-[-0.01em]">BantayBaha</span>
            <span className="mt-1 hidden text-[9px] font-semibold uppercase tracking-[0.19em] text-muted sm:block">
              Valenzuela flood nowcasting
            </span>
          </span>
        </button>

        <nav aria-label="Primary" className="order-3 flex w-full items-center gap-1 sm:order-none sm:ml-4 sm:w-auto">
          <button
            type="button"
            onClick={onGoLive}
            aria-current={view === "live" ? "page" : undefined}
            className={`btn btn-quiet min-h-[44px] px-3 text-[12px] ${view === "live" ? "text-ink" : ""}`}
          >
            Live corridor
          </button>
          <button type="button" onClick={onGoMethod} className="btn btn-quiet min-h-[44px] px-3 text-[12px]">
            Method
          </button>
          {user?.role === "admin" ? (
            <button
              type="button"
              onClick={onGoAdmin}
              aria-current={view === "admin" ? "page" : undefined}
              className={`btn btn-quiet min-h-[44px] px-3 text-[12px] ${view === "admin" ? "text-ink" : ""}`}
            >
              Admin desk
            </button>
          ) : null}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {user ? (
            <>
              <div className="hidden items-center gap-2 sm:flex">
                <span className="border border-line px-3 py-2 text-[11px] text-ink-soft">
                  <span className="font-semibold">{user.username}</span>
                  <span className="ml-2 text-[9px] uppercase tracking-[0.14em] text-muted">
                    {user.role}
                  </span>
                </span>
              </div>
              <button type="button" onClick={onSignOut} className="btn btn-quiet text-[12px]">
                Sign out
              </button>
            </>
          ) : (
            <button type="button" onClick={onOpenAuth} className="btn btn-outline text-[12px]">
              Sign in
            </button>
          )}
          {user?.role === "admin" ? null : (
            <button type="button" onClick={onOpenReport} className="btn btn-accent text-[12px]">
              <span className="sm:hidden">Report</span>
              <span className="hidden sm:inline">Report a sighting</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
