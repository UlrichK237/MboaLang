import React, {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {AuthProvider, useAuth} from '@/src/hooks/useAuth';
import {I18nProvider} from '@/src/i18n';
import {ModerationPage} from '@/src/pages/ModerationPage';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

function ModeratorHarness({children}: {children: React.ReactNode}) {
  const {userId, globalRole, setPreviewRole} = useAuth();
  React.useEffect(() => {
    if (!userId || globalRole === 'visitor') {
      setPreviewRole('moderator');
    }
  }, [userId, globalRole, setPreviewRole]);
  return <>{children}</>;
}

async function flushEffects() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 35));
  });
}

describe('Jalon D4 · Modération en onglets', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('affiche les onglets Entrées, À transcrire, Audios et Historique avec compteurs et navigation clavier', async () => {
    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/moderation']}>
              <ModeratorHarness>
                <ModerationPage />
              </ModeratorHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    const entreesTab = container.querySelector('#mod-tab-entrees') as HTMLButtonElement | null;
    const transcrireTab = container.querySelector('#mod-tab-transcrire') as HTMLButtonElement | null;
    const audiosTab = container.querySelector('#mod-tab-audios') as HTMLButtonElement | null;
    const historiqueTab = container.querySelector('#mod-tab-historique') as HTMLButtonElement | null;

    expect(entreesTab?.getAttribute('aria-selected')).toBe('true');
    expect(transcrireTab).not.toBeNull();
    expect(transcrireTab?.getAttribute('aria-selected')).toBe('false');
    expect(audiosTab?.getAttribute('aria-selected')).toBe('false');
    expect(historiqueTab?.getAttribute('aria-selected')).toBe('false');

    expect(container.querySelector('[data-testid="mod-badge-entrees"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="mod-badge-transcrire"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="mod-badge-audios"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="mod-badge-historique"]')).not.toBeNull();

    // Navigation clavier -> À transcrire -> Audios
    await act(async () => {
      entreesTab?.dispatchEvent(
        new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true}),
      );
    });
    expect(transcrireTab?.getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('#mod-tabpanel-transcrire')).not.toBeNull();

    await act(async () => {
      transcrireTab?.dispatchEvent(
        new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true}),
      );
    });
    expect(audiosTab?.getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('#mod-tabpanel-audios')).not.toBeNull();

    // Clic -> Historique
    await act(async () => {
      historiqueTab?.click();
    });
    expect(historiqueTab?.getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('#mod-tabpanel-historique')).not.toBeNull();
  });
});
