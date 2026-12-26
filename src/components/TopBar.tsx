import { LogIn, LogOut, Plus } from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { AppView } from '../types';

interface TopBarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onOpenAddRoute: () => void;
}

const NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'compare', label: 'Compare' },
  { id: 'explore', label: 'Explore' },
  { id: 'assistant', label: 'Studio' },
  { id: 'factors', label: 'Factors' },
  { id: 'evidence', label: 'Evidence' },
];

export function TopBar({ activeView, onSelectView, onOpenAddRoute }: TopBarProps) {
  const { user, signInWithGoogle, signOut } = useFirebase();
  const initials = (user?.displayName || user?.email || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-sm border-b border-hairline">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4 sm:gap-6">
        <button
          type="button"
          onClick={() => onSelectView('compare')}
          className="font-display text-lg font-bold tracking-tight text-ink whitespace-nowrap shrink-0 cursor-pointer hover:text-transit transition-colors"
        >
          CampusWay
        </button>

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
          {NAV_ITEMS.map((item) => {
            const isActive =
              activeView === item.id ||
              (item.id === 'evidence' && activeView === 'methodology');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isActive ? 'text-transit font-semibold' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-transit"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => void signOut()}
              title={`Signed in as ${user.displayName || user.email || 'user'} — click to sign out`}
              className="inline-flex items-center gap-1.5 h-9 px-2.5 text-xs font-medium text-ink-secondary bg-surface-subtle hover:text-ink rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="w-5 h-5 rounded-full bg-transit text-white text-[10px] font-semibold flex items-center justify-center">
                {initials}
              </span>
              <span className="hidden sm:inline">Sign out</span>
              <LogOut className="w-3.5 h-3.5 sm:hidden" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-ink-secondary bg-surface border border-hairline hover:bg-surface-subtle rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Sign in</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAddRoute}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-sm font-medium text-white bg-transit hover:bg-transit-hover rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Add route</span>
            <span className="sm:hidden">Add</span>
          </button>
        </div>
      </div>

      {/* Compact single-row mobile nav */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden border-t border-hairline px-4 flex items-center gap-1 overflow-x-auto"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`px-3 py-2.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                isActive
                  ? 'border-transit text-transit font-semibold'
                  : 'border-transparent text-ink-secondary'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
