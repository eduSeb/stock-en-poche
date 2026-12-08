import React, { useEffect, useRef, useState } from 'react';
import { Camera, Keyboard, X } from 'lucide-react';

interface BarcodeScannerProps {
  onDetect: (barcode: string) => void;
  onClose: () => void;
}

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

export const BarcodeScanner: React.FC<BarcodeScannerProps> = ({ onDetect, onClose }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const detectedRef = useRef(false);
  const [erreurCamera, setErreurCamera] = useState<string | null>(null);
  const [moteurActif, setMoteurActif] = useState<'natif' | 'zxing' | 'initialisation'>(
    'initialisation'
  );
  const [codeManuel, setCodeManuel] = useState('');

  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let zxingControls: { stop: () => void } | null = null;

    const triggerDetection = (raw: string) => {
      const clean = raw.trim();
      if (!clean || detectedRef.current) return;
      detectedRef.current = true;
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(40);
        } catch {
          // Vibration non supportée
        }
      }
      onDetect(clean);
    };

    const demarrerScanner = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setErreurCamera(
            'La caméra n’est pas disponible sur cet appareil ou ce navigateur. Saisissez le code-barres ci-dessous.'
          );
          return;
        }

        // Priorité à l'API native BarcodeDetector (Android / Chrome)
        if (typeof window !== 'undefined' && window.BarcodeDetector) {
          setMoteurActif('natif');
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' } },
            audio: false,
          });
          if (!active || !videoRef.current) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          videoRef.current.srcObject = stream;
          await videoRef.current.play();

          const detector = new window.BarcodeDetector({
            formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'],
          });

          const loop = async () => {
            if (!active || detectedRef.current || !videoRef.current) return;
            try {
              if (videoRef.current.readyState >= 2) {
                const codes = await detector.detect(videoRef.current);
                if (codes.length > 0 && codes[0].rawValue) {
                  triggerDetection(codes[0].rawValue);
                  return;
                }
              }
            } catch {
              // Ignorer une frame illisible
            }
            rafId = window.requestAnimationFrame(loop);
          };
          rafId = window.requestAnimationFrame(loop);
          return;
        }

        // Repli automatique vers ZXing (iOS Safari, Firefox, bureau)
        setMoteurActif('zxing');
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        const reader = new BrowserMultiFormatReader();
        if (!active || !videoRef.current) return;

        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' } } },
          videoRef.current,
          (result) => {
            if (result && active && !detectedRef.current) {
              triggerDetection(result.getText());
            }
          }
        );
        if (!active) {
          controls.stop();
          return;
        }
        zxingControls = controls;
      } catch (err: unknown) {
        if (!active) return;
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Accès caméra refusé. Autorisez la caméra dans votre navigateur ou saisissez le code manuellement.'
            : 'Impossible d’ouvrir la caméra. Vous pouvez encoder le code-barres ci-dessous.';
        setErreurCamera(msg);
      }
    };

    void demarrerScanner();

    return () => {
      active = false;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (zxingControls) {
        try {
          zxingControls.stop();
        } catch {
          // Déjà arrêté
        }
      }
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [onDetect]);

  const soumettreCodeManuel = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = codeManuel.replace(/\s+/g, '');
    if (clean.length >= 8) {
      onDetect(clean);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-medium text-[#1A1C1F] dark:text-[#F4F2EE]">
          <Camera className="w-4 h-4 text-[#2E7D52] dark:text-[#5CA47B]" />
          <span>Scanner un code-barres</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#64686E] dark:text-[#9C9991] hover:bg-[#F2F0EB] dark:hover:bg-[#262930] inline-flex items-center gap-1.5"
        >
          <X className="w-4 h-4" />
          <span>Fermer</span>
        </button>
      </div>

      {erreurCamera ? (
        <div className="rounded-2xl border border-[#E6E3DC] dark:border-[#2C2F36] bg-[#F8F7F4] dark:bg-[#141517] p-5 text-sm text-[#494D54] dark:text-[#C9C5BC]">
          <p>{erreurCamera}</p>
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-2xl bg-black aspect-[4/3] w-full">
          <video
            ref={videoRef}
            playsInline
            muted
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <div className="w-full max-w-[260px] h-28 rounded-xl border-2 border-[#5CA47B] shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
          </div>
          <div className="pointer-events-none absolute bottom-3 inset-x-3 flex items-center justify-between text-xs text-white/90 bg-black/55 backdrop-blur-sm rounded-lg px-3 py-1.5">
            <span>Placez le code-barres dans le cadre</span>
            <span className="font-mono-tabular opacity-80">
              {moteurActif === 'natif'
                ? 'BarcodeDetector'
                : moteurActif === 'zxing'
                  ? 'ZXing'
                  : 'Caméra...'}
            </span>
          </div>
        </div>
      )}

      <form onSubmit={soumettreCodeManuel} className="flex gap-2">
        <div className="relative flex-1">
          <Keyboard className="w-4 h-4 text-[#64686E] dark:text-[#9C9991] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            inputMode="numeric"
            value={codeManuel}
            onChange={(e) => setCodeManuel(e.target.value)}
            placeholder="Ou taper un EAN (ex. 5410126000105)"
            className="w-full min-h-[48px] pl-10 pr-3 rounded-xl border border-[#D9D5CC] dark:border-[#343842] bg-white dark:bg-[#141517] text-sm font-mono-tabular text-[#1A1C1F] dark:text-[#F4F2EE] placeholder:font-sans placeholder:text-[#888B91] focus:outline-none focus:ring-2 focus:ring-[#5CA47B]"
          />
        </div>
        <button
          type="submit"
          disabled={codeManuel.replace(/\s+/g, '').length < 8}
          className="min-h-[48px] px-4 rounded-xl bg-[#2E7D52] dark:bg-[#5CA47B] text-white dark:text-[#111315] font-semibold text-sm disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          Chercher
        </button>
      </form>
    </div>
  );
};
