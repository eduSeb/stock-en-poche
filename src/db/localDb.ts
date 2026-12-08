import Dexie, { type Table } from 'dexie';
import type {
  Article,
  CacheOpenFoodFacts,
  CourseManuelle,
  DonneesExport,
  Lieu,
  Menu,
  Mouvement,
  PreferencesUtilisateur,
  Produit,
  Recette,
  TypeDate,
  TypeMouvement,
} from '../types/models.ts';
import { creerDonneesInitiales } from '../data/seedData.ts';
import { calculerDureeJours } from '../services/expiration.ts';
import { correspondIngredientArticle, normaliserTexte } from '../services/recipesLogic.ts';

export class GardeMangerDB extends Dexie {
  lieux!: Table<Lieu, string>;
  produits!: Table<Produit, string>;
  articles!: Table<Article, string>;
  recettes!: Table<Recette, string>;
  menus!: Table<Menu, string>;
  mouvements!: Table<Mouvement, string>;
  coursesManuelles!: Table<CourseManuelle, string>;
  preferences!: Table<PreferencesUtilisateur, string>;
  cacheOpenFoodFacts!: Table<CacheOpenFoodFacts, string>;

  constructor(name = 'GardeMangerDB') {
    super(name);
    this.version(1).stores({
      lieux: 'id, ordre, nom',
      produits: 'id, codeBarres, nom, categorie, lieuParDefautId',
      articles: 'id, produitId, lieuId, categorie, statut, datePeremption',
      recettes: 'id, source, estFavorite, tempsPrepMin',
      menus: 'id, date, creneau, statut, recetteId',
      mouvements: 'id, articleId, produitId, type, dateMouvement',
      coursesManuelles: 'id, coche, source',
      preferences: 'id',
      cacheOpenFoodFacts: 'codeBarres, cachedAt',
    });
  }
}

export const localDb = new GardeMangerDB();

export function genererId(prefixe: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefixe}-${crypto.randomUUID()}`;
  }
  return `${prefixe}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export const PREFERENCES_DEFAUT: PreferencesUtilisateur = {
  id: 'default',
  theme: 'dark',
  notificationsActives: false,
  seuilsAlerteJours: [0, 1, 3],
  consentements: {
    openFoodFacts: false,
    recettesIA: false,
    syncCloud: false,
    dateMiseAJour: new Date().toISOString(),
  },
  derniereSync: null,
};

export async function initialiserBaseLocale(db: GardeMangerDB = localDb): Promise<void> {
  const prefExistante = await db.preferences.get('default');
  if (!prefExistante) {
    await db.preferences.put({
      ...PREFERENCES_DEFAUT,
      consentements: {
        ...PREFERENCES_DEFAUT.consentements,
        dateMiseAJour: new Date().toISOString(),
      },
    });
  }

  const lieuxCount = await db.lieux.count();
  if (lieuxCount === 0) {
    const seed = creerDonneesInitiales();
    await db.transaction(
      'rw',
      [db.lieux, db.produits, db.articles, db.recettes, db.mouvements],
      async () => {
        await db.lieux.bulkPut(seed.lieux);
        await db.produits.bulkPut(seed.produits);
        await db.articles.bulkPut(seed.articles);
        await db.recettes.bulkPut(seed.recettes);
        await db.mouvements.bulkPut(seed.mouvements);
      }
    );
  }
}

export interface AjoutArticleInput {
  nom: string;
  marque?: string;
  codeBarres?: string | null;
  categorie: string;
  quantite: number;
  unite: string;
  lieuId: string;
  typeDate: TypeDate;
  datePeremption: string;
  prixUnitaireEstime?: number;
  seuilMinimal?: number;
  produitId?: string;
  aujourdhui?: Date;
}

/**
 * Ajoute un article en stock, met à jour ou crée la fiche Produit associée,
 * mémorise la dernière durée de conservation utilisée pour ce produit,
 * et journalise un mouvement d'ajout.
 */
