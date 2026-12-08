import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, X, AlertCircle } from 'lucide-react';

function playScanBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1200, ctx.currentTime);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch (_e) {
    // ignore audio failure
  }
}

export default function CameraBarcodeModal({ open, onClose, onScan }) {
  const [error, setError] = useState('');
  const lastScanRef = useRef({ code: '', ts: 0 });

  useEffect(() => {
    if (!open) return undefined;
    setError('');

    const scanner = new Html5Qrcode('pos-camera-reader');
    let stopped = false;

    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 12, qrbox: { width: 250, height: 150 } },
        (decodedText) => {
          const now = Date.now();
          if (
            lastScanRef.current.code === decodedText &&
            now - lastScanRef.current.ts < 1500
          ) {
            return;
          }
          lastScanRef.current = { code: decodedText, ts: now };
          playScanBeep();
          onScan(decodedText);
        },
        () => {}
      )
      .catch(() => {
        if (!stopped) {
          setError(
            'Unable to access camera. Ensure browser camera permission is granted (HTTPS or localhost required), or use the barcode input box for USB/manual entry.'
          );
        }
      });

    return () => {
      stopped = true;
      scanner
        .stop()
        .then(() => scanner.clear())
        .catch(() => {});
    };
  }, [open, onScan]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-5 shadow-lg space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <Camera className="w-5 h-5 text-teal-600" />
            <span>Camera Barcode Scanner</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error ? (
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : (
          <div id="pos-camera-reader" className="w-full rounded-lg overflow-hidden bg-slate-900 min-h-[220px]" />
        )}

        <p className="text-xs text-slate-500">
          Align EAN-13, UPC, Code 128, or QR barcodes inside the viewfinder to add items directly to the POS cart.
        </p>
      </div>
    </div>
  );
}
