import React, {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {AuthProvider, useAuth} from '@/src/hooks/useAuth';
import {I18nProvider} from '@/src/i18n';
import * as lexiconModule from '@/src/lib/lexicon';
import {resetLocalPreviewRepositoryForTest} from '@/src/lib/lexicon';
import {
  clearMemoryOutboxForTests,
  listOutboxItems,
} from '@/src/lib/offline/outbox';
import {QuickEntryPage} from '@/src/pages/QuickEntryPage';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

function ModeratorHarness() {
  const {userId, globalRole, setPreviewRole} = useAuth();
  React.useEffect(() => {
    if (!userId || globalRole === 'visitor') {
      setPreviewRole('moderator');
    }
  }, [userId, globalRole, setPreviewRole]);
  return <QuickEntryPage />;
}

async function flushEffects(ms = 40) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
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

function stubAudioRecordingApis() {
  const fakeTrack = {stop: vi.fn()};
  const fakeStream = {getTracks: () => [fakeTrack]};
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn().mockResolvedValue(fakeStream),
    },
  });

  class FakeMediaRecorder {
    static isTypeSupported = () => true;
    state = 'inactive';
    ondataavailable: ((ev: {data: Blob}) => void) | null = null;
    onstop: (() => void) | null = null;
    start() {
      this.state = 'recording';
    }
    stop() {
      this.state = 'inactive';
      this.ondataavailable?.({
        data: new Blob(['voice-bytes'], {type: 'audio/webm'}),
      });
      this.onstop?.();
    }
  }
  vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-vo3-audio');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
}

