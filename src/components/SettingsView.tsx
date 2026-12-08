import React, { useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  Cloud,
  CloudDownload,
  CloudUpload,
  Download,
  LogIn,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
  Upload,
} from 'lucide-react';
import {
  SEUILS_NOTIFICATIONS_DISPONIBLES,
  type Article,
  type DonneesExport,
  type PreferencesUtilisateur,
} from '../types/models.ts';
import {
  exporterSauvegardeJSON,
  importerSauvegardeJSON,
} from '../db/localDb.ts';
import { filtrerAlertesNotifications } from '../services/expiration.ts';
import { useAuthSync } from '../hooks/useAuthSync.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface SettingsViewProps {
  preferences: PreferencesUtilisateur;
  articlesActifs: Article[];
  onUpdatePreferences: (pref: PreferencesUtilisateur) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  preferences,
  articlesActifs,
  onUpdatePreferences,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [guideOuvert, setGuideOuvert] = useState(false);

  const {
    user,
    syncing,
    syncMessage,
    syncError,
    seConnecter,
    seDeconnecter,
    envoyerVersCloud,
    recupererDepuisCloud,
  } = useAuthSync();

  const basculerTheme = async (theme: 'dark' | 'light') => {
    await onUpdatePreferences({ ...preferences, theme });
  };

  const basculerConsentement = async (
    cle: 'openFoodFacts' | 'recettesIA' | 'syncCloud'
  ) => {
    await onUpdatePreferences({
      ...preferences,
      consentements: {
        ...preferences.consentements,
        [cle]: !preferences.consentements[cle],
        dateMiseAJour: new Date().toISOString(),
      },
    });
    onNotify('Préférence RGPD enregistrée.');
  };

  const basculerSeuilNotification = async (jours: number) => {
    const existe = preferences.seuilsAlerteJours.includes(jours);
    const nouveaux = existe
      ? preferences.seuilsAlerteJours.filter((j) => j !== jours)
      : [...preferences.seuilsAlerteJours, jours].sort((a, b) => a - b);
    await onUpdatePreferences({ ...preferences, seuilsAlerteJours: nouveaux });
  };

  const testerNotifications = async () => {
    const alertes = filtrerAlertesNotifications(articlesActifs, preferences.seuilsAlerteJours);
    if (typeof window === 'undefined' || !('Notification' in window)) {
      onNotify(
        `Notifications navigateur non disponibles ici. ${alertes.length} alerte(s) affichée(s) dans le tableau de bord.`
      );
      return;
    }

    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }

    if (perm === 'granted') {
      await onUpdatePreferences({ ...preferences, notificationsActives: true });
      const texte =
        alertes.length > 0
          ? `${alertes.length} produit(s) demandent votre attention (${alertes
              .slice(0, 2)
              .map((a) => a.article.nom)
              .join(', ')}).`
          : 'Tout votre stock est frais pour les seuils sélectionnés.';
      new Notification('Garde-Manger — Alerte péremption', { body: texte });
      onNotify('Notification envoyée.');
    } else {
      onNotify('Autorisation refusée dans le navigateur. Les rappels restent visibles sur l’accueil.');
    }
  };

  const telechargerSauvegarde = async () => {
    const data = await exporterSauvegardeJSON();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `garde-manger-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Sauvegarde JSON complète téléchargée.');
  };

  const importerSauvegarde = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as DonneesExport;
      await importerSauvegardeJSON(parsed);
      onNotify('Sauvegarde JSON importée avec succès.');
    } catch {
      onNotify('Fichier JSON invalide. Aucune donnée modifiée.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1A1C1F] dark:text-[#F4F2EE]">
          Réglages, RGPD &amp; Aide
        </h1>
        <p className="mt-1 text-sm text-[#64686E] dark:text-[#9C9991]">
          Vos données vivent localement dans votre appareil (IndexedDB). Vous contrôlez chaque
          échange externe.
        </p>
      </div>

      {/* Apparence & Installation PWA */}
      <section className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-5 space-y-4">
        <h2 className="text-base font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]">
          Apparence &amp; Application mobile (PWA)
        </h2>

        <div className="grid grid-cols-2 gap-2.5 max-w-sm">
          <button
            type="button"
            onClick={() => void basculerTheme('dark')}
            className={`min-h-[48px] px-4 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
              preferences.theme === 'dark'
                ? 'border-[#5CA47B] bg-[#5CA47B]/15 text-[#1A1C1F] dark:text-[#F4F2EE]'
                : 'border-[#E6E3DC] dark:border-[#2C2F36] text-[#64686E] dark:text-[#9C9991]'
            }`}
          >
            <Moon className="w-4 h-4" />
            <span>Sombre</span>
          </button>
          <button
            type="button"
            onClick={() => void basculerTheme('light')}
            className={`min-h-[48px] px-4 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
              preferences.theme === 'light'
                ? 'border-[#2E7D52] bg-[#2E7D52]/12 text-[#1A1C1F] dark:text-[#F4F2EE]'
                : 'border-[#E6E3DC] dark:border-[#2C2F36] text-[#64686E] dark:text-[#9C9991]'
            }`}
          >
            <Sun className="w-4 h-4" />
            <span>Clair</span>
          </button>
        </div>

        <div className="pt-1">
          <PWAInstallButton />
        </div>
      </section>

      {/* Consentements RGPD */}
      <section className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#2E7D52] dark:text-[#5CA47B]" />
          <h2 className="text-base font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]">
            Confidentialité &amp; Consentements RGPD
          </h2>
        </div>

        <div className="divide-y divide-[#E6E3DC] dark:divide-[#2C2F36]">
          {[
            {
              cle: 'openFoodFacts' as const,
              titre: 'Recherche code-barres Open Food Facts',
              desc: 'Envoie uniquement le numéro EAN scanné à Open Food Facts (API publique gratuite, ~100 req/min) pour pré-remplir le nom et la catégorie.',
            },
            {
              cle: 'recettesIA' as const,
              titre: 'Suggestions de recettes par IA',
              desc: 'Envoie uniquement la liste de vos ingrédients et dates proches au serveur IA pour proposer des recettes JSON en français.',
            },
            {
              cle: 'syncCloud' as const,
              titre: 'Synchronisation facultative PostgreSQL',
              desc: 'Autorise la sauvegarde chiffrée de votre inventaire sur votre base PostgreSQL sécurisée par compte Google.',
            },
          ].map((item) => {
            const actif = preferences.consentements[item.cle];
            return (
              <div key={item.cle} className="py-3.5 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]">
                    {item.titre}
                  </p>
                  <p className="mt-0.5 text-xs text-[#64686E] dark:text-[#9C9991] leading-relaxed">
                    {item.desc}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={actif}
                  onClick={() => void basculerConsentement(item.cle)}
                  className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    actif
                      ? 'bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315]'
                      : 'bg-[#F2F0EB] dark:bg-[#262930] text-[#64686E] dark:text-[#9C9991]'
                  }`}
                >
                  {actif ? 'Autorisé' : 'Désactivé'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Synchronisation Cloud PostgreSQL & Sauvegarde locale JSON */}
      <section className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Cloud className="w-5 h-5 text-[#2E7D52] dark:text-[#5CA47B]" />
          <h2 className="text-base font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]">
            Sauvegarde &amp; Synchronisation PostgreSQL
          </h2>
        </div>

        {preferences.consentements.syncCloud ? (
          <div className="space-y-3">
            {user ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64686E] dark:text-[#9C9991]">
                  <span>Connecté : {user.email}</span>
                  {preferences.derniereSync && (
                    <span className="font-mono-tabular">
                      Dernière sync : {new Date(preferences.derniereSync).toLocaleString('fr-BE')}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={() => void envoyerVersCloud()}
                    className="min-h-[48px] px-4 rounded-xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
                  >
                    <CloudUpload className="w-4 h-4" />
                    <span>Sauvegarder vers PostgreSQL</span>
                  </button>
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={() => void recupererDepuisCloud()}
                    className="min-h-[48px] px-4 rounded-xl border border-[#D9D5CC] dark:border-[#343842] text-sm font-semibold text-[#1A1C1F] dark:text-[#F4F2EE] inline-flex items-center gap-2 disabled:opacity-50"
                  >
                    <CloudDownload className="w-4 h-4" />
                    <span>Restaurer depuis PostgreSQL</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void seDeconnecter()}
                    className="min-h-[48px] px-3.5 rounded-xl text-sm font-medium text-[#64686E] dark:text-[#9C9991] inline-flex items-center gap-1.5"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Déconnexion</span>
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void seConnecter()}
                className="min-h-[48px] px-5 rounded-xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] text-sm font-semibold inline-flex items-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                <span>Se connecter avec Google pour synchroniser</span>
              </button>
            )}

            {syncMessage && (
              <p className="text-xs font-medium text-[#2E7D52] dark:text-[#5CA47B]">
                {syncMessage}
              </p>
            )}
            {syncError && (
              <p className="text-xs font-medium text-[#C94A4A] dark:text-[#F28B8B]">
                {syncError}
              </p>
            )}
          </div>
        ) : (
          <p className="text-xs text-[#64686E] dark:text-[#9C9991]">
            La synchronisation distante est désactivée par défaut (RGPD). Activez-la ci-dessus si
            vous souhaitez synchroniser votre stock entre plusieurs appareils.
          </p>
        )}

        {/* Export / Import fichier JSON local */}
        <div className="pt-3 border-t border-[#E6E3DC] dark:border-[#2C2F36] flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => void telechargerSauvegarde()}
            className="min-h-[44px] px-4 rounded-xl border border-[#D9D5CC] dark:border-[#343842] text-xs font-semibold text-[#1A1C1F] dark:text-[#F4F2EE] inline-flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span>Exporter une sauvegarde JSON</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-4 rounded-xl border border-[#D9D5CC] dark:border-[#343842] text-xs font-semibold text-[#1A1C1F] dark:text-[#F4F2EE] inline-flex items-center gap-2"
          >
            <Upload className="w-4 h-4" />
            <span>Importer un fichier JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={(e) => void importerSauvegarde(e)}
            className="hidden"
          />
        </div>
      </section>

      {/* Alertes & Notifications */}
      <section className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Bell className="w-5 h-5 text-[#B87320] dark:text-[#E5A95C]" />
          <h2 className="text-base font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]">
            Notifications de péremption
          </h2>
        </div>

        <div className="flex flex-wrap gap-2">
          {SEUILS_NOTIFICATIONS_DISPONIBLES.map((s) => {
            const actif = preferences.seuilsAlerteJours.includes(s.jours);
            return (
              <button
                key={s.jours}
                type="button"
                onClick={() => void basculerSeuilNotification(s.jours)}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold border transition-colors ${
                  actif
                    ? 'border-[#2E7D52] dark:border-[#5CA47B] bg-[#2E7D52]/12 dark:bg-[#5CA47B]/18 text-[#2E7D52] dark:text-[#8BC4A2]'
                    : 'border-[#E6E3DC] dark:border-[#2C2F36] text-[#64686E] dark:text-[#9C9991]'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void testerNotifications()}
            className="min-h-[44px] px-4 rounded-xl border border-[#D9D5CC] dark:border-[#343842] text-xs font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]"
          >
            Activer / tester une alerte
          </button>
          <span className="text-xs text-[#64686E] dark:text-[#9C9991]">
            Sur iPhone, ajoutez d’abord l’application à l’écran d’accueil pour les alertes Safari.
          </span>
        </div>
      </section>

      {/* Guide utilisateur final intégré */}
      <section className="rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-5 space-y-3">
        <button
          type="button"
          onClick={() => setGuideOuvert((v) => !v)}
          className="w-full min-h-[44px] flex items-center justify-between text-left"
        >
          <span className="inline-flex items-center gap-2 text-base font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]">
            <BookOpen className="w-5 h-5 text-[#2E7D52] dark:text-[#5CA47B]" />
            <span>Guide d’utilisation rapide</span>
          </span>
          <span className="text-xs font-medium text-[#2E7D52] dark:text-[#5CA47B]">
            {guideOuvert ? 'Masquer' : 'Lire'}
          </span>
        </button>

        {guideOuvert && (
          <div className="pt-2 space-y-3 text-xs text-[#494D54] dark:text-[#C9C5BC] leading-relaxed border-t border-[#E6E3DC] dark:border-[#2C2F36]">
            <p>
              <strong>1. DLC vs DDM :</strong> Une <strong>DLC</strong> (« À consommer jusqu’au »)
              concerne les produits frais périssables ; une fois dépassée, elle passe en rouge « À
              jeter ». Une <strong>DDM</strong> (« À consommer de préférence avant le ») reste sans
              danger après la date et passe simplement en orange « À consommer en priorité ».
            </p>
            <p>
              <strong>2. Encodage express après les courses :</strong> Utilisez « Scan en rafale »
              pour enchaîner vos codes-barres. La caméra se rouvre automatiquement après chaque
              validation et Garde-Manger retient la dernière durée choisie pour chaque produit.
            </p>
            <p>
              <strong>3. Liste de courses automatique :</strong> Indiquez un seuil minimal (ex. 2 L
              de lait, 6 œufs) dans la fiche d’un article. Dès que le stock passe dessous, le
              produit rejoint votre liste de courses exportable.
            </p>
            <p>
              <strong>4. Menus sur 7 jours :</strong> Planifiez une recette suggérée puis cliquez
              sur « Repas cuisiné » pour déduire automatiquement les ingrédients du stock.
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
