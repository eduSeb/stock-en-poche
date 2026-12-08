import type {
  Article,
  ArticleCourseCalcule,
  CourseManuelle,
  FiltresRecette,
  IngredientRecette,
  Mouvement,
  Produit,
  Recette,
  ResultatCorrespondanceRecette,
  StatsTableauBord,
} from '../types/models.ts';
import { evaluerPeremption } from './expiration.ts';

const MOTS_VIDES = new Set([
  'de',
  'du',
  'des',
  'd',
  'la',
  'le',
  'les',
  'l',
  'au',
  'aux',
  'a',
  'en',
  'et',
  'frais',
  'fraiche',
  'bio',
  'entier',
  'entiere',
  'demi',
  'ecreme',
]);

export function normaliserTexte(texte: string): string {
  return texte
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extraireMotsSignificatifs(texte: string): string[] {
  return normaliserTexte(texte)
    .split(' ')
    .filter((w) => w.length > 1 && !MOTS_VIDES.has(w))
    .map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w));
}

export function correspondIngredientArticle(
  nomIngredient: string,
  nomArticle: string
): boolean {
  const ingNorm = normaliserTexte(nomIngredient);
  const artNorm = normaliserTexte(nomArticle);
  if (!ingNorm || !artNorm) return false;
  if (artNorm.includes(ingNorm) || ingNorm.includes(artNorm)) return true;

  const motsIng = extraireMotsSignificatifs(nomIngredient);
  const motsArt = extraireMotsSignificatifs(nomArticle);
  if (!motsIng.length || !motsArt.length) return false;

  const communs = motsIng.filter((m) =>
    motsArt.some((a) => a === m || (a.length >= 4 && m.length >= 4 && (a.startsWith(m) || m.startsWith(a))))
  );
  return communs.length >= Math.min(motsIng.length, 1) && communs.length / motsIng.length >= 0.5;
}

export function evaluerCorrespondanceRecette(
  recette: Recette,
  articlesActifs: Article[],
  aujourdhui: Date = new Date()
): ResultatCorrespondanceRecette {
  const stockConsommable = articlesActifs.filter((a) => {
    if (a.statut !== 'actif' || a.quantite <= 0) return false;
    const statut = evaluerPeremption(a, aujourdhui);
    return statut.estConsommable;
  });

  const ingredientsDisponibles: IngredientRecette[] = [];
  const ingredientsManquants: IngredientRecette[] = [];
  const ingredientsUrgentsUtilises: string[] = [];
  let scoreUrgence = 0;

  for (const ing of recette.ingredients) {
    const correspondances = stockConsommable.filter((art) =>
      correspondIngredientArticle(ing.nom, art.nom)
    );

    if (correspondances.length > 0) {
      ingredientsDisponibles.push(ing);
      // Vérifie si l'un des articles correspondants est proche de la péremption
      let meilleurBonus = 0;
      for (const art of correspondances) {
        const st = evaluerPeremption(art, aujourdhui);
        if (st.code === 'urgent') meilleurBonus = Math.max(meilleurBonus, 40);
        else if (st.code === 'ddm_depassee') meilleurBonus = Math.max(meilleurBonus, 35);
        else if (st.code === 'bientot') meilleurBonus = Math.max(meilleurBonus, 25);
        else if (st.code === 'semaine') meilleurBonus = Math.max(meilleurBonus, 15);
      }
      if (meilleurBonus > 0) {
        scoreUrgence += meilleurBonus;
        ingredientsUrgentsUtilises.push(ing.nom);
      }
    } else {
      ingredientsManquants.push(ing);
    }
  }

  const totalCount = recette.ingredients.length;
  const disponiblesCount = ingredientsDisponibles.length;
  const ratio = totalCount > 0 ? disponiblesCount / totalCount : 0;
  const scorePriorite = Math.round(ratio * 100 + scoreUrgence);

  return {
    recette,
    disponiblesCount,
    totalCount,
    ratio,
    libelleCorrespondance: `${disponiblesCount} ingrédient${disponiblesCount > 1 ? 's' : ''} sur ${totalCount} disponible${disponiblesCount > 1 ? 's' : ''}`,
    ingredientsDisponibles,
    ingredientsManquants,
    ingredientsUrgentsUtilises,
    scorePriorite,
  };
}

