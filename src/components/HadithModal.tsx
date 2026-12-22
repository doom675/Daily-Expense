import React, {useEffect} from 'react';
import type {HadithItem} from '../data/hadith';

interface HadithModalProps {
  hadith: HadithItem;
  open: boolean;
  onClose: () => void;
}

export const HadithModal: React.FC<HadithModalProps> = ({hadith, open, onClose}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#17241F]/50 backdrop-blur-[2px] p-5 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hadith-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm max-h-[85vh] overflow-y-auto bg-white rounded-[24px] shadow-2xl border border-[#E6E3D8] animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0F5C45] rounded-t-[24px] px-6 py-4 text-center">
          <h2
            id="hadith-title"
            dir="rtl"
            lang="ur"
            className="font-urdu text-[19px] font-semibold text-[#E9C46A] leading-[2]"
          >
            حدیثِ نبوی ﷺ
          </h2>
        </div>

        <div className="px-6 py-7 text-center">
          <p
            dir="rtl"
            lang="ur"
            className="font-urdu text-[20px] font-semibold text-[#17241F] leading-[2.3] text-balance"
          >
            &rdquo;{hadith.text}&ldquo;
          </p>
          <p
            dir="rtl"
            lang="ur"
            className="font-urdu mt-4 text-[14px] font-medium text-[#56635D] leading-[2]"
          >
            {hadith.reference}
          </p>

          <button
            type="button"
            onClick={onClose}
            className="mt-7 w-full min-h-[48px] rounded-[14px] bg-[#0F5C45] text-white text-[15px] font-semibold hover:bg-[#0B4634] active:scale-[0.99] transition-all"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
