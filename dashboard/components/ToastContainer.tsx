'use client';

import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, AlertCircle, Loader2, X } from 'lucide-react';
import type { ToastMessage } from '@/lib/hooks/useN8nWebhooks';

// ─── Single Toast ─────────────────────────────────────────────────────────────

interface ToastItemProps {
  toast: ToastMessage;
  onDismiss: (id: string) => void;
}

function ToastItem({ toast, onDismiss }: ToastItemProps) {
  const styleMap = {
    success: {
      border: 'border-emerald-500/30',
      bg: 'bg-emerald-500/10',
      text: 'text-emerald-300',
      icon: <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />,
    },
    error: {
      border: 'border-red-500/30',
      bg: 'bg-red-500/10',
      text: 'text-red-300',
      icon: <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />,
    },
    loading: {
      border: 'border-violet-500/30',
      bg: 'bg-violet-500/10',
      text: 'text-violet-300',
      icon: <Loader2 className="h-4 w-4 text-violet-400 shrink-0 animate-spin" />,
    },
  };

  const s = styleMap[toast.variant];

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.96 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className={`flex items-start gap-3 rounded-xl border ${s.border} ${s.bg} px-4 py-3 shadow-xl backdrop-blur-md min-w-[280px] max-w-sm`}
    >
      <div className="mt-0.5">{s.icon}</div>
      <p className={`flex-1 text-xs font-medium leading-snug ${s.text}`}>
        {toast.message}
      </p>
      {toast.variant !== 'loading' && (
        <button
          onClick={() => onDismiss(toast.id)}
          className="ml-1 mt-0.5 shrink-0 text-zinc-600 hover:text-zinc-300 transition-colors"
          aria-label="Dismiss"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </motion.div>
  );
}

// ─── Toast Container ──────────────────────────────────────────────────────────

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export default function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  return (
    <div
      className="fixed bottom-5 right-5 z-[9999] flex flex-col gap-2 items-end pointer-events-none"
      aria-live="polite"
      aria-label="Notifications"
    >
      <AnimatePresence mode="popLayout">
        {toasts.map((t) => (
          <div key={t.id} className="pointer-events-auto">
            <ToastItem toast={t} onDismiss={onDismiss} />
          </div>
        ))}
      </AnimatePresence>
    </div>
  );
}
