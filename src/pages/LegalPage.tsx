import {ArrowLeft} from 'lucide-react';
import {Link} from 'react-router-dom';
import {Card, CardContent, CardHeader, CardTitle} from '@/src/components/ui/card';
import {useI18n} from '@/src/i18n';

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

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/a-propos"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{isFr ? 'Retour à À propos' : 'Back to About'}</span>
        </Link>
      </div>

      <div className="border-b border-border pb-6">
        <p className="text-xs font-medium text-muted-foreground">
          {isFr
            ? 'Cadre juridique · Données, Voix & Stockage local'
            : 'Legal framework · Data, Voice & Local Storage'}
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          {isFr
            ? 'Mentions légales, confidentialité et consentement vocal'
            : 'Legal notice, privacy, and speaker voice consent'}
        </h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="font-display text-xl">
              {isFr
                ? '1. Responsable du traitement et contact'
                : '1. Data controller and contact'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
            {controllerName || controllerAddress ? (
              <div className="space-y-1 rounded-xl border border-border bg-muted/40 p-3.5 text-foreground">
                {controllerName && (
                  <p className="font-medium">
                    {isFr ? 'Responsable :' : 'Controller:'} {controllerName}
                  </p>
                )}
                {controllerAddress && (
                  <p className="text-xs text-muted-foreground">
                    {isFr ? 'Adresse :' : 'Address:'} {controllerAddress}
                  </p>
                )}
              </div>
            ) : (
              <p className="max-w-prose rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-foreground">
                {isFr
                  ? 'Identité et adresse du responsable du traitement à renseigner via VITE_LEGAL_CONTROLLER_NAME et VITE_LEGAL_CONTROLLER_ADDRESS avant mise en production publique.'
                  : 'Data controller identity and address must be configured via VITE_LEGAL_CONTROLLER_NAME and VITE_LEGAL_CONTROLLER_ADDRESS before public deployment.'}
              </p>
            )}

            <p className="max-w-prose">
              {contactEmail ? (
                <>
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
                </>
              ) : isFr ? (
                'Adresse e-mail de contact à configurer via VITE_CONTACT_EMAIL dans l’environnement de déploiement.'
              ) : (
                'Public contact email must be configured via VITE_CONTACT_EMAIL in the deployment environment.'
              )}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-display text-xl">
              {isFr
                ? '2. Données collectées et durées de conservation'
                : '2. Collected data and retention periods'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
            <p className="max-w-prose">
              {isFr
                ? 'MboaLang collecte uniquement les informations nécessaires à la contribution linguistique : identifiant de compte, adresse e-mail d’authentification, pseudonyme affiché, rôles par langue et historique de modération. Aucune donnée n’est vendue ni utilisée à des fins publicitaires.'
                : 'MboaLang collects only information required for linguistic contribution: account ID, authentication email, display name, language roles, and moderation history. No data is sold or used for advertising.'}
            </p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                {isFr
                  ? 'Compte et profil : conservés tant que le compte est actif, puis effacés ou anonymisés dans un délai maximal de 30 jours après demande de suppression.'
                  : 'Account and profile: kept while the account is active, then erased or anonymized within 30 days after a deletion request.'}
              </li>
              <li>
                {isFr
                  ? 'Entrées lexicales et audios validés : conservés durablement pour la préservation linguistique publique sous la licence de la langue, sauf retrait de consentement vocal.'
                  : 'Validated lexical entries and audio: retained for public linguistic preservation under the language license, unless speaker voice consent is withdrawn.'}
              </li>
              <li>
                {isFr
                  ? 'Propositions refusées et journaux de modération : conservés 12 mois maximum pour la traçabilité éditoriale et la sécurité.'
                  : 'Rejected submissions and moderation logs: retained up to 12 months for editorial auditability and security.'}
              </li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-display text-xl">
              {isFr
                ? '3. Consentement vocal, retrait et suppression de compte'
                : '3. Voice consent, withdrawal, and account deletion'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
            <p className="max-w-prose">
              {isFr
                ? 'Chaque enregistrement audio exige la confirmation explicite que le locuteur a donné son accord libre et éclairé (horodatage consent_at et version consent_version conservés).'
                : 'Every audio recording requires explicit confirmation of informed speaker consent (with consent_at timestamp and consent_version stored).'}
            </p>
            <p className="max-w-prose">
              {isFr
                ? 'Retrait du consentement vocal : tout locuteur (ou son représentant) peut demander le retrait d’un enregistrement en écrivant à l’adresse de contact ci-dessus ou aux responsables de la langue concernée, en précisant le mot-vedette. La demande vérifiée est traitée sous 15 jours ouvrés (30 jours maximum) avec suppression définitive du fichier audio public et privé.'
                : 'Voice consent withdrawal: any speaker (or representative) may request removal by contacting the email above or the language stewards with the headword details. Verified requests are completed within 15 business days (30 days maximum), permanently deleting both public and private copies.'}
            </p>
            <p className="max-w-prose">
              {isFr
                ? 'Suppression de compte : vous pouvez demander la suppression de votre compte depuis votre espace personnel ou par e-mail à l’adresse de contact. La suppression des données d’identification est effective sous 30 jours maximum ; les contributions publiques déjà validées sous licence ouverte restent publiées sous forme anonymisée.'
                : 'Account deletion: you can request account deletion via your account email contact. Identifying credentials are deleted within 30 days; previously validated open-licensed public contributions remain published in anonymized form.'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-display text-xl">
              {isFr
                ? '4. Stockage local hors ligne et licence ouverte'
                : '4. Offline local storage and open license'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
            <p className="max-w-prose">
              {isFr
                ? 'MboaLang n’utilise aucun cookie publicitaire ou de suivi comportemental. Pour fonctionner hors ligne sur le terrain, l’application utilise le stockage local du navigateur : IndexedDB (file d’attente des contributions et enregistrements audio en attente de synchronisation) et localStorage (thème clair/sombre, langue d’interface, langue de travail sélectionnée et brouillons locaux temporaires).'
                : 'MboaLang uses no advertising or behavioral tracking cookies. To support offline fieldwork, the app stores local data in your browser: IndexedDB (offline queue of pending entries and audio awaiting sync) and localStorage (theme, UI locale, selected active language, and temporary local drafts).'}
            </p>
            <p className="max-w-prose">
              {isFr
                ? 'Les contributeurs s’engagent à ne soumettre que des formes recueillies auprès de locuteurs ou de sources documentées. Sauf mention contraire sur la langue, les contenus validés sont publiés sous licence ouverte Creative Commons Attribution - Partage dans les Mêmes Conditions 4.0 (CC BY-SA 4.0).'
                : 'Contributors agree to submit only attested forms from speakers or documented sources. Unless noted on the language record, validated contributions are published under Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA 4.0).'}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
