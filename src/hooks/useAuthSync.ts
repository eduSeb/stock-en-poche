import { useEffect, useState, useCallback } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import {
  exporterSauvegardeJSON,
  importerSauvegardeJSON,
  localDb,
} from '../db/localDb.ts';
import type { DonneesExport } from '../types/models.ts';

export function useAuthSync() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const seConnecter = useCallback(async () => {
    setSyncError(null);
    setSyncMessage(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
      setSyncMessage('Connecté avec succès. Vous pouvez maintenant synchroniser vos données.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Connexion annulée ou impossible.';
      setSyncError(msg);
    }
  }, []);

  const seDeconnecter = useCallback(async () => {
    setSyncError(null);
    setSyncMessage(null);
    await signOut(auth);
  }, []);

  const envoyerVersCloud = useCallback(async () => {
    if (!user) {
      setSyncError('Connectez-vous d’abord pour sauvegarder sur PostgreSQL.');
      return false;
    }
    setSyncing(true);
    setSyncError(null);
    setSyncMessage(null);
    try {
      const token = await user.getIdToken();
      const exportData = await exporterSauvegardeJSON();
      const resp = await fetch('/api/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          lieux: exportData.lieux,
          produits: exportData.produits,
          articles: exportData.articles,
          recettes: exportData.recettes,
          menus: exportData.menus,
          mouvements: exportData.mouvements,
        }),
      });
      const json = (await resp.json()) as { syncedAt?: string; error?: string };
      if (!resp.ok) {
        throw new Error(json.error || 'Échec de l’envoi vers PostgreSQL.');
      }

      const pref = await localDb.preferences.get('default');
      if (pref && json.syncedAt) {
        await localDb.preferences.put({ ...pref, derniereSync: json.syncedAt });
      }
      setSyncMessage('Stock sauvegardé sur votre base PostgreSQL.');
      return true;
    } catch (err: unknown) {
      setSyncError(err instanceof Error ? err.message : 'Erreur de synchronisation.');
      return false;
    } finally {
      setSyncing(false);
    }
  }, [user]);

  const recupererDepuisCloud = useCallback(async () => {
    if (!user) {
      setSyncError('Connectez-vous d’abord pour restaurer depuis PostgreSQL.');
      return false;
    }
    setSyncing(true);
    setSyncError(null);
    setSyncMessage(null);
    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/sync', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const json = (await resp.json()) as {
        snapshot?: Omit<DonneesExport, 'version' | 'exporteLe' | 'coursesManuelles'>;
        pulledAt?: string;
        error?: string;
      };
      if (!resp.ok || !json.snapshot) {
        throw new Error(json.error || 'Impossible de récupérer les données cloud.');
      }

      if (json.snapshot.lieux.length === 0 && json.snapshot.articles.length === 0) {
        setSyncMessage('Aucune donnée distante trouvée pour ce compte.');
        return true;
      }

      await importerSauvegardeJSON({
        version: 1,
        exporteLe: json.pulledAt || new Date().toISOString(),
        ...json.snapshot,
        coursesManuelles: [],
      });

      const pref = await localDb.preferences.get('default');
      if (pref && json.pulledAt) {
        await localDb.preferences.put({ ...pref, derniereSync: json.pulledAt });
      }
      setSyncMessage('Données restaurées et fusionnées dans votre appareil.');
      return true;
    } catch (err: unknown) {
      setSyncError(err instanceof Error ? err.message : 'Erreur lors de la restauration.');
      return false;
    } finally {
      setSyncing(false);
    }
  }, [user]);

  return {
    user,
    authLoading,
    syncing,
    syncMessage,
    syncError,
    seConnecter,
    seDeconnecter,
    envoyerVersCloud,
    recupererDepuisCloud,
  };
}
