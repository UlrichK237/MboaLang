# MboaLang — Plateforme lexicale collaborative multi-langues (V1)

**MboaLang** est une application web progressive (PWA) conçue pour documenter, préserver et partager les langues locales avec rigueur linguistique : dictionnaire audio public, poste de saisie rapide hors-ligne (numérisation de cahiers de terrain), import en masse CSV/Excel (`.xlsx`), file de modération communautaire et métadonnées Open Graph dynamiques.

> **Principe linguistique fondamental** : aucune donnée lexicale n’est inventée, devinée ou complétée automatiquement. Aucune langue n’est codée en dur dans l’application : toute langue documentée provient de la table `languages`. Tant que Supabase n’est pas configuré, l’application fonctionne en **Mode Aperçu Local** avec des entrées fictives explicitement marquées `[EXEMPLE]`, qui sont strictement bloquées si une écriture vers Supabase est tentée.

---

## Architecture & Stack

- **Frontend** : Vite + React 19 + TypeScript strict + Tailwind CSS v4 + composants style shadcn/ui + PWA (`vite-plugin-pwa`).
- **Typographie (plafond strict de 3 polices)** :
  - `Fraunces` : titres d’interface FR/EN uniquement (jamais sur les mots en langue cible).
  - `Plus Jakarta Sans` : texte courant et chiffres tabulaires (`tabular-nums`).
  - `Charis SIL` (`font-target`) : tout texte en langue cible (lemmes, API, exemples), couvrant nativement `ɛ ɔ ŋ ɓ ɗ ə ʉ` et les diacritiques tonals combinants en Unicode **NFC**.
- **Backend Express (`server.ts`)** : vérification du JWT Supabase (`requireAuth`), client Supabase par requête soumis à la **Row Level Security (RLS)**, upload audio sécurisé (magic bytes + 1 Mo max + consentement locuteur), import en masse, modération/promotion de buckets audio, balises Open Graph sur `/entry/:id` et limitation de débit partagée.
- **Base de données & Stockage** : Supabase (Postgres + Auth Email/Google + Storage privé `audio-pending` & public `audio-validated` + RLS sur 12 tables).

---

## Démarrage rapide en local

1. Installer les dépendances :
   ```bash
   npm install
   ```
2. Copier `.env.example` vers `.env` (laisser les variables Supabase vides pour démarrer immédiatement en **Mode Aperçu Local `[EXEMPLE]`**) :
   ```bash
   cp .env.example .env
   ```
3. Lancer le serveur de développement (Express + Vite sur le port `3000`) :
   ```bash
   npm run dev
   ```
4. Ouvrir `/typo-test` sur téléphone pour vérifier les glyphes `ɛ ɔ ŋ ɓ ɗ ə ʉ` et les tons combinants en modes clair et sombre.

---

## Variables d’environnement (`.env.example`)

