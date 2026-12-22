import React, {useState} from 'react';
import {Download, Share, Smartphone} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return (
      <p className="text-sm text-[#12704A] font-medium">
        Installed on this device and ready for offline use.
      </p>
    );
  }

  return (
    <>
      {isInstallable ? (
        <button
          type="button"
          onClick={install}
          className="w-full min-h-[48px] rounded-[14px] bg-[#0F5C45] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#0B4634] active:scale-[0.99] transition-all"
        >
          <Download className="w-4 h-4" />
          Install Daily Expense
        </button>
      ) : isIOS ? (
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="w-full min-h-[48px] rounded-[14px] bg-[#0F5C45] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#0B4634] active:scale-[0.99] transition-all"
        >
          <Smartphone className="w-4 h-4" />
          Install on iPhone / iPad
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="w-full min-h-[48px] rounded-[14px] bg-[#F6F5EF] border border-[#E6E3D8] text-[#17241F] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#ECE9DF] transition-colors"
        >
          <Smartphone className="w-4 h-4" />
          How to Install on Phone
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#17241F]/45 backdrop-blur-[2px] p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-[24px] p-6 shadow-xl border border-[#E6E3D8] animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-[#17241F]">
              {isIOS ? 'Install on iPhone / iPad' : 'Install on Your Phone'}
            </h3>
            {isIOS ? (
              <ol className="mt-3 space-y-2.5 text-sm text-[#56635D] leading-relaxed list-decimal list-inside">
                <li>
                  Tap the <span className="inline-flex items-center gap-1 font-semibold text-[#17241F]"><Share className="w-3.5 h-3.5" /> Share</span> button in Safari.
                </li>
                <li>
                  Scroll down and tap <strong className="text-[#17241F]">Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong className="text-[#17241F]">Add</strong> to launch Daily Expense offline.
                </li>
              </ol>
            ) : (
              <ol className="mt-3 space-y-2.5 text-sm text-[#56635D] leading-relaxed list-decimal list-inside">
                <li>Open the browser menu (three dots) on Chrome or Edge.</li>
                <li>
                  Select <strong className="text-[#17241F]">Install app</strong> or{' '}
                  <strong className="text-[#17241F]">Add to Home screen</strong>.
                </li>
                <li>Once added, Daily Expense opens full screen and works offline.</li>
              </ol>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full min-h-[46px] rounded-[14px] bg-[#0F5C45] text-white text-sm font-semibold hover:bg-[#0B4634] transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
};
