import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import {
  UNITES_COURANTES,
  type Article,
  type CourseManuelle,
  type Produit,
} from '../types/models.ts';
import { calculerArticlesACommander } from '../services/recipesLogic.ts';
import { genererId, localDb } from '../db/localDb.ts';

interface ShoppingListViewProps {
  produits: Produit[];
  articlesActifs: Article[];
  coursesManuelles: CourseManuelle[];
  onNotify: (message: string) => void;
}

export const ShoppingListView: React.FC<ShoppingListViewProps> = ({
  produits,
  articlesActifs,
  coursesManuelles,
  onNotify,
}) => {
  const [nomAjout, setNomAjout] = useState('');
  const [qteAjout, setQteAjout] = useState('1');
  const [uniteAjout, setUniteAjout] = useState<string>('pièce');
  const [cochesAuto, setCochesAuto] = useState<Record<string, boolean>>({});

  const listeComplete = useMemo(
    () => calculerArticlesACommander(produits, articlesActifs, coursesManuelles),
    [produits, articlesActifs, coursesManuelles]
  );

  const ajouterManuel = async (e: React.FormEvent) => {
    e.preventDefault();
    const propre = nomAjout.trim();
    if (!propre) return;
    await localDb.coursesManuelles.put({
      id: genererId('course'),
      nom: propre,
      quantite: Math.max(1, Number(qteAjout) || 1),
      unite: uniteAjout,
      categorie: 'Ajout manuel',
      coche: false,
      source: 'manuel',
      updatedAt: new Date().toISOString(),
    });
    setNomAjout('');
    setQteAjout('1');
    onNotify(`« ${propre} » ajouté à la liste de courses.`);
  };

  const basculerCoche = async (id: string, origine: 'seuil' | 'recette' | 'manuel', etatActuel: boolean) => {
    if (origine === 'seuil') {
      setCochesAuto((prev) => ({ ...prev, [id]: !etatActuel }));
      return;
    }
    const item = await localDb.coursesManuelles.get(id);
    if (item) {
      await localDb.coursesManuelles.put({
        ...item,
        coche: !item.coche,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  const supprimerItemManuel = async (id: string) => {
    await localDb.coursesManuelles.delete(id);
  };

  const nettoyerCoches = async () => {
    const aSupprimer = coursesManuelles.filter((c) => c.coche).map((c) => c.id);
    if (aSupprimer.length > 0) {
      await localDb.coursesManuelles.bulkDelete(aSupprimer);
      onNotify(`${aSupprimer.length} article(s) coché(s) retiré(s).`);
    }
  };

  const genererTexteExport = () => {
    const lignes = listeComplete.map((item) => {
      const coche = item.origine === 'seuil' ? Boolean(cochesAuto[item.id]) : item.coche;
      const prefix = coche ? '[x]' : '[ ]';
      const note =
        item.origine === 'seuil'
          ? ' (seuil bas)'
          : item.origine === 'recette'
            ? ' (recette)'
            : '';
      return `${prefix} ${item.nom} — ${item.quantiteManquante} ${item.unite}${note}`;
    });
    return `Liste de courses Garde-Manger\n\n${lignes.join('\n')}`;
  };

  const copierListe = async () => {
    try {
      await navigator.clipboard.writeText(genererTexteExport());
      onNotify('Liste de courses copiée dans le presse-papiers.');
    } catch {
      onNotify('Copie impossible sur ce navigateur. Utilisez le téléchargement.');
    }
  };

  const telechargerListe = () => {
    const blob = new Blob([genererTexteExport()], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `liste-courses-garde-manger.txt`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Fichier liste-courses-garde-manger.txt téléchargé.');
  };

  const partagerListe = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Liste de courses Garde-Manger',
          text: genererTexteExport(),
        });
      } catch {
        // Partage annulé
      }
    } else {
      await copierListe();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1A1C1F] dark:text-[#F4F2EE]">
            Liste de courses
          </h1>
          <p className="mt-1 text-sm text-[#64686E] dark:text-[#9C9991]">
            Alimentée automatiquement par vos seuils de stock minimal et vos recettes
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={listeComplete.length === 0}
            onClick={() => void copierListe()}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-white dark:bg-[#1D1F23] text-xs font-semibold text-[#1A1C1F] dark:text-[#F4F2EE] inline-flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
          >
            <Copy className="w-4 h-4" />
            <span>Copier</span>
          </button>
          <button
            type="button"
            disabled={listeComplete.length === 0}
            onClick={telechargerListe}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-white dark:bg-[#1D1F23] text-xs font-semibold text-[#1A1C1F] dark:text-[#F4F2EE] inline-flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Exporter .txt</span>
          </button>
          <button
            type="button"
            disabled={listeComplete.length === 0}
            onClick={() => void partagerListe()}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
          >
            <Share2 className="w-4 h-4" />
            <span>Partager</span>
          </button>
        </div>
      </div>

      {/* Formulaire d'ajout rapide */}
      <form
        onSubmit={ajouterManuel}
        className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-4 flex flex-col sm:flex-row gap-2.5"
      >
        <input
          type="text"
          value={nomAjout}
          onChange={(e) => setNomAjout(e.target.value)}
          placeholder="Ajouter un produit à acheter (ex. Beurre, Pain complet...)"
          className="flex-1 min-h-[48px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-[#F8F7F4] dark:bg-[#141517] text-sm text-[#1A1C1F] dark:text-[#F4F2EE]"
        />
        <div className="flex gap-2">
          <input
            type="number"
            min="1"
            step="any"
            value={qteAjout}
            onChange={(e) => setQteAjout(e.target.value)}
            aria-label="Quantité"
            className="w-20 min-h-[48px] px-3 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-[#F8F7F4] dark:bg-[#141517] text-sm font-mono-tabular text-[#1A1C1F] dark:text-[#F4F2EE]"
          />
          <select
            value={uniteAjout}
            onChange={(e) => setUniteAjout(e.target.value)}
            aria-label="Unité"
            className="min-h-[48px] px-3 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-[#F8F7F4] dark:bg-[#141517] text-sm text-[#1A1C1F] dark:text-[#F4F2EE]"
          >
            {UNITES_COURANTES.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={!nomAjout.trim()}
            className="min-h-[48px] px-4 rounded-xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Ajouter</span>
          </button>
        </div>
      </form>

      {/* Liste */}
      {listeComplete.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-10 text-center">
          <p className="text-base font-medium text-[#1A1C1F] dark:text-[#F4F2EE]">
            Votre liste de courses est vide.
          </p>
          <p className="mt-1 text-sm text-[#64686E] dark:text-[#9C9991]">
            Définissez un seuil de stock minimal sur vos produits de base (ex. Lait, Œufs) pour
            qu’ils s’ajoutent automatiquement ici.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] divide-y divide-[#E6E3DC] dark:divide-[#2C2F36]">
          {listeComplete.map((item) => {
            const coche = item.origine === 'seuil' ? Boolean(cochesAuto[item.id]) : item.coche;
            return (
              <div
                key={item.id}
                className="min-h-[64px] px-4 py-3 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => void basculerCoche(item.id, item.origine, coche)}
                  className="flex-1 flex items-center gap-3.5 text-left min-h-[44px]"
                >
                  <span
                    className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                      coche
                        ? 'bg-[#2E7D52] dark:bg-[#5CA47B] border-transparent text-white dark:text-[#111315]'
                        : 'border-[#B8B4AC] dark:border-[#4B505C]'
                    }`}
                  >
                    {coche && <Check className="w-4 h-4" />}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-semibold truncate ${
                        coche
                          ? 'line-through text-[#888B91]'
                          : 'text-[#1A1C1F] dark:text-[#F4F2EE]'
                      }`}
                    >
                      {item.nom}
                    </p>
                    <p className="text-xs text-[#64686E] dark:text-[#9C9991]">
                      <span className="font-mono-tabular">
                        {item.quantiteManquante} {item.unite}
                      </span>
                      {' · '}
                      {item.origine === 'seuil'
                        ? 'Automatique (sous le seuil minimal)'
                        : item.origine === 'recette'
                          ? item.categorie
                          : 'Ajout manuel'}
                    </p>
                  </div>
                </button>

                {item.origine !== 'seuil' && (
                  <button
                    type="button"
                    onClick={() => void supprimerItemManuel(item.id)}
                    aria-label={`Supprimer ${item.nom}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#888B91] hover:text-[#C94A4A]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {coursesManuelles.some((c) => c.coche) && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => void nettoyerCoches()}
            className="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-[#C94A4A] dark:text-[#F28B8B] hover:bg-[#C94A4A]/10"
          >
            Supprimer les articles cochés
          </button>
        </div>
      )}
    </div>
  );
};
