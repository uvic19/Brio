import { Compass, Home, Library, Settings } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'discover', label: 'Explore', icon: Compass },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function BottomNav({ activePage, onNavigate }) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="sm:hidden shrink-0 border-t border-white/10 bg-[var(--bg)]/95 backdrop-blur-xl px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] grid grid-cols-4 gap-1.5"
    >
      {NAV_ITEMS.map((item) => {
        const NavIcon = item.icon;
        const isActive = activePage === item.id || (item.id === 'settings' && (activePage === 'wrapped' || activePage === 'info'));
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate?.(item.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-1 py-2 rounded-2xl transition-colors cursor-pointer ${
              isActive
                ? 'text-[var(--text)] bg-white/[0.10]'
                : 'text-[var(--text-dim)] hover:text-[var(--text)]'
            }`}
          >
            {NavIcon && <NavIcon className={`w-5 h-5 ${isActive ? 'text-[var(--accent)]' : ''}`} />}
            <span className="text-[11px] font-medium leading-none">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
