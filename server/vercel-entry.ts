import {
  createApp,
  globalErrorHandler,
  resolveEntryAndLanguage,
} from '../server';
import {buildEntryOpenGraphMeta, injectOpenGraphIntoHtml} from './opengraph';

// Sur Vercel : les fichiers statiques (dist) sont servis par le CDN, cette fonction ne gère que /api, /sitemap.xml et /entry/:id.
const app = createApp({isProd: true, attachErrorHandler: false});

app.get('/entry/:id', async (req, res, next) => {
  try {
    const proto = String(req.headers['x-forwarded-proto'] ?? 'https').split(',')[0];
    const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '');
    const origin = `${proto}://${host}`;
    const shell = await fetch(`${origin}/index.html`);
    if (!shell.ok) {
      res.status(502).send('Page indisponible.');
      return;
    }
    const rawHtml = await shell.text();
    // Si la base est indisponible, on sert quand même la page avec un aperçu générique.
    const {entry, language} = await resolveEntryAndLanguage(req.params.id).catch(
      () => ({entry: null, language: null}),
    );
    const meta = buildEntryOpenGraphMeta(
      entry,
      language,
      `${origin}/entry/${encodeURIComponent(req.params.id)}`,
      `${origin}/og-image.png`,
    );
    res
      .status(200)
      .set('Content-Type', 'text/html; charset=utf-8')
      .set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600')
      .send(injectOpenGraphIntoHtml(rawHtml, meta));
  } catch (err) {
    next(err);
  }
});

app.use(globalErrorHandler);

export default app;
