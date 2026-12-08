# Documentation API & Guide de déploiement — Garde-Manger

## 1. Endpoints API serveur (`server.ts`)

Toutes les routes API sont exposées par le serveur Express sur le même domaine que la PWA. Aucune clé secrète n'est jamais exposée côté navigateur.

### `GET /api/health`
Vérifie la disponibilité du serveur.
- **Réponse 200** : `{ "status": "ok", "service": "garde-manger" }`

### `GET /api/openfoodfacts/:barcode`
Proxy vers l'API publique Open Food Facts v2 (`/api/v2/product/{barcode}.json`) avec :
- Validation stricte du code-barres (`8` à `14` chiffres).
- En-tête `User-Agent` conforme aux règles communautaires Open Food Facts.
- Cache mémoire serveur de 15 minutes (complété par un cache IndexedDB côté client) pour respecter la limite gratuite (~100 requêtes/minute par IP).
- **Réponse 200 (trouvé)** :
  ```json
  {
    "found": true,
    "product": {
      "codeBarres": "5410126000105",
      "nom": "Lait demi-écrémé",
      "marque": "Laiterie des Ardennes",
      "categorie": "Produits laitiers & Œufs",
      "quantiteTexte": "1 L"
    }
  }
  ```
- **Réponse 200 (non trouvé)** : `{ "found": false }`
- **Codes d'erreur** : `400` (format invalide), `502` / `503` (Open Food Facts temporairement indisponible).

### `POST /api/recipes/suggest`
Génère 4 recettes familiales en français via Gemini (`gemini-4-hydrogen`) avec sortie JSON stricte (`responseSchema`).
- **RGPD** : refuse la requête (`403`) si `consentementRGPD !== true`.
- **Corps de la requête** :
  ```json
  {
    "consentementRGPD": true,
    "stock": [
      { "nom": "Chicons", "quantite": 4, "unite": "pièce", "joursRestants": 1, "typeDate": "DLC" }
    ],
    "filtres": {
      "tempsMaxMin": 30,
      "regimes": ["vegetarien"],
      "personnes": 2
    }
  }
  ```
- **Réponse 200** : `{ "recettes": [ { "titre", "description", "tempsPrepMin", "personnes", "regimes", "ingredients", "etapes" } ] }`
- **Codes d'erreur** : `400` (stock vide), `403` (consentement manquant ou clé API invalide), `429` (quota atteint), `500` / `502` (erreur modèle).

### `GET /api/sync` et `POST /api/sync`
Synchronisation facultative de l'instantané des 6 tables (`lieux`, `produits`, `articles`, `recettes`, `menus`, `mouvements`) avec la base PostgreSQL relationnelle.
- **Authentification** : en-tête obligatoire `Authorization: Bearer <Firebase_ID_Token>` vérifié côté serveur via `firebase-admin`.
- **`GET /api/sync`** : renvoie `{ "snapshot": { ... }, "pulledAt": "..." }`.
- **`POST /api/sync`** : effectue un upsert transactionnel scopé à l'utilisateur authentifié (`uid`) et renvoie `{ "syncedAt": "...", "counts": { ... } }`.

---

## 2. Variables d'environnement

| Variable | Obligatoire | Rôle |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Pour les recettes IA | Clé API Gemini utilisée uniquement côté serveur |
| `PORT` | Optionnel (`3000`) | Port HTTP d'écoute du serveur Express |
| `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD` | Pour la sync PostgreSQL | Connexion runtime Drizzle ORM / `pg.Pool` |
| `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` | Pour les migrations | Utilisé par `drizzle-kit` lors de la mise à jour du schéma |

---

## 3. Installation locale, tests et déploiement

### Installation locale
```bash
npm install
cp .env.example .env
# Renseignez GEMINI_API_KEY dans .env
npm run dev
```

### Exécution des tests automatisés
```bash
npm test
```

### Déploiement sur un VPS (Ubuntu/Debian + PM2 + Nginx)
1. Clonez le projet sur le VPS et installez Node.js 22+.
2. Installez et compilez le front PWA :
   ```bash
   npm ci
   npm run build
   ```
3. Configurez vos variables d'environnement (`.env` sécurisé en `chmod 600`) et lancez le serveur en production :
   ```bash
   NODE_ENV=production PORT=3000 npx tsx server.ts
   ```
   *(Utilisez `pm2 start "npx tsx server.ts" --name garde-manger` pour le maintien en ligne.)*
4. Placez **Nginx + Certbot (HTTPS)** devant le port `3000`. **HTTPS est obligatoire** sur smartphone pour accéder à la caméra (`getUserMedia`) et installer la PWA.

### Déploiement sur Vercel ou avec Supabase
- **Frontend + API serverless** : le frontend Vite (`dist/`) se déploie directement sur Vercel (`npm run build`). Les 3 routes `/api/*` peuvent être exposées sous forme de Vercel Functions (`/api/openfoodfacts/[barcode].ts`, `/api/recipes/suggest.ts`, `/api/sync.ts`) avec `GEMINI_API_KEY` dans les *Environment Variables* Vercel.
- **Compatibilité Supabase** : le schéma Drizzle (`src/db/schema.ts`) est du PostgreSQL standard. Pour migrer vers un projet Supabase autonome hors AI Studio, il suffit de pointer la configuration `pg` vers l'hôte PostgreSQL de votre projet Supabase et d'appliquer les migrations via `npx drizzle-kit push`.
