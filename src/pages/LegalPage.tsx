import {ArrowLeft} from 'lucide-react';
import {Link} from 'react-router-dom';
import {Card, CardContent, CardHeader, CardTitle} from '@/src/components/ui/card';
import {useI18n} from '@/src/i18n';

export function LegalPage() {
  const {locale} = useI18n();
  const isFr = locale === 'fr';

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
            ? 'Cadre juridique · Données & Voix'
            : 'Legal framework · Data & Voice'}
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          {isFr
            ? 'Confidentialité, licence et consentement vocal'
            : 'Privacy, licensing, and speaker voice consent'}
        </h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="font-display text-xl">
              {isFr ? '1. Politique de confidentialité' : '1. Privacy policy'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
            <p className="max-w-prose">
              {isFr
                ? 'MboaLang collecte uniquement les informations strictement nécessaires à la contribution linguistique : identifiant de compte, adresse e-mail d’authentification, pseudonyme affiché et historique de modération.'
                : 'MboaLang collects only information strictly required for linguistic contribution: account ID, authentication email, display name, and moderation history.'}
            </p>
            <p className="max-w-prose">
              {isFr
                ? 'Aucune donnée personnelle n’est vendue ni exploitée à des fins publicitaires. Les sauvegardes complètes de la base sont chiffrées et stockées hors dépôt public.'
                : 'No personal data is ever sold or used for advertising. Full database backups are stored privately outside public repositories.'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-display text-xl">
              {isFr ? '2. Conditions d’utilisation' : '2. Terms of use'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
            <p className="max-w-prose">
              {isFr
                ? 'Les contributeurs s’engagent à ne soumettre que des formes, traductions et exemples recueillis auprès de locuteurs ou de sources de terrain documentées. Toute donnée inventée ou générée artificiellement est refusée.'
                : 'Contributors agree to submit only words, translations, and examples collected from speakers or documented fieldwork. Fabricated or synthetically guessed entries are prohibited.'}
            </p>
            <p className="max-w-prose">
              {isFr
                ? 'Les entrées soumises par la communauté passent en file d’attente (« pending ») avant validation par un modérateur ou responsable de langue.'
                : 'Community submissions enter a moderation queue before validation by a moderator or language steward.'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-display text-xl">
              {isFr
                ? '3. Licence ouverte des contributions (CC BY-SA 4.0)'
                : '3. Open contribution license (CC BY-SA 4.0)'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
            <p className="max-w-prose">
              {isFr
                ? 'Sauf mention spécifique sur la fiche de la langue concernée, les contenus lexicaux et enregistrements validés sont publiés sous licence Creative Commons Attribution - Partage dans les Mêmes Conditions 4.0 International (CC BY-SA 4.0).'
                : 'Unless otherwise configured on the specific language record, validated lexical entries and audio recordings are published under Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0).'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-display text-xl">
              {isFr
                ? '4. Consentement vocal explicite des locuteurs'
                : '4. Explicit speaker voice consent'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
            <p className="max-w-prose">
              {isFr
                ? 'Chaque enregistrement audio exige la confirmation explicite que le locuteur enregistré a donné son accord libre et éclairé pour la diffusion publique et la préservation linguistique de sa voix sous la licence de la langue.'
                : 'Every audio recording requires explicit confirmation that the recorded speaker gave informed consent for public archival and sharing of their voice under the language license.'}
            </p>
            <p className="max-w-prose">
              {isFr
                ? 'La date de consentement (consent_at) et la version du texte de consentement (consent_version) sont conservées avec chaque fichier. Tout locuteur peut demander le retrait d’un enregistrement auprès des responsables de la langue.'
                : 'The consent timestamp (consent_at) and consent text version (consent_version) are stored with every recording. Any speaker may request removal through the language stewards.'}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
