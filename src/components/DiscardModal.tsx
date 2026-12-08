import React, { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { MOTIFS_GASPILLAGE, type Article } from '../types/models.ts';

interface DiscardModalProps {
  article: Article | null;
  onConfirm: (articleId: string, motif: string) => void;
  onClose: () => void;
}

export const DiscardModal: React.FC<DiscardModalProps> = ({
  article,
  onConfirm,
  onClose,
}) => {
  const [motif, setMotif] = useState<string>(MOTIFS_GASPILLAGE[0]);

  if (!article) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#1D1F23] border-t sm:border border-[#E6E3DC] dark:border-[#2C2F36] p-6 shadow-2xl">
        <div className="w-10 h-1.5 bg-[#D9D5CC] dark:bg-[#343842] rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]">
              Déclarer comme jeté
            </h3>
            <p className="mt-1 text-sm text-[#64686E] dark:text-[#9C9991]">
              {article.nom} · {article.quantite} {article.unite}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#64686E] dark:text-[#9C9991] hover:bg-[#F2F0EB] dark:hover:bg-[#262930]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="mt-4 text-xs text-[#64686E] dark:text-[#9C9991]">
          Choisissez le motif pour alimenter vos statistiques mensuelles anti-gaspillage :
        </p>

        <div className="mt-3 space-y-2">
          {MOTIFS_GASPILLAGE.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMotif(m)}
              className={`w-full min-h-[48px] px-4 rounded-xl border text-left text-sm font-medium transition-colors ${
                motif === m
                  ? 'border-[#C94A4A] bg-[#C94A4A]/10 text-[#A83232] dark:text-[#F28B8B]'
                  : 'border-[#E6E3DC] dark:border-[#2C2F36] text-[#1A1C1F] dark:text-[#F4F2EE] hover:bg-[#F8F7F4] dark:hover:bg-[#262930]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] rounded-xl border border-[#D9D5CC] dark:border-[#343842] text-sm font-semibold text-[#1A1C1F] dark:text-[#F4F2EE] hover:bg-[#F8F7F4] dark:hover:bg-[#262930]"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={() => onConfirm(article.id, motif)}
            className="min-h-[48px] rounded-xl bg-[#C94A4A] text-white text-sm font-semibold hover:opacity-90 inline-flex items-center justify-center gap-2"
          >
            <Trash2 className="w-4 h-4" />
            <span>Confirmer</span>
          </button>
        </div>
      </div>
    </div>
  );
};
