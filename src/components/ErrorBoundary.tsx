import {AlertTriangle, RotateCcw} from 'lucide-react';
import React from 'react';
import {Button} from '@/src/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/src/components/ui/card';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = {hasError: false};

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return {hasError: true};
  }

  public componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[MboaLang ErrorBoundary]', error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({hasError: false});
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div
          data-testid="global-error-boundary"
          className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground"
        >
          <Card className="w-full max-w-lg">
            <CardHeader>
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                <CardTitle className="font-display text-2xl">
                  Une erreur inattendue est survenue
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-muted-foreground">
              <p>
                L’application a rencontré un problème lors de l’affichage de cette
                page. Rechargez la page ou revenez à l’accueil.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={this.handleReset}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Réessayer</span>
                </Button>
                <a href="/">
                  <Button type="button" variant="outline">
                    Retour à l’accueil
                  </Button>
                </a>
              </div>
            </CardContent>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}
