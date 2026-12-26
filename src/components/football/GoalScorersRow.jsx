export default function GoalScorersRow({ goalScorers, compact = false, className = "" }) {
  if (!Array.isArray(goalScorers) || goalScorers.length === 0) return null;

  const formatEntry = (g) => {
    const suffix = g.isOwnGoal ? " (OG)" : g.isPenalty ? " (P)" : "";
    return `${g.playerName} ${g.minuteLabel}${suffix}`;
  };

  const homeText = goalScorers
    .filter((g) => g.teamSide === "home")
    .map(formatEntry)
    .join(", ");

  const awayText = goalScorers
    .filter((g) => g.teamSide === "away")
    .map(formatEntry)
    .join(", ");

  if (!homeText && !awayText) return null;

  const hasBoth = Boolean(homeText && awayText);

  return (
    <div
      className={`grid grid-cols-[1fr_auto_1fr] items-stretch gap-2.5 ${
        compact ? "mt-2 text-[10.5px]" : "mt-2.5 text-[11.5px]"
      } font-medium leading-[1.35] text-white/80 ${className}`}
    >
      <div className="min-w-0 break-words text-center">{homeText}</div>
      <div className="flex items-center justify-center py-0.5">
        {hasBoth ? <span className="h-full min-h-[14px] w-px bg-white/25" /> : <span className="w-px" />}
      </div>
      <div className="min-w-0 break-words text-center">{awayText}</div>
    </div>
  );
}
