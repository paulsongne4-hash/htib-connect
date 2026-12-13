# HTIB CONNECT (Vite + React + Tailwind + Supabase)

1. **Base de données Supabase (SQL)** :
   - Ouvrir l'éditeur SQL de Supabase et exécuter [supabase/schema.sql](supabase/schema.sql) (idempotent : crée les tables, triggers, politiques RLS, temps réel et initialise automatiquement les 25 groupes scolaires + permissions des 4 rôles).
   - Optionnel : relancer [supabase/seed.sql](supabase/seed.sql) à tout moment sans risque de doublon.
   - Dans *Authentication > Providers > Email*, vous pouvez désactiver « Confirm email » (ou renseigner `SUPABASE_SERVICE_ROLE_KEY` dans `.env` afin que `/api/signup` crée les comptes déjà confirmés sans envoi d'e-mail).

2. **Variables d'environnement** :
   - Copier `.env.example` vers `.env` et renseigner `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`.
   - Centraliser les adresses e-mail des 4 administrateurs dans `ADMIN_EMAILS` (dans `.env`, jamais `VITE_*`).
   - Ajouter `SUPABASE_SERVICE_ROLE_KEY` (serveur uniquement) dans `.env` pour :
     - l'inscription immédiate sans confirmation e-mail via `/api/signup`,
     - la reconnaissance automatique des e-mails déclarés dans `ADMIN_EMAILS` via `/api/check-admin`,
     - le provisionnement initial via `npm run provision:admins`.

3. **Démarrage local** :
   - `npm install`
   - `npm run dev`

4. **Déploiement Vercel** :
   - Importer le dépôt, ajouter les variables d'environnement (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_EMAILS`), puis déployer (`vercel.json` gère les routes `/api/*` et le routage SPA).
