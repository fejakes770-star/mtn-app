import { useState } from "react";
import {
  browserPopupRedirectResolver,
  createUserWithEmailAndPassword,
  getAdditionalUserInfo,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from "firebase/auth";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import { toast } from "sonner";
import AppLogo from "@/src/components/football/AppLogo";
import { auth, googleProvider } from "@/src/lib/firebase";
import {
  getAllOfflineCartoons,
  getPlayerCartoonAvatar,
} from "@/src/data/offlineCartoonStore";
import {
  saveProfilePrefs,
  syncUserSessionToFirestore,
} from "@/src/data/userActivityStore";
import { isSuperAdminUser } from "@/src/lib/adminAccess";
import { loadFollowState } from "@/src/data/followStorage";
import {
  websiteAuthLogin,
  websiteAuthMe,
  websiteAuthSignup,
} from "@/src/data/mfnWebsiteApi";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}


function formatAuthError(error) {
  const code = error?.code || "";
  if (code === "auth/network-request-failed") {
    return "Network request to Firebase Authentication failed or timed out. Check your internet connection, disable any VPN/ad-blocker blocking Google/Firebase domains, and tap the button to try again.";
  }
  if (code === "auth/popup-blocked") {
    return "Your browser (such as Safari on iPhone) blocked the sign-in popup. Please allow popups for this site in your browser settings and tap the button again.";
  }
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
    return "Sign-in was cancelled before completion. Tap again whenever you are ready.";
  }
  if (code === "auth/operation-not-allowed") {
    return "This sign-in method is not enabled yet in Firebase Console (Authentication → Sign-in method). Google Sign-In is ready to use, or enable Email in your Firebase project.";
  }
  if (code === "auth/unauthorized-domain") {
    return "This domain is not authorized in your Firebase project's Authentication settings. Add this app domain under Firebase Console → Authentication → Settings → Authorized domains.";
  }
  if (code === "auth/email-already-in-use") {
    return "An account with this email already exists. Switch to Sign In instead.";
  }
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "Incorrect email or password. Please check your details and try again.";
  }
  if (code === "auth/weak-password") {
    return "Password should be at least 6 characters long.";
  }
  if (code === "auth/invalid-email") {
    return "Please enter a valid email address.";
  }
  return error?.message || "Authentication failed. Please try again.";
}

