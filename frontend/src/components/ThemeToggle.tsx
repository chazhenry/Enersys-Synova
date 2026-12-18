import { type ReactNode, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';
const KEY = 'synova.theme';

/** The saved theme, else dark (the original look). */
export function initialTheme(): Theme {
  try {
    const saved = window.localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Storage can be blocked; use the default.
  }
  return 'dark';
}

/** Sets <html data-theme>; every colour comes from the CSS tokens for that theme in styles.css. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}

const listeners = new Set<(theme: Theme) => void>();

function setTheme(theme: Theme): void {
  applyTheme(theme);
  try {
    window.localStorage.setItem(KEY, theme);
  } catch {
    // The choice then lasts for this visit only.
  }
  listeners.forEach((listener) => listener(theme));
}

/**
 * Sun / moon button that switches between light and dark. Both icons are always in the DOM; CSS
 * (`.theme-toggle` in styles.css) decides which one shows, its colours, size and animation.
 */
export function ThemeToggle({ className = '' }: { className?: string }): ReactNode {
  const [theme, setLocal] = useState<Theme>(() => (document.documentElement.dataset.theme as Theme | undefined) ?? initialTheme());
  useEffect(() => {
    listeners.add(setLocal);
    return () => { listeners.delete(setLocal); };
  }, []);
  const next: Theme = theme === 'dark' ? 'light' : 'dark';
  return (
    <button type="button" className={`ghost icon-button theme-toggle ${className}`.trim()}
      aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`} onClick={() => setTheme(next)}>
      <svg className="theme-icon theme-sun" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="4.2" />
        <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
      </svg>
      <svg className="theme-icon theme-moon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M20.2 14.6A8.5 8.5 0 0 1 9.4 3.8a8.5 8.5 0 1 0 10.8 10.8z" />
      </svg>
    </button>
  );
}
