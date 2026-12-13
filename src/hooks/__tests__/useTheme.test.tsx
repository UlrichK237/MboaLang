import fs from 'node:fs';
import path from 'node:path';
import React, {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {THEME_STORAGE_KEY, useTheme} from '@/src/hooks/useTheme';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

function ThemeHarness() {
  const {theme, toggleTheme} = useTheme();
  return (
    <div>
      <span data-testid="theme-value">{theme}</span>
      <button type="button" onClick={toggleTheme}>
        Basculer
      </button>
    </div>
  );
}

describe('Jalon V1 · Tokens et thème clair par défaut', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    document.documentElement.classList.remove('dark');
    vi.restoreAllMocks();
  });

  it('démarre en thème clair à la première visite même si le système préfère le sombre', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: query.includes('prefers-color-scheme: dark'),
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        }) as unknown as MediaQueryList,
    );

    await act(async () => {
      root.render(<ThemeHarness />);
    });

    expect(
      container.querySelector('[data-testid="theme-value"]')?.textContent,
    ).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('active et mémorise le mode sombre uniquement quand l’utilisateur le choisit', async () => {
    await act(async () => {
      root.render(<ThemeHarness />);
    });

    const btn = container.querySelector('button') as HTMLButtonElement;
    await act(async () => {
      btn.click();
    });

    expect(
      container.querySelector('[data-testid="theme-value"]')?.textContent,
    ).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    // Rechargement simulé : le choix sombre mémorisé est restauré
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    await act(async () => {
      root.render(<ThemeHarness />);
    });

    expect(
      container.querySelector('[data-testid="theme-value"]')?.textContent,
    ).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('conserve les tokens existants dans src/index.css et ajoute les tokens or et teintes', () => {
    const css = fs.readFileSync(
      path.resolve(process.cwd(), 'src/index.css'),
      'utf8',
    );
    expect(css).toContain('--background: #fbf9f5');
    expect(css).toContain('--primary: #1b4332');
    expect(css).toContain('--color-gold');
    expect(css).toContain('--color-gold-ink');
    expect(css).toContain('--color-tint-green');
    expect(css).toContain('--color-tint-gold');
    expect(css).toContain('#e3a83b');
    expect(css).toContain('#7a4e0c');
    expect(css).toContain('#e3eee7');
    expect(css).toContain('#fbebc8');
  });
});