export async function ajouterArticleEtMemoriserDuree(
  input: AjoutArticleInput,
  db: GardeMangerDB = localDb
): Promise<{ article: Article; produit: Produit }> {
  const refDate = input.aujourdhui ?? new Date();
  const now = refDate.toISOString();
  const dureeJours = calculerDureeJours(input.datePeremption, refDate);
  const nomPropre = input.nom.trim();
  const marquePropre = (input.marque ?? '').trim();
  const codeBarresPropre = input.codeBarres?.trim() || null;

  let produitExistant: Produit | undefined;
  if (input.produitId) {
    produitExistant = await db.produits.get(input.produitId);
  }
  if (!produitExistant && codeBarresPropre) {
    produitExistant = await db.produits.where('codeBarres').equals(codeBarresPropre).first();
  }
  if (!produitExistant) {
    const tousProduits = await db.produits.toArray();
    const norm = normaliserTexte(nomPropre);
    produitExistant = tousProduits.find((p) => normaliserTexte(p.nom) === norm);
  }

  const produit: Produit = produitExistant
    ? {
        ...produitExistant,
        nom: nomPropre,
        marque: marquePropre || produitExistant.marque,
        codeBarres: codeBarresPropre ?? produitExistant.codeBarres,
        categorie: input.categorie,
        uniteParDefaut: input.unite,
        lieuParDefautId: input.lieuId,
        typeDateParDefaut: input.typeDate,
        derniereDureeJours: dureeJours,
        prixEstime:
          input.prixUnitaireEstime !== undefined
            ? input.prixUnitaireEstime
            : produitExistant.prixEstime,
        seuilMinimal:
          input.seuilMinimal !== undefined ? input.seuilMinimal : produitExistant.seuilMinimal,
        updatedAt: now,
      }
    : {
        id: genererId('prod'),
        codeBarres: codeBarresPropre,
        nom: nomPropre,
        marque: marquePropre,
        categorie: input.categorie,
        uniteParDefaut: input.unite,
        lieuParDefautId: input.lieuId,
        typeDateParDefaut: input.typeDate,
        derniereDureeJours: dureeJours,
        prixEstime: input.prixUnitaireEstime ?? 0,
        seuilMinimal: input.seuilMinimal ?? 0,
        updatedAt: now,
      };

  const article: Article = {
    id: genererId('art'),
    produitId: produit.id,
    nom: nomPropre,
    marque: marquePropre,
    categorie: input.categorie,
    lieuId: input.lieuId,
    quantite: Math.max(0.01, Number(input.quantite) || 1),
    unite: input.unite,
    typeDate: input.typeDate,
    datePeremption: input.datePeremption,
    prixUnitaireEstime: input.prixUnitaireEstime ?? produit.prixEstime ?? 0,
    statut: 'actif',
    creeLe: now,
    updatedAt: now,
  };

  const mouvement: Mouvement = {
    id: genererId('mvt'),
    articleId: article.id,
    produitId: produit.id,
    nomProduit: article.nom,
    type: 'ajout',
    quantite: article.quantite,
    unite: article.unite,
    valeurEstimee: Math.round(article.quantite * article.prixUnitaireEstime * 100) / 100,
    motif: null,
    dateMouvement: now,
  };

  await db.transaction('rw', [db.produits, db.articles, db.mouvements], async () => {
    await db.produits.put(produit);
    await db.articles.put(article);
    await db.mouvements.put(mouvement);
  });

  return { article, produit };
}

export async function ajusterQuantiteArticle(
  articleId: string,
  quantiteDelta: number,
  typeMouvement: TypeMouvement,
  motif: string | null = null,
  db: GardeMangerDB = localDb
): Promise<Article | null> {
  const article = await db.articles.get(articleId);
  if (!article) return null;

  const now = new Date().toISOString();
  const qteEffectivementRetiree =
    quantiteDelta < 0 ? Math.min(article.quantite, Math.abs(quantiteDelta)) : quantiteDelta;
  const nouvelleQte = Math.max(0, Math.round((article.quantite + quantiteDelta) * 100) / 100);

  const articleMaj: Article = {
    ...article,
    quantite: nouvelleQte,
    statut: nouvelleQte <= 0 ? 'epuise' : 'actif',
    updatedAt: now,
  };

  const mouvement: Mouvement = {
    id: genererId('mvt'),
    articleId: article.id,
    produitId: article.produitId,
    nomProduit: article.nom,
    type: typeMouvement,
    quantite: Math.abs(qteEffectivementRetiree),
    unite: article.unite,
    valeurEstimee:
      Math.round(Math.abs(qteEffectivementRetiree) * (article.prixUnitaireEstime || 0) * 100) / 100,
    motif,
    dateMouvement: now,
  };

  await db.transaction('rw', [db.articles, db.mouvements], async () => {
    await db.articles.put(articleMaj);
    if (Math.abs(qteEffectivementRetiree) > 0) {
      await db.mouvements.put(mouvement);
    }
  });

  return articleMaj;
}

