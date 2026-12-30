import { AnimatePresence, motion } from 'framer-motion';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onCancel}
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md rounded-2xl border border-[#E0E3E7] bg-white p-6 shadow-xl dark:border-[#3C4043] dark:bg-[#282A2C]"
          >
            <h2
              id="confirm-dialog-title"
              className="font-display text-lg font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]"
            >
              {title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5F6368] dark:text-[#A8ACB3]">
              {description}
            </p>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={onCancel}
                className="rounded-full px-4 py-2 text-sm font-medium text-[#0B57D0] transition-colors hover:bg-[#E8F0FE] disabled:opacity-50 dark:text-[#A8C7FA] dark:hover:bg-[#004A77]/40"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={onConfirm}
                className={
                  destructive
                    ? 'rounded-full bg-[#D93025] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#B3261E] disabled:opacity-50'
                    : 'rounded-full bg-[#0B57D0] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0842A0] disabled:opacity-50'
                }
              >
                {loading ? 'Processing…' : confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