| Variable | Visibilité | Rôle |
| --- | --- | --- |
| `APP_URL` | Serveur | URL publique de l’application |
| `VITE_SUPABASE_URL` | Client & Serveur | URL du projet Supabase (`https://<ref>.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | Client & Serveur | Clé publique anonyme (`anon`) Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | **Serveur uniquement** | Clé privilégiée confinée aux 5 opérations autorisées (`bulk-import`, `signed-pending-audio-url`, `promote-audio-bucket`, `rate-limit`, `audio-upload`). **Ne jamais préfixer par `VITE_`.** |
| `SUPABASE_DB_URL` | **Serveur / CI uniquement** | URL Postgres du **Session pooler (port 5432, IPv4)** pour `pg_dump` et GitHub Actions |
| `UPSTASH_REDIS_REST_URL` | Serveur (optionnel) | URL REST Upstash Redis pour la limitation de débit |
| `UPSTASH_REDIS_REST_TOKEN` | Serveur (optionnel) | Jeton REST Upstash Redis (sinon repli automatique sur la table Postgres `rate_limits`) |

---

## Configuration manuelle de Supabase (étapes requises)

1. **Créer le projet Supabase** sur [supabase.com](https://supabase.com) et noter :
   - Project URL → `VITE_SUPABASE_URL`
   - `anon` public key → `VITE_SUPABASE_ANON_KEY`
   - `service_role` secret key → `SUPABASE_SERVICE_ROLE_KEY`
   - **Connection string → Session pooler (port `5432`, IPv4)** → `SUPABASE_DB_URL`
2. **Appliquer les 14 migrations SQL** dans l’ordre (via `supabase db push` ou l’éditeur SQL Supabase) :
   1. `supabase/migrations/202612100001_extensions_and_functions.sql`
   2. `supabase/migrations/202612100002_core_schema_and_triggers.sql`
   3. `supabase/migrations/202612100003_rls_policies_and_storage.sql`
   4. `supabase/migrations/202612100004_search_dictionary_rpc.sql`
   5. `supabase/migrations/202612110001_fix_rls_and_privileges.sql`
   6. `supabase/migrations/202612110002_nfc_extra_fields.sql`
   7. `supabase/migrations/202612120001_language_admin.sql`
   8. `supabase/migrations/202612130001_language_proposals.sql`
   9. `supabase/migrations/202612140001_fix_reviews_policy.sql`
   10. `supabase/migrations/202612140002_draft_language_entries_policy.sql`
   11. `supabase/migrations/202612170001_voice_first_entries.sql`
   12. `supabase/migrations/202612180001_language_prompts.sql`
   13. `supabase/migrations/202612190001_default_themes_and_prompts.sql`
   14. `supabase/migrations/202612230001_prompt_tracking.sql`
3. **Configurer l’authentification** dans *Authentication → Providers* et *Authentication → URL Configuration* :
   - Activer **Email** (avec confirmation par e-mail selon votre préférence).
   - Activer **Google** (renseigner Client ID / Client Secret Google Cloud OAuth).
   - Dans **Authentication → URL Configuration**, définir la **Site URL** (`<APP_URL>`) et ajouter dans **Redirect URLs** :
     - `<APP_URL>/connexion`
     - `<APP_URL>/connexion/nouveau-mot-de-passe`
     - `http://localhost:3000/connexion` (pour le développement local)
     - `http://localhost:3000/connexion/nouveau-mot-de-passe` (pour la réinitialisation locale)
4. **Créer votre compte administrateur initial** :
   - Inscrivez-vous dans l’application sur `/connexion`.
   - Dans le SQL Editor Supabase, passez votre profil en `admin` (le trigger `prevent_self_role_change` autorise le rôle Postgres de la console/service_role) :
     ```sql
     UPDATE public.profiles
     SET global_role = 'admin'
     WHERE id = '<VOTRE_USER_UUID>';
     ```
5. **Proposer, créer et publier des langues via l’interface** :
   - Tout utilisateur connecté (`contributor`, `moderator`, `admin`) peut proposer une langue depuis `/langues/proposer` (ou la carte *« Ta langue n’est pas là ? Propose-la »* de l’accueil).
   - La langue est créée en brouillon (`draft`, maximum 3 brouillons simultanés par membre non-admin), le créateur en devient automatiquement responsable (`steward`) et peut aussitôt ajouter des catégories, inviter un autre responsable et suivre ses propositions sur `/mes-langues`.
   - Un administrateur valide ou refuse les propositions depuis le panneau **« Langues à valider »** en haut de `/admin` (ou crée directement une langue via **« Ajouter une langue »**).
   - **Thèmes et invites par défaut** : chaque langue (existante lors de la migration `202612190001_default_themes_and_prompts.sql` puis toute nouvelle langue insérée dans `languages`) reçoit automatiquement **17 thèmes** (`categories`) et **392 invites vocales** (`language_prompts`) copiés sans doublon depuis les tables `default_themes` et `default_prompts` via la fonction `seed_language_defaults` et le trigger `trg_languages_seed_defaults`. Ces deux tables de référence et la fonction `seed_language_defaults` sont réservées à `service_role` et aux administrateurs de la base (aucune lecture ni exécution publique).
   - *En secours via SQL* (uniquement si vous souhaitez initialiser en ligne de commande, sans jamais inclure `[EXEMPLE]`) :
     ```sql
     INSERT INTO public.languages (code, name, native_name, country, region, description, special_chars, search_folding, license, status)
     VALUES (
       'code-langue',
       'Nom en français',
       'Nom natif',
       'Pays',
       'Région',
       'Description documentaire',
       '["ɛ","ɔ","ŋ","ɓ","ɗ","ə","ʉ","́","̀","̂","̌","̄"]'::jsonb,
       '{}'::jsonb,
       'CC BY-SA 4.0',
       'active'
     );
     ```

---

## Sauvegardes privées & mise en pause du plan gratuit Supabase

### Avertissement sur la mise en pause (Free Tier Supabase)
Les projets Supabase sur plan gratuit sont **automatiquement mis en pause après 7 jours d’inactivité**.
- Le workflow `.github/workflows/supabase-keepalive-daily.yml` exécute une requête SQL légère (`SELECT 1`) une fois par jour pour maintenir la base active.
- Définissez le secret GitHub Actions `SUPABASE_DB_URL` avec l’URL du **Session pooler (port `5432`, IPv4)**, car les runners GitHub Actions standard utilisent IPv4.

### Sauvegarde manuelle en une commande
```bash
npm run backup
```
Le script `scripts/backup.sh` :
1. Exécute 3 dumps ordonnés via `SUPABASE_DB_URL` (`--role-only` → `roles.sql`, schéma seul → `schema.sql`, `--data-only --use-copy` → `data.sql`) et échoue si `data.sql` ne contient pas `COPY public.entries`.
2. Exporte intégralement les buckets `audio-pending` et `audio-validated`.
3. Produit une archive compressée dans `backups/` (dossier ignoré par Git).

### Procédure de restauration (testée en environnement vierge)
1. Extraire l’archive privée dans un répertoire temporaire :
   ```bash
   tar -xzf backups/mboalang-backup-<TIMESTAMP>.tar.gz -C /tmp/restore-mboalang
   cd /tmp/restore-mboalang/mboalang-<TIMESTAMP>
   ```
2. Restaurer la base cible (Session pooler port `5432`, IPv4) dans l’ordre strict :
   ```bash
   psql "$TARGET_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f roles.sql
   psql "$TARGET_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f schema.sql
   psql "$TARGET_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f data.sql
   ```
   *(Sur un projet Supabase géré où les rôles système existent déjà, utilisez `--no-owner` ou ignorez les erreurs `role "..." already exists` sur `roles.sql` si vous restaurez vers un projet existant.)*
3. Ré-importer les fichiers audio dans les buckets `audio-pending` (privé) et `audio-validated` (public) via la CLI Supabase (`supabase storage cp -r`) ou l’API Storage avec `SUPABASE_SERVICE_ROLE_KEY`.
4. Valider les politiques RLS et les privilèges après restauration :
   ```bash
   psql "$TARGET_SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f scripts/test-rls.sql
   ```

### Sauvegarde hebdomadaire automatisée
Le workflow `.github/workflows/backup-weekly.yml` lance `scripts/backup.sh` chaque dimanche et dépose l’archive en **artefact privé GitHub Actions** (conservation 30 jours). **Ne commitez jamais les sauvegardes SQL dans un dépôt public**, car elles contiennent les adresses e-mail des utilisateurs.

---

## Hébergement d’Express (`server.ts`)

| Option | Avantages | Limites à connaître |
| --- | --- | --- |
| **Serveur Node persistant (Fly.io, Render, Railway)** *(recommandé en croissance)* | Aucun timeout court, streaming/imports volumineux sans contrainte stricte de corps HTTP, latence constante | Nécessite une instance Node active |
| **Vercel (Frontend statique + Express en Serverless Function)** | Déploiement Git intégré simple | **Plafond strict de corps HTTP à 4,5 Mo** (c’est pourquoi chaque audio MboaLang est plafonné à **1 Mo** côté client et serveur) et exécution sans état (la limitation de débit s’appuie donc sur Postgres `rate_limits` ou Upstash Redis) |

Pour les deux hébergements, la commande de build est `npm run build` et le point d’entrée serveur est `npm run start` (`tsx server.ts` sur le port `3000`).

### Déploiement sur Vercel

Le routage Vercel (`vercel.json`) sert le frontend compilé (`dist/`) via le CDN et délègue `/api/*`, `/sitemap.xml` et `/entry/:id` à la fonction serverless `api/index.js` empaquetée depuis `server/vercel-entry.ts`.

- **À chaque modification de `server.ts` ou du dossier `server/`**, lancez impérativement :
  ```bash
  npm run build:api
  ```
  puis **commitez `api/index.js`** avec vos changements.
- La CI (`.github/workflows/ci.yml`) exécute `npm run build:api` puis `git diff --exit-code api/index.js` et échoue si `api/index.js` n’est pas à jour.

---

## Audio mobile (Android & iPhone) et Plan B de transcodage

- **Enregistrement navigateur** :
  - Android / Desktop Chrome & Firefox : `audio/webm;codecs=opus` ou `audio/ogg;codecs=opus`.
  - iPhone / iPad Safari : `audio/mp4` (AAC).
  - Chronomètre en direct limité à **30 secondes** et contrôle strict à **1 Mo** (`1 048 576` octets) + vérification des magic bytes côté serveur (`server/audio.ts`).
  - L’enregistrement est refusé sans confirmation explicite du **consentement du locuteur** (`consent_at`, `consent_version`, `speaker_consent_confirmed`).
- **Plan B de transcodage** : si certains navigateurs anciens ou fichiers importés depuis un dictaphone externe produisent un format non universel (ex. `.m4a` non lisible sous un ancien navigateur Android, ou `.wav` > 1 Mo), activer un transcodage en `Opus/WebM` ou `AAC/MP4` (ex. via `ffmpeg.wasm` côté client ou un worker `ffmpeg` dédié sur un hébergement Node persistant) avant le dépôt dans `audio-pending`.

---

## Vérifications qualité & tests

```bash
npm run lint        # Vérification TypeScript strict (tsc --noEmit)
npm run typecheck   # Alias TypeScript strict
npm run test        # Suite Vitest (Unicode NFC, permissions, sécurité, hors-ligne, audio, recherche/OG, import, modération)
npm run build       # Build production Vite + PWA
```
