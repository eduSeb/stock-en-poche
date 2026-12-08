import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] font-semibold transition-colors hover:opacity-90 active:scale-[0.98] whitespace-nowrap shrink-0 min-h-[44px] ${
          compact ? 'px-3.5 py-2 text-xs' : 'px-5 py-3 text-sm w-full sm:w-auto'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Installer sur l’écran d’accueil</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-white dark:bg-[#1D1F23] text-[#1A1C1F] dark:text-[#F4F2EE] font-medium transition-colors hover:bg-[#F2F0EB] dark:hover:bg-[#262930] whitespace-nowrap shrink-0 min-h-[44px] ${
            compact ? 'px-3.5 py-2 text-xs' : 'px-5 py-3 text-sm w-full sm:w-auto'
          }`}
        >
          <Share className="w-4 h-4 shrink-0" />
          <span>Installer sur iPhone / iPad</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#1D1F23] border border-[#E6E3DC] dark:border-[#2C2F36] p-6 shadow-xl">
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-lg font-semibold text-[#1A1C1F] dark:text-[#F4F2EE]">
                  Installer Garde-Manger sur iOS
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fermer"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#64686E] dark:text-[#9C9991] hover:bg-[#F2F0EB] dark:hover:bg-[#262930]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm text-[#494D54] dark:text-[#C9C5BC] leading-relaxed list-decimal list-inside">
                <li>
                  Appuyez sur le bouton <strong>Partager</strong> en bas de Safari.
                </li>
                <li>
                  Faites défiler et choisissez <strong>Sur l’écran d’accueil</strong>.
                </li>
                <li>
                  Validez en appuyant sur <strong>Ajouter</strong> en haut à droite.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full min-h-[48px] rounded-xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] font-semibold text-sm"
              >
                Compris
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
