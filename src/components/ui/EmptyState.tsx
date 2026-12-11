import { Inbox, type LucideIcon } from 'lucide-react';

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-stone-400">
      <Icon className="w-7 h-7" />
      <p className="text-sm font-semibold text-stone-500">{title}</p>
      {description && <p className="text-xs text-stone-400 max-w-sm">{description}</p>}
    </div>
  );
}
