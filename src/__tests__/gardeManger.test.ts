import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  ajouterJours,
  evaluerPeremption,
  filtrerAlertesNotifications,
  trierArticlesParUrgence,
} from '../services/expiration.ts';
import {
  calculerArticlesACommander,
  calculerStatsTableauBord,
  evaluerCorrespondanceRecette,
  trierRecettesParStockEtUrgence,
} from '../services/recipesLogic.ts';
import {
  ajouterArticleEtMemoriserDuree,
  GardeMangerDB,
  validerRepasEtDecrementerStock,
} from '../db/localDb.ts';
import type { Article, Produit, Recette } from '../types/models.ts';

describe('Garde-Manger — 1. Ajout d’un article et mémorisation de durée', () => {
  it('crée l’article, mémorise la dernière durée de conservation sur le produit et journalise le mouvement', async () => {
    const dbTest = new GardeMangerDB(`test-ajout-${Date.now()}`);
    const refDate = new Date(2026, 11, 7); // 7 déc. 2026
    const datePeremption = ajouterJours(refDate, 14);

    const { article, produit } = await ajouterArticleEtMemoriserDuree(
      {
        nom: 'Yaourt grec nature',
        marque: 'Boni',
        codeBarres: '5400141999999',
        categorie: 'Produits laitiers & Œufs',
        quantite: 4,
        unite: 'pot',
        lieuId: 'lieu-frigo',
        typeDate: 'DLC',
        datePeremption,
        prixUnitaireEstime: 0.75,
        seuilMinimal: 2,
        aujourdhui: refDate,
      },
      dbTest
    );

    expect(article.nom).toBe('Yaourt grec nature');
    expect(article.quantite).toBe(4);
    expect(produit.derniereDureeJours).toBe(14);
    expect(produit.codeBarres).toBe('5400141999999');

    const mouvements = await dbTest.mouvements.toArray();
    expect(mouvements).toHaveLength(1);
    expect(mouvements[0].type).toBe('ajout');
    expect(mouvements[0].valeurEstimee).toBe(3);

    // Un second ajout du même code-barres met à jour la durée mémorisée
    const { produit: produitMaj } = await ajouterArticleEtMemoriserDuree(
      {
        nom: 'Yaourt grec nature',
        codeBarres: '5400141999999',
        categorie: 'Produits laitiers & Œufs',
        quantite: 2,
        unite: 'pot',
        lieuId: 'lieu-frigo',
        typeDate: 'DLC',
        datePeremption: ajouterJours(refDate, 21),
        aujourdhui: refDate,
      },
      dbTest
    );

    expect(produitMaj.id).toBe(produit.id);
    expect(produitMaj.derniereDureeJours).toBe(21);
    await dbTest.delete();
  });
});

describe('Garde-Manger — 2. Calcul des alertes DLC vs DDM', () => {
  const refDate = new Date(2026, 11, 7);

  it('marque une DLC dépassée en rouge « À jeter » et non consommable', () => {
    const res = evaluerPeremption(
      { typeDate: 'DLC', datePeremption: ajouterJours(refDate, -1) },
      refDate
    );
    expect(res.niveau).toBe('rouge');
    expect(res.code).toBe('dlc_depassee');
    expect(res.estConsommable).toBe(false);
    expect(res.libelle).toContain('À jeter');
  });

  it('marque une DDM dépassée en orange « À consommer en priorité » sans danger', () => {
    const res = evaluerPeremption(
      { typeDate: 'DDM', datePeremption: ajouterJours(refDate, -5) },
      refDate
    );
    expect(res.niveau).toBe('orange');
    expect(res.code).toBe('ddm_depassee');
    expect(res.estConsommable).toBe(true);
    expect(res.libelle).toContain('À consommer en priorité');
  });

  it('trie les articles par ordre strict d’urgence et filtre les seuils de notifications', () => {
    const base: Omit<Article, 'id' | 'nom' | 'typeDate' | 'datePeremption'> = {
      produitId: 'p1',
      marque: '',
      categorie: 'Autre',
      lieuId: 'lieu-frigo',
      quantite: 1,
      unite: 'pièce',
      prixUnitaireEstime: 2,
      statut: 'actif',
      creeLe: refDate.toISOString(),
      updatedAt: refDate.toISOString(),
    };

    const liste: Article[] = [
      { ...base, id: 'frais', nom: 'Pâtes', typeDate: 'DDM', datePeremption: ajouterJours(refDate, 60) },
      { ...base, id: 'ddm-old', nom: 'Lait UHT', typeDate: 'DDM', datePeremption: ajouterJours(refDate, -2) },
      { ...base, id: 'dlc-old', nom: 'Poulet', typeDate: 'DLC', datePeremption: ajouterJours(refDate, -1) },
      { ...base, id: 'dlc-j1', nom: 'Jambon', typeDate: 'DLC', datePeremption: ajouterJours(refDate, 1) },
    ];

    const tries = trierArticlesParUrgence(liste, refDate);
    expect(tries.map((t) => t.article.id)).toEqual(['dlc-old', 'dlc-j1', 'ddm-old', 'frais']);

    const alertes = filtrerAlertesNotifications(liste, [0, 1, 3], refDate);
    expect(alertes.map((a) => a.article.id)).toEqual(['dlc-old', 'dlc-j1', 'ddm-old']);
  });
});

