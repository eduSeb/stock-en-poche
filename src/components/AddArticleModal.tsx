import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Repeat,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  CATEGORIES_ALIMENTS,
  UNITES_COURANTES,
  type Article,
  type Lieu,
  type PreferencesUtilisateur,
  type Produit,
  type TypeDate,
} from '../types/models.ts';
import { ajouterJours } from '../services/expiration.ts';
import { ajouterArticleEtMemoriserDuree, localDb } from '../db/localDb.ts';
import { rechercherCodeBarres } from '../services/apiClient.ts';
import { BarcodeScanner } from './BarcodeScanner.tsx';

interface AddArticleModalProps {
  isOpen: boolean;
  onClose: () => void;
  lieux: Lieu[];
  produits: Produit[];
  preferences: PreferencesUtilisateur;
  onUpdatePreferences: (pref: PreferencesUtilisateur) => Promise<void>;
  articleToEdit?: Article | null;
  initialBurstMode?: boolean;
  initialScanOpen?: boolean;
  onSaved: (message: string) => void;
}

const RACCOURCIS_DATE = [
  { label: '+3 j', jours: 3 },
  { label: '+1 sem.', jours: 7 },
  { label: '+1 mois', jours: 30 },
  { label: '+6 mois', jours: 180 },
] as const;

