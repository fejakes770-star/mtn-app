import { useState } from 'react';
import { Download, Share, X, Check } from 'lucide-react';
import { usePWAInstall } from '@/src/hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { canInstall, isInstalled, isIOS, hasNativePrompt, promptInstall } = usePWAInstall();
  const [showInstructions, setShowInstructions] = useState(false);

  if (isInstalled) {
    if (compact) return null;
    return (
      <div className="flex items-center gap-2 rounded-xl border border-[#e2e8f0] bg-[#f8f9fa] px-3.5 py-2.5 text-xs font-medium text-[#475569] dark:border-white/10 dark:bg-[#1A1A1A] dark:text-white/75">
        <Check className="h-4 w-4 shrink-0 text-[#12a644] dark:text-[#22c55e]" />
        <span>Installed on this device</span>
      </div>
    );
  }

  if (!canInstall && !compact) {
    return null;
  }

  if (!canInstall) return null;

  const handleClick = async () => {
    if (hasNativePrompt) {
      await promptInstall();
    } else {
      setShowInstructions(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'flex w-full items-center justify-between rounded-xl bg-[#16a34a] px-3.5 py-2.5 text-sm font-semibold text-white transition active:scale-[0.98]'
            : 'flex w-full items-center justify-between rounded-xl border border-[#22c55e]/35 bg-[#16a34a]/15 px-4 py-3 text-sm font-semibold text-[#0f172a] transition active:scale-[0.98] dark:text-white'
        }
      >
        <span className="flex items-center gap-2.5">
          <Download className="h-4 w-4 shrink-0" />
          <span>Install App</span>
        </span>
        <span className="text-[11px] font-medium opacity-80">
          {isIOS ? 'Add to Home' : 'Fast Access'}
        </span>
      </button>

      {showInstructions && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
          onClick={() => setShowInstructions(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#e2e8f0] bg-white p-5 text-[#0f172a] shadow-2xl dark:border-white/10 dark:bg-[#181818] dark:text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold">Install My Football News</h3>
              <button
                type="button"
                onClick={() => setShowInstructions(false)}
                className="rounded-full p-1 text-[#64748b] hover:bg-black/5 dark:text-white/60 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-[#334155] dark:text-white/80">
                <li className="flex items-start gap-2">
                  <span className="font-semibold text-[#12a644] dark:text-[#22c55e]">1.</span>
                  <span>
                    Tap the <Share className="mx-1 inline h-4 w-4" /> Share button in Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-semibold text-[#12a644] dark:text-[#22c55e]">2.</span>
                  <span>Scroll down and tap &ldquo;Add to Home Screen&rdquo;.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-semibold text-[#12a644] dark:text-[#22c55e]">3.</span>
                  <span>Tap &ldquo;Add&rdquo; in the top right corner.</span>
                </li>
              </ol>
            ) : (
              <p className="text-sm text-[#334155] dark:text-white/80">
                Open your browser menu and select &ldquo;Install app&rdquo; or &ldquo;Add to Home screen&rdquo;.
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
