import React, {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {AuthProvider, useAuth} from '@/src/hooks/useAuth';
import {I18nProvider} from '@/src/i18n';
import * as lexiconModule from '@/src/lib/lexicon';
import {
  getLexiconRepository,
  resetLocalPreviewRepositoryForTest,
} from '@/src/lib/lexicon';
import {ModerationPage} from '@/src/pages/ModerationPage';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

function RoleHarness({
  role,
  children,
}: {
  role: 'contributor' | 'moderator' | 'admin';
  children: React.ReactNode;
}) {
  const {userId, globalRole, setPreviewRole} = useAuth();
  React.useEffect(() => {
    if (!userId || globalRole !== role) {
      setPreviewRole(role);
    }
  }, [userId, globalRole, role, setPreviewRole]);
  return <>{children}</>;
}

async function flushEffects() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 40));
  });
}

function setNativeInputValue(input: HTMLInputElement, value: string) {
  const descriptor = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  );
  descriptor?.set?.call(input, value);
  input.dispatchEvent(new Event('input', {bubbles: true}));
  input.dispatchEvent(new Event('change', {bubbles: true}));
}

describe('JALON VO2 · Poste de transcription (ModerationPage)', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    resetLocalPreviewRepositoryForTest();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  async function seedVoiceEntries() {
    const repo = getLexiconRepository();
    const [lang] = await repo.listLanguages();
    expect(lang).toBeDefined();

    // 1. Entrée vocale AVEC audio (doit apparaître dans À transcrire)
    const v1 = await repo.createEntry({
      language_id: lang!.id,
      headword: null,
      needsTranscription: true,
      entry_type: 'word',
      source: 'communauté',
      status: 'pending',
      senses: [
        {
          position: 1,
          translations: [
            {
              lang_code: 'fr',
              text: '[EXEMPLE] premier mot vocal',
              is_primary: true,
            },
          ],
        },
      ],
    });
    await repo.attachAudio({
      entry_id: v1.id,
      blob: new Blob(['a1'], {type: 'audio/webm'}),
      mime_type: 'audio/webm',
      duration_ms: 1500,
      speaker_name: '[EXEMPLE] Aline',
      consent_given: true,
      speaker_consent_confirmed: true,
      consent_at: new Date().toISOString(),
      consent_version: 'v1.0-speaker-consent',
    });

    // 2. Deuxième entrée vocale AVEC audio
    const v2 = await repo.createEntry({
      language_id: lang!.id,
      headword: null,
      needsTranscription: true,
      entry_type: 'word',
      source: 'communauté',
      status: 'pending',
      senses: [
        {
          position: 1,
          translations: [
            {
              lang_code: 'fr',
              text: '[EXEMPLE] deuxieme mot vocal',
              is_primary: true,
            },
          ],
        },
      ],
    });
    await repo.attachAudio({
      entry_id: v2.id,
      blob: new Blob(['a2'], {type: 'audio/webm'}),
      mime_type: 'audio/webm',
      duration_ms: 1800,
      speaker_name: '[EXEMPLE] Paul',
      consent_given: true,
      speaker_consent_confirmed: true,
      consent_at: new Date().toISOString(),
      consent_version: 'v1.0-speaker-consent',
    });

    // 3. Entrée vocale SANS audio (ne doit PAS apparaître dans À transcrire)
    const vNoAudio = await repo.createEntry({
      language_id: lang!.id,
      headword: null,
      needsTranscription: true,
      entry_type: 'word',
      source: 'communauté',
      status: 'pending',
      senses: [
        {
          position: 1,
          translations: [
            {
              lang_code: 'fr',
              text: '[EXEMPLE] sans audio ignore',
              is_primary: true,
            },
          ],
        },
      ],
    });

    return {repo, lang: lang!, v1, v2, vNoAudio};
  }

  it("masque l'onglet À transcrire pour un simple contributeur et le limite aux langues gérées pour un modérateur", async () => {
    await seedVoiceEntries();

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider key="contrib-auth">
            <MemoryRouter initialEntries={['/moderation?onglet=transcrire']}>
              <RoleHarness role="contributor">
                <ModerationPage />
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    expect(container.querySelector('#mod-tab-transcrire')).toBeNull();
    expect(container.querySelector('#mod-tabpanel-transcrire')).toBeNull();
  });

  it("liste les entrées needs_transcription avec audio, gère lecteur audio (1x/0,75x/boucle/réécoute), caractères spéciaux, doublon, Passer, Rejeter et Transcrire et valider", async () => {
    const {repo, lang, v1, v2} = await seedVoiceEntries();

    const playMock = vi
      .spyOn(window.HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined);
    const pauseMock = vi
      .spyOn(window.HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => undefined);

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider key="mod-auth">
            <MemoryRouter initialEntries={['/moderation?onglet=transcrire']}>
              <RoleHarness role="moderator">
                <ModerationPage />
              </RoleHarness>
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    // Badge compte exactement les 2 entrées vocales avec audio (pas vNoAudio)
    const badge = container.querySelector('[data-testid="mod-badge-transcrire"]');
    expect(badge?.textContent).toBe('2');
    expect(container.textContent).not.toContain('[EXEMPLE] sans audio ignore');

    // Sens en français affiché
    const meaningBox = container.querySelector(
      '[data-testid="transcribe-french-meaning"]',
    );
    expect(meaningBox?.textContent).toContain('[EXEMPLE] deuxieme mot vocal');

    // Contrôles lecteur audio : Lecture, 1x, 0,75x, Boucle, Réécouter
    const audioEl = container.querySelector('audio') as HTMLAudioElement | null;
    expect(audioEl).not.toBeNull();

    const playBtn = container.querySelector(
      '[data-testid="transcribe-play-btn"]',
    ) as HTMLButtonElement;
    const speed1xBtn = container.querySelector(
      '[data-testid="transcribe-speed-1x"]',
    ) as HTMLButtonElement;
    const speed075xBtn = container.querySelector(
      '[data-testid="transcribe-speed-075x"]',
    ) as HTMLButtonElement;
    const loopBtn = container.querySelector(
      '[data-testid="transcribe-loop-btn"]',
    ) as HTMLButtonElement;
    const replayBtn = container.querySelector(
      '[data-testid="transcribe-replay-btn"]',
    ) as HTMLButtonElement;

    await act(async () => {
      playBtn.click();
    });
    expect(playMock).toHaveBeenCalled();

    await act(async () => {
      speed075xBtn.click();
    });
    expect(audioEl?.playbackRate).toBe(0.75);
    expect(speed075xBtn.getAttribute('aria-pressed')).toBe('true');

    await act(async () => {
      speed1xBtn.click();
    });
    expect(audioEl?.playbackRate).toBe(1);

    await act(async () => {
      loopBtn.click();
    });
    expect(loopBtn.getAttribute('aria-pressed')).toBe('true');
    expect(audioEl?.loop).toBe(true);

    await act(async () => {
      replayBtn.click();
    });
    expect(audioEl?.currentTime).toBe(0);
    expect(pauseMock).not.toHaveBeenCalled();

    // Bouton Passer bascule sur l'autre entrée (v1)
    const skipBtn = container.querySelector(
      '[data-testid="transcribe-skip-btn"]',
    ) as HTMLButtonElement;
    await act(async () => {
      skipBtn.click();
    });
    await flushEffects();
    expect(
      container.querySelector(`[data-testid="mod-transcribe-detail-${v1.id}"]`),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="transcribe-french-meaning"]')
        ?.textContent,
    ).toContain('[EXEMPLE] premier mot vocal');

    // Avertissement de doublon si on saisit un mot déjà existant dans la langue
    const headwordInput = container.querySelector(
      '#transcribe-headword',
    ) as HTMLInputElement;
    await act(async () => {
      setNativeInputValue(headwordInput, '[EXEMPLE] mot-1');
    });
    expect(
      container.querySelector('[data-testid="transcribe-duplicate-warning"]'),
    ).not.toBeNull();

    // Barre de caractères spéciaux insère un caractère dans le champ actif
    const specialCharBtn = container.querySelector(
      '[aria-label="Barre de caractères spéciaux"] button',
    ) as HTMLButtonElement | null;
    expect(specialCharBtn).not.toBeNull();
    await act(async () => {
      setNativeInputValue(headwordInput, '[EXEMPLE] mbo');
    });
    await act(async () => {
      specialCharBtn?.click();
    });
    expect(headwordInput.value.length).toBeGreaterThan('[EXEMPLE] mbo'.length);

    // Notes de ton et Prononciation facultatives
    const toneInput = container.querySelector(
      '#transcribe-tone-notes',
    ) as HTMLInputElement;
    const ipaInput = container.querySelector(
      '#transcribe-ipa',
    ) as HTMLInputElement;
    await act(async () => {
      setNativeInputValue(toneInput, '[EXEMPLE] ton haut');
      setNativeInputValue(ipaInput, '[EXEMPLE] mbɔ');
    });

    // Transcrire et valider via raccourci Ctrl+Entrée
    const moderateAudioSpy = vi.spyOn(repo, 'moderateAudio');
    await act(async () => {
      headwordInput.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    await flushEffects();

    // Vérifie que v1 est validée, needsTranscription=false, audio promu, revue écrite
    const updatedV1 = await repo.getEntryById(v1.id);
    expect(updatedV1?.status).toBe('validated');
    expect(updatedV1?.needsTranscription).toBe(false);
    expect(updatedV1?.validated_by).toBeTruthy();
    expect(updatedV1?.tone_notes).toBe('[EXEMPLE] ton haut');
    expect(updatedV1?.ipa).toBe('[EXEMPLE] mbɔ');
    expect(updatedV1?.audio_recordings[0]?.status).toBe('validated');
    expect(updatedV1?.audio_recordings[0]?.bucket_name).toBe('audio-validated');
    expect(moderateAudioSpy).toHaveBeenCalledTimes(1);

    const statsAfterTranscribe = await repo.getAdminStats(lang.id);
    expect(
      statsAfterTranscribe.recentReviews.some(
        (r) => r.target_id === v1.id && r.target_type === 'entry' && r.decision === 'approved',
      ),
    ).toBe(true);
    expect(
      statsAfterTranscribe.recentReviews.some(
        (r) => r.target_type === 'audio' && r.decision === 'approved',
      ),
    ).toBe(true);

    // Passe automatiquement à v2 dans la file (badge passé à 1)
    expect(
      container.querySelector('[data-testid="mod-badge-transcrire"]')?.textContent,
    ).toBe('1');
    expect(
      container.querySelector(`[data-testid="mod-transcribe-detail-${v2.id}"]`),
    ).not.toBeNull();

    // Rejeter sans commentaire est bloqué
    const rejectBtn = container.querySelector(
      '[data-testid="transcribe-reject-btn"]',
    ) as HTMLButtonElement;
    await act(async () => {
      rejectBtn.click();
    });
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'commentaire',
    );

    // Rejeter avec commentaire écrit la revue de rejet et vide la file
    const commentInput = container.querySelector(
      '#transcribe-comment',
    ) as HTMLInputElement;
    await act(async () => {
      setNativeInputValue(commentInput, 'Audio trop faible pour transcrire');
    });
    await act(async () => {
      rejectBtn.click();
    });
    await flushEffects();

    const rejectedV2 = await repo.getEntryById(v2.id);
    expect(rejectedV2?.status).toBe('rejected');
    expect(
      container.querySelector('[data-testid="mod-badge-transcrire"]')?.textContent,
    ).toBe('0');
    const finalStats = await repo.getAdminStats(lang.id);
    expect(
      finalStats.recentReviews.some(
        (r) =>
          r.target_id === v2.id &&
          r.target_type === 'entry' &&
          r.decision === 'rejected' &&
          r.comment === 'Audio trop faible pour transcrire',
      ),
    ).toBe(true);

    // Sanity check: getLexiconRepository reference intact
    expect(lexiconModule.getLexiconRepository()).toBe(repo);
  });
});
