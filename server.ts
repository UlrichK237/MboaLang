import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import helmet from 'helmet';
import http from 'node:http';
import path from 'path';
import {fileURLToPath} from 'url';
import {
  CONSENT_VERSION,
  extensionForMime,
  validateAudioUploadPayload,
} from './server/audio';
import {executeBulkImport} from './server/import';
import {
  executeAudioModeration,
  executeEntryModeration,
  executeGlobalRoleUpdate,
} from './server/moderation';
import {
  buildEntryOpenGraphMeta,
  injectOpenGraphIntoHtml,
} from './server/opengraph';
import {createRateLimitMiddleware} from './server/rate-limit';
import {
  createAnonSupabaseClient,
  createPrivilegedServiceClient,
  isServerSupabaseConfigured,
  requireAuth,
} from './server/supabase';
import {LocalPreviewRepository} from './src/lib/lexicon/local-preview-repository';
import {isLanguageStaff} from './src/lib/lexicon/permissions';
import {SupabaseLexiconRepository} from './src/lib/lexicon/supabase-repository';
import type {
  AudioBucket,
  AudioStatus,
  Entry,
  Language,
} from './src/lib/lexicon/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function resolveEntryAndLanguage(entryId: string): Promise<{
  entry: Entry | null;
  language: Language | null;
}> {
  if (!isServerSupabaseConfigured()) {
    const preview = new LocalPreviewRepository();
    const entry = await preview.getEntryById(entryId);
    const langs = await preview.listLanguages();
    const language = entry
      ? langs.find((l) => l.id === entry.language_id) ?? null
      : null;
    return {entry, language};
  }

  const anon = createAnonSupabaseClient();
  const repo = new SupabaseLexiconRepository(anon);
  const entry = await repo.getEntryById(entryId);
  if (!entry || entry.status !== 'validated') {
    return {entry: null, language: null};
  }
  const langs = await repo.listLanguages();
  const language = langs.find((l) => l.id === entry.language_id) ?? null;
  return {entry, language};
}

export interface ProcessAudioUploadParams {
  userClient: NonNullable<Express.Request['supabase']>;
  serviceClientFactory?: () => ReturnType<typeof createPrivilegedServiceClient>;
  actorId: string;
  roleCtx: {
    userId: string;
    globalRole: NonNullable<Express.Request['auth']>['globalRole'];
    memberships: NonNullable<Express.Request['auth']>['memberships'];
  };
  rawMeta: unknown;
  audioBuffer: Buffer;
}

