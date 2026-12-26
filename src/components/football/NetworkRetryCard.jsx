import { RefreshCw, WifiOff } from "lucide-react";

export default function NetworkRetryCard({
  variant = "full",
  title = "Network Connection Issue",
  message = "We couldn't reach My Football News right now. Check your connection and try again.",
  onRetry,
  className = "",
}) {
  if (variant === "compact") {
    return (
      <div
        data-mfn-exact="true"
        className={`flex items-center justify-between gap-3 rounded-xl border border-[#e2e8f0] bg-white px-3 py-2.5 dark:border-[#1d1d1d] dark:bg-[#0a0a0a] ${className}`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-500/10">
            <WifiOff className="h-4 w-4 text-rose-500" />
          </span>
          <p className="truncate text-[12px] font-medium text-[#0f172a] dark:text-[#f5f5f5]">
            {message}
          </p>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="mfn-tap-btn flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-[#12a644] px-3 py-1.5 text-[12px] font-bold text-white hover:bg-[#0e8a38]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  return (
    <div
      data-mfn-exact="true"
      className={`mx-auto my-10 max-w-md rounded-2xl border border-[#e2e8f0] bg-white p-6 text-center dark:border-[#1d1d1d] dark:bg-[#1E1E1E] ${className}`}
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/10">
        <WifiOff className="h-6 w-6 text-rose-500" />
      </div>
      <h3 className="mt-3.5 text-[16px] font-bold tracking-tight text-[#0f172a] dark:text-[#f5f5f5]">
        {title}
      </h3>
      <p className="mt-1.5 text-[13px] leading-relaxed text-[#64748b] dark:text-[#94a3b8]">
        {message}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mfn-tap-btn mx-auto mt-4 flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#12a644] px-6 text-[14px] font-bold text-white hover:bg-[#0e8a38]"
      >
        <RefreshCw className="h-4 w-4" />
        Retry
      </button>
    </div>
  );
}
