export type TypeDate = 'DLC' | 'DDM';

export type StatutArticle = 'actif' | 'epuise';

export type TypeMouvement = 'ajout' | 'consomme' | 'jete' | 'repas';

export type CreneauMenu = 'midi' | 'soir';

export type StatutMenu = 'planifie' | 'valide';

export type NiveauUrgence = 'rouge' | 'orange' | 'vert';

export type CodePeremption =
  | 'dlc_depassee'
  | 'urgent'
  | 'ddm_depassee'
  | 'bientot'
  | 'semaine'
  | 'frais';

export interface Lieu {
  id: string;
  nom: string;
  icone: string;
  couleur: string;
  ordre: number;
  estParDefaut: boolean;
  updatedAt: string;
}

export interface Produit {
  id: string;
  codeBarres: string | null;
  nom: string;
  marque: string;
  categorie: string;
  uniteParDefaut: string;
  lieuParDefautId: string;
  typeDateParDefaut: TypeDate;
  derniereDureeJours: number;
  prixEstime: number;
  seuilMinimal: number;
  updatedAt: string;
}

export interface Article {
  id: string;
  produitId: string;
  nom: string;
  marque: string;
  categorie: string;
  lieuId: string;
  quantite: number;
  unite: string;
  typeDate: TypeDate;
  datePeremption: string; // YYYY-MM-DD
  prixUnitaireEstime: number;
  statut: StatutArticle;
  creeLe: string;
  updatedAt: string;
}

export interface IngredientRecette {
  nom: string;
  quantite: number;
  unite: string;
}

export interface Recette {
  id: string;
  titre: string;
  description: string;
  source: 'ia' | 'locale';
  tempsPrepMin: number;
  personnes: number;
  regimes: string[];
  ingredients: IngredientRecette[];
  etapes: string[];
  estFavorite: boolean;
  updatedAt: string;
}

export interface Menu {
  id: string;
  date: string; // YYYY-MM-DD
  creneau: CreneauMenu;
  recetteId: string | null;
  titreLibre: string;
  personnes: number;
  statut: StatutMenu;
  valideLe: string | null;
  updatedAt: string;
}

export interface Mouvement {
  id: string;
  articleId: string;
  produitId: string;
  nomProduit: string;
  type: TypeMouvement;
  quantite: number;
  unite: string;
  valeurEstimee: number;
  motif: string | null;
  dateMouvement: string;
}

export interface CourseManuelle {
  id: string;
  nom: string;
  quantite: number;
  unite: string;
  categorie: string;
  coche: boolean;
  source: 'manuel' | 'recette';
  updatedAt: string;
}

export interface CacheOpenFoodFacts {
  codeBarres: string;
  nom: string;
  marque: string;
  categorie: string;
  quantiteTexte: string;
  cachedAt: string;
}

export interface ConsentementsRGPD {
  openFoodFacts: boolean;
  recettesIA: boolean;
  syncCloud: boolean;
  dateMiseAJour: string;
}

export interface PreferencesUtilisateur {
  id: string; // singleton 'default'
  theme: 'dark' | 'light';
  notificationsActives: boolean;
  seuilsAlerteJours: number[]; // ex: [0, 1, 3, 7]
  consentements: ConsentementsRGPD;
  derniereSync: string | null;
}

export interface StatutPeremption {
  joursRestants: number;
  niveau: NiveauUrgence;
  code: CodePeremption;
  libelle: string;
  descriptionAction: string;
  prioriteTri: number;
  estConsommable: boolean;
}

export interface FiltresRecette {
  tempsMaxMin: number | null;
  regimes: string[];
  personnes: number;
}

export interface ResultatCorrespondanceRecette {
  recette: Recette;
  disponiblesCount: number;
  totalCount: number;
  ratio: number;
  libelleCorrespondance: string;
  ingredientsDisponibles: IngredientRecette[];
  ingredientsManquants: IngredientRecette[];
  ingredientsUrgentsUtilises: string[];
  scorePriorite: number;
}

export interface ArticleCourseCalcule {
  id: string;
  nom: string;
  quantiteManquante: number;
  unite: string;
  categorie: string;
  origine: 'seuil' | 'recette' | 'manuel';
  coche: boolean;
  produitId?: string;
}

export interface StatsTableauBord {
  aConsommerSemaineCount: number;
  dlcDepasseeCount: number;
  ddmDepasseeCount: number;
  totalArticlesActifs: number;
  valeurTotaleStock: number;
  tauxGaspillageMensuel: number;
  valeurJeteeMois: number;
  valeurConsommeeMois: number;
  quantiteJeteeMois: number;
  quantiteConsommeeMois: number;
}

export interface DonneesExport {
  version: number;
  exporteLe: string;
  lieux: Lieu[];
  produits: Produit[];
  articles: Article[];
  recettes: Recette[];
  menus: Menu[];
  mouvements: Mouvement[];
  coursesManuelles: CourseManuelle[];
}

export const CATEGORIES_ALIMENTS = [
  'Fruits & Légumes',
  'Produits laitiers & Œufs',
  'Viandes & Poissons',
  'Pâtes et riz',
  'Légumineuses sèches',
  'Épicerie salée',
  'Épicerie sucrée',
  'Surgelés',
  'Boissons',
  'Boulangerie',
  'Sauces & Condiments',
  'Plats préparés',
  'Autre',
] as const;

export const UNITES_COURANTES = [
  'pièce',
  'g',
  'kg',
  'ml',
  'L',
  'boîte',
  'paquet',
  'sachet',
  'pot',
  'bouteille',
  'tranche',
] as const;

export const REGIMES_DISPONIBLES = [
  { id: 'vegetarien', label: 'Végétarien' },
  { id: 'vegetalien', label: 'Végétalien' },
  { id: 'sans-gluten', label: 'Sans gluten' },
  { id: 'sans-lactose', label: 'Sans lactose' },
  { id: 'sans-arachides', label: 'Sans arachides / noix' },
] as const;

export const SEUILS_NOTIFICATIONS_DISPONIBLES = [
  { jours: 0, label: 'Jour J' },
  { jours: 1, label: 'J-1' },
  { jours: 3, label: 'J-3' },
  { jours: 7, label: 'J-7' },
] as const;

export const MOTIFS_GASPILLAGE = [
  'DLC dépassée',
  'Oublié au fond du frigo',
  'Aspect ou odeur altérés',
  'Portion trop grande',
  'Autre',
] as const;
