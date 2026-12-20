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
      className="sm:hidden shrink-0 border-t border-white/10 bg-[var(--bg)]/95 backdrop-blur-xl px-2 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] grid grid-cols-4 gap-1"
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
            className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors cursor-pointer ${
              isActive
                ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                : 'text-[var(--text-dim)] hover:text-[var(--text)]'
            }`}
          >
            {NavIcon && <NavIcon className="w-4 h-4" />}
            <span className="text-[10px] font-medium leading-none">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
