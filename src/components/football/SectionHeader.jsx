import { ChevronRight } from "lucide-react";

export default function SectionHeader({
  icon: Icon,
  iconClass = "text-[#12a644] dark:text-[#00e676]",
  title,
  subtitle,
  action,
  onAction,
}) {
  return (
    <div
      data-mfn-exact="true"
      className="flex items-center justify-between gap-3 border-b border-[#e2e8f0] bg-[#f8f9fa] px-3.5 py-2.5 dark:border-[#121212] dark:bg-[#1E1E1E]"
    >
      <div className="flex min-w-0 items-center gap-2">
        {Icon && <Icon className={`h-4 w-4 shrink-0 ${iconClass}`} />}
        <h2 className="truncate text-[16px] font-bold tracking-tight text-[#0f172a] dark:text-[#f5f5f5]">
          {title}
        </h2>
        {subtitle && (
          <span className="shrink-0 font-mono text-[11px] font-medium text-[#64748b] dark:text-[#94a3b8]">
            {subtitle}
          </span>
        )}
      </div>
      {action && (
        <button
          type="button"
          onClick={onAction}
          className="mfn-tap-btn flex shrink-0 items-center gap-0.5 text-[12px] font-semibold text-emerald-700 hover:opacity-80 dark:text-[#00e676]"
        >
          {action}
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
