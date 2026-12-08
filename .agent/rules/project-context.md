---
trigger: always_on
---

# Règles de développement Garde-Manger (Antigravity)

- **Langue** : Toute l'interface utilisateur, les libellés, les messages d'erreur et la documentation doivent rester en français naturel (Belgique francophone, devise `€`, format de date `jj/mm/aaaa`).
- **Offline-First** : Toute lecture/écriture quotidienne doit passer par **Dexie.js** (`src/db/localDb.ts`) afin que la PWA reste 100 % utilisable hors ligne. La synchronisation PostgreSQL (`src/db/sync.ts`) reste strictement facultative.
- **Sécurité & RGPD** :
  - Ne jamais exposer `GEMINI_API_KEY` ou des identifiants PostgreSQL côté client.
  - Vérifier le consentement explicite (`preferences.consentements`) avant tout appel vers Open Food Facts, l'API recettes IA ou la synchronisation cloud.
- **Règles DLC / DDM** (`src/services/expiration.ts`) :
  - `DLC` dépassée = rouge, « À jeter », non consommable.
  - `DDM` dépassée = orange, « À consommer en priorité », toujours consommable sans avertissement de danger.
- **Design & Mobile** :
  - Maintenir les zones tactiles ≥ 44px et la compatibilité thème sombre (`dark:*` avec `@custom-variant dark`) + thème clair.
  - Garder les chiffres, montants et dates en `font-mono-tabular`.
- **Qualité** : Après toute modification métier, exécuter `npm run lint`, `npm test` et `npm run build`.
