import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  FolderPlus,
  Minus,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  CATEGORIES_ALIMENTS,
  type Article,
  type Lieu,
  type NiveauUrgence,
  type Produit,
} from '../types/models.ts';
import {
  formaterDateFR,
  formaterEuros,
  trierArticlesParUrgence,
} from '../services/expiration.ts';
import { genererId, localDb } from '../db/localDb.ts';

interface StockViewProps {
  articlesActifs: Article[];
  lieux: Lieu[];
  produits: Produit[];
  onDecrement: (article: Article) => void;
  onIncrement: (article: Article) => void;
  onConsumeAll: (article: Article) => void;
  onOpenDiscard: (article: Article) => void;
  onEditArticle: (article: Article) => void;
  onOpenAdd: () => void;
  onNotify: (msg: string) => void;
}

export const StockView: React.FC<StockViewProps> = ({
  articlesActifs,
  lieux,
  produits,
  onDecrement,
  onIncrement,
  onConsumeAll,
  onOpenDiscard,
  onEditArticle,
  onOpenAdd,
  onNotify,
}) => {
  const [recherche, setRecherche] = useState('');
  const [lieuFiltre, setLieuFiltre] = useState<string>('tous');
  const [categorieFiltre, setCategorieFiltre] = useState<string>('toutes');
  const [urgenceFiltre, setUrgenceFiltre] = useState<'toutes' | NiveauUrgence>('toutes');

  const [modaleLieuxOuverte, setModaleLieuxOuverte] = useState(false);
  const [nouveauLieuNom, setNouveauLieuNom] = useState('');

  const lieuxMap = useMemo(() => new Map(lieux.map((l) => [l.id, l])), [lieux]);
  const produitsMap = useMemo(() => new Map(produits.map((p) => [p.id, p])), [produits]);

  const articlesFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return trierArticlesParUrgence(articlesActifs).filter(({ article, statut }) => {
      if (lieuFiltre !== 'tous' && article.lieuId !== lieuFiltre) return false;
      if (categorieFiltre !== 'toutes' && article.categorie !== categorieFiltre) return false;
      if (urgenceFiltre !== 'toutes' && statut.niveau !== urgenceFiltre) return false;
      if (q) {
        const match =
          article.nom.toLowerCase().includes(q) ||
          article.marque.toLowerCase().includes(q) ||
          article.categorie.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [articlesActifs, recherche, lieuFiltre, categorieFiltre, urgenceFiltre]);

  const ajouterLieu = async (e: React.FormEvent) => {
    e.preventDefault();
    const nom = nouveauLieuNom.trim();
    if (!nom) return;
    await localDb.lieux.put({
      id: genererId('lieu'),
      nom,
      icone: 'box',
      couleur: '#5CA47B',
      ordre: lieux.length + 1,
      estParDefaut: false,
      updatedAt: new Date().toISOString(),
    });
    setNouveauLieuNom('');
    onNotify(`Lieu « ${nom} » créé.`);
  };

  const supprimerLieu = async (lieu: Lieu) => {
    if (lieu.estParDefaut) return;
    const associes = articlesActifs.filter((a) => a.lieuId === lieu.id);
    if (associes.length > 0) {
      onNotify(`Déplacez d’abord les ${associes.length} article(s) de « ${lieu.nom} ».`);
      return;
    }
    await localDb.lieux.delete(lieu.id);
    if (lieuFiltre === lieu.id) setLieuFiltre('tous');
    onNotify(`Lieu « ${lieu.nom} » supprimé.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1A1C1F] dark:text-[#F4F2EE]">
            Mon stock
          </h1>
          <p className="mt-1 text-sm text-[#64686E] dark:text-[#9C9991]">
            {articlesFiltres.length} article{articlesFiltres.length > 1 ? 's' : ''} affiché
            {articlesFiltres.length > 1 ? 's' : ''} · Triés par urgence DLC / DDM
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModaleLieuxOuverte(true)}
          className="min-h-[44px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-white dark:bg-[#1D1F23] text-xs font-semibold text-[#1A1C1F] dark:text-[#F4F2EE] inline-flex items-center gap-2 hover:bg-[#F2F0EB] dark:hover:bg-[#262930] self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <FolderPlus className="w-4 h-4 text-[#2E7D52] dark:text-[#5CA47B]" />
          <span>Gérer les lieux</span>
        </button>
      </div>

      {/* Onglets de lieux (contrôles interactifs) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        <button
          type="button"
          onClick={() => setLieuFiltre('tous')}
          className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            lieuFiltre === 'tous'
              ? 'bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315]'
              : 'bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] text-[#494D54] dark:text-[#C9C5BC]'
          }`}
        >
          Tous ({articlesActifs.length})
        </button>
        {lieux.map((lieu) => {
          const count = articlesActifs.filter((a) => a.lieuId === lieu.id).length;
          return (
            <button
              key={lieu.id}
              type="button"
              onClick={() => setLieuFiltre(lieu.id)}
              className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                lieuFiltre === lieu.id
                  ? 'bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315]'
                  : 'bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] text-[#494D54] dark:text-[#C9C5BC]'
              }`}
            >
              {lieu.nom} ({count})
            </button>
          );
        })}
      </div>

      {/* Barre de recherche & filtres */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#888B91] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Rechercher un article, une marque..."
            className="w-full min-h-[48px] pl-10 pr-4 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-white dark:bg-[#1D1F23] text-sm text-[#1A1C1F] dark:text-[#F4F2EE] focus:outline-none focus:ring-2 focus:ring-[#5CA47B]"
          />
        </div>

        <select
          value={categorieFiltre}
          onChange={(e) => setCategorieFiltre(e.target.value)}
          aria-label="Filtrer par catégorie"
          className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-white dark:bg-[#1D1F23] text-sm text-[#1A1C1F] dark:text-[#F4F2EE] focus:outline-none focus:ring-2 focus:ring-[#5CA47B]"
        >
          <option value="toutes">Toutes les catégories</option>
          {CATEGORIES_ALIMENTS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#EAE7E0] dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36]">
          {(
            [
              { id: 'toutes', label: 'Tout' },
              { id: 'rouge', label: 'Rouge' },
              { id: 'orange', label: 'Orange' },
              { id: 'vert', label: 'Vert' },
            ] as const
          ).map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={() => setUrgenceFiltre(u.id)}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                urgenceFiltre === u.id
                  ? 'bg-white dark:bg-[#2C2F36] text-[#1A1C1F] dark:text-[#F4F2EE] shadow-sm'
                  : 'text-[#64686E] dark:text-[#9C9991]'
              }`}
            >
              {u.label}
            </button>
          ))}
        </div>
      </div>

      {/* Liste des articles */}
      {articlesFiltres.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-10 text-center space-y-3">
          <p className="text-base font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]">
            Aucun article ne correspond à ces filtres.
          </p>
          <button
            type="button"
            onClick={onOpenAdd}
            className="min-h-[48px] px-5 rounded-xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] text-sm font-semibold inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Ajouter un article</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {articlesFiltres.map(({ article, statut }) => {
            const lieuNom = lieuxMap.get(article.lieuId)?.nom ?? 'Stock';
            const prod = produitsMap.get(article.produitId);
            const estRouge = statut.niveau === 'rouge';
            const estOrange = statut.niveau === 'orange';

            return (
              <article
                key={article.id}
                className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-4 flex flex-col justify-between gap-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-[#1A1C1F] dark:text-[#F4F2EE] truncate">
                        {article.nom}
                      </h3>
                      <button
                        type="button"
                        onClick={() => onEditArticle(article)}
                        aria-label={`Modifier ${article.nom}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#64686E] dark:text-[#9C9991] hover:bg-[#F2F0EB] dark:hover:bg-[#262930]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-[#64686E] dark:text-[#9C9991]">
                      {article.marque ? `${article.marque} · ` : ''}
                      {lieuNom} · {article.categorie}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-base font-bold font-mono-tabular text-[#1A1C1F] dark:text-[#F4F2EE]">
                      {article.quantite} {article.unite}
                    </div>
                    {article.prixUnitaireEstime > 0 && (
                      <div className="text-xs font-mono-tabular text-[#64686E] dark:text-[#9C9991]">
                        {formaterEuros(article.quantite * article.prixUnitaireEstime)}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1.5 font-semibold ${
                      estRouge
                        ? 'text-[#C94A4A] dark:text-[#F28B8B]'
                        : estOrange
                          ? 'text-[#B87320] dark:text-[#E5A95C]'
                          : 'text-[#2E7D52] dark:text-[#5CA47B]'
                    }`}
                  >
                    {estRouge ? (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{statut.libelle}</span>
                  </span>

                  <span className="text-[#64686E] dark:text-[#9C9991] font-mono-tabular">
                    {article.typeDate} {formaterDateFR(article.datePeremption)}
                    {prod && prod.seuilMinimal > 0 ? ` · Seuil ${prod.seuilMinimal}` : ''}
                  </span>
                </div>

                {/* Contrôles tactiles grand format */}
                <div className="grid grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => onDecrement(article)}
                    className="min-h-[44px] rounded-xl border border-[#D9D5CC] dark:border-[#343842] text-[#1A1C1F] dark:text-[#F4F2EE] text-xs font-semibold inline-flex items-center justify-center gap-1 hover:bg-[#F2F0EB] dark:hover:bg-[#262930] active:scale-[0.98]"
                  >
                    <Minus className="w-3.5 h-3.5" />
                    <span>1</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onIncrement(article)}
                    className="min-h-[44px] rounded-xl border border-[#D9D5CC] dark:border-[#343842] text-[#1A1C1F] dark:text-[#F4F2EE] text-xs font-semibold inline-flex items-center justify-center gap-1 hover:bg-[#F2F0EB] dark:hover:bg-[#262930] active:scale-[0.98]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>1</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onConsumeAll(article)}
                    disabled={!statut.estConsommable}
                    className="min-h-[44px] rounded-xl bg-[#2E7D52]/12 dark:bg-[#5CA47B]/18 text-[#2E7D52] dark:text-[#8BC4A2] text-xs font-semibold inline-flex items-center justify-center gap-1 hover:opacity-90 disabled:opacity-35 active:scale-[0.98]"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span className="truncate">Mangé</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDiscard(article)}
                    className="min-h-[44px] rounded-xl bg-[#C94A4A]/12 dark:bg-[#C94A4A]/20 text-[#A83232] dark:text-[#F28B8B] text-xs font-semibold inline-flex items-center justify-center gap-1 hover:opacity-90 active:scale-[0.98]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Jeté</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modale gestion des lieux personnalisables */}
      {modaleLieuxOuverte && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#1D1F23] border-t sm:border border-[#E6E3DC] dark:border-[#2C2F36] p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]">
                Lieux de rangement
              </h3>
              <button
                type="button"
                onClick={() => setModaleLieuxOuverte(false)}
                aria-label="Fermer"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#64686E] dark:text-[#9C9991]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={ajouterLieu} className="flex gap-2">
              <input
                type="text"
                value={nouveauLieuNom}
                onChange={(e) => setNouveauLieuNom(e.target.value)}
                placeholder="Ex. Cave, Garage, Étagère épices..."
                className="flex-1 min-h-[48px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-[#F8F7F4] dark:bg-[#141517] text-sm text-[#1A1C1F] dark:text-[#F4F2EE]"
              />
              <button
                type="submit"
                disabled={!nouveauLieuNom.trim()}
                className="min-h-[48px] px-4 rounded-xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] text-sm font-semibold disabled:opacity-40 whitespace-nowrap"
              >
                Ajouter
              </button>
            </form>

            <ul className="divide-y divide-[#E6E3DC] dark:divide-[#2C2F36]">
              {lieux.map((l) => (
                <li key={l.id} className="py-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-[#1A1C1F] dark:text-[#F4F2EE]">
                      {l.nom}
                    </p>
                    <p className="text-xs text-[#64686E] dark:text-[#9C9991]">
                      {l.estParDefaut ? 'Lieu par défaut' : 'Lieu personnalisé'}
                    </p>
                  </div>
                  {!l.estParDefaut && (
                    <button
                      type="button"
                      onClick={() => void supprimerLieu(l)}
                      className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-[#C94A4A] dark:text-[#F28B8B] hover:bg-[#C94A4A]/10"
                    >
                      Supprimer
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
