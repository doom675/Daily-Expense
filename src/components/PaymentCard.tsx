import React from 'react';
import type {Payment} from '../types/expense';
import {formatPKR} from '../utils/currency';
import {formatEnglishDate, formatTime12} from '../utils/dates';

interface PaymentCardProps {
  payment: Payment;
  paymentTypeName: string;
  categoryName: string;
  showDate?: boolean;
  onClick: (payment: Payment) => void;
}

export const PaymentCard: React.FC<PaymentCardProps> = ({
  payment,
  paymentTypeName,
  categoryName,
  showDate = false,
  onClick,
}) => {
  const isIn = payment.type === 'in';
  const amountColor = isIn ? 'text-[#12704A]' : 'text-[#B3362B]';
  const signedAmount = `${isIn ? '+' : '-'}${formatPKR(payment.amount)}`;

  return (
    <button
      type="button"
      onClick={() => onClick(payment)}
      className="w-full text-left bg-white rounded-[18px] px-4 py-3.5 border border-[#E6E3D8]/80 shadow-[0_1px_2px_rgba(23,36,31,0.03)] hover:border-[#0F5C45]/30 active:scale-[0.99] transition-all flex items-center justify-between gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C45]/40"
    >
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold text-[#17241F] leading-snug truncate">
          {categoryName || 'Other'}
        </p>
        {payment.note.trim() ? (
          <p className="text-[13.5px] text-[#56635D] leading-snug mt-0.5 line-clamp-2">
            {payment.note}
          </p>
        ) : null}
        <p className="text-[12px] text-[#56635D] mt-1 flex items-center flex-wrap gap-x-1.5 gap-y-0.5">
          <span>{paymentTypeName || 'Cash'}</span>
          <span aria-hidden="true">·</span>
          {showDate && (
            <>
              <span>{formatEnglishDate(payment.date)}</span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span className="tabular-nums">{formatTime12(payment.time)}</span>
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className={`text-[15px] font-bold tabular-nums whitespace-nowrap ${amountColor}`}>
          {signedAmount}
        </p>
      </div>
    </button>
  );
};
