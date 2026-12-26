import { useEffect, useMemo, useState } from "react";
import { Check, Shield, Star, X } from "lucide-react";
import { ALL_FOLLOW_CLUBS } from "@/src/data/followClubs";
import { getPlayerCartoonAvatar } from "@/src/data/offlineCartoonStore";
import { getOfflinePlayerById } from "@/src/data/offlinePlayerStore";
import { getResolvedMemberPhoto } from "@/src/data/offlinePhotoStore";
import { fetchPublicUserProfile } from "@/src/data/userActivityStore";

const CLUBS_BY_ID = new Map(ALL_FOLLOW_CLUBS.map((c) => [c.id, c]));

export default function PublicUserProfileModal({
  target,
  onClose,
  onOpenClubProfile,
  onOpenPlayerProfile,
}) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!target) {
      setProfile(null);
      return;
    }
    let active = true;
    const rawName = String(target.author || target.displayName || "Football Fan")
      .split("@")[0]
      .trim() || "Football Fan";
    const optimisticHandle =
      String(target.handle || rawName.toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 24)) ||
      "fan";

    setProfile({
      uid: target.uid || "",
      displayName: rawName,
      handle: optimisticHandle,
      bio:
        target.teamLabel && target.teamSide !== "neutral"
          ? `Matchday supporter · ${target.teamLabel}`
          : "Football supporter | Live scores, news & comments",
      avatarUrl: target.avatarImg || target.avatarUrl || "",
      avatarBg: target.avatarBg || "#16a34a",
      initials: target.initials || rawName[0]?.toUpperCase() || "F",
      favoriteClubId: "",
      followedClubIds: [],
      followedPlayerIds: [],
      teamLabel: target.teamLabel || "",
      teamSide: target.teamSide || "neutral",
      verified: Boolean(target.uid),
      isSelf: false,
    });

    setLoading(Boolean(target.uid));
    fetchPublicUserProfile(target)
      .then((resolved) => {
        if (active && resolved) {
          setProfile(resolved);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [target]);

  useEffect(() => {
    if (!target) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [target, onClose]);

  const favoriteClub = useMemo(() => {
    if (!profile?.favoriteClubId || profile.favoriteClubId === "none") return null;
    return CLUBS_BY_ID.get(profile.favoriteClubId) || null;
  }, [profile?.favoriteClubId]);

  const followedClubs = useMemo(() => {
    const ids = new Set(profile?.followedClubIds || []);
    if (profile?.favoriteClubId && profile.favoriteClubId !== "none") {
      ids.add(profile.favoriteClubId);
    }
    const list = [];
    for (const cid of ids) {
      const c = CLUBS_BY_ID.get(cid);
      if (c) list.push(c);
    }
    return list;
  }, [profile]);

  const followedPlayers = useMemo(() => {
    const list = [];
    for (const pid of profile?.followedPlayerIds || []) {
      const p = getOfflinePlayerById(pid);
      if (p) list.push(p);
    }
    return list;
  }, [profile]);

  if (!target || !profile) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${profile.displayName} public profile`}
    >
      <div
        data-mfn-exact="true"
        className="w-full max-w-[430px] overflow-hidden rounded-3xl border border-[#e2e8f0] bg-white text-[#0f172a] shadow-2xl dark:border-white/[0.08] dark:bg-[#141414] dark:text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-[#e2e8f0] px-4 py-3 dark:border-white/[0.06]">
          <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-[#64748b] dark:text-white/60">
            <Shield className="h-3.5 w-3.5 text-[#16a34a] dark:text-[#00c853]" />
            <span>Community Profile</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            data-pill-surface="true"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#e2e8f0] bg-[#f1f5f9] text-[#475569] transition-colors hover:text-[#0f172a] dark:border-white/[0.08] dark:bg-[#1E1E1E] dark:text-white/75 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Centered Profile Header */}
        <div className="flex flex-col items-center px-5 pb-5 pt-4 text-center">
          <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 border-[#16a34a] bg-[#f1f5f9] shadow-lg dark:border-[#00c853] dark:bg-[#1E1E1E]">
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.displayName}
                className="h-full w-full object-cover"
              />
            ) : (
              <span
                data-preserve-dark="true"
                className="flex h-full w-full items-center justify-center text-[24px] font-black text-white"
                style={{ backgroundColor: profile.avatarBg || "#16a34a" }}
              >
                {profile.initials || profile.displayName[0]?.toUpperCase() || "F"}
              </span>
            )}
          </div>

          <div className="mt-3 flex items-center justify-center gap-1.5">
            <h3 className="text-[20px] font-extrabold tracking-tight text-[#0f172a] dark:text-white">
              {profile.displayName}
            </h3>
            {profile.verified && (
              <span
                data-verified-badge="true"
                title="Verified member"
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#16a34a] text-white shadow-sm dark:bg-[#00c853]"
              >
                <Check className="h-3.5 w-3.5 stroke-[3]" />
              </span>
            )}
          </div>

          <div className="mt-0.5 flex flex-wrap items-center justify-center gap-2">
            <span className="text-[12.5px] font-medium text-[#64748b] dark:text-white/55">
              @{profile.handle}
            </span>
            {profile.teamLabel && (
              <span
                data-pill-surface="true"
                className="rounded-full border border-[#e2e8f0] bg-[#f1f5f9] px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-[#16a34a] dark:border-white/[0.08] dark:bg-[#1E1E1E] dark:text-[#22c55e]"
              >
                {profile.teamLabel}
              </span>
            )}
          </div>

          <p className="mt-2.5 max-w-[320px] text-[12.5px] leading-relaxed text-[#475569] dark:text-white/75">
            {profile.bio}
          </p>

          {favoriteClub && (
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#16a34a]/30 bg-[#16a34a]/10 px-3 py-1 text-[11.5px] font-semibold text-[#16a34a] dark:border-[#00c853]/30 dark:bg-[#00c853]/10 dark:text-[#22c55e]">
              <Star className="h-3 w-3 fill-[#16a34a] text-[#16a34a] dark:fill-[#22c55e] dark:text-[#22c55e]" />
              <span>Favorite: {favoriteClub.name}</span>
            </div>
          )}
        </div>

        {/* Publicly Followed Clubs & Players */}
        <div className="border-t border-[#e2e8f0] bg-[#f8f9fa] px-4 py-3.5 dark:border-white/[0.06] dark:bg-[#101010]">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748b] dark:text-white/50">
              Following
            </span>
            {loading && (
              <span className="text-[11px] text-[#64748b] dark:text-white/40">Loading...</span>
            )}
          </div>

          {followedClubs.length === 0 && followedPlayers.length === 0 ? (
            <div className="rounded-xl border border-[#e2e8f0] bg-white px-3 py-3 text-center text-[12px] text-[#64748b] dark:border-white/[0.05] dark:bg-[#161616] dark:text-white/55">
              No public club or player badges added yet.
            </div>
          ) : (
            <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
              {followedClubs.map((club) => (
                <button
                  key={club.id}
                  type="button"
                  onClick={() => {
                    if (onOpenClubProfile) {
                      onClose?.();
                      onOpenClubProfile(club);
                    }
                  }}
                  data-pill-surface="true"
                  className="flex w-[92px] shrink-0 flex-col justify-between rounded-xl border border-[#e2e8f0] bg-white p-2.5 text-left transition-colors hover:border-[#16a34a]/50 dark:border-white/[0.07] dark:bg-[#1A1A1A] dark:hover:border-[#00c853]/40"
                >
                  <div className="flex h-10 w-full items-center justify-center">
                    {club.logo ? (
                      <img
                        src={club.logo}
                        alt={club.name}
                        className="h-9 w-9 object-contain"
                      />
                    ) : (
                      <span
                        data-preserve-dark="true"
                        className="flex h-9 w-9 items-center justify-center rounded-full text-[11px] font-extrabold text-white"
                        style={{ backgroundColor: club.bg || "#272727" }}
                      >
                        {club.short || club.name?.slice(0, 2)}
                      </span>
                    )}
                  </div>
                  <div className="mt-2">
                    <p className="line-clamp-1 text-[11.5px] font-semibold text-[#0f172a] dark:text-white">
                      {club.name}
                    </p>
                    <p className="text-[10px] text-[#64748b] dark:text-white/45">Club</p>
                  </div>
                </button>
              ))}

              {followedPlayers.map((player) => {
                const pAvatar =
                  getResolvedMemberPhoto(player) || getPlayerCartoonAvatar(player);
                return (
                  <button
                    key={player.id}
                    type="button"
                    onClick={() => {
                      if (onOpenPlayerProfile) {
                        onClose?.();
                        onOpenPlayerProfile(player);
                      }
                    }}
                    data-pill-surface="true"
                    className="flex w-[92px] shrink-0 flex-col justify-between rounded-xl border border-[#e2e8f0] bg-white p-2.5 text-left transition-colors hover:border-[#16a34a]/50 dark:border-white/[0.07] dark:bg-[#1A1A1A] dark:hover:border-[#00c853]/40"
                  >
                    <div className="flex h-10 w-full items-center justify-center">
                      <img
                        src={pAvatar}
                        alt={player.name}
                        className="h-9 w-9 rounded-full object-cover"
                      />
                    </div>
                    <div className="mt-2">
                      <p className="line-clamp-1 text-[11.5px] font-semibold text-[#0f172a] dark:text-white">
                        {player.shortName || player.name}
                      </p>
                      <p className="text-[10px] text-[#64748b] dark:text-white/45">Player</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <p className="mt-2.5 text-center text-[10.5px] text-[#64748b] dark:text-white/40">
            Public profile details only · Private contact info is never shared
          </p>
        </div>
      </div>
    </div>
  );
}
