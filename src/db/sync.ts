import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  articles,
  lieux,
  menus,
  mouvements,
  produits,
  recettes,
  users,
} from './schema.ts';
import type {
  Article,
  Lieu,
  Menu,
  Mouvement,
  Produit,
  Recette,
} from '../types/models.ts';

export interface SyncSnapshotPayload {
  lieux: Lieu[];
  produits: Produit[];
  articles: Article[];
  recettes: Recette[];
  menus: Menu[];
  mouvements: Mouvement[];
}

export async function getOrCreateUser(uid: string, email: string) {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Échec getOrCreateUser:', error);
    throw new Error('Impossible d’initialiser le profil utilisateur en base.', { cause: error });
  }
}

export async function pullUserSnapshot(uid: string): Promise<SyncSnapshotPayload> {
  try {
    const [
      userLieux,
      userProduits,
      userArticles,
      userRecettes,
      userMenus,
      userMouvements,
    ] = await Promise.all([
      db.select().from(lieux).where(eq(lieux.userUid, uid)),
      db.select().from(produits).where(eq(produits.userUid, uid)),
      db.select().from(articles).where(eq(articles.userUid, uid)),
      db.select().from(recettes).where(eq(recettes.userUid, uid)),
      db.select().from(menus).where(eq(menus.userUid, uid)),
      db.select().from(mouvements).where(eq(mouvements.userUid, uid)),
    ]);

    return {
      lieux: userLieux.map(({ userUid: _u, ...rest }) => rest),
      produits: userProduits.map(({ userUid: _u, ...rest }) => ({
        ...rest,
        typeDateParDefaut: rest.typeDateParDefaut === 'DDM' ? 'DDM' : 'DLC',
      })),
      articles: userArticles.map(({ userUid: _u, ...rest }) => ({
        ...rest,
        typeDate: rest.typeDate === 'DDM' ? 'DDM' : 'DLC',
        statut: rest.statut === 'epuise' ? 'epuise' : 'actif',
      })),
      recettes: userRecettes.map(({ userUid: _u, ...rest }) => ({
        ...rest,
        source: rest.source === 'ia' ? 'ia' : 'locale',
      })),
      menus: userMenus.map(({ userUid: _u, ...rest }) => ({
        ...rest,
        creneau: rest.creneau === 'midi' ? 'midi' : 'soir',
        statut: rest.statut === 'valide' ? 'valide' : 'planifie',
      })),
      mouvements: userMouvements.map(({ userUid: _u, ...rest }) => ({
        ...rest,
        type:
          rest.type === 'consomme' || rest.type === 'jete' || rest.type === 'repas'
            ? rest.type
            : 'ajout',
      })),
    };
  } catch (error) {
    console.error('Échec pullUserSnapshot:', error);
    throw new Error('Impossible de récupérer vos données synchronisées.', { cause: error });
  }
}

export async function pushUserSnapshot(
  uid: string,
  email: string,
  payload: SyncSnapshotPayload
): Promise<{ syncedAt: string; counts: Record<string, number> }> {
  try {
    await getOrCreateUser(uid, email);

    await db.transaction(async (tx) => {
      for (const item of payload.lieux || []) {
        await tx
          .insert(lieux)
          .values({ ...item, userUid: uid })
          .onConflictDoUpdate({
            target: lieux.id,
            set: {
              nom: item.nom,
              icone: item.icone,
              couleur: item.couleur,
              ordre: item.ordre,
              estParDefaut: item.estParDefaut,
              updatedAt: item.updatedAt,
            },
          });
      }

      for (const item of payload.produits || []) {
        await tx
          .insert(produits)
          .values({ ...item, userUid: uid })
          .onConflictDoUpdate({
            target: produits.id,
            set: {
              codeBarres: item.codeBarres,
              nom: item.nom,
              marque: item.marque,
              categorie: item.categorie,
              uniteParDefaut: item.uniteParDefaut,
              lieuParDefautId: item.lieuParDefautId,
              typeDateParDefaut: item.typeDateParDefaut,
              derniereDureeJours: item.derniereDureeJours,
              prixEstime: item.prixEstime,
              seuilMinimal: item.seuilMinimal,
              updatedAt: item.updatedAt,
            },
          });
      }

      for (const item of payload.articles || []) {
        await tx
          .insert(articles)
          .values({ ...item, userUid: uid })
          .onConflictDoUpdate({
            target: articles.id,
            set: {
              produitId: item.produitId,
              nom: item.nom,
              marque: item.marque,
              categorie: item.categorie,
              lieuId: item.lieuId,
              quantite: item.quantite,
              unite: item.unite,
              typeDate: item.typeDate,
              datePeremption: item.datePeremption,
              prixUnitaireEstime: item.prixUnitaireEstime,
              statut: item.statut,
              updatedAt: item.updatedAt,
            },
          });
      }

      for (const item of payload.recettes || []) {
        await tx
          .insert(recettes)
          .values({ ...item, userUid: uid })
          .onConflictDoUpdate({
            target: recettes.id,
            set: {
              titre: item.titre,
              description: item.description,
              source: item.source,
              tempsPrepMin: item.tempsPrepMin,
              personnes: item.personnes,
              regimes: item.regimes,
              ingredients: item.ingredients,
              etapes: item.etapes,
              estFavorite: item.estFavorite,
              updatedAt: item.updatedAt,
            },
          });
      }

      for (const item of payload.menus || []) {
        await tx
          .insert(menus)
          .values({ ...item, userUid: uid })
          .onConflictDoUpdate({
            target: menus.id,
            set: {
              date: item.date,
              creneau: item.creneau,
              recetteId: item.recetteId,
              titreLibre: item.titreLibre,
              personnes: item.personnes,
              statut: item.statut,
              valideLe: item.valideLe,
              updatedAt: item.updatedAt,
            },
          });
      }

      for (const item of payload.mouvements || []) {
        await tx
          .insert(mouvements)
          .values({ ...item, userUid: uid })
          .onConflictDoNothing();
      }
    });

    return {
      syncedAt: new Date().toISOString(),
      counts: {
        lieux: payload.lieux?.length ?? 0,
        produits: payload.produits?.length ?? 0,
        articles: payload.articles?.length ?? 0,
        recettes: payload.recettes?.length ?? 0,
        menus: payload.menus?.length ?? 0,
        mouvements: payload.mouvements?.length ?? 0,
      },
    };
  } catch (error) {
    console.error('Échec pushUserSnapshot:', error);
    throw new Error('Échec de la synchronisation vers PostgreSQL. Réessayez plus tard.', {
      cause: error,
    });
  }
}
