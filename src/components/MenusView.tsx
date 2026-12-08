import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  Heart,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import {
  REGIMES_DISPONIBLES,
  type Article,
  type CreneauMenu,
  type Menu,
  type PreferencesUtilisateur,
  type Recette,
} from '../types/models.ts';
import { ajouterJours } from '../services/expiration.ts';
import { trierRecettesParStockEtUrgence } from '../services/recipesLogic.ts';
import { genererSuggestionsRecettesIA } from '../services/apiClient.ts';
import {
  genererId,
  localDb,
  validerRepasEtDecrementerStock,
} from '../db/localDb.ts';

interface MenusViewProps {
  articlesActifs: Article[];
  recettes: Recette[];
  menus: Menu[];
  preferences: PreferencesUtilisateur;
  onUpdatePreferences: (pref: PreferencesUtilisateur) => Promise<void>;
  onNotify: (message: string) => void;
}

const TEMPS_OPTIONS = [
  { label: 'Tout', valeur: null },
  { label: '≤ 15 min', valeur: 15 },
  { label: '≤ 30 min', valeur: 30 },
  { label: '≤ 45 min', valeur: 45 },
] as const;

export const MenusView: React.FC<MenusViewProps> = ({
  articlesActifs,
  recettes,
  menus,
  preferences,
  onUpdatePreferences,
  onNotify,
}) => {
  const [sousOnglet, setSousOnglet] = useState<'suggestions' | 'semaine'>('suggestions');
  const [tempsMaxMin, setTempsMaxMin] = useState<number | null>(null);
  const [regimesSelectionnes, setRegimesSelectionnes] = useState<string[]>([]);
  const [personnes, setPersonnes] = useState<number>(2);
  const [recetteDeplieeId, setRecetteDeplieeId] = useState<string | null>(null);
  const [generationEnCours, setGenerationEnCours] = useState(false);
  const [erreurIA, setErreurIA] = useState<string | null>(null);
  const [demandeConsentIA, setDemandeConsentIA] = useState(false);

  // Planification rapide d'une recette
  const [recetteAPlanifier, setRecetteAPlanifier] = useState<Recette | null>(null);
  const [datePlanif, setDatePlanif] = useState(() => ajouterJours(new Date(), 0));
  const [creneauPlanif, setCreneauPlanif] = useState<CreneauMenu>('soir');

  // Ajout repas libre dans la grille 7 jours
  const [slotAjoutLibre, setSlotAjoutLibre] = useState<{
    date: string;
    creneau: CreneauMenu;
  } | null>(null);
  const [titreRepasLibre, setTitreRepasLibre] = useState('');
  const [recetteChoisieSlot, setRecetteChoisieSlot] = useState<string>('');

  const joursSemaine = useMemo(() => {
    const base = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const iso = ajouterJours(base, i);
      const [y, m, d] = iso.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      const nomJour = new Intl.DateTimeFormat('fr-BE', {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
      }).format(dt);
      return { iso, label: i === 0 ? `Aujourd’hui · ${nomJour}` : nomJour };
    });
  }, []);

  const resultatsRecettes = useMemo(
    () =>
      trierRecettesParStockEtUrgence(recettes, articlesActifs, {
        tempsMaxMin,
        regimes: regimesSelectionnes,
        personnes,
      }),
    [recettes, articlesActifs, tempsMaxMin, regimesSelectionnes, personnes]
  );

  const basculerRegime = (id: string) => {
    setRegimesSelectionnes((prev) =>
      prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]
    );
  };

  const lancerGenerationIA = async (consentementForce?: boolean) => {
    setErreurIA(null);
    const consent = consentementForce ?? preferences.consentements.recettesIA;
    if (!consent) {
      setDemandeConsentIA(true);
      return;
    }

    setGenerationEnCours(true);
    try {
      const generees = await genererSuggestionsRecettesIA(
        articlesActifs,
        { tempsMaxMin, regimes: regimesSelectionnes, personnes },
        true
      );
      onNotify(`${generees.length} nouvelles recettes générées à partir de votre stock.`);
    } catch (err: unknown) {
      setErreurIA(err instanceof Error ? err.message : 'Impossible de générer les recettes.');
    } finally {
      setGenerationEnCours(false);
    }
  };

  const autoriserIAEtGenerer = async () => {
    await onUpdatePreferences({
      ...preferences,
      consentements: {
        ...preferences.consentements,
        recettesIA: true,
        dateMiseAJour: new Date().toISOString(),
      },
    });
    setDemandeConsentIA(false);
    await lancerGenerationIA(true);
  };

  const ajouterManquantsAuxCourses = async (recette: Recette, manquants: Recette['ingredients']) => {
    if (manquants.length === 0) return;
    const now = new Date().toISOString();
    await localDb.coursesManuelles.bulkPut(
      manquants.map((ing) => ({
        id: genererId('course'),
        nom: ing.nom,
        quantite: ing.quantite,
        unite: ing.unite,
        categorie: 'Recette : ' + recette.titre,
        coche: false,
        source: 'recette',
        updatedAt: now,
      }))
    );
    onNotify(
      `${manquants.length} ingrédient${manquants.length > 1 ? 's' : ''} ajouté${manquants.length > 1 ? 's' : ''} à la liste de courses.`
    );
  };

  const basculerFavori = async (recette: Recette) => {
    await localDb.recettes.put({
      ...recette,
      estFavorite: !recette.estFavorite,
      updatedAt: new Date().toISOString(),
    });
  };

  const confirmerPlanification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recetteAPlanifier) return;
    await localDb.menus.put({
      id: genererId('menu'),
      date: datePlanif,
      creneau: creneauPlanif,
      recetteId: recetteAPlanifier.id,
      titreLibre: recetteAPlanifier.titre,
      personnes,
      statut: 'planifie',
      valideLe: null,
      updatedAt: new Date().toISOString(),
    });
    onNotify(`« ${recetteAPlanifier.titre} » planifié dans votre semaine.`);
    setRecetteAPlanifier(null);
    setSousOnglet('semaine');
  };

  const ajouterAuSlotSemaine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotAjoutLibre) return;
    const rec = recettes.find((r) => r.id === recetteChoisieSlot) ?? null;
    const titre = rec ? rec.titre : titreRepasLibre.trim();
    if (!titre) return;

    await localDb.menus.put({
      id: genererId('menu'),
      date: slotAjoutLibre.date,
      creneau: slotAjoutLibre.creneau,
      recetteId: rec ? rec.id : null,
      titreLibre: titre,
      personnes,
      statut: 'planifie',
      valideLe: null,
      updatedAt: new Date().toISOString(),
    });
    setSlotAjoutLibre(null);
    setTitreRepasLibre('');
    setRecetteChoisieSlot('');
    onNotify(`Repas « ${titre} » ajouté au planning.`);
  };

  const validerRepas = async (menu: Menu) => {
    const res = await validerRepasEtDecrementerStock(menu.id);
    onNotify(
      res.articlesModifies > 0
        ? `Repas validé ! ${res.articlesModifies} article(s) déduit(s) de votre stock.`
        : 'Repas marqué comme cuisiné.'
    );
  };

  const supprimerMenu = async (menuId: string) => {
    await localDb.menus.delete(menuId);
    onNotify('Repas retiré du planning.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1A1C1F] dark:text-[#F4F2EE]">
            Menus &amp; Recettes
          </h1>
          <p className="mt-1 text-sm text-[#64686E] dark:text-[#9C9991]">
            Idées classées selon votre stock et vos dates les plus urgentes
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EAE7E0] dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setSousOnglet('suggestions')}
            className={`min-h-[44px] px-4 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors ${
              sousOnglet === 'suggestions'
                ? 'bg-white dark:bg-[#2C2F36] text-[#1A1C1F] dark:text-[#F4F2EE] shadow-sm'
                : 'text-[#64686E] dark:text-[#9C9991]'
            }`}
          >
            <ChefHat className="w-4 h-4" />
            <span>Suggestions</span>
          </button>
          <button
            type="button"
            onClick={() => setSousOnglet('semaine')}
            className={`min-h-[44px] px-4 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors ${
              sousOnglet === 'semaine'
                ? 'bg-white dark:bg-[#2C2F36] text-[#1A1C1F] dark:text-[#F4F2EE] shadow-sm'
                : 'text-[#64686E] dark:text-[#9C9991]'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Semaine (7 j)</span>
          </button>
        </div>
      </div>

      {sousOnglet === 'suggestions' ? (
        <div className="space-y-5">
          {/* Panneau filtres + bouton IA */}
          <section className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div>
                <p className="text-xs font-medium text-[#64686E] dark:text-[#9C9991] mb-2">
                  Temps de préparation
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {TEMPS_OPTIONS.map((t) => (
                    <button
                      key={t.label}
                      type="button"
                      onClick={() => setTempsMaxMin(t.valeur)}
                      className={`min-h-[44px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                        tempsMaxMin === t.valeur
                          ? 'bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315]'
                          : 'bg-[#F8F7F4] dark:bg-[#141517] border border-[#E6E3DC] dark:border-[#2C2F36] text-[#494D54] dark:text-[#C9C5BC]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-[#64686E] dark:text-[#9C9991] mb-2">
                  Nombre de personnes
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setPersonnes((p) => Math.max(1, p - 1))}
                    aria-label="Moins une personne"
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-[#D9D5CC] dark:border-[#343842] flex items-center justify-center text-[#1A1C1F] dark:text-[#F4F2EE]"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold font-mono-tabular text-[#1A1C1F] dark:text-[#F4F2EE]">
                    <Users className="w-4 h-4 text-[#64686E] dark:text-[#9C9991]" />
                    {personnes} pers.
                  </span>
                  <button
                    type="button"
                    onClick={() => setPersonnes((p) => Math.min(8, p + 1))}
                    aria-label="Plus une personne"
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-[#D9D5CC] dark:border-[#343842] flex items-center justify-center text-[#1A1C1F] dark:text-[#F4F2EE]"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={generationEnCours}
                onClick={() => void lancerGenerationIA()}
                className="min-h-[48px] px-4 rounded-xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition-all whitespace-nowrap"
              >
                {generationEnCours ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Création en cours...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Générer 4 idées IA</span>
                  </>
                )}
              </button>
            </div>

            {/* Filtres régimes & allergènes */}
            <div>
              <p className="text-xs font-medium text-[#64686E] dark:text-[#9C9991] mb-2">
                Régimes &amp; allergènes
              </p>
              <div className="flex flex-wrap gap-2">
                {REGIMES_DISPONIBLES.map((reg) => {
                  const actif = regimesSelectionnes.includes(reg.id);
                  return (
                    <button
                      key={reg.id}
                      type="button"
                      onClick={() => basculerRegime(reg.id)}
                      className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                        actif
                          ? 'border-[#2E7D52] dark:border-[#5CA47B] bg-[#2E7D52]/12 dark:bg-[#5CA47B]/18 text-[#2E7D52] dark:text-[#8BC4A2]'
                          : 'border-[#E6E3DC] dark:border-[#2C2F36] bg-[#F8F7F4] dark:bg-[#141517] text-[#494D54] dark:text-[#C9C5BC]'
                      }`}
                    >
                      {reg.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {demandeConsentIA && (
              <div className="rounded-xl border border-[#D99B4E]/50 bg-[#D99B4E]/10 p-4 space-y-3">
                <div className="flex items-start gap-2.5 text-sm text-[#1A1C1F] dark:text-[#F4F2EE]">
                  <ShieldCheck className="w-5 h-5 text-[#D99B4E] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Consentement RGPD requis avant l’appel IA</p>
                    <p className="mt-1 text-xs text-[#494D54] dark:text-[#C9C5BC] leading-relaxed">
                      Pour suggérer des recettes sur mesure, la liste de vos ingrédients en stock
                      (noms, quantités, délais de péremption) et vos filtres culinaires seront
                      transmis au serveur IA. Aucune donnée personnelle d’identité n’est envoyée.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void autoriserIAEtGenerer()}
                    className="min-h-[44px] px-4 rounded-xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] text-xs font-semibold"
                  >
                    J’accepte et générer les recettes
                  </button>
                  <button
                    type="button"
                    onClick={() => setDemandeConsentIA(false)}
                    className="min-h-[44px] px-4 rounded-xl text-xs font-medium text-[#64686E] dark:text-[#9C9991]"
                  >
                    Rester sur les recettes locales
                  </button>
                </div>
              </div>
            )}

            {erreurIA && (
              <p className="text-sm text-[#C94A4A] dark:text-[#F28B8B] font-medium">{erreurIA}</p>
            )}
          </section>

          {/* Liste des recettes classées par correspondance et urgence */}
          {resultatsRecettes.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-8 text-center">
              <p className="text-base font-medium text-[#1A1C1F] dark:text-[#F4F2EE]">
                Aucune recette locale ne correspond à tous ces filtres.
              </p>
              <p className="mt-1 text-sm text-[#64686E] dark:text-[#9C9991]">
                Essayez d’assouplir un filtre ou cliquez sur « Générer 4 idées IA ».
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {resultatsRecettes.map((res) => {
                const { recette } = res;
                const ouverte = recetteDeplieeId === recette.id;
                const pourcentage = Math.round(res.ratio * 100);

                return (
                  <article
                    key={recette.id}
                    className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-base font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]">
                            {recette.titre}
                          </h3>
                          <p className="mt-0.5 text-xs text-[#64686E] dark:text-[#9C9991]">
                            <span className="font-mono-tabular">{recette.tempsPrepMin} min</span>
                            {' · '}
                            <span className="font-mono-tabular">{recette.personnes} pers.</span>
                            {' · '}
                            {recette.source === 'ia' ? 'Suggestion IA' : 'Catalogue local'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void basculerFavori(recette)}
                          aria-label="Basculer favori"
                          className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors ${
                            recette.estFavorite
                              ? 'text-[#C94A4A]'
                              : 'text-[#888B91] hover:text-[#1A1C1F] dark:hover:text-[#F4F2EE]'
                          }`}
                        >
                          <Heart
                            className="w-5 h-5"
                            fill={recette.estFavorite ? 'currentColor' : 'none'}
                          />
                        </button>
                      </div>

                      <p className="text-sm text-[#494D54] dark:text-[#C9C5BC] leading-relaxed">
                        {recette.description}
                      </p>

                      {/* Barre & libellé de correspondance */}
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="text-[#2E7D52] dark:text-[#5CA47B]">
                            {res.libelleCorrespondance}
                          </span>
                          <span className="font-mono-tabular text-[#64686E] dark:text-[#9C9991]">
                            {pourcentage} %
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#EAE7E0] dark:bg-[#2C2F36] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#2E7D52] dark:bg-[#5CA47B]"
                            style={{ width: `${pourcentage}%` }}
                          />
                        </div>
                      </div>

                      {res.ingredientsUrgentsUtilises.length > 0 && (
                        <p className="text-xs text-[#B87320] dark:text-[#E5A95C] font-medium inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Sauve vos produits urgents : {res.ingredientsUrgentsUtilises.join(', ')}
                          </span>
                        </p>
                      )}

                      {res.ingredientsManquants.length > 0 && (
                        <p className="text-xs text-[#64686E] dark:text-[#9C9991]">
                          Manquants :{' '}
                          {res.ingredientsManquants.map((i) => i.nom).join(', ')}
                        </p>
                      )}

                      {ouverte && (
                        <div className="pt-3 mt-3 border-t border-[#E6E3DC] dark:border-[#2C2F36] space-y-3 text-sm">
                          <div>
                            <h4 className="text-xs font-semibold text-[#1A1C1F] dark:text-[#F4F2EE] mb-1.5">
                              Ingrédients ({recette.personnes} pers.)
                            </h4>
                            <ul className="space-y-1 text-xs text-[#494D54] dark:text-[#C9C5BC]">
                              {recette.ingredients.map((ing, idx) => {
                                const dispo = res.ingredientsDisponibles.some(
                                  (d) => d.nom === ing.nom
                                );
                                return (
                                  <li key={idx} className="flex items-center justify-between">
                                    <span>
                                      {ing.nom} ({ing.quantite} {ing.unite})
                                    </span>
                                    <span
                                      className={
                                        dispo
                                          ? 'text-[#2E7D52] dark:text-[#5CA47B] font-medium'
                                          : 'text-[#B87320] dark:text-[#E5A95C]'
                                      }
                                    >
                                      {dispo ? 'En stock' : 'Manquant'}
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>

                          <div>
                            <h4 className="text-xs font-semibold text-[#1A1C1F] dark:text-[#F4F2EE] mb-1.5">
                              Préparation
                            </h4>
                            <ol className="space-y-1.5 text-xs text-[#494D54] dark:text-[#C9C5BC] list-decimal list-inside leading-relaxed">
                              {recette.etapes.map((etape, idx) => (
                                <li key={idx}>{etape}</li>
                              ))}
                            </ol>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E6E3DC] dark:border-[#2C2F36]">
                      <button
                        type="button"
                        onClick={() => setRecetteDeplieeId(ouverte ? null : recette.id)}
                        className="min-h-[44px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] text-xs font-semibold text-[#1A1C1F] dark:text-[#F4F2EE] inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        {ouverte ? (
                          <>
                            <ChevronUp className="w-4 h-4" />
                            <span>Masquer</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-4 h-4" />
                            <span>Voir recette</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setRecetteAPlanifier(recette)}
                        className="min-h-[44px] px-3.5 rounded-xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Planifier</span>
                      </button>

                      {res.ingredientsManquants.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            void ajouterManquantsAuxCourses(recette, res.ingredientsManquants)
                          }
                          className="min-h-[44px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] text-xs font-semibold text-[#1A1C1F] dark:text-[#F4F2EE] inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <ShoppingCart className="w-3.5 h-3.5 text-[#2E7D52] dark:text-[#5CA47B]" />
                          <span>+ Manquants ({res.ingredientsManquants.length})</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Planificateur 7 jours */
        <div className="space-y-4">
          <p className="text-sm text-[#64686E] dark:text-[#9C9991]">
            Quand un repas est marqué <strong>« Cuisiné »</strong>, les ingrédients correspondants
            sont automatiquement déduits de votre stock en commençant par les dates les plus proches.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {joursSemaine.map((jour) => {
              const menusDuJour = menus.filter((m) => m.date === jour.iso);
              return (
                <div
                  key={jour.iso}
                  className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-4 space-y-3"
                >
                  <h3 className="text-sm font-semibold capitalize text-[#1A1C1F] dark:text-[#F4F2EE]">
                    {jour.label}
                  </h3>

                  {(['midi', 'soir'] as const).map((creneau) => {
                    const repas = menusDuJour.find((m) => m.creneau === creneau);
                    return (
                      <div
                        key={creneau}
                        className="rounded-xl bg-[#F8F7F4] dark:bg-[#141517] border border-[#E6E3DC] dark:border-[#2C2F36] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[#64686E] dark:text-[#9C9991]">
                            {creneau === 'midi' ? 'Midi' : 'Soir'}
                          </span>
                          {!repas && (
                            <button
                              type="button"
                              onClick={() => {
                                setSlotAjoutLibre({ date: jour.iso, creneau });
                                setTitreRepasLibre('');
                                setRecetteChoisieSlot('');
                              }}
                              className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-[#2E7D52] dark:text-[#5CA47B] inline-flex items-center gap-1 hover:bg-[#2E7D52]/10"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Planifier</span>
                            </button>
                          )}
                        </div>

                        {repas ? (
                          <div className="mt-2 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-sm font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]">
                                  {repas.titreLibre}
                                </p>
                                <p className="text-xs text-[#64686E] dark:text-[#9C9991]">
                                  {repas.personnes} pers. ·{' '}
                                  {repas.statut === 'valide'
                                    ? 'Cuisiné (stock déduit)'
                                    : 'Planifié'}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => void supprimerMenu(repas.id)}
                                aria-label="Retirer ce repas"
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#888B91] hover:text-[#C94A4A]"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            {repas.statut !== 'valide' && (
                              <button
                                type="button"
                                onClick={() => void validerRepas(repas)}
                                className="w-full min-h-[44px] rounded-xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                              >
                                <Check className="w-4 h-4" />
                                <span>Repas cuisiné (déduire du stock)</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          <p className="mt-1 text-xs text-[#888B91]">Aucun repas prévu</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modale planification d'une recette */}
      {recetteAPlanifier && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <form
            onSubmit={confirmerPlanification}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#1D1F23] border-t sm:border border-[#E6E3DC] dark:border-[#2C2F36] p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-lg font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]">
              Planifier « {recetteAPlanifier.titre} »
            </h3>

            <div>
              <label className="block text-xs font-medium text-[#64686E] dark:text-[#9C9991] mb-1.5">
                Jour
              </label>
              <select
                value={datePlanif}
                onChange={(e) => setDatePlanif(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-[#F8F7F4] dark:bg-[#141517] text-sm text-[#1A1C1F] dark:text-[#F4F2EE]"
              >
                {joursSemaine.map((j) => (
                  <option key={j.iso} value={j.iso}>
                    {j.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['midi', 'soir'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCreneauPlanif(c)}
                  className={`min-h-[48px] rounded-xl text-sm font-semibold border ${
                    creneauPlanif === c
                      ? 'border-[#2E7D52] dark:border-[#5CA47B] bg-[#2E7D52]/12 dark:bg-[#5CA47B]/18 text-[#2E7D52] dark:text-[#8BC4A2]'
                      : 'border-[#E6E3DC] dark:border-[#2C2F36] text-[#494D54] dark:text-[#C9C5BC]'
                  }`}
                >
                  {c === 'midi' ? 'Midi' : 'Soir'}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRecetteAPlanifier(null)}
                className="min-h-[48px] rounded-xl border border-[#D9D5CC] dark:border-[#343842] text-sm font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="min-h-[48px] rounded-xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] text-sm font-semibold"
              >
                Confirmer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modale ajout repas depuis un créneau vide */}
      {slotAjoutLibre && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <form
            onSubmit={ajouterAuSlotSemaine}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#1D1F23] border-t sm:border border-[#E6E3DC] dark:border-[#2C2F36] p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-lg font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]">
              Ajouter un repas ({slotAjoutLibre.creneau})
            </h3>

            <div>
              <label className="block text-xs font-medium text-[#64686E] dark:text-[#9C9991] mb-1.5">
                Choisir une recette (déduction auto du stock)
              </label>
              <select
                value={recetteChoisieSlot}
                onChange={(e) => setRecetteChoisieSlot(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-[#F8F7F4] dark:bg-[#141517] text-sm text-[#1A1C1F] dark:text-[#F4F2EE]"
              >
                <option value="">-- Ou saisir un repas libre ci-dessous --</option>
                {recettes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.titre} ({r.tempsPrepMin} min)
                  </option>
                ))}
              </select>
            </div>

            {!recetteChoisieSlot && (
              <div>
                <label className="block text-xs font-medium text-[#64686E] dark:text-[#9C9991] mb-1.5">
                  Repas libre
                </label>
                <input
                  type="text"
                  value={titreRepasLibre}
                  onChange={(e) => setTitreRepasLibre(e.target.value)}
                  placeholder="Ex. Restes du frigo, Tartines fromage..."
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-[#F8F7F4] dark:bg-[#141517] text-sm text-[#1A1C1F] dark:text-[#F4F2EE]"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSlotAjoutLibre(null)}
                className="min-h-[48px] rounded-xl border border-[#D9D5CC] dark:border-[#343842] text-sm font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={!recetteChoisieSlot && !titreRepasLibre.trim()}
                className="min-h-[48px] rounded-xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] text-sm font-semibold disabled:opacity-40"
              >
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
