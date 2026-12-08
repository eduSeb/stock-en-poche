import React from 'react';
import {
  AlertTriangle,
  Bell,
  Camera,
  Check,
  ChefHat,
  Clock,
  Minus,
  Trash2,
} from 'lucide-react';
import type {
  Article,
  Lieu,
  Mouvement,
  PreferencesUtilisateur,
} from '../types/models.ts';
import {
  filtrerAlertesNotifications,
  formaterDateFR,
  formaterEuros,
  trierArticlesParUrgence,
} from '../services/expiration.ts';
import { calculerStatsTableauBord } from '../services/recipesLogic.ts';

interface DashboardViewProps {
  articlesActifs: Article[];
  lieux: Lieu[];
  mouvements: Mouvement[];
  preferences: PreferencesUtilisateur;
  onDecrement: (article: Article) => void;
  onConsumeAll: (article: Article) => void;
  onOpenDiscard: (article: Article) => void;
  onOpenBurstScan: () => void;
  onGoToMenus: () => void;
  onGoToStock: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  articlesActifs,
  lieux,
  mouvements,
  preferences,
  onDecrement,
  onConsumeAll,
  onOpenDiscard,
  onOpenBurstScan,
  onGoToMenus,
  onGoToStock,
}) => {
  const stats = calculerStatsTableauBord(articlesActifs, mouvements);
  const articlesTries = trierArticlesParUrgence(articlesActifs);
  const urgents = articlesTries.filter(
    ({ statut }) => statut.niveau !== 'vert' || statut.joursRestants <= 7
  );
  const alertes = filtrerAlertesNotifications(articlesActifs, preferences.seuilsAlerteJours);
  const lieuxMap = new Map(lieux.map((l) => [l.id, l.nom]));

  return (
    <div className="space-y-8">
      {/* En-tête éditorial + action rapide */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1A1C1F] dark:text-[#F4F2EE] text-balance">
            Bonjour, voici votre garde-manger
          </h1>
          <p className="mt-1 text-sm text-[#64686E] dark:text-[#9C9991]">
            {stats.totalArticlesActifs} article{stats.totalArticlesActifs > 1 ? 's' : ''} en stock
            {' · '}
            Priorités de la semaine et suivi anti-gaspillage
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onOpenBurstScan}
            className="min-h-[48px] px-4 rounded-xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] text-sm font-semibold inline-flex items-center gap-2 hover:opacity-90 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
          >
            <Camera className="w-4 h-4" />
            <span>Scan en rafale</span>
          </button>
          <button
            type="button"
            onClick={onGoToMenus}
            className="min-h-[48px] px-4 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-white dark:bg-[#1D1F23] text-[#1A1C1F] dark:text-[#F4F2EE] text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#F2F0EB] dark:hover:bg-[#262930] transition-colors whitespace-nowrap shrink-0"
          >
            <ChefHat className="w-4 h-4 text-[#2E7D52] dark:text-[#5CA47B]" />
            <span>Idées de menus</span>
          </button>
        </div>
      </div>

      {/* 3 KPIs principaux du tableau de bord */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-5">
          <p className="text-xs font-medium text-[#64686E] dark:text-[#9C9991]">
            À consommer cette semaine
          </p>
          <p className="mt-2 text-3xl font-bold font-mono-tabular text-[#1A1C1F] dark:text-[#F4F2EE]">
            {stats.aConsommerSemaineCount}
          </p>
          <p className="mt-1.5 text-xs text-[#64686E] dark:text-[#9C9991]">
            {stats.dlcDepasseeCount > 0 ? (
              <span className="text-[#C94A4A] dark:text-[#F28B8B] font-medium">
                {stats.dlcDepasseeCount} DLC dépassée (à jeter)
              </span>
            ) : stats.ddmDepasseeCount > 0 ? (
              <span className="text-[#B87320] dark:text-[#E5A95C] font-medium">
                {stats.ddmDepasseeCount} DDM dépassée (sans danger)
              </span>
            ) : (
              'Aucune DLC dépassée'
            )}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-5">
          <p className="text-xs font-medium text-[#64686E] dark:text-[#9C9991]">
            Valeur estimée du stock
          </p>
          <p className="mt-2 text-3xl font-bold font-mono-tabular text-[#1A1C1F] dark:text-[#F4F2EE]">
            {formaterEuros(stats.valeurTotaleStock)}
          </p>
          <p className="mt-1.5 text-xs text-[#64686E] dark:text-[#9C9991]">
            Sur {stats.totalArticlesActifs} lot{stats.totalArticlesActifs > 1 ? 's' : ''} actif
            {stats.totalArticlesActifs > 1 ? 's' : ''}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-5">
          <p className="text-xs font-medium text-[#64686E] dark:text-[#9C9991]">
            Taux de gaspillage mensuel
          </p>
          <p
            className={`mt-2 text-3xl font-bold font-mono-tabular ${
              stats.tauxGaspillageMensuel > 15
                ? 'text-[#C94A4A] dark:text-[#F28B8B]'
                : stats.tauxGaspillageMensuel > 5
                  ? 'text-[#B87320] dark:text-[#E5A95C]'
                  : 'text-[#2E7D52] dark:text-[#5CA47B]'
            }`}
          >
            {stats.tauxGaspillageMensuel.toFixed(1)} %
          </p>
          <p className="mt-1.5 text-xs text-[#64686E] dark:text-[#9C9991] font-mono-tabular">
            Jeté : {formaterEuros(stats.valeurJeteeMois)} · Consommé :{' '}
            {formaterEuros(stats.valeurConsommeeMois)}
          </p>
        </div>
      </div>

      {/* Rappels configurés (Jour J, J-1, J-3, J-7) */}
      {alertes.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]">
              <Bell className="w-4 h-4 text-[#B87320] dark:text-[#E5A95C]" />
              <span>
                Rappels actifs ({alertes.length})
              </span>
            </div>
            <span className="text-xs text-[#64686E] dark:text-[#9C9991]">
              Seuils : {preferences.seuilsAlerteJours.map((j) => (j === 0 ? 'Jour J' : `J-${j}`)).join(', ')}
            </span>
          </div>
          <p className="mt-2 text-xs text-[#64686E] dark:text-[#9C9991]">
            {alertes
              .slice(0, 4)
              .map((a) => `${a.article.nom} (${a.seuilDeclenche})`)
              .join(' · ')}
            {alertes.length > 4 ? ` · +${alertes.length - 4} autres` : ''}
          </p>
        </section>
      )}

      {/* Liste prioritaire triée par urgence */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]">
            Priorités de consommation
          </h2>
          <button
            type="button"
            onClick={onGoToStock}
            className="text-sm font-medium text-[#2E7D52] dark:text-[#5CA47B] hover:underline whitespace-nowrap"
          >
            Voir tout le stock
          </button>
        </div>

        {urgents.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-8 text-center">
            <p className="text-base font-medium text-[#1A1C1F] dark:text-[#F4F2EE]">
              Tout est parfaitement frais cette semaine.
            </p>
            <p className="mt-1 text-sm text-[#64686E] dark:text-[#9C9991]">
              Aucun produit ne requiert une consommation urgente dans les 7 prochains jours.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {urgents.map(({ article, statut }) => {
              const estRouge = statut.niveau === 'rouge';
              const estOrange = statut.niveau === 'orange';
              const lieuNom = lieuxMap.get(article.lieuId) ?? 'Stock';

              return (
                <article
                  key={article.id}
                  className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-4 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-[#1A1C1F] dark:text-[#F4F2EE] truncate">
                        {article.nom}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#64686E] dark:text-[#9C9991]">
                        {lieuNom} · {article.categorie} · {article.typeDate}{' '}
                        <span className="font-mono-tabular">
                          {formaterDateFR(article.datePeremption)}
                        </span>
                      </p>
                    </div>
                    <span className="text-sm font-semibold font-mono-tabular text-[#1A1C1F] dark:text-[#F4F2EE] whitespace-nowrap shrink-0">
                      {article.quantite} {article.unite}
                    </span>
                  </div>

                  {/* Statut texte + icône (jamais couleur seule) */}
                  <div
                    className={`flex items-center gap-2 text-xs font-semibold ${
                      estRouge
                        ? 'text-[#C94A4A] dark:text-[#F28B8B]'
                        : estOrange
                          ? 'text-[#B87320] dark:text-[#E5A95C]'
                          : 'text-[#2E7D52] dark:text-[#5CA47B]'
                    }`}
                  >
                    {estRouge ? (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    ) : (
                      <Clock className="w-4 h-4 shrink-0" />
                    )}
                    <span>{statut.libelle}</span>
                  </div>

                  {/* Actions tactiles grand format une main */}
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => onDecrement(article)}
                      className="min-h-[44px] rounded-xl border border-[#D9D5CC] dark:border-[#343842] text-[#1A1C1F] dark:text-[#F4F2EE] text-xs font-semibold inline-flex items-center justify-center gap-1 hover:bg-[#F2F0EB] dark:hover:bg-[#262930] active:scale-[0.98] transition-all"
                    >
                      <Minus className="w-3.5 h-3.5" />
                      <span>−1</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onConsumeAll(article)}
                      disabled={!statut.estConsommable}
                      className="min-h-[44px] rounded-xl bg-[#2E7D52]/12 dark:bg-[#5CA47B]/18 text-[#2E7D52] dark:text-[#8BC4A2] text-xs font-semibold inline-flex items-center justify-center gap-1 hover:opacity-90 disabled:opacity-35 active:scale-[0.98] transition-all"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Consommé</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenDiscard(article)}
                      className="min-h-[44px] rounded-xl bg-[#C94A4A]/12 dark:bg-[#C94A4A]/20 text-[#A83232] dark:text-[#F28B8B] text-xs font-semibold inline-flex items-center justify-center gap-1 hover:opacity-90 active:scale-[0.98] transition-all"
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
      </section>
    </div>
  );
};
