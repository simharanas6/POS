interface EmptyProps {
  icon: React.ReactNode;
  title: string;
  hint?: string;
}

export default function EmptyState({ icon, title, hint }: EmptyProps) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center">
      <div className="w-12 h-12 rounded-xl bg-cream flex items-center justify-center text-brand mb-3">
        {icon}
      </div>
      <p className="font-semibold text-ink">{title}</p>
      {hint && <p className="text-sm text-ink-faint mt-1 max-w-xs">{hint}</p>}
    </div>
  );
}