describe('JALON VO3 · Saisie rapide "Enregistrer d’abord, transcrire plus tard"', () => {
  let container: HTMLDivElement;
  let root: Root;
  let originalOnLine: boolean;

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    originalOnLine = navigator.onLine;
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      get: () => true,
    });
    window.localStorage.clear();
    resetLocalPreviewRepositoryForTest();
    await clearMemoryOutboxForTests();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      get: () => originalOnLine,
    });
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('permet d’enregistrer voix + sens en français sans mot écrit et envoie dans « À transcrire »', async () => {
    stubAudioRecordingApis();
    const repo = lexiconModule.getLexiconRepository();
    const createSpy = vi.spyOn(repo, 'createEntry');
    const attachSpy = vi.spyOn(repo, 'attachAudio');

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter>
              <ModeratorHarness />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    // Active l'option "Enregistrer d'abord, transcrire plus tard"
    const voiceFirstToggle = container.querySelector(
      '#qe-voice-first',
    ) as HTMLInputElement | null;
    expect(voiceFirstToggle).not.toBeNull();
    expect(voiceFirstToggle?.checked).toBe(false);

    await act(async () => {
      voiceFirstToggle?.click();
    });
    await flushEffects();

    expect(voiceFirstToggle?.checked).toBe(true);
    expect(
      container.querySelector('[data-testid="qe-status-pill"]')?.textContent,
    ).toContain('À transcrire');
    expect(container.querySelector('#qe-headword')).toBeNull();

    const micBtn = container.querySelector(
      '[data-testid="voice-record-circle-btn"]',
    ) as HTMLButtonElement | null;
    const frInput = container.querySelector('#tr-fr-0') as HTMLInputElement;
    expect(micBtn).not.toBeNull();
    expect(
      Boolean(
        micBtn &&
          micBtn.compareDocumentPosition(frInput) &
            Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    // Bloque si aucune voix n'est enregistrée
    await act(async () => {
      setNativeInputValue(frInput, '[EXEMPLE] pluie du matin');
    });
    const form = container.querySelector('form') as HTMLFormElement;
    await act(async () => {
      form.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    });
    await flushEffects();
    expect(createSpy).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'voix',
    );

    // Enregistre une voix
    await act(async () => {
      micBtn?.click();
    });
    await flushEffects();
    const stopBtn = container.querySelector(
      '[data-testid="voice-stop-circle-btn"]',
    ) as HTMLButtonElement;
    await act(async () => {
      stopBtn.click();
    });
    await flushEffects();

    // Bloque tant que le consentement du locuteur n'est pas coché
    await act(async () => {
      form.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    });
    await flushEffects();
    expect(createSpy).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'consentement',
    );

    // Coche le consentement du locuteur puis envoie
    const consentCheckbox = Array.from(
      container.querySelectorAll('input[type="checkbox"]'),
    ).find((el) => el.id !== 'qe-voice-first') as HTMLInputElement | undefined;
    expect(consentCheckbox).toBeDefined();
    await act(async () => {
      consentCheckbox?.click();
    });
    await flushEffects();

    await act(async () => {
      form.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    });
    await flushEffects();

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        headword: null,
        needsTranscription: true,
        status: 'pending',
        senses: [
          expect.objectContaining({
            translations: [
              {
                lang_code: 'fr',
                text: '[EXEMPLE] pluie du matin',
                is_primary: true,
              },
            ],
          }),
        ],
      }),
    );

    expect(attachSpy).toHaveBeenCalledTimes(1);
    expect(attachSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        publish_directly: false,
        consent_given: true,
        speaker_consent_confirmed: true,
      }),
    );

    const createdEntry = await createSpy.mock.results[0]?.value;
    const storedEntry = await repo.getEntryById(createdEntry.id);
    expect(storedEntry?.headword).toBeNull();
    expect(storedEntry?.needsTranscription).toBe(true);
    expect(storedEntry?.status).toBe('pending');
    expect(storedEntry?.audio_recordings).toHaveLength(1);
    expect(storedEntry?.audio_recordings[0]?.status).toBe('pending');
    expect(storedEntry?.audio_recordings[0]?.bucket_name).toBe('audio-pending');

    // Le message confirme l'envoi dans "À transcrire" et le mode reste actif pour le mot suivant
    expect(container.textContent).toContain('À transcrire');
    expect((container.querySelector('#tr-fr-0') as HTMLInputElement).value).toBe(
      '',
    );
    expect(
      (container.querySelector('#qe-voice-first') as HTMLInputElement).checked,
    ).toBe(true);
  });

  it('fonctionne hors ligne via la file d’envoi existante puis synchronise au retour du réseau', async () => {
    stubAudioRecordingApis();
    let online = false;
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      get: () => online,
    });

    const repo = lexiconModule.getLexiconRepository();
    const createSpy = vi.spyOn(repo, 'createEntry');
    const attachSpy = vi.spyOn(repo, 'attachAudio');

    await act(async () => {
      root.render(
        <I18nProvider>
          <AuthProvider>
            <MemoryRouter>
              <ModeratorHarness />
            </MemoryRouter>
          </AuthProvider>
        </I18nProvider>,
      );
    });
    await flushEffects();

    // Active le mode vocal
    const voiceFirstToggle = container.querySelector(
      '#qe-voice-first',
    ) as HTMLInputElement;
    await act(async () => {
      voiceFirstToggle.click();
    });
    await flushEffects();

    // Enregistre la voix + consentement + sens en français
    const micBtn = container.querySelector(
      '[data-testid="voice-record-circle-btn"]',
    ) as HTMLButtonElement;
    await act(async () => {
      micBtn.click();
    });
    await flushEffects();
    const stopBtn = container.querySelector(
      '[data-testid="voice-stop-circle-btn"]',
    ) as HTMLButtonElement;
    await act(async () => {
      stopBtn.click();
    });
    await flushEffects();

    const consentCheckbox = Array.from(
      container.querySelectorAll('input[type="checkbox"]'),
    ).find((el) => el.id !== 'qe-voice-first') as HTMLInputElement;
    await act(async () => {
      consentCheckbox.click();
    });

    const frInput = container.querySelector('#tr-fr-0') as HTMLInputElement;
    await act(async () => {
      setNativeInputValue(frInput, '[EXEMPLE] vent du soir');
    });
    await flushEffects();

    // Soumission hors ligne : ne doit pas appeler le repo, doit mettre en file d'envoi
    const form = container.querySelector('form') as HTMLFormElement;
    await act(async () => {
      form.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    });
    await flushEffects();

    expect(createSpy).not.toHaveBeenCalled();
    expect(attachSpy).not.toHaveBeenCalled();
    expect(container.textContent).toContain('mis en file hors-ligne');
    expect(
      container.querySelector('[data-testid="qe-outbox-drawer-trigger"]')
        ?.textContent,
    ).toContain('1 en attente');

    const queuedItems = await listOutboxItems();
    expect(queuedItems).toHaveLength(1);
    expect(queuedItems[0]?.status).toBe('pending');
    expect(queuedItems[0]?.payload.headword).toBeNull();
    expect(queuedItems[0]?.payload.needsTranscription).toBe(true);
    expect(queuedItems[0]?.pendingAudio?.publish_directly).toBe(false);

    // Ouvre le tiroir pour vérifier le libellé "à transcrire · audio"
    const drawerTrigger = container.querySelector(
      '[data-testid="qe-outbox-drawer-trigger"]',
    ) as HTMLButtonElement;
    await act(async () => {
      drawerTrigger.click();
    });
    expect(
      container.querySelector('[data-testid="qe-outbox-drawer"]')?.textContent,
    ).toContain('à transcrire');

    // Retour en ligne : la file synchronise automatiquement entrée + audio
    online = true;
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    await flushEffects(80);

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(attachSpy).toHaveBeenCalledTimes(1);
    const syncedItems = await listOutboxItems();
    expect(syncedItems[0]?.status).toBe('synced');
    expect(syncedItems[0]?.remoteEntryId).toBeTruthy();
    expect(syncedItems[0]?.remoteAudioId).toBeTruthy();

    const syncedEntry = await repo.getEntryById(syncedItems[0]!.remoteEntryId!);
    expect(syncedEntry?.headword).toBeNull();
    expect(syncedEntry?.needsTranscription).toBe(true);
    expect(syncedEntry?.status).toBe('pending');
    expect(syncedEntry?.audio_recordings).toHaveLength(1);
  });
});
