# Garde-Manger — PWA de gestion du stock alimentaire

Application web progressive (PWA) mobile-first, en français (Belgique francophone), pour suivre son stock alimentaire hors ligne, éviter le gaspillage (DLC/DDM), générer sa liste de courses automatique et planifier ses menus sur 7 jours.

## Démarrage rapide (local / Antigravity)

### Prérequis
- **Node.js 22+** et **npm**

### Installation et lancement
```bash
npm install
cp .env.example .env
# Renseignez GEMINI_API_KEY dans .env pour activer les suggestions de recettes IA
npm run dev
```

L'application démarre sur `http://localhost:3000` (frontend Vite + API Express).

## Commandes utiles

| Commande | Action |
| :--- | :--- |
| `npm run dev` | Lance le serveur Express + Vite en développement (`tsx server.ts`) |
| `npm run lint` | Vérification TypeScript complète (`tsc --noEmit`) |
| `npm test` | Exécute la suite de tests unitaires Vitest (Dexie.js, DLC/DDM, menus) |
| `npm run build` | Compile la PWA et le Service Worker dans `dist/` |
| `NODE_ENV=production npm start` | Démarre le serveur en production |

## Structure du projet

- `server.ts` — Serveur Express : proxy Open Food Facts (`/api/openfoodfacts/:barcode`), recettes IA Gemini JSON strict (`/api/recipes/suggest`), synchronisation PostgreSQL (`/api/sync`) et intégration Vite.
- `src/db/localDb.ts` — Base locale **Dexie.js (IndexedDB)** hors ligne (6 tables métier + préférences RGPD + cache Open Food Facts).
- `src/db/schema.ts` & `src/db/sync.ts` — Schéma PostgreSQL **Drizzle ORM** et logique de synchronisation facultative.
- `src/services/` — Logique métier pure : alertes DLC/DDM (`expiration.ts`), correspondance recettes/stock & statistiques (`recipesLogic.ts`), client API (`apiClient.ts`).
- `src/components/` — Vues (`DashboardView`, `StockView`, `MenusView`, `ShoppingListView`, `SettingsView`) et modales (`AddArticleModal`, `BarcodeScanner`, `DiscardModal`, `PWAInstallButton`).
- `src/__tests__/gardeManger.test.ts` — Tests automatisés Vitest.
- `docs/` — Documentation complète :
  - `docs/API_ET_DEPLOIEMENT.md` (contrats API, déploiement VPS, Vercel et migration Supabase)
  - `docs/GUIDE_UTILISATEUR.md` (guide foyer en français simple)
- `.agent/` & `GEMINI.md` — Règles de contexte et workflows préconfigurés pour **Antigravity**.