export function trierRecettesParStockEtUrgence(
  recettes: Recette[],
  articlesActifs: Article[],
  filtres?: Partial<FiltresRecette>,
  aujourdhui: Date = new Date()
): ResultatCorrespondanceRecette[] {
  const filtrees = recettes.filter((r) => {
    if (filtres?.tempsMaxMin && r.tempsPrepMin > filtres.tempsMaxMin) {
      return false;
    }
    if (filtres?.regimes && filtres.regimes.length > 0) {
      const regimesRecette = r.regimes.map((rg) => normaliserTexte(rg));
      for (const req of filtres.regimes) {
        if (!regimesRecette.includes(normaliserTexte(req))) {
          return false;
        }
      }
    }
    return true;
  });

  return filtrees
    .map((r) => evaluerCorrespondanceRecette(r, articlesActifs, aujourdhui))
    .sort((a, b) => {
      if (b.scorePriorite !== a.scorePriorite) {
        return b.scorePriorite - a.scorePriorite;
      }
      return b.ratio - a.ratio;
    });
}

export function calculerArticlesACommander(
  produits: Produit[],
  articlesActifs: Article[],
  coursesManuelles: CourseManuelle[]
): ArticleCourseCalcule[] {
  const resultat: ArticleCourseCalcule[] = [];

  // 1. Produits sous seuil minimal
  for (const prod of produits) {
    if (!prod.seuilMinimal || prod.seuilMinimal <= 0) continue;
    const totalEnStock = articlesActifs
      .filter((a) => a.produitId === prod.id && a.statut === 'actif' && a.quantite > 0)
      .reduce((sum, a) => sum + a.quantite, 0);

    if (totalEnStock < prod.seuilMinimal) {
      const manquant = Math.max(1, Math.ceil(prod.seuilMinimal - totalEnStock));
      resultat.push({
        id: `seuil-${prod.id}`,
        nom: prod.nom,
        quantiteManquante: manquant,
        unite: prod.uniteParDefaut,
        categorie: prod.categorie,
        origine: 'seuil',
        coche: false,
        produitId: prod.id,
      });
    }
  }

  // 2. Ajouts manuels & ingrédients manquants de recettes
  for (const item of coursesManuelles) {
    resultat.push({
      id: item.id,
      nom: item.nom,
      quantiteManquante: item.quantite,
      unite: item.unite,
      categorie: item.categorie,
      origine: item.source === 'recette' ? 'recette' : 'manuel',
      coche: item.coche,
    });
  }

  return resultat;
}

export function calculerStatsTableauBord(
  articlesActifs: Article[],
  mouvements: Mouvement[],
  aujourdhui: Date = new Date()
): StatsTableauBord {
  let aConsommerSemaineCount = 0;
  let dlcDepasseeCount = 0;
  let ddmDepasseeCount = 0;
  let valeurTotaleStock = 0;

  const actifs = articlesActifs.filter((a) => a.statut === 'actif' && a.quantite > 0);
  for (const article of actifs) {
    const st = evaluerPeremption(article, aujourdhui);
    if (st.code === 'dlc_depassee') {
      dlcDepasseeCount++;
    } else if (st.code === 'ddm_depassee') {
      ddmDepasseeCount++;
      aConsommerSemaineCount++;
    } else if (st.joursRestants <= 7) {
      aConsommerSemaineCount++;
    }
    valeurTotaleStock += article.quantite * (article.prixUnitaireEstime || 0);
  }

  const moisCourant = aujourdhui.getMonth();
  const anneeCourante = aujourdhui.getFullYear();

  let quantiteJeteeMois = 0;
  let quantiteConsommeeMois = 0;
  let valeurJeteeMois = 0;
  let valeurConsommeeMois = 0;

  for (const m of mouvements) {
    const dt = new Date(m.dateMouvement);
    if (dt.getMonth() !== moisCourant || dt.getFullYear() !== anneeCourante) {
      continue;
    }
    if (m.type === 'jete') {
      quantiteJeteeMois += m.quantite;
      valeurJeteeMois += m.valeurEstimee || 0;
    } else if (m.type === 'consomme' || m.type === 'repas') {
      quantiteConsommeeMois += m.quantite;
      valeurConsommeeMois += m.valeurEstimee || 0;
    }
  }

  const totalSorties = quantiteJeteeMois + quantiteConsommeeMois;
  const tauxGaspillageMensuel =
    totalSorties > 0 ? Math.round((quantiteJeteeMois / totalSorties) * 1000) / 10 : 0;

  return {
    aConsommerSemaineCount,
    dlcDepasseeCount,
    ddmDepasseeCount,
    totalArticlesActifs: actifs.length,
    valeurTotaleStock: Math.round(valeurTotaleStock * 100) / 100,
    tauxGaspillageMensuel,
    valeurJeteeMois: Math.round(valeurJeteeMois * 100) / 100,
    valeurConsommeeMois: Math.round(valeurConsommeeMois * 100) / 100,
    quantiteJeteeMois,
    quantiteConsommeeMois,
  };
}