describe('Garde-Manger — 3. Suggestions de menus, correspondance et décrémentation', () => {
  const refDate = new Date(2026, 11, 7);

  it('calcule le taux de correspondance, priorise les produits proches de péremption et exclut les DLC dépassées', () => {
    const stock: Article[] = [
      {
        id: 'a1',
        produitId: 'p1',
        nom: 'Chicons',
        marque: '',
        categorie: 'Fruits & Légumes',
        lieuId: 'lieu-frigo',
        quantite: 4,
        unite: 'pièce',
        typeDate: 'DLC',
        datePeremption: ajouterJours(refDate, 1), // urgent
        prixUnitaireEstime: 0.5,
        statut: 'actif',
        creeLe: refDate.toISOString(),
        updatedAt: refDate.toISOString(),
      },
      {
        id: 'a2',
        produitId: 'p2',
        nom: 'Fromage râpé',
        marque: '',
        categorie: 'Produits laitiers & Œufs',
        lieuId: 'lieu-frigo',
        quantite: 200,
        unite: 'g',
        typeDate: 'DLC',
        datePeremption: ajouterJours(refDate, 4),
        prixUnitaireEstime: 0.01,
        statut: 'actif',
        creeLe: refDate.toISOString(),
        updatedAt: refDate.toISOString(),
      },
      {
        id: 'a3',
        produitId: 'p3',
        nom: 'Jambon cuit',
        marque: '',
        categorie: 'Viandes & Poissons',
        lieuId: 'lieu-frigo',
        quantite: 4,
        unite: 'tranche',
        typeDate: 'DLC',
        datePeremption: ajouterJours(refDate, -2), // DLC dépassée -> ne doit PAS compter disponible
        prixUnitaireEstime: 0.7,
        statut: 'actif',
        creeLe: refDate.toISOString(),
        updatedAt: refDate.toISOString(),
      },
    ];

    const recette: Recette = {
      id: 'rec-1',
      titre: 'Gratin de chicons',
      description: 'Classique',
      source: 'locale',
      tempsPrepMin: 35,
      personnes: 2,
      regimes: [],
      ingredients: [
        { nom: 'Chicons', quantite: 4, unite: 'pièce' },
        { nom: 'Fromage râpé', quantite: 100, unite: 'g' },
        { nom: 'Jambon cuit', quantite: 4, unite: 'tranche' },
        { nom: 'Beurre', quantite: 30, unite: 'g' },
      ],
      etapes: ['Cuire et gratiner.'],
      estFavorite: false,
      updatedAt: refDate.toISOString(),
    };

    const match = evaluerCorrespondanceRecette(recette, stock, refDate);
    expect(match.disponiblesCount).toBe(2);
    expect(match.totalCount).toBe(4);
    expect(match.libelleCorrespondance).toBe('2 ingrédients sur 4 disponibles');
    expect(match.ingredientsManquants.map((i) => i.nom)).toEqual(['Jambon cuit', 'Beurre']);
    expect(match.ingredientsUrgentsUtilises).toContain('Chicons');

    const filtresTemps = trierRecettesParStockEtUrgence([recette], stock, { tempsMaxMin: 20 }, refDate);
    expect(filtresTemps).toHaveLength(0);
  });

  it('décrémente automatiquement le stock lorsqu’un repas planifié est validé', async () => {
    const dbTest = new GardeMangerDB(`test-menu-${Date.now()}`);
    const now = refDate.toISOString();

    await dbTest.articles.put({
      id: 'art-oeufs',
      produitId: 'prod-oeufs',
      nom: 'Œufs frais',
      marque: '',
      categorie: 'Produits laitiers & Œufs',
      lieuId: 'lieu-frigo',
      quantite: 6,
      unite: 'pièce',
      typeDate: 'DDM',
      datePeremption: ajouterJours(refDate, 10),
      prixUnitaireEstime: 0.35,
      statut: 'actif',
      creeLe: now,
      updatedAt: now,
    });

    await dbTest.recettes.put({
      id: 'rec-omelette',
      titre: 'Omelette simple',
      description: 'Rapide',
      source: 'locale',
      tempsPrepMin: 10,
      personnes: 2,
      regimes: ['vegetarien'],
      ingredients: [{ nom: 'Œufs frais', quantite: 4, unite: 'pièce' }],
      etapes: ['Cuire les œufs.'],
      estFavorite: false,
      updatedAt: now,
    });

    await dbTest.menus.put({
      id: 'menu-1',
      date: ajouterJours(refDate, 0),
      creneau: 'soir',
      recetteId: 'rec-omelette',
      titreLibre: 'Omelette simple',
      personnes: 2,
      statut: 'planifie',
      valideLe: null,
      updatedAt: now,
    });

    const { menu, articlesModifies } = await validerRepasEtDecrementerStock('menu-1', dbTest);
    expect(menu.statut).toBe('valide');
    expect(articlesModifies).toBe(1);

    const artMaj = await dbTest.articles.get('art-oeufs');
    expect(artMaj?.quantite).toBe(2);

    // Vérifie aussi la liste de courses automatique sous seuil et les stats tableau de bord
    const produits: Produit[] = [
      {
        id: 'prod-oeufs',
        codeBarres: null,
        nom: 'Œufs frais',
        marque: '',
        categorie: 'Produits laitiers & Œufs',
        uniteParDefaut: 'pièce',
        lieuParDefautId: 'lieu-frigo',
        typeDateParDefaut: 'DDM',
        derniereDureeJours: 14,
        prixEstime: 0.35,
        seuilMinimal: 6,
        updatedAt: now,
      },
    ];
    const courses = calculerArticlesACommander(produits, artMaj ? [artMaj] : [], []);
    expect(courses).toHaveLength(1);
    expect(courses[0].quantiteManquante).toBe(4);

    const mouvements = await dbTest.mouvements.toArray();
    const stats = calculerStatsTableauBord(artMaj ? [artMaj] : [], mouvements, refDate);
    expect(stats.valeurConsommeeMois).toBeCloseTo(1.4, 2);
    expect(stats.tauxGaspillageMensuel).toBe(0);

    await dbTest.delete();
  });
});