export const AddArticleModal: React.FC<AddArticleModalProps> = ({
  isOpen,
  onClose,
  lieux,
  produits,
  preferences,
  onUpdatePreferences,
  articleToEdit = null,
  initialBurstMode = false,
  initialScanOpen = false,
  onSaved,
}) => {
  const lieuDefaut = lieux[0]?.id ?? 'lieu-frigo';

  const [modeRafale, setModeRafale] = useState(initialBurstMode);
  const [scannerOuvert, setScannerOuvert] = useState(initialScanOpen);
  const [rechercheOFF, setRechercheOFF] = useState(false);
  const [infoScan, setInfoScan] = useState<string | null>(null);
  const [demanderConsentOFF, setDemanderConsentOFF] = useState(false);
  const [dernierCodeScanne, setDernierCodeScanne] = useState<string | null>(null);

  const [nom, setNom] = useState('');
  const [marque, setMarque] = useState('');
  const [codeBarres, setCodeBarres] = useState<string | null>(null);
  const [produitIdSelectionne, setProduitIdSelectionne] = useState<string | undefined>(undefined);
  const [categorie, setCategorie] = useState<string>(CATEGORIES_ALIMENTS[0]);
  const [quantite, setQuantite] = useState('1');
  const [unite, setUnite] = useState<string>('pièce');
  const [lieuId, setLieuId] = useState(lieuDefaut);
  const [typeDate, setTypeDate] = useState<TypeDate>('DLC');
  const [datePeremption, setDatePeremption] = useState(() => ajouterJours(new Date(), 7));
  const [prixEstime, setPrixEstime] = useState('');
  const [seuilMinimal, setSeuilMinimal] = useState('');
  const [dureeMemoriseeInfo, setDureeMemoriseeInfo] = useState<number | null>(null);
  const [rafaleCompteur, setRafaleCompteur] = useState(0);
  const [erreurForm, setErreurForm] = useState<string | null>(null);
  const [suggestionsOuvertes, setSuggestionsOuvertes] = useState(false);

  const reinitialiserFormulaire = () => {
    setNom('');
    setMarque('');
    setCodeBarres(null);
    setProduitIdSelectionne(undefined);
    setCategorie(CATEGORIES_ALIMENTS[0]);
    setQuantite('1');
    setUnite('pièce');
    setLieuId(lieux[0]?.id ?? 'lieu-frigo');
    setTypeDate('DLC');
    setDatePeremption(ajouterJours(new Date(), 7));
    setPrixEstime('');
    setSeuilMinimal('');
    setDureeMemoriseeInfo(null);
    setErreurForm(null);
    setInfoScan(null);
    setDemanderConsentOFF(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    setRafaleCompteur(0);
    if (articleToEdit) {
      setModeRafale(false);
      setScannerOuvert(false);
      setNom(articleToEdit.nom);
      setMarque(articleToEdit.marque);
      setProduitIdSelectionne(articleToEdit.produitId);
      setCategorie(articleToEdit.categorie);
      setQuantite(String(articleToEdit.quantite));
      setUnite(articleToEdit.unite);
      setLieuId(articleToEdit.lieuId);
      setTypeDate(articleToEdit.typeDate);
      setDatePeremption(articleToEdit.datePeremption);
      setPrixEstime(
        articleToEdit.prixUnitaireEstime > 0 ? String(articleToEdit.prixUnitaireEstime) : ''
      );
      const prod = produits.find((p) => p.id === articleToEdit.produitId);
      setCodeBarres(prod?.codeBarres ?? null);
      setSeuilMinimal(prod && prod.seuilMinimal > 0 ? String(prod.seuilMinimal) : '');
      setDureeMemoriseeInfo(null);
      setErreurForm(null);
      setInfoScan(null);
    } else {
      reinitialiserFormulaire();
      setModeRafale(initialBurstMode);
      setScannerOuvert(initialScanOpen);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, articleToEdit, initialBurstMode, initialScanOpen]);

  const suggestionsProduits = useMemo(() => {
    const q = nom.trim().toLowerCase();
    if (!q || !suggestionsOuvertes) return [];
    return produits
      .filter(
        (p) =>
          p.nom.toLowerCase().includes(q) ||
          p.marque.toLowerCase().includes(q) ||
          (p.codeBarres && p.codeBarres.includes(q))
      )
      .slice(0, 5);
  }, [nom, produits, suggestionsOuvertes]);

  const appliquerProduitConnu = (prod: Produit) => {
    setProduitIdSelectionne(prod.id);
    setNom(prod.nom);
    setMarque(prod.marque);
    setCodeBarres(prod.codeBarres);
    setCategorie(prod.categorie);
    setUnite(prod.uniteParDefaut);
    setLieuId(prod.lieuParDefautId || lieuDefaut);
    setTypeDate(prod.typeDateParDefaut);
    if (prod.derniereDureeJours > 0) {
      setDatePeremption(ajouterJours(new Date(), prod.derniereDureeJours));
      setDureeMemoriseeInfo(prod.derniereDureeJours);
    }
    setPrixEstime(prod.prixEstime > 0 ? String(prod.prixEstime) : '');
    setSeuilMinimal(prod.seuilMinimal > 0 ? String(prod.seuilMinimal) : '');
    setSuggestionsOuvertes(false);
  };

  const traiterCodeBarres = async (code: string, consentementForce?: boolean) => {
    setScannerOuvert(false);
    setCodeBarres(code);
    setDernierCodeScanne(code);
    setRechercheOFF(true);
    setInfoScan(null);
    setDemanderConsentOFF(false);

    // Vérifier d'abord dans les produits locaux pour appliquer immédiatement la durée mémorisée
    const prodLocal = produits.find((p) => p.codeBarres === code);
    if (prodLocal) {
      appliquerProduitConnu(prodLocal);
      setInfoScan(`Produit reconnu dans votre catalogue (${code}). Durée mémorisée appliquée.`);
      setRechercheOFF(false);
      return;
    }

    const consentActif = consentementForce ?? preferences.consentements.openFoodFacts;
    if (!consentActif) {
      setDemanderConsentOFF(true);
      setInfoScan(`Code-barres ${code} lu.`);
      setRechercheOFF(false);
      return;
    }

    const res = await rechercherCodeBarres(code, true);
    if (res.found && res.product) {
      setNom(res.product.nom);
      setMarque(res.product.marque);
      setCategorie(res.product.categorie);
      setInfoScan(
        res.fromCache
          ? `Trouvé en cache local (${code}).`
          : `Fiche Open Food Facts chargée (${code}).`
      );
    } else {
      setInfoScan(
        res.error ||
          `Code ${code} non trouvé sur Open Food Facts. Encodez-le une fois : il sera mémorisé.`
      );
    }
    setRechercheOFF(false);
  };

  const autoriserOpenFoodFactsEtChercher = async () => {
    const majPref: PreferencesUtilisateur = {
      ...preferences,
      consentements: {
        ...preferences.consentements,
        openFoodFacts: true,
        dateMiseAJour: new Date().toISOString(),
      },
    };
    await onUpdatePreferences(majPref);
    setDemanderConsentOFF(false);
    if (dernierCodeScanne) {
      await traiterCodeBarres(dernierCodeScanne, true);
    }
  };

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreurForm(null);

    const nomPropre = nom.trim();
    if (!nomPropre) {
      setErreurForm('Veuillez saisir le nom de l’article.');
      return;
    }
    const qteNum = Number(quantite.replace(',', '.'));
    if (!Number.isFinite(qteNum) || qteNum <= 0) {
      setErreurForm('La quantité doit être supérieure à 0.');
      return;
    }
    if (!datePeremption) {
      setErreurForm('Veuillez choisir une date de péremption.');
      return;
    }

    const prixNum = prixEstime.trim() ? Number(prixEstime.replace(',', '.')) : 0;
    const seuilNum = seuilMinimal.trim() ? Number(seuilMinimal.replace(',', '.')) : 0;

    if (articleToEdit) {
      const now = new Date().toISOString();
      await localDb.articles.put({
        ...articleToEdit,
        nom: nomPropre,
        marque: marque.trim(),
        categorie,
        lieuId,
        quantite: qteNum,
        unite,
        typeDate,
        datePeremption,
        prixUnitaireEstime: Number.isFinite(prixNum) ? prixNum : 0,
        updatedAt: now,
      });
      const prod = await localDb.produits.get(articleToEdit.produitId);
      if (prod) {
        await localDb.produits.put({
          ...prod,
          nom: nomPropre,
          marque: marque.trim(),
          categorie,
          uniteParDefaut: unite,
          lieuParDefautId: lieuId,
          typeDateParDefaut: typeDate,
          prixEstime: Number.isFinite(prixNum) ? prixNum : prod.prixEstime,
          seuilMinimal: Number.isFinite(seuilNum) ? seuilNum : prod.seuilMinimal,
          updatedAt: now,
        });
      }
      onSaved(`${nomPropre} mis à jour.`);
      onClose();
      return;
    }

    await ajouterArticleEtMemoriserDuree({
      nom: nomPropre,
      marque,
      codeBarres,
      categorie,
      quantite: qteNum,
      unite,
      lieuId,
      typeDate,
      datePeremption,
      prixUnitaireEstime: Number.isFinite(prixNum) ? prixNum : 0,
      seuilMinimal: Number.isFinite(seuilNum) ? seuilNum : 0,
      produitId: produitIdSelectionne,
    });

    if (modeRafale) {
      const nouveauCompteur = rafaleCompteur + 1;
      setRafaleCompteur(nouveauCompteur);
      onSaved(`${nomPropre} ajouté (rafale #${nouveauCompteur}).`);
      reinitialiserFormulaire();
      setScannerOuvert(true);
    } else {
      onSaved(`${nomPropre} ajouté à votre stock.`);
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#1D1F23] border-t sm:border border-[#E6E3DC] dark:border-[#2C2F36] shadow-2xl overflow-hidden">
        <div className="pt-3 pb-2 px-5 border-b border-[#E6E3DC] dark:border-[#2C2F36] shrink-0">
          <div className="w-10 h-1.5 bg-[#D9D5CC] dark:bg-[#343842] rounded-full mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]">
              {articleToEdit ? 'Modifier l’article' : 'Ajouter un article'}
            </h2>
            <div className="flex items-center gap-2">
              {!articleToEdit && (
                <button
                  type="button"
                  onClick={() => setModeRafale((v) => !v)}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    modeRafale
                      ? 'bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315]'
                      : 'bg-[#F2F0EB] dark:bg-[#262930] text-[#494D54] dark:text-[#C9C5BC]'
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" />
                  <span>Rafale {modeRafale ? 'ON' : 'OFF'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#64686E] dark:text-[#9C9991] hover:bg-[#F2F0EB] dark:hover:bg-[#262930]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          {modeRafale && rafaleCompteur > 0 && (
            <p className="mt-1 text-xs text-[#2E7D52] dark:text-[#5CA47B] font-medium">
              Mode rafale actif : {rafaleCompteur} article{rafaleCompteur > 1 ? 's' : ''} ajouté
              {rafaleCompteur > 1 ? 's' : ''}. Après validation, la caméra se rouvre aussitôt.
            </p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {scannerOuvert ? (
            <BarcodeScanner
              onDetect={(code) => void traiterCodeBarres(code)}
              onClose={() => setScannerOuvert(false)}
            />
          ) : (
            <form id="form-ajout-article" onSubmit={soumettre} className="space-y-4">
              {!articleToEdit && (
                <button
                  type="button"
                  onClick={() => setScannerOuvert(true)}
                  className="w-full min-h-[52px] rounded-2xl border border-dashed border-[#2E7D52] dark:border-[#5CA47B] bg-[#2E7D52]/5 dark:bg-[#5CA47B]/10 text-[#2E7D52] dark:text-[#8BC4A2] font-semibold text-sm flex items-center justify-center gap-2.5 hover:bg-[#2E7D52]/10 dark:hover:bg-[#5CA47B]/15 transition-colors"
                >
                  <Camera className="w-5 h-5" />
                  <span>Scanner un code-barres avec la caméra</span>
                </button>
              )}

              {rechercheOFF && (
                <p className="text-sm text-[#64686E] dark:text-[#9C9991]">
                  Recherche du produit sur Open Food Facts...
                </p>
              )}

              {infoScan && (
                <p className="text-xs text-[#494D54] dark:text-[#C9C5BC] bg-[#F8F7F4] dark:bg-[#141517] border border-[#E6E3DC] dark:border-[#2C2F36] rounded-xl px-3.5 py-2.5">
                  {infoScan}
                </p>
              )}

              {demanderConsentOFF && (
                <div className="rounded-xl border border-[#D99B4E]/50 bg-[#D99B4E]/10 p-3.5 space-y-2.5">
                  <div className="flex items-start gap-2 text-xs text-[#1A1C1F] dark:text-[#F4F2EE]">
                    <ShieldCheck className="w-4 h-4 text-[#D99B4E] shrink-0 mt-0.5" />
                    <span>
                      <strong>Accord RGPD</strong> : autorisez-vous l’envoi du code-barres{' '}
                      <span className="font-mono-tabular">{dernierCodeScanne}</span> à Open Food
                      Facts pour pré-remplir le nom et la catégorie ?
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void autoriserOpenFoodFactsEtChercher()}
                      className="min-h-[40px] px-3.5 rounded-lg bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] text-xs font-semibold"
                    >
                      Autoriser Open Food Facts
                    </button>
                    <button
                      type="button"
                      onClick={() => setDemanderConsentOFF(false)}
                      className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-[#64686E] dark:text-[#9C9991]"
                    >
                      Saisir manuellement
                    </button>
                  </div>
                </div>
              )}

              {/* Nom + autocomplétion */}
              <div className="relative">
                <label className="block text-xs font-medium text-[#64686E] dark:text-[#9C9991] mb-1.5">
                  Nom de l’article *
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#888B91] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={nom}
                    onFocus={() => setSuggestionsOuvertes(true)}
                    onChange={(e) => {
                      setNom(e.target.value);
                      setProduitIdSelectionne(undefined);
                      setSuggestionsOuvertes(true);
                    }}
                    placeholder="Ex. Yaourt nature, Chicons, Pâtes..."
                    className="w-full min-h-[48px] pl-10 pr-4 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-[#F8F7F4] dark:bg-[#141517] text-sm text-[#1A1C1F] dark:text-[#F4F2EE] focus:outline-none focus:ring-2 focus:ring-[#5CA47B]"
                  />
                </div>

                {suggestionsProduits.length > 0 && (
                  <div className="mt-1.5 rounded-xl border border-[#E6E3DC] dark:border-[#2C2F36] bg-white dark:bg-[#141517] divide-y divide-[#E6E3DC] dark:divide-[#2C2F36] shadow-lg">
                    {suggestionsProduits.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => appliquerProduitConnu(p)}
                        className="w-full min-h-[48px] px-3.5 py-2.5 text-left hover:bg-[#F8F7F4] dark:hover:bg-[#1D1F23] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#1A1C1F] dark:text-[#F4F2EE] truncate">
                            {p.nom}
                          </div>
                          <div className="text-xs text-[#64686E] dark:text-[#9C9991] truncate">
                            {p.marque ? `${p.marque} · ` : ''}
                            {p.categorie} · mémo +{p.derniereDureeJours} j
                          </div>
                        </div>
                        <span className="text-xs font-medium text-[#2E7D52] dark:text-[#5CA47B] shrink-0">
                          Choisir
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Marque & Catégorie */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#64686E] dark:text-[#9C9991] mb-1.5">
                    Marque (facultatif)
                  </label>
                  <input
                    type="text"
                    value={marque}
                    onChange={(e) => setMarque(e.target.value)}
                    placeholder="Ex. Boni, Delhaize, Local..."
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-[#F8F7F4] dark:bg-[#141517] text-sm text-[#1A1C1F] dark:text-[#F4F2EE] focus:outline-none focus:ring-2 focus:ring-[#5CA47B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64686E] dark:text-[#9C9991] mb-1.5">
                    Catégorie
                  </label>
                  <select
                    value={categorie}
                    onChange={(e) => setCategorie(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-[#F8F7F4] dark:bg-[#141517] text-sm text-[#1A1C1F] dark:text-[#F4F2EE] focus:outline-none focus:ring-2 focus:ring-[#5CA47B]"
                  >
                    {CATEGORIES_ALIMENTS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Quantité, Unité & Lieu */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#64686E] dark:text-[#9C9991] mb-1.5">
                    Quantité
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={quantite}
                    onChange={(e) => setQuantite(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-[#F8F7F4] dark:bg-[#141517] text-sm font-mono-tabular text-[#1A1C1F] dark:text-[#F4F2EE] focus:outline-none focus:ring-2 focus:ring-[#5CA47B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64686E] dark:text-[#9C9991] mb-1.5">
                    Unité
                  </label>
                  <select
                    value={unite}
                    onChange={(e) => setUnite(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-[#F8F7F4] dark:bg-[#141517] text-sm text-[#1A1C1F] dark:text-[#F4F2EE] focus:outline-none focus:ring-2 focus:ring-[#5CA47B]"
                  >
                    {UNITES_COURANTES.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-medium text-[#64686E] dark:text-[#9C9991] mb-1.5">
                    Lieu de rangement
                  </label>
                  <select
                    value={lieuId}
                    onChange={(e) => setLieuId(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-[#F8F7F4] dark:bg-[#141517] text-sm text-[#1A1C1F] dark:text-[#F4F2EE] focus:outline-none focus:ring-2 focus:ring-[#5CA47B]"
                  >
                    {lieux.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.nom}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Type de date (DLC vs DDM) */}
              <div>
                <label className="block text-xs font-medium text-[#64686E] dark:text-[#9C9991] mb-1.5">
                  Type de date limite
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F2F0EB] dark:bg-[#141517]">
                  <button
                    type="button"
                    onClick={() => setTypeDate('DLC')}
                    className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                      typeDate === 'DLC'
                        ? 'bg-white dark:bg-[#262930] text-[#1A1C1F] dark:text-[#F4F2EE] shadow-sm'
                        : 'text-[#64686E] dark:text-[#9C9991]'
                    }`}
                  >
                    DLC (À consommer jusqu’au)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTypeDate('DDM')}
                    className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                      typeDate === 'DDM'
                        ? 'bg-white dark:bg-[#262930] text-[#1A1C1F] dark:text-[#F4F2EE] shadow-sm'
                        : 'text-[#64686E] dark:text-[#9C9991]'
                    }`}
                  >
                    DDM (De préférence avant)
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-[#64686E] dark:text-[#9C9991]">
                  {typeDate === 'DLC'
                    ? 'Produit frais périssable : marqué « À jeter » une fois la date dépassée.'
                    : 'Produit sec, conserve ou UHT : marqué « À consommer en priorité » sans danger après la date.'}
                </p>
              </div>

              {/* Date en un geste */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-[#64686E] dark:text-[#9C9991]">
                    Date de péremption *
                  </label>
                  {dureeMemoriseeInfo && (
                    <span className="text-xs text-[#2E7D52] dark:text-[#5CA47B]">
                      Durée mémorisée : +{dureeMemoriseeInfo} j
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-4 gap-2 mb-2.5">
                  {RACCOURCIS_DATE.map((r) => (
                    <button
                      key={r.label}
                      type="button"
                      onClick={() => {
                        setDatePeremption(ajouterJours(new Date(), r.jours));
                        setDureeMemoriseeInfo(null);
                      }}
                      className="min-h-[44px] rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-[#F8F7F4] dark:bg-[#141517] text-xs font-semibold text-[#1A1C1F] dark:text-[#F4F2EE] hover:border-[#5CA47B] active:scale-[0.98] transition-all whitespace-nowrap"
                    >
                      {r.label}
                    </button>
                  ))}
                </div>

                <input
                  type="date"
                  value={datePeremption}
                  onChange={(e) => {
                    setDatePeremption(e.target.value);
                    setDureeMemoriseeInfo(null);
                  }}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-[#F8F7F4] dark:bg-[#141517] text-sm font-mono-tabular text-[#1A1C1F] dark:text-[#F4F2EE] focus:outline-none focus:ring-2 focus:ring-[#5CA47B]"
                />
              </div>

              {/* Prix unitaire estimé & seuil minimal */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-medium text-[#64686E] dark:text-[#9C9991] mb-1.5">
                    Prix estimé / unité (€)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={prixEstime}
                    onChange={(e) => setPrixEstime(e.target.value)}
                    placeholder="Ex. 1.50"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-[#F8F7F4] dark:bg-[#141517] text-sm font-mono-tabular text-[#1A1C1F] dark:text-[#F4F2EE] focus:outline-none focus:ring-2 focus:ring-[#5CA47B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64686E] dark:text-[#9C9991] mb-1.5">
                    Seuil stock min. (courses auto)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={seuilMinimal}
                    onChange={(e) => setSeuilMinimal(e.target.value)}
                    placeholder="0 = désactivé"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-[#F8F7F4] dark:bg-[#141517] text-sm font-mono-tabular text-[#1A1C1F] dark:text-[#F4F2EE] focus:outline-none focus:ring-2 focus:ring-[#5CA47B]"
                  />
                </div>
              </div>

              {erreurForm && (
                <p className="text-sm text-[#C94A4A] dark:text-[#F28B8B] font-medium">
                  {erreurForm}
                </p>
              )}
            </form>
          )}
        </div>

        {!scannerOuvert && (
          <div className="p-4 border-t border-[#E6E3DC] dark:border-[#2C2F36] bg-white dark:bg-[#1D1F23] shrink-0">
            <button
              type="submit"
              form="form-ajout-article"
              className="w-full min-h-[52px] rounded-xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] font-semibold text-base flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.99] transition-all"
            >
              <Check className="w-5 h-5" />
              <span>
                {articleToEdit
                  ? 'Enregistrer les modifications'
                  : modeRafale
                    ? 'Valider et scanner le suivant'
                    : 'Ajouter au stock'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
