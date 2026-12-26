import { useEffect, useState } from "react";
import { Eye, Play, PlayCircle } from "lucide-react";
import SectionHeader from "@/src/components/football/SectionHeader";
import { getResolvedMemberPhoto, subscribeOfflinePhotos } from "@/src/data/offlinePhotoStore";

export default function VideosSection({
  videos = [],
  loading = false,
  onSeeAll,
  onSelectVideo,
}) {
  const [photoVersion, setPhotoVersion] = useState(0);

  useEffect(() => {
    return subscribeOfflinePhotos(() => setPhotoVersion((v) => v + 1));
  }, []);

  const showSkeletons = loading && videos.length === 0;

  return (
    <section
      id="videos"
      data-mfn-exact="true"
      className="scroll-mt-28 border-b border-[#e2e8f0] bg-white dark:border-[#121212] dark:bg-[#1E1E1E]"
    >
      <SectionHeader
        icon={PlayCircle}
        title="Videos"
        action="See All"
        onAction={onSeeAll}
      />

      <div
        data-box-track="true"
        className="no-scrollbar flex touch-pan-x touch-pan-y gap-px overflow-x-auto bg-[#e2e8f0] dark:bg-[#121212]"
      >
        {showSkeletons
          ? Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="w-[62%] shrink-0 bg-white px-2.5 py-2.5 sm:w-[260px] dark:bg-[#1E1E1E]"
              >
                <div className="aspect-video w-full animate-pulse rounded-xl bg-[#e2e8f0] dark:bg-[#2a2a2a]" />
                <div className="mt-2 h-3 w-4/5 animate-pulse rounded bg-[#e2e8f0] dark:bg-[#2a2a2a]" />
                <div className="mt-1.5 h-2.5 w-3/5 animate-pulse rounded bg-[#f1f5f9] dark:bg-[#222222]" />
              </div>
            ))
          : videos.map((video) => {
              void photoVersion;
              const thumbSrc = getResolvedMemberPhoto(video.image) || video.image;
              return (
              <article
                key={video.id}
                onClick={() => onSelectVideo?.(video)}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelectVideo?.(video);
                  }
                }}
                className="mfn-tap-row w-[62%] shrink-0 cursor-pointer bg-white px-2.5 py-2.5 transition-colors hover:bg-[#f8f9fa] sm:w-[260px] dark:bg-[#1E1E1E] dark:hover:bg-[#242424]"
              >
                <div data-preserve-dark="true" className="relative overflow-hidden rounded-xl bg-[#171717]">
                  <img
                    src={thumbSrc}
                    alt={video.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="aspect-video w-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/25">
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-red-600/90 shadow-md">
                      <Play className="ml-0.5 h-4 w-4 fill-white text-white" />
                    </span>
                  </div>
                  <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-white">
                    <Eye className="h-3 w-3" />
                    {video.views}
                  </span>
                  <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {video.league}
                  </span>
                </div>

                <h3 className="mt-2 line-clamp-1 text-[12px] font-bold tracking-tight text-[#0f172a] dark:text-[#f5f5f5]">
                  {video.title}
                </h3>
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#64748b] dark:text-[#94a3b8]">
                  {video.channel} • {video.ago}
                </p>
              </article>
              );
            })}
      </div>
    </section>
  );
}