export async function processAudioUpload(
  params: ProcessAudioUploadParams,
): Promise<{statusCode: number; payload: Record<string, unknown>}> {
  const {userClient, actorId, roleCtx, rawMeta, audioBuffer} = params;
  const serviceClientFactory =
    params.serviceClientFactory ??
    (() => createPrivilegedServiceClient('audio-upload'));

  if (
    !rawMeta ||
    typeof rawMeta !== 'object' ||
    (rawMeta as {speaker_consent_confirmed?: unknown})
      .speaker_consent_confirmed !== true
  ) {
    return {
      statusCode: 400,
      payload: {
        error: 'La confirmation explicite du consentement du locuteur est obligatoire.',
      },
    };
  }

  let validated;
  try {
    validated = validateAudioUploadPayload(rawMeta, audioBuffer);
  } catch (err) {
    return {
      statusCode: 400,
      payload: {
        error:
          err instanceof Error
            ? err.message
            : 'Données audio non conformes.',
      },
    };
  }

  // Contrôle d'autorisation par RLS via req.supabase
  const {data: entryRow, error: entryErr} = await userClient
    .from('entries')
    .select('id, language_id')
    .eq('id', validated.entry_id)
    .maybeSingle();

  if (entryErr || !entryRow) {
    return {
      statusCode: 404,
      payload: {error: 'Entrée lexicale introuvable ou inaccessible.'},
    };
  }

  const publishDirectly =
    Boolean((rawMeta as {publish_directly?: boolean}).publish_directly) &&
    isLanguageStaff(roleCtx, entryRow.language_id, ['moderator', 'steward']);

  const bucket: AudioBucket = publishDirectly
    ? 'audio-validated'
    : 'audio-pending';
  const status: AudioStatus = publishDirectly ? 'validated' : 'pending';
  const ext = extensionForMime(validated.mime_type);
  const storagePath = `${entryRow.language_id}/${validated.entry_id}/${crypto.randomUUID()}.${ext}`;

  const serviceStorage = serviceClientFactory();
  const {error: uploadErr} = await serviceStorage.storage
    .from(bucket)
    .upload(storagePath, audioBuffer, {
      contentType: validated.mime_type.split(';')[0].trim(),
      upsert: false,
    });

  if (uploadErr) {
    return {
      statusCode: 500,
      payload: {error: 'Échec du téléversement audio.'},
    };
  }

  const serverConsentAt = new Date().toISOString();
  const serverConsentVersion = CONSENT_VERSION;

  try {
    const {data: recording, error: insertErr} = await userClient
      .from('audio_recordings')
      .insert({
        entry_id: validated.entry_id,
        bucket_name: bucket,
        storage_path: storagePath,
        speaker_name: validated.speaker_name ?? null,
        duration_ms: validated.duration_ms,
        file_size_bytes: validated.file_size_bytes,
        mime_type: validated.mime_type,
        consent_given: true,
        consent_at: serverConsentAt,
        consent_version: serverConsentVersion,
        speaker_consent_confirmed: true,
        status,
        created_by: actorId,
      })
      .select('*')
      .single();

    if (insertErr || !recording) {
      await serviceStorage.storage
        .from(bucket)
        .remove([storagePath])
        .catch(() => undefined);
      return {
        statusCode: 500,
        payload: {error: 'Impossible d’enregistrer les métadonnées audio.'},
      };
    }

    return {
      statusCode: 201,
      payload: {recording},
    };
  } catch (err) {
    await serviceStorage.storage
      .from(bucket)
      .remove([storagePath])
      .catch(() => undefined);
    throw err;
  }
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  // En-têtes de sécurité HTTP (CSP et COEP désactivés pour préserver Vite HMR, Google Fonts, Supabase Storage et audio blob:)
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    }),
  );

  const apiReadLimiter = createRateLimitMiddleware({
    prefix: 'api-read',
    windowSeconds: 60,
    maxRequests: 120,
  });

  const audioUploadLimiter = createRateLimitMiddleware({
    prefix: 'audio-upload',
    windowSeconds: 60,
    maxRequests: 20,
  });

  const bulkImportLimiter = createRateLimitMiddleware({
    prefix: 'bulk-import',
    windowSeconds: 600,
    maxRequests: 15,
  });

  // Route upload binaire audio (1 Mo max strict, avant express.json global)
  app.post(
    '/api/audio/upload',
    requireAuth,
    audioUploadLimiter,
    express.raw({type: () => true, limit: '1100kb'}),
    async (req, res) => {
      if (!req.auth || !req.supabase) {
        res.status(401).json({error: 'Authentification requise.'});
        return;
      }

      const rawHeader = req.header('X-Audio-Meta');
      if (!rawHeader) {
        res.status(400).json({error: 'Métadonnées audio manquantes.'});
        return;
      }

      let decodedMeta: unknown;
      try {
        decodedMeta = JSON.parse(decodeURIComponent(rawHeader));
      } catch {
        res.status(400).json({error: 'Format de métadonnées audio invalide.'});
        return;
      }

      const bodyBuffer = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.alloc(0);

      try {
        const result = await processAudioUpload({
          userClient: req.supabase,
          actorId: req.auth.user.id,
          roleCtx: {
            userId: req.auth.user.id,
            globalRole: req.auth.globalRole,
            memberships: req.auth.memberships,
          },
          rawMeta: decodedMeta,
          audioBuffer: bodyBuffer,
        });
        res.status(result.statusCode).json(result.payload);
      } catch {
        res.status(500).json({error: 'Erreur serveur lors de l’envoi audio.'});
      }
    },
  );

  app.get('/api/audio/:id/url', requireAuth, async (req, res) => {
    if (!req.auth || !req.supabase) {
      res.status(401).json({error: 'Authentification requise.'});
      return;
    }

    try {
      const {data: rec, error} = await req.supabase
        .from('audio_recordings')
        .select('id, bucket_name, storage_path, status')
        .eq('id', req.params.id)
        .maybeSingle();

      if (error || !rec) {
        res.status(404).json({error: 'Enregistrement audio introuvable.'});
        return;
      }

      if (rec.bucket_name === 'audio-validated') {
        const {data: pub} = req.supabase.storage
          .from('audio-validated')
          .getPublicUrl(rec.storage_path);
        res.json({url: pub.publicUrl, bucket: 'audio-validated'});
        return;
      }

      const service = createPrivilegedServiceClient('signed-pending-audio-url');
      const {data: signed, error: signErr} = await service.storage
        .from('audio-pending')
        .createSignedUrl(rec.storage_path, 60);

      if (signErr || !signed) {
        res.status(500).json({error: 'Impossible de signer l’URL audio.'});
        return;
      }

      res.json({url: signed.signedUrl, bucket: 'audio-pending'});
    } catch {
      res.status(500).json({error: 'Erreur serveur lors de la lecture audio.'});
    }
  });

  app.use(express.json({limit: '1mb'}));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      app: 'MboaLang',
      mode: isServerSupabaseConfigured() ? 'supabase' : 'local-preview',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/me', requireAuth, (req, res) => {
    if (!req.auth) {
      res.status(401).json({error: 'Non authentifié.'});
      return;
    }
    res.json({
      id: req.auth.user.id,
      email: req.auth.user.email ?? null,
      displayName: req.auth.displayName,
      globalRole: req.auth.globalRole,
      memberships: req.auth.memberships,
    });
  });

  app.post(
    '/api/import',
    requireAuth,
    bulkImportLimiter,
    async (req, res) => {
      if (!req.auth || !req.supabase) {
        res.status(401).json({error: 'Authentification requise.'});
        return;
      }

      try {
        const result = await executeBulkImport({
          userClient: req.supabase,
          serviceClientFactory: () =>
            createPrivilegedServiceClient('bulk-import'),
          actorId: req.auth.user.id,
          roleCtx: {
            userId: req.auth.user.id,
            globalRole: req.auth.globalRole,
            memberships: req.auth.memberships,
          },
          body: req.body,
        });
        res.status(result.statusCode).json(result.payload);
      } catch {
        res.status(500).json({
          error: 'Erreur serveur lors de l’import en masse.',
        });
      }
    },
  );

  app.post('/api/moderation/entry', requireAuth, async (req, res) => {
    if (!req.auth || !req.supabase) {
      res.status(401).json({error: 'Authentification requise.'});
      return;
    }
    try {
      const result = await executeEntryModeration({
        userClient: req.supabase,
        actorId: req.auth.user.id,
        roleCtx: {
          userId: req.auth.user.id,
          globalRole: req.auth.globalRole,
          memberships: req.auth.memberships,
        },
        body: req.body,
      });
      res.status(result.statusCode).json(result.payload);
    } catch {
      res.status(500).json({error: 'Erreur serveur lors de la modération.'});
    }
  });

  app.post('/api/moderation/audio', requireAuth, async (req, res) => {
    if (!req.auth || !req.supabase) {
      res.status(401).json({error: 'Authentification requise.'});
      return;
    }
    try {
      const result = await executeAudioModeration({
        userClient: req.supabase,
        serviceClientFactory: () =>
          createPrivilegedServiceClient('promote-audio-bucket'),
        actorId: req.auth.user.id,
        roleCtx: {
          userId: req.auth.user.id,
          globalRole: req.auth.globalRole,
          memberships: req.auth.memberships,
        },
        body: req.body,
      });
      res.status(result.statusCode).json(result.payload);
    } catch {
      res
        .status(500)
        .json({error: 'Erreur serveur lors de la modération audio.'});
    }
  });

  app.post('/api/admin/roles', requireAuth, async (req, res) => {
    if (!req.auth || !req.supabase) {
      res.status(401).json({error: 'Authentification requise.'});
      return;
    }
    try {
      const result = await executeGlobalRoleUpdate({
        userClient: req.supabase,
        actorId: req.auth.user.id,
        actorRole: req.auth.globalRole,
        body: req.body,
      });
      res.status(result.statusCode).json(result.payload);
    } catch {
      res.status(500).json({error: 'Erreur serveur lors de la mise à jour du rôle.'});
    }
  });

  app.get('/api/languages', apiReadLimiter, async (_req, res) => {
    if (!isServerSupabaseConfigured()) {
      const preview = new LocalPreviewRepository();
      const languages = await preview.listLanguages();
      res.json({mode: 'local-preview', languages});
      return;
    }

    try {
      const client = createAnonSupabaseClient();
      const {data, error} = await client
        .from('languages')
        .select(
          'id, code, name, native_name, country, region, description, special_chars, search_folding, license, status',
        )
        .eq('status', 'active')
        .order('name', {ascending: true});

      if (error) {
        res.status(500).json({error: 'Impossible de charger les langues.'});
        return;
      }

      res.json({mode: 'supabase', languages: data ?? []});
    } catch {
      res.status(500).json({error: 'Erreur serveur lors de la lecture.'});
    }
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const httpServer = http.createServer(app);
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const enableHmr = process.env.ENABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: enableHmr ? {server: httpServer} : false,
        ws: enableHmr ? {server: httpServer} : {server: httpServer},
        watch: enableHmr ? {} : null,
      },
      appType: 'spa',
    });

    // Injection dynamique Open Graph en développement sur /entry/:id
    app.get('/entry/:id', async (req, res, next) => {
      try {
        const rawHtml = fs.readFileSync(
          path.resolve(__dirname, 'index.html'),
          'utf-8',
        );
        const transformed = await vite.transformIndexHtml(
          req.originalUrl,
          rawHtml,
        );
        const {entry, language} = await resolveEntryAndLanguage(req.params.id);
        const canonical = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
        const meta = buildEntryOpenGraphMeta(entry, language, canonical);
        res
          .status(200)
          .set('Content-Type', 'text/html')
          .send(injectOpenGraphIntoHtml(transformed, meta));
      } catch (err) {
        next(err);
      }
    });

    // Lorsque HMR est désactivé, neutralise transport.connect dans /@vite/client tout en conservant updateStyle/createHotContext
    if (!enableHmr) {
      app.get('/@vite/client', (req, res, next) => {
        delete req.headers['if-none-match'];
        delete req.headers['if-modified-since'];
        const originalEnd = res.end.bind(res);
        const chunks: Buffer[] = [];
        res.write = ((chunk: Buffer | string) => {
          chunks.push(
            typeof chunk === 'string' ? Buffer.from(chunk) : chunk,
          );
          return true;
        }) as typeof res.write;
        res.end = ((chunk?: Buffer | string) => {
          if (chunk) {
            chunks.push(
              typeof chunk === 'string' ? Buffer.from(chunk) : chunk,
            );
          }
          if (res.statusCode === 304 || chunks.length === 0) {
            return originalEnd();
          }
          let body = Buffer.concat(chunks).toString('utf-8');
          body = body
            .replace(
              'transport.connect(createHMRHandler(handleMessage));',
              '/* HMR disabled */',
            )
            .replace(
              /send\(payload\)\s*\{\s*this\.transport\.send\(payload\)\.catch\(\(err\)\s*=>\s*\{\s*this\.logger\.error\(err\);\s*\}\);\s*\}/,
              'send(_payload) { /* HMR disabled */ }',
            );
          res.removeHeader('ETag');
          res.removeHeader('Content-Length');
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('Content-Length', Buffer.byteLength(body));
          return originalEnd(body);
        }) as typeof res.end;
        next();
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, {index: false}));

    // Injection dynamique Open Graph en production sur /entry/:id
    app.get('/entry/:id', async (req, res) => {
      const indexHtmlPath = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexHtmlPath)) {
        res.status(404).send('Build output not found.');
        return;
      }
      const rawHtml = fs.readFileSync(indexHtmlPath, 'utf-8');
      const {entry, language} = await resolveEntryAndLanguage(req.params.id);
      const canonical = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
      const meta = buildEntryOpenGraphMeta(entry, language, canonical);
      res
        .status(200)
        .set('Content-Type', 'text/html')
        .send(injectOpenGraphIntoHtml(rawHtml, meta));
    });

    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`MboaLang Express server listening on http://0.0.0.0:${port}`);
  });
}

const isEntryPoint =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isEntryPoint) {
  startServer().catch((err) => {
    console.error('Failed to start MboaLang server:', err);
    process.exit(1);
  });
}
