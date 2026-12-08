import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const lieux = pgTable('lieux', {
  id: text('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  nom: text('nom').notNull(),
  icone: text('icone').notNull().default('box'),
  couleur: text('couleur').notNull().default('#5CA47B'),
  ordre: integer('ordre').notNull().default(0),
  estParDefaut: boolean('est_par_defaut').notNull().default(false),
  updatedAt: text('updated_at').notNull(),
});

export const produits = pgTable('produits', {
  id: text('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  codeBarres: text('code_barres'),
  nom: text('nom').notNull(),
  marque: text('marque').notNull().default(''),
  categorie: text('categorie').notNull().default('Autre'),
  uniteParDefaut: text('unite_par_defaut').notNull().default('pièce'),
  lieuParDefautId: text('lieu_par_defaut_id').notNull(),
  typeDateParDefaut: text('type_date_par_defaut').notNull().default('DLC'),
  derniereDureeJours: integer('derniere_duree_jours').notNull().default(7),
  prixEstime: doublePrecision('prix_estime').notNull().default(0),
  seuilMinimal: doublePrecision('seuil_minimal').notNull().default(0),
  updatedAt: text('updated_at').notNull(),
});

export const articles = pgTable('articles', {
  id: text('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  produitId: text('produit_id').notNull(),
  nom: text('nom').notNull(),
  marque: text('marque').notNull().default(''),
  categorie: text('categorie').notNull().default('Autre'),
  lieuId: text('lieu_id').notNull(),
  quantite: doublePrecision('quantite').notNull().default(1),
  unite: text('unite').notNull().default('pièce'),
  typeDate: text('type_date').notNull().default('DLC'),
  datePeremption: text('date_peremption').notNull(),
  prixUnitaireEstime: doublePrecision('prix_unitaire_estime').notNull().default(0),
  statut: text('statut').notNull().default('actif'),
  creeLe: text('cree_le').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const recettes = pgTable('recettes', {
  id: text('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  titre: text('titre').notNull(),
  description: text('description').notNull().default(''),
  source: text('source').notNull().default('locale'),
  tempsPrepMin: integer('temps_prep_min').notNull().default(20),
  personnes: integer('personnes').notNull().default(2),
  regimes: jsonb('regimes').$type<string[]>().notNull().default([]),
  ingredients: jsonb('ingredients')
    .$type<Array<{ nom: string; quantite: number; unite: string }>>()
    .notNull()
    .default([]),
  etapes: jsonb('etapes').$type<string[]>().notNull().default([]),
  estFavorite: boolean('est_favorite').notNull().default(false),
  updatedAt: text('updated_at').notNull(),
});

export const menus = pgTable('menus', {
  id: text('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  date: text('date').notNull(),
  creneau: text('creneau').notNull(),
  recetteId: text('recette_id'),
  titreLibre: text('titre_libre').notNull().default(''),
  personnes: integer('personnes').notNull().default(2),
  statut: text('statut').notNull().default('planifie'),
  valideLe: text('valide_le'),
  updatedAt: text('updated_at').notNull(),
});

export const mouvements = pgTable('mouvements', {
  id: text('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  articleId: text('article_id').notNull(),
  produitId: text('produit_id').notNull(),
  nomProduit: text('nom_produit').notNull(),
  type: text('type').notNull(),
  quantite: doublePrecision('quantite').notNull(),
  unite: text('unite').notNull(),
  valeurEstimee: doublePrecision('valeur_estimee').notNull().default(0),
  motif: text('motif'),
  dateMouvement: text('date_mouvement').notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  lieux: many(lieux),
  produits: many(produits),
  articles: many(articles),
  recettes: many(recettes),
  menus: many(menus),
  mouvements: many(mouvements),
}));
