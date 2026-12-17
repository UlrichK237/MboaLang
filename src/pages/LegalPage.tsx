import {ArrowLeft, ChevronDown} from 'lucide-react';
import {type ReactNode, useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import {ReadingLayout} from '@/src/components/layout';
import {Card, CardContent, CardHeader, CardTitle} from '@/src/components/ui/card';
import {useI18n} from '@/src/i18n';

interface LegalSection {
  id: string;
  title: string;
  content: ReactNode;
}

export function LegalPage() {
  const {locale} = useI18n();
  const isFr = locale === 'fr';

  const contactEmail = (import.meta.env.VITE_CONTACT_EMAIL ?? '').trim();
  const controllerName = (
    import.meta.env.VITE_LEGAL_CONTROLLER_NAME ?? ''
  ).trim();
  const controllerAddress = (
    import.meta.env.VITE_LEGAL_CONTROLLER_ADDRESS ?? ''
  ).trim();

  const hasController = Boolean(controllerName || controllerAddress);
  const hasContactSection = hasController || Boolean(contactEmail);

  useEffect(() => {
    const missing: string[] = [];
    if (!contactEmail) missing.push('VITE_CONTACT_EMAIL');
    if (!controllerName) missing.push('VITE_LEGAL_CONTROLLER_NAME');
    if (!controllerAddress) missing.push('VITE_LEGAL_CONTROLLER_ADDRESS');
    if (missing.length > 0) {
      console.warn(
        `[MboaLang] Variables légales non renseignées (bloc masqué) : ${missing.join(', ')}`,
      );
    }
  }, [contactEmail, controllerName, controllerAddress]);

  const sections: LegalSection[] = [
    ...(hasContactSection
      ? [
          {
            id: 'legal-contact',
            title: isFr
              ? 'Responsable et contact'
              : 'Data controller and contact',
            content: (
              <>
                {hasController && (
                  <div className="space-y-1 rounded-lg bg-muted/40 p-3.5 text-foreground">
                    {controllerName && (
                      <p className="font-medium">
                        {isFr ? 'Responsable :' : 'Controller:'}{' '}
                        {controllerName}
                      </p>
                    )}
                    {controllerAddress && (
                      <p className="text-xs text-muted-foreground">
                        {isFr ? 'Adresse :' : 'Address:'} {controllerAddress}
                      </p>
                    )}
                  </div>
                )}

                {contactEmail && (
                  <p className="max-w-prose">
                    {isFr
                      ? 'Contact pour toute demande liée aux données personnelles, au retrait d’un enregistrement vocal ou à la suppression de compte : '
                      : 'Contact for personal data requests, speaker voice withdrawal, or account deletion: '}
                    <a
                      href={`mailto:${contactEmail}`}
                      className="font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {contactEmail}
                    </a>
                    .
                  </p>
                )}
              </>
            ),
          },
        ]
      : []),
    {
      id: 'legal-data-retention',
      title: isFr
        ? 'Données collectées et durées de conservation'
        : 'Collected data and retention periods',
      content: (
        <>
          <p className="max-w-prose">
            {isFr
              ? 'MboaLang collecte uniquement les informations nécessaires à la contribution linguistique : adresse e-mail de connexion, nom affiché, rôles par langue et historique des validations. Aucune donnée n’est vendue ni utilisée à des fins publicitaires.'
              : 'MboaLang collects only information required for linguistic contribution: sign-in email, display name, language roles, and review history. No data is sold or used for advertising.'}
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              {isFr
                ? 'Compte et profil : conservés tant que le compte est actif, puis effacés ou anonymisés dans un délai maximal de 30 jours après demande de suppression.'
                : 'Account and profile: kept while the account is active, then erased or anonymized within 30 days after a deletion request.'}
            </li>
            <li>
              {isFr
                ? 'Entrées et enregistrements vocaux validés : conservés durablement pour la préservation linguistique publique sous la licence de la langue, sauf retrait de consentement vocal.'
                : 'Validated entries and voice recordings: retained for public linguistic preservation under the language license, unless speaker voice consent is withdrawn.'}
            </li>
            <li>
              {isFr
                ? 'Propositions refusées et historique de relecture : conservés 12 mois maximum pour le suivi éditorial et la sécurité.'
                : 'Rejected submissions and review history: retained up to 12 months for editorial follow-up and security.'}
            </li>
          </ul>
        </>
      ),
    },
    {
      id: 'legal-voice-consent',
      title: isFr
        ? 'Consentement vocal, retrait et suppression de compte'
        : 'Voice consent, withdrawal, and account deletion',
      content: (
        <>
          <p className="max-w-prose">
            {isFr
              ? 'Chaque enregistrement vocal exige la confirmation explicite que la personne qui parle a donné son accord libre et éclairé, avec conservation de la date et de la version de l’accord.'
              : 'Every voice recording requires explicit confirmation of informed speaker consent, with the date and version of the agreement recorded.'}
          </p>
          <p className="max-w-prose">
            {isFr
              ? 'Retrait du consentement vocal : toute personne enregistrée (ou son représentant) peut demander le retrait d’une voix en écrivant à l’équipe ou aux responsables de la langue concernée, en précisant le mot. La demande vérifiée est traitée sous 15 jours ouvrés (30 jours maximum) avec suppression définitive du fichier audio.'
              : 'Voice consent withdrawal: any speaker (or representative) may request removal by contacting the team or the language stewards with the word details. Verified requests are completed within 15 business days (30 days maximum), permanently deleting the audio file.'}
          </p>
          <p className="max-w-prose">
            {isFr
              ? 'Suppression de compte : vous pouvez demander la suppression de votre compte depuis votre espace personnel ou par e-mail. La suppression des données d’identification est effective sous 30 jours maximum ; les contributions publiques déjà validées sous licence ouverte restent publiées sous forme anonymisée.'
              : 'Account deletion: you can request account deletion from your account space or by email. Identifying details are deleted within 30 days; previously validated open-licensed public contributions remain published in anonymized form.'}
          </p>
        </>
      ),
    },
    {
      id: 'legal-offline-license',
      title: isFr
        ? 'Enregistrement sur votre appareil et licence ouverte'
        : 'Offline storage on your device and open license',
      content: (
        <>
          <p className="max-w-prose">
            {isFr
              ? 'MboaLang n’utilise aucun cookie publicitaire ou de suivi. Pour fonctionner sans réseau sur le terrain, l’application enregistre localement sur votre appareil vos saisies et voix en attente d’envoi, ainsi que vos préférences d’affichage (thème clair ou sombre, langue d’interface, langue choisie et brouillons en cours).'
              : 'MboaLang uses no advertising or tracking cookies. To work offline in the field, the app saves locally on your device your entries and voice recordings waiting to send, along with your display preferences (light or dark theme, interface language, chosen language, and current drafts).'}
          </p>
          <p className="max-w-prose">
            {isFr
              ? 'Les contributeurs s’engagent à ne proposer que des mots recueillis auprès de locuteurs ou de sources fiables. Sauf mention contraire sur la langue, les contenus validés sont publiés sous licence ouverte Creative Commons Attribution - Partage dans les Mêmes Conditions 4.0 (CC BY-SA 4.0).'
              : 'Contributors agree to submit only attested words from speakers or reliable sources. Unless noted on the language page, validated contributions are published under Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA 4.0).'}
          </p>
        </>
      ),
    },
  ];

  const firstSectionId = sections[0]?.id ?? '';
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() =>
    firstSectionId ? {[firstSectionId]: true} : {},
  );

  const toggleSection = (id: string) => {
    setOpenSections((prev) => ({...prev, [id]: !prev[id]}));
  };

  const openSection = (id: string) => {
    setOpenSections((prev) => ({...prev, [id]: true}));
  };

  return (
    <div className="w-full space-y-6">
      <div>
        <Link
          to="/a-propos"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{isFr ? 'Retour à À propos' : 'Back to About'}</span>
        </Link>
      </div>

      <div className="border-b border-border pb-5">
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          {isFr
            ? 'Mentions légales, confidentialité et consentement vocal'
            : 'Legal notice, privacy, and speaker voice consent'}
        </h1>
      </div>

      <nav
        aria-label={isFr ? 'Sommaire mobile' : 'Mobile table of contents'}
        className="rounded-xl border border-border bg-card p-4 xl:hidden"
      >
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {isFr ? 'Sommaire' : 'Contents'}
        </p>
        <ol className="space-y-1.5 text-sm">
          {sections.map((sec, idx) => (
            <li key={sec.id}>
              <a
                href={`#${sec.id}`}
                onClick={() => openSection(sec.id)}
                className="inline-flex min-h-[32px] items-center text-primary underline-offset-4 hover:underline"
              >
                {idx + 1}. {sec.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <ReadingLayout
        toc={
          <nav
            data-testid="legal-toc"
            aria-label={isFr ? 'Sommaire' : 'Table of contents'}
            className="rounded-xl border border-border bg-card p-5"
          >
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {isFr ? 'Sommaire' : 'Contents'}
            </p>
            <ol className="space-y-2 text-sm">
              {sections.map((sec, idx) => (
                <li key={sec.id}>
                  <a
                    href={`#${sec.id}`}
                    onClick={() => openSection(sec.id)}
                    className="inline-flex min-h-[32px] items-center text-primary underline-offset-4 hover:underline"
                  >
                    {idx + 1}. {sec.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        }
      >
        <div className="space-y-4">
          {sections.map((sec, idx) => {
            const isOpen = Boolean(openSections[sec.id]);
            const panelId = `${sec.id}-panel`;
            return (
              <Card key={sec.id} id={sec.id}>
                <CardHeader className="pb-3">
                  <button
                    type="button"
                    data-testid={`legal-toggle-${sec.id}`}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => toggleSection(sec.id)}
                    className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-md text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <CardTitle className="font-display text-lg sm:text-xl">
                      {idx + 1}. {sec.title}
                    </CardTitle>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </CardHeader>
                <CardContent
                  id={panelId}
                  hidden={!isOpen}
                  className="space-y-3 border-t border-border pt-4 text-sm leading-relaxed text-muted-foreground"
                >
                  {sec.content}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </ReadingLayout>
    </div>
  );
}