export default function AuthPage({
  initialMode = "signin",
  onBack,
  onCompleteAuth,
  onOpenUserProfile,
}) {
  const [mode, setMode] = useState(initialMode === "signup" ? "signup" : "signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busyProvider, setBusyProvider] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [infoMsg, setInfoMsg] = useState("");

  // First-time user onboarding state
  const [newUserWelcome, setNewUserWelcome] = useState(null);
  const [selectedCartoonId, setSelectedCartoonId] = useState("");
  const quickCartoons = getAllOfflineCartoons().slice(0, 8);

  // Triggered synchronously inside user click handler for iOS Safari popup compatibility
  const handleGoogleAuth = () => {
    setErrorMsg("");
    setInfoMsg("");
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setErrorMsg("You appear to be offline. Reconnect to the internet and tap Continue with Google again.");
      return;
    }
    setBusyProvider("google");

    signInWithPopup(auth, googleProvider, browserPopupRedirectResolver)
      .then((result) => {
        const additionalInfo = getAdditionalUserInfo(result);
        const isNewUser = Boolean(additionalInfo?.isNewUser);
        syncUserSessionToFirestore(result.user).catch(() => {});

        if (isSuperAdminUser(result.user)) {
          setBusyProvider("");
          toast.success("Signed in as Super Administrator");
          onCompleteAuth?.(result.user);
        } else if (isNewUser) {
          setBusyProvider("");
          setNewUserWelcome({
            user: result.user,
            providerLabel: "Google",
          });
          toast.success("Welcome to My Football News!");
        } else {
          setBusyProvider("");
          toast.success(`Welcome back, ${result.user.displayName || "Fan"}!`);
          onCompleteAuth?.(result.user);
        }
      })
      .catch((error) => {
        setBusyProvider("");
        setErrorMsg(formatAuthError(error));
      });
  };


  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setInfoMsg("");
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setErrorMsg("You appear to be offline. Reconnect to the internet to sign in with email.");
      return;
    }
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg("Please enter both your email address and password.");
      return;
    }

    setBusyProvider("email");
    try {
      const favoriteClubName = loadFollowState()?.favoriteClub?.name;
      const favoriteClubs = favoriteClubName ? [favoriteClubName] : [];

      if (mode === "signup") {
        const cleanName = fullName.trim();
        if (!cleanName) {
          setBusyProvider("");
          setErrorMsg("Please enter your name to create an account.");
          return;
        }
        try {
          const webRes = await websiteAuthSignup({
            name: cleanName,
            email: cleanEmail,
            password,
            favoriteClubs,
          });
          // Sync local Firebase Auth session silently if supported
          let activeUser = webRes.user || {
            uid: `web_${Date.now()}`,
            email: cleanEmail,
            displayName: cleanName,
          };
          try {
            const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
            if (cred?.user) {
              await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
              await syncUserSessionToFirestore(cred.user).catch(() => {});
              activeUser = cred.user;
            }
          } catch {
            // Website account is created; proceed with unified API session
          }
          if (webRes.idToken) {
            void websiteAuthMe(webRes.idToken);
          }
          setBusyProvider("");
          if (isSuperAdminUser(activeUser)) {
            toast.success("Signed in as Super Administrator");
            onCompleteAuth?.(activeUser);
          } else {
            setNewUserWelcome({
              user: activeUser,
              providerLabel: "My Football News",
            });
            toast.success("Account created! Welcome to My Football News.");
          }
          return;
        } catch (webErr) {
          // If the unified API is temporarily unreachable, fall back to direct Firebase Auth
          const msg = String(webErr?.message || "");
          if (!/timed out|failed to fetch|network/i.test(msg)) {
            throw webErr;
          }
        }
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, { displayName: cleanName });
        await syncUserSessionToFirestore(cred.user).catch(() => {});
        setBusyProvider("");
        if (isSuperAdminUser(cred.user)) {
          toast.success("Signed in as Super Administrator");
          onCompleteAuth?.(cred.user);
        } else {
          setNewUserWelcome({
            user: cred.user,
            providerLabel: "Email",
          });
          toast.success("Account created! Welcome to My Football News.");
        }
      } else {
        try {
          const webRes = await websiteAuthLogin({
            email: cleanEmail,
            password,
          });
          let activeUser = webRes.user || {
            uid: `web_${Date.now()}`,
            email: cleanEmail,
            displayName: cleanEmail.split("@")[0],
          };
          try {
            const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
            if (cred?.user) {
              await syncUserSessionToFirestore(cred.user).catch(() => {});
              activeUser = cred.user;
            }
          } catch {
            // Unified API session succeeded
          }
          if (webRes.idToken) {
            void websiteAuthMe(webRes.idToken);
          }
          setBusyProvider("");
          if (isSuperAdminUser(activeUser)) {
            toast.success("Signed in as Super Administrator");
            onCompleteAuth?.(activeUser);
          } else {
            toast.success(`Welcome back, ${activeUser.displayName || "Fan"}!`);
            onCompleteAuth?.(activeUser);
          }
          return;
        } catch (webErr) {
          const msg = String(webErr?.message || "");
          if (!/timed out|failed to fetch|network/i.test(msg)) {
            throw webErr;
          }
        }
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        const additionalInfo = getAdditionalUserInfo(cred);
        await syncUserSessionToFirestore(cred.user).catch(() => {});
        setBusyProvider("");
        if (isSuperAdminUser(cred.user)) {
          toast.success("Signed in as Super Administrator");
          onCompleteAuth?.(cred.user);
        } else if (additionalInfo?.isNewUser) {
          setNewUserWelcome({ user: cred.user, providerLabel: "Email" });
        } else {
          toast.success(`Welcome back, ${cred.user.displayName || "Fan"}!`);
          onCompleteAuth?.(cred.user);
        }
      }
    } catch (error) {
      setBusyProvider("");
      setErrorMsg(formatAuthError(error));
    }
  };

  const handlePasswordReset = async () => {
    setErrorMsg("");
    setInfoMsg("");
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setErrorMsg("You appear to be offline. Reconnect to reset your password.");
      return;
    }
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg("Enter your email address above first so we can send a reset link.");
      return;
    }
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfoMsg(`Password reset link sent to ${cleanEmail}. Check your inbox.`);
    } catch (error) {
      setErrorMsg(formatAuthError(error));
    }
  };

  const handleFinishOnboarding = (openProfile = false) => {
    const uid = newUserWelcome?.user?.uid;
    if (selectedCartoonId && uid) {
      saveProfilePrefs(
        {
          avatarMode: "cartoon",
          cartoonPlayerId: selectedCartoonId,
          displayName: newUserWelcome.user.displayName || "",
        },
        uid,
        newUserWelcome.user
      );
    }
    if (openProfile) {
      onOpenUserProfile?.();
    } else {
      onCompleteAuth?.(newUserWelcome?.user);
    }
  };

  if (newUserWelcome) {
    const { user, providerLabel } = newUserWelcome;
    const selectedCartoonObj = quickCartoons.find((c) => c.player.id === selectedCartoonId);
    const previewImg = selectedCartoonObj
      ? selectedCartoonObj.cartoonUrl
      : user.photoURL || (quickCartoons[0]?.player ? getPlayerCartoonAvatar(quickCartoons[0].player) : "");

    return (
      <div className="min-h-screen bg-[#121212] text-white">
        <div className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col px-5 py-8">
          <div className="flex items-center justify-between">
            <span className="font-heading text-[17px] font-extrabold tracking-tight text-white">
              User
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#16a34a]/20 px-3 py-1 text-[11px] font-bold text-[#22c55e]">
              <Sparkles className="h-3.5 w-3.5" />
              New Account ({providerLabel})
            </span>
          </div>

          <div className="mt-8 flex flex-col items-center text-center">
            <div className="relative h-24 w-24 overflow-hidden rounded-full border-2 border-[#22c55e] bg-[#1E1E1E]">
              {previewImg ? (
                <img
                  src={previewImg}
                  alt={user.displayName || "Profile"}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <User className="h-10 w-10 text-white/60" />
                </div>
              )}
            </div>

            <h1 className="mt-4 font-heading text-[24px] font-extrabold tracking-tight">
              Welcome, {user.displayName || "Supporter"}!
            </h1>
            {user.email && (
              <p className="mt-1 text-[13px] font-medium text-white/65">{user.email}</p>
            )}
            <p className="mt-3 max-w-[330px] text-[13px] leading-relaxed text-white/75">
              Your account is set up. Pick an offline player cartoon avatar or keep your{" "}
              {providerLabel} photo, then jump straight into your matchday feed.
            </p>
          </div>

          {quickCartoons.length > 0 && (
            <div className="mt-7 border-y border-white/[0.07] py-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[12px] font-bold uppercase tracking-wider text-white/65">
                  Optional: Pick a Player Cartoon Avatar
                </span>
                {selectedCartoonId && (
                  <button
                    type="button"
                    onClick={() => setSelectedCartoonId("")}
                    className="text-[12px] font-semibold text-[#22c55e]"
                  >
                    Use {providerLabel} photo
                  </button>
                )}
              </div>
              <div className="grid grid-cols-4 gap-3">
                {quickCartoons.map(({ player, cartoonUrl }) => {
                  const chosen = selectedCartoonId === player.id;
                  return (
                    <button
                      key={player.id}
                      type="button"
                      onClick={() => setSelectedCartoonId(player.id)}
                      className={`flex flex-col items-center gap-1 rounded-xl p-1.5 transition ${
                        chosen
                          ? "bg-[#16a34a]/20 ring-2 ring-[#22c55e]"
                          : "border border-white/[0.08] bg-[#1E1E1E] hover:bg-[#262626]"
                      }`}
                      data-pill-surface={chosen ? undefined : "true"}
                    >
                      <img
                        src={cartoonUrl}
                        alt={player.name}
                        className="h-14 w-14 rounded-full object-cover"
                      />
                      <span className="w-full truncate text-center text-[10.5px] font-semibold text-white/85">
                        {player.shortName || player.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-auto space-y-2.5 pt-6">
            <button
              type="button"
              onClick={() => handleFinishOnboarding(false)}
              className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#16a34a] text-[14.5px] font-extrabold text-white transition hover:bg-[#15803d] active:scale-[0.99]"
            >
              Go to Main Dashboard
            </button>
            <button
              type="button"
              onClick={() => handleFinishOnboarding(true)}
              data-pill-surface="true"
              className="flex min-h-[46px] w-full items-center justify-center rounded-xl border border-white/[0.08] bg-[#1E1E1E] text-[13.5px] font-bold text-white/90 transition hover:bg-[#282828]"
            >
              Open Full User Profile
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#121212] text-white">
      <div className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col">
        {/* Header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-white/[0.06] bg-[#121212] px-3">
          <button
            type="button"
            aria-label="Back"
            onClick={onBack}
            className="flex h-11 w-11 items-center justify-center rounded-full text-white transition hover:bg-white/10"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <span className="font-heading text-[17px] font-extrabold tracking-tight text-white">
            User
          </span>
          <div className="w-11" />
        </header>

        <main className="flex-1 px-5 py-6">
          {/* Branded App Banner */}
          <div className="mb-5 flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-[#181818] px-4 py-3">
            <AppLogo className="h-9 w-auto shrink-0" />
            <div className="min-w-0">
              <p className="font-heading text-[15px] font-extrabold text-white">
                My Football News
              </p>
              <p className="text-[11.5px] text-white/65">
                {mode === "signup"
                  ? "Create your My Football News account"
                  : "Sign in to My Football News"}
              </p>
            </div>
          </div>

          {/* Sign In / Sign Up Mode Toggle */}
          <div
            data-pill-surface="true"
            className="grid grid-cols-2 rounded-xl border border-white/[0.08] bg-[#1E1E1E] p-1"
          >
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setErrorMsg("");
                setInfoMsg("");
              }}
              className={`min-h-[44px] rounded-lg text-[14px] font-bold transition ${
                mode === "signin" ? "bg-[#16a34a] text-white" : "text-white/70 hover:text-white"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setErrorMsg("");
                setInfoMsg("");
              }}
              className={`min-h-[44px] rounded-lg text-[14px] font-bold transition ${
                mode === "signup" ? "bg-[#16a34a] text-white" : "text-white/70 hover:text-white"
              }`}
            >
              Sign Up
            </button>
          </div>

          <div className="mt-6">
            <h1 className="font-heading text-[23px] font-extrabold tracking-tight text-white">
              {mode === "signup"
                ? "Join My Football News"
                : "Welcome back, supporter"}
            </h1>
            <p className="mt-1.5 text-[13px] leading-relaxed text-white/65">
              {mode === "signup"
                ? "Sync your followed clubs, saved stories, match alerts, and offline cartoon profile across devices."
                : "Sign in to access your followed teams, saved news & videos, and matchday profile."}
            </p>
          </div>

          {/* Alerts */}
          {errorMsg && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-3 text-[12.5px] leading-snug text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}
          {infoMsg && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#22c55e]/40 bg-[#16a34a]/15 px-3.5 py-3 text-[12.5px] leading-snug text-emerald-100">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#22c55e]" />
              <span>{infoMsg}</span>
            </div>
          )}

          {busyProvider === "google" && (
            <div className="mt-4 flex items-center gap-3 rounded-xl border border-[#22c55e]/40 bg-[#16a34a]/15 px-3.5 py-3 text-white">
              <AppLogo className="h-7 w-auto shrink-0" />
              <div className="min-w-0 text-[12.5px] leading-snug">
                <p className="font-bold text-white">
                  {mode === "signup" ? "Signing up for" : "Signing in to"} My Football News
                </p>
                <p className="text-white/75">
                  Complete verification in the Google window to continue to My Football News.
                </p>
              </div>
            </div>
          )}

          {/* Direct User-Click Social Auth Buttons (iOS Safari Popup-Safe) */}
          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              disabled={Boolean(busyProvider)}
              onClick={handleGoogleAuth}
              className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl border border-white/15 bg-white px-4 text-[14.5px] font-bold text-[#111827] shadow-sm transition hover:bg-white/95 active:scale-[0.99] disabled:opacity-60"
            >
              <GoogleIcon />
              <span>
                {busyProvider === "google"
                  ? "Signing in to My Football News..."
                  : mode === "signup"
                    ? "Sign up with Google"
                    : "Continue with Google"}
              </span>
            </button>
          </div>

          <div className="my-6 flex items-center gap-3">
            <div className="flex-1 border-t border-white/10" />
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-white/45">
              Or continue with email
            </span>
            <div className="flex-1 border-t border-white/10" />
          </div>

          {/* Email & Password Form */}
          <form onSubmit={handleEmailSubmit} className="space-y-3.5">
            {mode === "signup" && (
              <div>
                <label className="mb-1.5 block text-[12px] font-bold text-white/75">
                  Full Name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Kwame Mensah"
                    autoComplete="name"
                    className="min-h-[46px] w-full rounded-xl bg-[#1E1E1E] pl-10 pr-3.5 text-[14px] text-white placeholder:text-white/35 focus:outline-none focus:ring-1 focus:ring-[#22c55e]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-[12px] font-bold text-white/75">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="min-h-[46px] w-full rounded-xl bg-[#1E1E1E] pl-10 pr-3.5 text-[14px] text-white placeholder:text-white/35 focus:outline-none focus:ring-1 focus:ring-[#22c55e]"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-[12px] font-bold text-white/75">
                  Password
                </label>
                {mode === "signin" && (
                  <button
                    type="button"
                    onClick={handlePasswordReset}
                    className="text-[12px] font-semibold text-[#22c55e] hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "signup" ? "Create password (min 6 chars)" : "Enter your password"}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  className="min-h-[46px] w-full rounded-xl bg-[#1E1E1E] pl-10 pr-11 text-[14px] text-white placeholder:text-white/35 focus:outline-none focus:ring-1 focus:ring-[#22c55e]"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-white/55 hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={Boolean(busyProvider)}
              className="mt-2 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#16a34a] text-[14.5px] font-extrabold text-white transition hover:bg-[#15803d] active:scale-[0.99] disabled:opacity-60"
            >
              {busyProvider === "email"
                ? mode === "signup"
                  ? "Creating Account..."
                  : "Signing In..."
                : mode === "signup"
                  ? "Create Account with Email"
                  : "Sign In with Email"}
            </button>
          </form>

          <div className="mt-6 flex items-center justify-center gap-2 text-center text-[11.5px] text-white/50">
            <ShieldCheck className="h-4 w-4 text-[#22c55e]" />
            <span>Secured by Firebase Authentication · No automatic guest login</span>
          </div>
        </main>
      </div>
    </div>
  );
}
