import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CalendarDays,
  Home,
  Package,
  Plus,
  Settings,
  ShoppingBasket,
} from 'lucide-react';
import {
  ajusterQuantiteArticle,
  cloturerArticle,
  initialiserBaseLocale,
  localDb,
  PREFERENCES_DEFAUT,
} from './db/localDb.ts';
import type { Article, PreferencesUtilisateur } from './types/models.ts';
import { DashboardView } from './components/DashboardView.tsx';
import { StockView } from './components/StockView.tsx';
import { MenusView } from './components/MenusView.tsx';
import { ShoppingListView } from './components/ShoppingListView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { AddArticleModal } from './components/AddArticleModal.tsx';
import { DiscardModal } from './components/DiscardModal.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';

type OngletActif = 'accueil' | 'stock' | 'menus' | 'courses' | 'reglages';

export default function App() {
  const [pret, setPret] = useState(false);
  const [onglet, setOnglet] = useState<OngletActif>('accueil');
  const [modaleAjoutOuverte, setModaleAjoutOuverte] = useState(false);
  const [ajoutBurstMode, setAjoutBurstMode] = useState(false);
  const [ajoutScanOpen, setAjoutScanOpen] = useState(false);
  const [articleAEditer, setArticleAEditer] = useState<Article | null>(null);
  const [articleAJeter, setArticleAJeter] = useState<Article | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    void initialiserBaseLocale().then(() => setPret(true));
  }, []);

  const lieux = useLiveQuery(() => localDb.lieux.orderBy('ordre').toArray(), []) ?? [];
  const produits = useLiveQuery(() => localDb.produits.toArray(), []) ?? [];
  const articlesActifs =
    useLiveQuery(
      () => localDb.articles.where('statut').equals('actif').toArray(),
      []
    ) ?? [];
  const recettes = useLiveQuery(() => localDb.recettes.toArray(), []) ?? [];
  const menus = useLiveQuery(() => localDb.menus.toArray(), []) ?? [];
  const mouvements = useLiveQuery(() => localDb.mouvements.toArray(), []) ?? [];
  const coursesManuelles = useLiveQuery(() => localDb.coursesManuelles.toArray(), []) ?? [];
  const preferences =
    useLiveQuery(() => localDb.preferences.get('default'), []) ?? PREFERENCES_DEFAUT;

  // Synchronisation de la classe .dark sur <html> et de la balise theme-color
  useEffect(() => {
    const html = document.documentElement;
    if (preferences.theme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        preferences.theme === 'dark' ? '#141517' : '#F8F7F4'
      );
    }
  }, [preferences.theme]);

  const afficherToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((current) => (current === msg ? null : current));
    }, 3200);
  };

  const majPreferences = async (nouvellesPrefs: PreferencesUtilisateur) => {
    await localDb.preferences.put(nouvellesPrefs);
  };

  const ouvrirAjoutStandard = () => {
    setArticleAEditer(null);
    setAjoutBurstMode(false);
    setAjoutScanOpen(false);
    setModaleAjoutOuverte(true);
  };

  const ouvrirScanRafale = () => {
    setArticleAEditer(null);
    setAjoutBurstMode(true);
    setAjoutScanOpen(true);
    setModaleAjoutOuverte(true);
  };

  const ouvrirEdition = (article: Article) => {
    setArticleAEditer(article);
    setAjoutBurstMode(false);
    setAjoutScanOpen(false);
    setModaleAjoutOuverte(true);
  };

  const gererDecrement = async (article: Article) => {
    await ajusterQuantiteArticle(article.id, -1, 'consomme');
    afficherToast(`${article.nom} : −1 ${article.unite}.`);
  };

  const gererIncrement = async (article: Article) => {
    await ajusterQuantiteArticle(article.id, 1, 'ajout');
    afficherToast(`${article.nom} : +1 ${article.unite}.`);
  };

  const gererConsommeTout = async (article: Article) => {
    await cloturerArticle(article.id, 'consomme');
    afficherToast(`${article.nom} marqué comme consommé.`);
  };

  const gererJeteConfirme = async (articleId: string, motif: string) => {
    const cible = articlesActifs.find((a) => a.id === articleId);
    await cloturerArticle(articleId, 'jete', motif);
    setArticleAJeter(null);
    if (cible) {
      afficherToast(`${cible.nom} enregistré comme jeté (${motif}).`);
    }
  };

  const navDesktop: Array<{ id: OngletActif; label: string }> = [
    { id: 'accueil', label: 'Accueil' },
    { id: 'stock', label: 'Stock' },
    { id: 'menus', label: 'Menus' },
    { id: 'courses', label: 'Courses' },
    { id: 'reglages', label: 'Réglages' },
  ];

  if (!pret) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F8F7F4] dark:bg-[#141517] text-[#1A1C1F] dark:text-[#F4F2EE]">
        <p className="text-sm font-medium">Ouverture de votre garde-manger...</p>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-[#F8F7F4] dark:bg-[#141517] text-[#1A1C1F] dark:text-[#F4F2EE]">
      {/* Barre supérieure (Desktop 3 zones / Mobile compacte) */}
      <header className="sticky top-0 z-30 h-14 md:h-16 bg-[#F8F7F4]/90 dark:bg-[#141517]/90 backdrop-blur-md border-b border-[#E6E3DC] dark:border-[#2C2F36]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1 : Wordmark unique */}
          <button
            type="button"
            onClick={() => setOnglet('accueil')}
            className="text-lg font-bold tracking-tight text-[#1A1C1F] dark:text-[#F4F2EE] whitespace-nowrap shrink-0"
          >
            Garde-Manger
          </button>

          {/* Zone 2 : Navigation bureau */}
          <nav
            aria-label="Navigation principale"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {navDesktop.map((item) => {
              const actif = onglet === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setOnglet(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    actif
                      ? 'border-[#2E7D52] dark:border-[#5CA47B] text-[#1A1C1F] dark:text-[#F4F2EE] font-semibold'
                      : 'border-transparent text-[#64686E] dark:text-[#9C9991] hover:text-[#1A1C1F] dark:hover:text-[#F4F2EE]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3 : Action primaire (desktop) / Réglages (mobile) */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={ouvrirAjoutStandard}
              className="hidden md:inline-flex min-h-[42px] px-4 rounded-xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] text-sm font-semibold items-center gap-1.5 hover:opacity-90 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Ajouter</span>
            </button>

            <button
              type="button"
              onClick={() => setOnglet(onglet === 'reglages' ? 'accueil' : 'reglages')}
              aria-label="Ouvrir les réglages et RGPD"
              className={`md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors ${
                onglet === 'reglages'
                  ? 'text-[#2E7D52] dark:text-[#5CA47B]'
                  : 'text-[#64686E] dark:text-[#9C9991]'
              }`}
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Contenu principal */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-28 md:pb-12">
        {onglet === 'accueil' && (
          <DashboardView
            articlesActifs={articlesActifs}
            lieux={lieux}
            mouvements={mouvements}
            preferences={preferences}
            onDecrement={(a) => void gererDecrement(a)}
            onConsumeAll={(a) => void gererConsommeTout(a)}
            onOpenDiscard={(a) => setArticleAJeter(a)}
            onOpenBurstScan={ouvrirScanRafale}
            onGoToMenus={() => setOnglet('menus')}
            onGoToStock={() => setOnglet('stock')}
          />
        )}

        {onglet === 'stock' && (
          <StockView
            articlesActifs={articlesActifs}
            lieux={lieux}
            produits={produits}
            onDecrement={(a) => void gererDecrement(a)}
            onIncrement={(a) => void gererIncrement(a)}
            onConsumeAll={(a) => void gererConsommeTout(a)}
            onOpenDiscard={(a) => setArticleAJeter(a)}
            onEditArticle={ouvrirEdition}
            onOpenAdd={ouvrirAjoutStandard}
            onNotify={afficherToast}
          />
        )}

        {onglet === 'menus' && (
          <MenusView
            articlesActifs={articlesActifs}
            recettes={recettes}
            menus={menus}
            preferences={preferences}
            onUpdatePreferences={majPreferences}
            onNotify={afficherToast}
          />
        )}

        {onglet === 'courses' && (
          <ShoppingListView
            produits={produits}
            articlesActifs={articlesActifs}
            coursesManuelles={coursesManuelles}
            onNotify={afficherToast}
          />
        )}

        {onglet === 'reglages' && (
          <SettingsView
            preferences={preferences}
            articlesActifs={articlesActifs}
            onUpdatePreferences={majPreferences}
            onNotify={afficherToast}
          />
        )}
      </main>

      {/* Barre de navigation mobile en zone naturelle du pouce */}
      <nav
        aria-label="Navigation mobile"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#F8F7F4]/95 dark:bg-[#141517]/95 backdrop-blur-md border-t border-[#E6E3DC] dark:border-[#2C2F36] pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-16 px-1">
          <button
            type="button"
            onClick={() => setOnglet('accueil')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
              onglet === 'accueil'
                ? 'text-[#2E7D52] dark:text-[#5CA47B]'
                : 'text-[#64686E] dark:text-[#9C9991]'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[11px] font-medium">Accueil</span>
          </button>

          <button
            type="button"
            onClick={() => setOnglet('stock')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
              onglet === 'stock'
                ? 'text-[#2E7D52] dark:text-[#5CA47B]'
                : 'text-[#64686E] dark:text-[#9C9991]'
            }`}
          >
            <Package className="w-5 h-5" />
            <span className="text-[11px] font-medium">Stock</span>
          </button>

          {/* Bouton central d'ajout/scan accessible au pouce */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={ouvrirAjoutStandard}
              aria-label="Ajouter ou scanner un article"
              className="w-12 h-12 rounded-2xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] shadow-md flex items-center justify-center active:scale-95 transition-transform"
            >
              <Plus className="w-6 h-6" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setOnglet('menus')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
              onglet === 'menus'
                ? 'text-[#2E7D52] dark:text-[#5CA47B]'
                : 'text-[#64686E] dark:text-[#9C9991]'
            }`}
          >
            <CalendarDays className="w-5 h-5" />
            <span className="text-[11px] font-medium">Menus</span>
          </button>

          <button
            type="button"
            onClick={() => setOnglet('courses')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
              onglet === 'courses'
                ? 'text-[#2E7D52] dark:text-[#5CA47B]'
                : 'text-[#64686E] dark:text-[#9C9991]'
            }`}
          >
            <ShoppingBasket className="w-5 h-5" />
            <span className="text-[11px] font-medium">Courses</span>
          </button>
        </div>
      </nav>

      {/* Modales */}
      <AddArticleModal
        isOpen={modaleAjoutOuverte}
        onClose={() => setModaleAjoutOuverte(false)}
        lieux={lieux}
        produits={produits}
        preferences={preferences}
        onUpdatePreferences={majPreferences}
        articleToEdit={articleAEditer}
        initialBurstMode={ajoutBurstMode}
        initialScanOpen={ajoutScanOpen}
        onSaved={afficherToast}
      />

      <DiscardModal
        article={articleAJeter}
        onConfirm={(id, motif) => void gererJeteConfirme(id, motif)}
        onClose={() => setArticleAJeter(null)}
      />

      {/* Retour toast discret */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 md:top-20 right-4 left-4 sm:left-auto sm:max-w-sm z-50 rounded-xl bg-[#1A1C1F] dark:bg-[#F4F2EE] text-white dark:text-[#141517] px-4 py-3 text-sm font-medium shadow-xl"
        >
          {toast}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