export async function cloturerArticle(
  articleId: string,
  type: 'consomme' | 'jete',
  motif: string | null = null,
  db: GardeMangerDB = localDb
): Promise<Article | null> {
  const article = await db.articles.get(articleId);
  if (!article) return null;
  return ajusterQuantiteArticle(articleId, -article.quantite, type, motif, db);
}

/**
 * Valide un repas du planificateur 7 jours et décrémente automatiquement
 * les articles correspondants en commençant par les dates les plus proches.
 */
export async function validerRepasEtDecrementerStock(
  menuId: string,
  db: GardeMangerDB = localDb
): Promise<{ menu: Menu; articlesModifies: number }> {
  const menu = await db.menus.get(menuId);
  if (!menu) {
    throw new Error('Repas introuvable dans le planificateur.');
  }
  if (menu.statut === 'valide') {
    return { menu, articlesModifies: 0 };
  }

  const now = new Date().toISOString();
  let articlesModifies = 0;

  if (menu.recetteId) {
    const recette = await db.recettes.get(menu.recetteId);
    if (recette) {
      const facteurPortions = recette.personnes > 0 ? menu.personnes / recette.personnes : 1;
      const articlesActifs = (
        await db.articles.where('statut').equals('actif').toArray()
      ).sort((a, b) => a.datePeremption.localeCompare(b.datePeremption));

      for (const ing of recette.ingredients) {
        let besoin = Math.round(ing.quantite * facteurPortions * 100) / 100;
        if (besoin <= 0) continue;

        const candidats = articlesActifs.filter(
          (a) => a.quantite > 0 && correspondIngredientArticle(ing.nom, a.nom)
        );

        for (const art of candidats) {
          if (besoin <= 0) break;
          // Si les unités correspondent, on déduit exactement ; sinon on retire 1 unité symbolique max
          const memeUnite = normaliserTexte(art.unite) === normaliserTexte(ing.unite);
          const aRetirer = memeUnite
            ? Math.min(art.quantite, besoin)
            : Math.min(art.quantite, 1);

          if (aRetirer > 0) {
            await ajusterQuantiteArticle(
              art.id,
              -aRetirer,
              'repas',
              `Repas : ${recette.titre}`,
              db
            );
            art.quantite = Math.max(0, art.quantite - aRetirer);
            besoin = memeUnite ? Math.max(0, besoin - aRetirer) : 0;
            articlesModifies++;
          }
        }
      }
    }
  }

  const menuValide: Menu = {
    ...menu,
    statut: 'valide',
    valideLe: now,
    updatedAt: now,
  };
  await db.menus.put(menuValide);

  return { menu: menuValide, articlesModifies };
}

export async function exporterSauvegardeJSON(
  db: GardeMangerDB = localDb
): Promise<DonneesExport> {
  const [lieux, produits, articles, recettes, menus, mouvements, coursesManuelles] =
    await Promise.all([
      db.lieux.toArray(),
      db.produits.toArray(),
      db.articles.toArray(),
      db.recettes.toArray(),
      db.menus.toArray(),
      db.mouvements.toArray(),
      db.coursesManuelles.toArray(),
    ]);

  return {
    version: 1,
    exporteLe: new Date().toISOString(),
    lieux,
    produits,
    articles,
    recettes,
    menus,
    mouvements,
    coursesManuelles,
  };
}

export async function importerSauvegardeJSON(
  donnees: DonneesExport,
  db: GardeMangerDB = localDb
): Promise<void> {
  if (!donnees || !Array.isArray(donnees.lieux) || !Array.isArray(donnees.articles)) {
    throw new Error('Fichier de sauvegarde Garde-Manger invalide.');
  }

  await db.transaction(
    'rw',
    [
      db.lieux,
      db.produits,
      db.articles,
      db.recettes,
      db.menus,
      db.mouvements,
      db.coursesManuelles,
    ],
    async () => {
      if (donnees.lieux.length) await db.lieux.bulkPut(donnees.lieux);
      if (donnees.produits?.length) await db.produits.bulkPut(donnees.produits);
      if (donnees.articles.length) await db.articles.bulkPut(donnees.articles);
      if (donnees.recettes?.length) await db.recettes.bulkPut(donnees.recettes);
      if (donnees.menus?.length) await db.menus.bulkPut(donnees.menus);
      if (donnees.mouvements?.length) await db.mouvements.bulkPut(donnees.mouvements);
      if (donnees.coursesManuelles?.length) {
        await db.coursesManuelles.bulkPut(donnees.coursesManuelles);
      }
    }
  );
}
