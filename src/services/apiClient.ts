import type {
  Article,
  FiltresRecette,
  Recette,
} from '../types/models.ts';
import { localDb, genererId } from '../db/localDb.ts';
import { evaluerPeremption } from './expiration.ts';

export interface ResultatOpenFoodFacts {
  found: boolean;
  fromCache?: boolean;
  product?: {
    codeBarres: string;
    nom: string;
    marque: string;
    categorie: string;
    quantiteTexte: string;
  };
  error?: string;
}

export async function rechercherCodeBarres(
  codeBarres: string,
  consentementOFF: boolean
): Promise<ResultatOpenFoodFacts> {
  const propre = codeBarres.trim();

  // 1. D'abord vérifier si le produit existe déjà dans notre catalogue local
  const prodLocal = await localDb.produits.where('codeBarres').equals(propre).first();
  if (prodLocal) {
    return {
      found: true,
      fromCache: true,
      product: {
        codeBarres: propre,
        nom: prodLocal.nom,
        marque: prodLocal.marque,
        categorie: prodLocal.categorie,
        quantiteTexte: prodLocal.uniteParDefaut,
      },
    };
  }

  // 2. Ensuite vérifier le cache Open Food Facts IndexedDB
  const cached = await localDb.cacheOpenFoodFacts.get(propre);
  if (cached) {
    return {
      found: true,
      fromCache: true,
      product: {
        codeBarres: cached.codeBarres,
        nom: cached.nom,
        marque: cached.marque,
        categorie: cached.categorie,
        quantiteTexte: cached.quantiteTexte,
      },
    };
  }

  // 3. RGPD : pas d'appel externe sans accord explicite
  if (!consentementOFF) {
    return {
      found: false,
      error: 'Consentement Open Food Facts désactivé : saisie manuelle utilisée.',
    };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      found: false,
      error: 'Mode hors ligne : le code-barres sera mémorisé localement après saisie.',
    };
  }

  try {
    const resp = await fetch(`/api/openfoodfacts/${encodeURIComponent(propre)}`);
    const data = (await resp.json()) as ResultatOpenFoodFacts & { error?: string };
    if (!resp.ok) {
      return { found: false, error: data.error || 'Erreur lors de la recherche Open Food Facts.' };
    }

    if (data.found && data.product) {
      await localDb.cacheOpenFoodFacts.put({
        ...data.product,
        cachedAt: new Date().toISOString(),
      });
    }
    return data;
  } catch {
    return {
      found: false,
      error: 'Impossible de joindre Open Food Facts. Encodez le produit manuellement.',
    };
  }
}

export async function genererSuggestionsRecettesIA(
  articlesActifs: Article[],
  filtres: FiltresRecette,
  consentementIA: boolean
): Promise<Recette[]> {
  if (!consentementIA) {
    throw new Error(
      'Activez d’abord votre consentement RGPD pour autoriser la génération de recettes par l’IA.'
    );
  }

  const consommables = articlesActifs
    .filter((a) => a.statut === 'actif' && a.quantite > 0)
    .map((a) => {
      const st = evaluerPeremption(a);
      return { article: a, statut: st };
    })
    .filter(({ statut }) => statut.estConsommable)
    .sort((a, b) => a.statut.prioriteTri - b.statut.prioriteTri);

  const stockResume = consommables.map(({ article, statut }) => ({
    nom: article.nom,
    quantite: article.quantite,
    unite: article.unite,
    joursRestants: statut.joursRestants,
    typeDate: article.typeDate,
  }));

  const resp = await fetch('/api/recipes/suggest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      consentementRGPD: true,
      stock: stockResume,
      filtres,
    }),
  });

  const payload = (await resp.json()) as {
    recettes?: Array<Omit<Recette, 'id' | 'source' | 'estFavorite' | 'updatedAt'>>;
    error?: string;
  };

  if (!resp.ok) {
    throw new Error(payload.error || 'Erreur lors de la génération des recettes.');
  }

  const now = new Date().toISOString();
  const nouvellesRecettes: Recette[] = (payload.recettes || []).map((r) => ({
    id: genererId('rec-ia'),
    titre: r.titre,
    description: r.description,
    source: 'ia',
    tempsPrepMin: Number(r.tempsPrepMin) || 20,
    personnes: Number(r.personnes) || filtres.personnes || 2,
    regimes: Array.isArray(r.regimes) ? r.regimes : [],
    ingredients: Array.isArray(r.ingredients) ? r.ingredients : [],
    etapes: Array.isArray(r.etapes) ? r.etapes : [],
    estFavorite: false,
    updatedAt: now,
  }));

  if (nouvellesRecettes.length > 0) {
    await localDb.recettes.bulkPut(nouvellesRecettes);
  }

  return nouvellesRecettes;
}
