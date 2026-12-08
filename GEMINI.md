# Contexte projet — Garde-Manger

Ce document fournit le contexte complet de l'application **Garde-Manger** pour poursuivre son développement dans Antigravity.

## Objectif & Public
- **Type** : Application Web Progressive (PWA) mobile-first utilisable d'une seule main, avec mise en page fluide multi-colonnes sur bureau.
- **Public** : Un foyer en Belgique francophone, sans compétence technique.
- **Langue** : 100 % français (`€`, dates `jj/mm/aaaa`, termes belges naturels comme *chicons*, *stoemp*).

## Architecture & Stack
- **Frontend** : React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@custom-variant dark`), Lucide Icons, `vite-plugin-pwa`.
- **Stockage local (Offline-First)** : IndexedDB via **Dexie.js** (`src/db/localDb.ts`) + `dexie-react-hooks`.
- **Backend Express (`server.ts`)** :
  - `GET /api/openfoodfacts/:barcode` : proxy Open Food Facts v2 avec `User-Agent` et cache mémoire.
  - `POST /api/recipes/suggest` : génération de recettes via `@google/genai` (`gemini-4-hydrogen`) avec `responseSchema` JSON strict (clé `GEMINI_API_KEY` uniquement côté serveur).
  - `GET/POST /api/sync` : synchronisation facultative vers PostgreSQL (Drizzle ORM + `pg.Pool`) protégée par Firebase Auth (`Authorization: Bearer`).
- **Scanner code-barres** : hybride `BarcodeDetector` natif + repli `@zxing/browser`.

## Modèle de données (6 tables métier)
1. `Lieu` : emplacements (Frigo, Congélateur, Garde-manger, personnalisés).
2. `Produit` : catalogue réutilisable (autocomplétion, `derniereDureeJours`, `seuilMinimal`, `prixEstime`).
3. `Article` : lots physiques en stock (`DLC` ou `DDM`, `datePeremption`, `quantite`, `statut`).
4. `Recette` : recettes locales et IA sauvegardées hors ligne.
5. `Menu` : planificateur 7 jours (Midi/Soir) avec décrémentation automatique du stock à la validation.
6. `Mouvement` : historique (`ajout`, `consomme`, `jete`, `repas`) alimentant le taux de gaspillage mensuel.

## Règles métier impératives
- **DLC vs DDM** : une `DLC` dépassée est marquée rouge **« À jeter »** (`estConsommable: false`) et exclue des suggestions de recettes. Une `DDM` dépassée reste **orange « À consommer en priorité »** (`estConsommable: true`, sans danger).
- **RGPD strict** : aucun appel externe (Open Food Facts, IA Gemini, synchronisation PostgreSQL) sans consentement explicite de l'utilisateur dans les préférences.
- **Accessibilité & Ergonomie** : cibles tactiles ≥ 44px, mode sombre ardoise chaude par défaut + bascule mode clair, jamais d'état communiqué uniquement par la couleur.

## Vérification avant toute modification
- Lancer `npm run lint` (`tsc --noEmit`)
- Lancer `npm test` (Vitest)
- Lancer `npm run build`
