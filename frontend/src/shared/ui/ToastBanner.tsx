'use client';

import { useEffect } from 'react';

interface ToastBannerProps {
  message: string | null;
  type?: 'success' | 'error' | 'warning';
  onDismiss: () => void;
  autoHideMs?: number;
}

const STYLES: Record<'success' | 'error' | 'warning', string> = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  error: 'border-red-200 bg-red-50 text-red-800',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
};

export function ToastBanner({
  message,
  type = 'success',
  onDismiss,
  autoHideMs = 4500,
}: ToastBannerProps) {
  useEffect(() => {
    if (!message || type === 'error' || autoHideMs <= 0) return;
    const timer = setTimeout(onDismiss, autoHideMs);
    return () => clearTimeout(timer);
  }, [message, type, autoHideMs, onDismiss]);

  if (!message) return null;

  return (
    <div
      role={type === 'error' ? 'alert' : 'status'}
      className={`fixed bottom-4 right-4 z-50 flex max-w-sm items-start gap-3 rounded-lg border px-3.5 py-2.5 text-sm shadow-md ${STYLES[type]}`}
    >
      <p className="flex-1 leading-5">{message}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Đóng thông báo"
        className="shrink-0 rounded px-1.5 py-0.5 text-xs font-semibold opacity-70 hover:opacity-100"
      >
        ✕
      </button>
    </div>
  );
}
