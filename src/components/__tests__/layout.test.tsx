import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
import {describe, expect, it} from 'vitest';
import {
  LayoutShell,
  SHELL_PADDING_CLASS,
  getShellContainerMaxWidthClass,
} from '@/src/components/LayoutShell';
import {AuthProvider} from '@/src/hooks/useAuth';
import {I18nProvider} from '@/src/i18n';
import {AboutPage} from '@/src/pages/AboutPage';
import {AuthPage} from '@/src/pages/AuthPage';
import {ContributePage} from '@/src/pages/ContributePage';
import {LegalPage} from '@/src/pages/LegalPage';
import {QuickEntryPage} from '@/src/pages/QuickEntryPage';

function renderWithShell(initialEntry: string, children: React.ReactNode) {
  return renderToStaticMarkup(
    <I18nProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <LayoutShell theme="light" onToggleTheme={() => undefined}>
            {children}
          </LayoutShell>
        </MemoryRouter>
      </AuthProvider>
    </I18nProvider>,
  );
}

describe('Règle de mise en page fluide (1440 / 1920 / 2560 px)', () => {
  it('applique les plafonds max-w exacts par type de page et les marges progressives', () => {
    expect(SHELL_PADDING_CLASS).toBe('px-4 sm:px-6 lg:px-8 xl:px-10');

    // Pages publiques : max-w-[1760px]
    expect(getShellContainerMaxWidthClass('/')).toBe('max-w-[1760px]');
    expect(getShellContainerMaxWidthClass('/dictionnaire')).toBe(
      'max-w-[1760px]',
    );
    expect(getShellContainerMaxWidthClass('/entry/123')).toBe('max-w-[1760px]');
    expect(getShellContainerMaxWidthClass('/a-propos')).toBe('max-w-[1760px]');
    expect(getShellContainerMaxWidthClass('/legal')).toBe('max-w-[1760px]');
    expect(getShellContainerMaxWidthClass('/typo-test')).toBe('max-w-[1760px]');

    // Connexion : max-w-[1600px]
    expect(getShellContainerMaxWidthClass('/connexion')).toBe('max-w-[1600px]');

    // Application : max-w-[1920px]
    expect(getShellContainerMaxWidthClass('/contribuer')).toBe(
      'max-w-[1920px]',
    );
    expect(getShellContainerMaxWidthClass('/saisie-rapide')).toBe(
      'max-w-[1920px]',
    );
    expect(getShellContainerMaxWidthClass('/import')).toBe('max-w-[1920px]');
    expect(getShellContainerMaxWidthClass('/moderation')).toBe(
      'max-w-[1920px]',
    );
    expect(getShellContainerMaxWidthClass('/admin')).toBe('max-w-[1920px]');
  });

  it('n’enferme aucun écran dans max-w-3xl..max-w-7xl ni mx-auto sur un formulaire isolé', () => {
    const pages: Array<[string, React.ReactNode, string]> = [
      ['/a-propos', <AboutPage key="about" />, 'max-w-[1760px]'],
      ['/legal', <LegalPage key="legal" />, 'max-w-[1760px]'],
      ['/connexion', <AuthPage key="auth" />, 'max-w-[1600px]'],
      ['/contribuer', <ContributePage key="contrib" />, 'max-w-[1920px]'],
      ['/saisie-rapide', <QuickEntryPage key="quick" />, 'max-w-[1920px]'],
    ];

    for (const [route, element, expectedWidth] of pages) {
      const html = renderWithShell(route, element);
      expect(html).toContain(expectedWidth);
      expect(html).toContain('px-4 sm:px-6 lg:px-8 xl:px-10');
      expect(html).not.toContain('max-w-6xl');
      expect(html).not.toContain('mx-auto max-w-2xl');
      expect(html).not.toContain('mx-auto max-w-xl');
    }
  });

  it('aligne le formulaire seul dans la grille sur /connexion et /saisie-rapide', () => {
    const authHtml = renderWithShell('/connexion', <AuthPage />);
    expect(authHtml).toContain('lg:grid-cols-12');
    expect(authHtml).toContain('w-full max-w-xl');

    const quickHtml = renderWithShell('/saisie-rapide', <QuickEntryPage />);
    expect(quickHtml).toContain('lg:grid-cols-12');
    expect(quickHtml).toContain('w-full max-w-xl');
  });
});
