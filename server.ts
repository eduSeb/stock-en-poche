import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { pullUserSnapshot, pushUserSnapshot, type SyncSnapshotPayload } from './src/db/sync.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Cache mémoire court pour limiter les appels vers Open Food Facts (~100 req/min max)
const offCache = new Map<
  string,
  { expiresAt: number; data: { found: boolean; product?: Record<string, string> } }
>();

function mapperCategorieOFF(categoriesBrutes: string): string {
  const c = categoriesBrutes.toLowerCase();
  if (/(légumineuse|legumineuse|en:legumes|lentille|pois chiche|haricot sec|pois cassé|fève|quinoa|boulgour|pulse|dried-beans|lentil)/.test(c)) {
    return 'Légumineuses sèches';
  }
  if (/(pâte|pate|pasta|riz|rice|nouille|spaghetti|penne|tagliatelle|semoule)/.test(c)) {
    return 'Pâtes et riz';
  }
  if (/(fruit|légume|legume|vegetable|salade|pomme|carotte)/.test(c)) return 'Fruits & Légumes';
  if (/(lait|laitier|dairy|fromage|cheese|yaourt|yogurt|beurre|crème|creme|œuf|oeuf|egg)/.test(c)) {
    return 'Produits laitiers & Œufs';
  }
  if (/(viande|meat|poisson|fish|volaille|jambon|charcuterie|poulet|bœuf|boeuf)/.test(c)) {
    return 'Viandes & Poissons';
  }
  if (/(surgel|frozen|glace)/.test(c)) return 'Surgelés';
  if (/(boisson|beverage|eau|jus|soda|bière|biere|vin|café|thé)/.test(c)) return 'Boissons';
  if (/(pain|bread|boulanger|viennois|brioche)/.test(c)) return 'Boulangerie';
  if (/(sauce|condiment|moutarde|mayonnaise|ketchup|huile|vinaigre|épice|epice)/.test(c)) {
    return 'Sauces & Condiments';
  }
  if (/(biscuit|chocolat|confiture|sucre|gâteau|gateau|céréale|cereale|sweet)/.test(c)) {
    return 'Épicerie sucrée';
  }
  if (/(conserve|farine|soupe|bouillon)/.test(c)) {
    return 'Épicerie salée';
  }
  if (/(plat préparé|meal|pizza|quiche|lasagne)/.test(c)) return 'Plats préparés';
  return 'Autre';
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'Clé API Gemini absente côté serveur. Vérifiez la variable GEMINI_API_KEY dans les paramètres Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // 1. Santé du serveur
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'garde-manger' });
  });

  // 2. Proxy Open Food Facts v2 avec User-Agent conforme et cache
  app.get('/api/openfoodfacts/:barcode', async (req, res) => {
    const barcode = String(req.params.barcode || '').trim();
    if (!/^[0-9]{8,14}$/.test(barcode)) {
      return res.status(400).json({ error: 'Format de code-barres invalide (8 à 14 chiffres).' });
    }

    const cached = offCache.get(barcode);
    if (cached && cached.expiresAt > Date.now()) {
      return res.json(cached.data);
    }

    try {
      const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(
        barcode
      )}.json?fields=product_name,product_name_fr,brands,categories,categories_tags,quantity`;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);

      const upstream = await fetch(url, {
        headers: {
          'User-Agent': 'GardeMangerPWA/1.0 (foyer-belgique-contact@gardemanger.app)',
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (upstream.status === 404) {
        const result = { found: false };
        offCache.set(barcode, { expiresAt: Date.now() + 10 * 60 * 1000, data: result });
        return res.json(result);
      }

      if (!upstream.ok) {
        return res.status(502).json({
          error: `Open Food Facts a répondu avec le statut ${upstream.status}. Saisissez le produit manuellement.`,
        });
      }

      const json = (await upstream.json()) as {
        status?: number;
        product?: {
          product_name_fr?: string;
          product_name?: string;
          brands?: string;
          categories?: string;
          categories_tags?: string[];
          quantity?: string;
        };
      };

      if (json.status !== 1 || !json.product) {
        const result = { found: false };
        offCache.set(barcode, { expiresAt: Date.now() + 10 * 60 * 1000, data: result });
        return res.json(result);
      }

      const p = json.product;
      const nom = (p.product_name_fr || p.product_name || '').trim();
      const marque = (p.brands || '').split(',')[0]?.trim() || '';
      const catText = `${p.categories || ''} ${(p.categories_tags || []).join(' ')}`;
      const categorie = mapperCategorieOFF(catText);
      const quantiteTexte = (p.quantity || '').trim();

      const result = {
        found: Boolean(nom),
        product: nom
          ? {
              codeBarres: barcode,
              nom,
              marque,
              categorie,
              quantiteTexte,
            }
          : undefined,
      };

      offCache.set(barcode, { expiresAt: Date.now() + 15 * 60 * 1000, data: result });
      return res.json(result);
    } catch (error) {
      console.error('Erreur proxy Open Food Facts:', error);
      return res.status(503).json({
        error:
          'Open Food Facts est momentanément indisponible. Vous pouvez encoder votre produit manuellement.',
      });
    }
  });

  // 3. Génération de recettes IA (Gemini JSON strict) avec consentement RGPD obligatoire
  app.post('/api/recipes/suggest', async (req, res) => {
    const body = req.body as {
      consentementRGPD?: boolean;
      stock?: Array<{
        nom: string;
        quantite: number;
        unite: string;
        joursRestants: number;
        typeDate: string;
      }>;
      filtres?: {
        tempsMaxMin?: number | null;
        regimes?: string[];
        personnes?: number;
      };
    };

    if (!body?.consentementRGPD) {
      return res.status(403).json({
        error:
          'Consentement RGPD requis : activez l’autorisation d’envoi du stock alimentaire vers le service de recettes IA.',
      });
    }

    const stock = Array.isArray(body.stock) ? body.stock.slice(0, 60) : [];
    if (stock.length === 0) {
      return res.status(400).json({
        error: 'Votre stock consommable est vide. Ajoutez quelques articles avant de demander des idées.',
      });
    }

    const personnes = Math.min(12, Math.max(1, Number(body.filtres?.personnes) || 2));
    const tempsMax = body.filtres?.tempsMaxMin ? Number(body.filtres.tempsMaxMin) : null;
    const regimes = Array.isArray(body.filtres?.regimes) ? body.filtres.regimes : [];

    const resumeStock = stock
      .map(
        (s) =>
          `- ${s.nom} (${s.quantite} ${s.unite}, ${s.typeDate}, ${
            s.joursRestants <= 0 ? 'À CONSOMMER EN PRIORITÉ' : `expire dans ${s.joursRestants} j`
          })`
      )
      .join('\n');

    const prompt = `Tu es un chef cuisinier familial en Belgique francophone spécialisé dans la cuisine anti-gaspillage simple et savoureuse.
Propose exactement 4 recettes réalistes du quotidien en français, utilisant en PRIORITÉ les ingrédients du stock qui expirent bientôt.

STOCK DISPONIBLE DU FOYER :
${resumeStock}

CONTRAINTES :
- Nombre de personnes : ${personnes}
- Temps de préparation maximum : ${tempsMax ? `${tempsMax} minutes` : 'libre (privilégier simple et pratique)'}
- Régimes / allergènes strictement respectés : ${regimes.length ? regimes.join(', ') : 'aucune restriction particulière'}
- Utilise des noms d'ingrédients identiques ou très proches de ceux du stock pour permettre le calcul automatique de correspondance.
- Limite les ingrédients manquants à 1 ou 3 basiques maximum par recette.
- Pour "regimes", utilise uniquement parmi les identifiants suivants quand applicable : "vegetarien", "vegetalien", "sans-gluten", "sans-lactose", "sans-arachides".`;

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Tu réponds uniquement par un JSON strict valide conforme au schéma fourni, en français naturel (Belgique francophone).',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recettes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    titre: { type: Type.STRING },
                    description: { type: Type.STRING },
                    tempsPrepMin: { type: Type.INTEGER },
                    personnes: { type: Type.INTEGER },
                    regimes: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    ingredients: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          nom: { type: Type.STRING },
                          quantite: { type: Type.NUMBER },
                          unite: { type: Type.STRING },
                        },
                        required: ['nom', 'quantite', 'unite'],
                      },
                    },
                    etapes: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: [
                    'titre',
                    'description',
                    'tempsPrepMin',
                    'personnes',
                    'regimes',
                    'ingredients',
                    'etapes',
                  ],
                },
              },
            },
            required: ['recettes'],
          },
        },
      });

      const raw = (response.text ?? '').trim();
      if (!raw) {
        return res.status(502).json({ error: 'Réponse vide du service de recettes IA.' });
      }

      const parsed = JSON.parse(raw) as { recettes?: unknown[] };
      if (!Array.isArray(parsed.recettes)) {
        return res.status(502).json({ error: 'Format JSON inattendu retourné par le service IA.' });
      }

      return res.json({ recettes: parsed.recettes });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Erreur inconnue';
      console.error('Erreur génération recettes Gemini:', error);
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        return res.status(429).json({
          error: 'Quota temporairement atteint pour le service de recettes IA. Réessayez dans un instant.',
        });
      }
      if (msg.includes('403') || msg.includes('API_KEY_INVALID')) {
        return res.status(403).json({
          error: 'Clé API Gemini invalide ou non autorisée. Vérifiez Settings > Secrets.',
        });
      }
      return res.status(500).json({
        error: `Impossible de générer les recettes IA : ${msg}`,
      });
    }
  });

  // 4. Synchronisation facultative PostgreSQL (Cloud SQL + Firebase Auth)
  app.get('/api/sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const snapshot = await pullUserSnapshot(uid);
      return res.json({ snapshot, pulledAt: new Date().toISOString() });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Erreur de lecture en base.';
      return res.status(500).json({ error: msg });
    }
  });

  app.post('/api/sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@foyer.local`;
      const payload = req.body as SyncSnapshotPayload;
      if (!payload || !Array.isArray(payload.articles)) {
        return res.status(400).json({ error: 'Données de synchronisation invalides.' });
      }
      const result = await pushUserSnapshot(uid, email, payload);
      return res.json(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Erreur de synchronisation.';
      return res.status(500).json({ error: msg });
    }
  });

  const httpServer = http.createServer(app);

  // 5. Intégration Vite (dev) ou fichiers statiques (production)
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Garde-Manger prêt sur http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Échec du démarrage du serveur Garde-Manger:', err);
  process.exit(1);
});
