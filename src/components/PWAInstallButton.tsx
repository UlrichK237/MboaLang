import {Download} from 'lucide-react';
import {useState} from 'react';
import {Button} from '@/src/components/ui/button';
import {usePWAInstall} from '@/src/hooks/usePWAInstall';
import {useI18n} from '@/src/i18n';

export function PWAInstallButton() {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const {t} = useI18n();

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <Button onClick={() => void install()} size="sm">
        <Download className="h-4 w-4" aria-hidden="true" />
        <span>{t.actions.installApp}</span>
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowIOSGuide(true)}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>{t.actions.installIOS}</span>
        </Button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 text-card-foreground shadow-lg">
              <h3
                id="ios-install-title"
                className="font-display text-lg font-semibold"
              >
                {t.iosGuide.title}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {t.iosGuide.step1}
                <br />
                {t.iosGuide.step2}
              </p>
              <Button
                className="mt-5 w-full"
                variant="secondary"
                onClick={() => setShowIOSGuide(false)}
              >
                {t.actions.close}
              </Button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
