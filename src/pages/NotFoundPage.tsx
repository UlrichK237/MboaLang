import {Home, Search} from 'lucide-react';
import {Link} from 'react-router-dom';
import {Button} from '@/src/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/src/components/ui/card';
import {useI18n} from '@/src/i18n';

export function NotFoundPage() {
  const {locale} = useI18n();
  const isFr = locale === 'fr';

  return (
    <div className="mx-auto max-w-[720px] py-8" data-testid="not-found-page">
      <Card className="w-full">
        <CardHeader>
          <p className="text-xs font-semibold uppercase tracking-wider text-gold-ink dark:text-gold">
            404
          </p>
          <CardTitle className="font-display text-3xl">
            {isFr ? 'Page introuvable' : 'Page not found'}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5 text-sm text-muted-foreground">
          <p>
            {isFr
              ? 'L’adresse demandée n’existe pas ou a été déplacée. Vous pouvez revenir à l’accueil ou lancer une recherche dans le dictionnaire.'
              : 'The requested page does not exist or has moved. Return home or search the dictionary.'}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/">
              <Button>
                <Home className="h-4 w-4" aria-hidden="true" />
                <span>{isFr ? 'Retour à l’accueil' : 'Back to home'}</span>
              </Button>
            </Link>
            <Link to="/dictionnaire">
              <Button variant="outline">
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isFr ? 'Rechercher un mot' : 'Search the dictionary'}
                </span>
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
