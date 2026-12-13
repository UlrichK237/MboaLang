import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
import {describe, expect, it} from 'vitest';
import {BrandLogo} from '@/src/components/BrandLogo';
import {LayoutShell} from '@/src/components/LayoutShell';
import {AuthProvider} from '@/src/hooks/useAuth';
import {I18nProvider} from '@/src/i18n';

describe('Logo MboaLang (clair & sombre, en-tête & pied de page)', () => {
  it('rend la variante mark avec le SVG viewBox 96x96 et les 4 barres (dont 1 dorée)', () => {
    const html = renderToStaticMarkup(<BrandLogo variant="mark" size={24} />);
    expect(html).toContain('viewBox="0 0 96 96"');
    expect(html).toContain('aria-label="MboaLang"');
    expect(html).toContain('<rect x="8" y="8" width="80" height="64" rx="24"');
    expect(html).toContain('<path d="M24 62h24L24 88z"');
    expect(html).toContain('fill-primary dark:fill-[#3a8f69]');
    expect(html).toContain('fill="#fff"');
    expect(html).toContain('class="fill-gold"');
    expect(html).not.toContain('>Mboa<');
  });

  it('rend la variante full avec Mboa (primary / dark:foreground) et Lang (gold-ink / dark:gold)', () => {
    const html = renderToStaticMarkup(<BrandLogo variant="full" size={32} />);
    expect(html).toContain('Mboa');
    expect(html).toContain('Lang');
    expect(html).toContain('text-primary dark:text-foreground');
    expect(html).toContain('text-gold-ink dark:text-gold');
    expect(html).toContain('font-display');
    expect(html).toContain('class="fill-gold"');
  });

  it('intègre BrandLogo full (32px + aria-label) dans l’en-tête et mark (24px) dans le pied de page', () => {
    const html = renderToStaticMarkup(
      <I18nProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/']}>
            <LayoutShell theme="light" onToggleTheme={() => undefined}>
              <div>Contenu</div>
            </LayoutShell>
          </MemoryRouter>
        </AuthProvider>
      </I18nProvider>,
    );

    expect(html).toContain('<a aria-label="MboaLang"');
    expect(html).toContain('width="32" height="32"');
    expect(html).toContain('width="24" height="24"');
  });
});
