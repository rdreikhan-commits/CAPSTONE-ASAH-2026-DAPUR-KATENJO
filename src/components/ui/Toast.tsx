import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastData {
  msg: string;
  type: ToastType;
}

const TOAST_STYLES: Record<
  ToastType,
  { icon: typeof CheckCircle2; iconClass: string; accentClass: string }
> = {
  success: { icon: CheckCircle2, iconClass: 'text-emerald-400', accentClass: 'border-emerald-500/40' },
  error: { icon: XCircle, iconClass: 'text-red-400', accentClass: 'border-red-500/40' },
  warning: { icon: AlertTriangle, iconClass: 'text-amber-400', accentClass: 'border-amber-500/40' },
  info: { icon: Info, iconClass: 'text-sky-400', accentClass: 'border-sky-500/40' },
};

export function ToastViewport({
  toast,
  position = 'corner',
}: {
  toast: ToastData | null;
  position?: 'corner' | 'bottom-bar';
}) {
  if (!toast) return null;
  const { icon: Icon, iconClass, accentClass } = TOAST_STYLES[toast.type];
  const positionClass =
    position === 'bottom-bar'
      ? 'bottom-20 left-4 right-4 max-w-md mx-auto'
      : 'bottom-5 right-5 max-w-sm';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`no-print fixed ${positionClass} z-50 bg-stone-900 text-white px-4 py-3 rounded-xl shadow-xl border ${accentClass} text-xs font-medium flex items-start gap-2.5`}
    >
      <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconClass}`} />
      <span>{toast.msg}</span>
    </div>
  );
}
