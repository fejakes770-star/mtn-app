import { useState } from "react";
import HomePage from "@/src/HomePage";
import SplashScreen from "@/src/components/football/SplashScreen";
import { AppearanceProvider } from "@/src/lib/appearance";
import { TranslationProvider } from "@/src/lib/i18n";

export default function App() {
  const [showSplash, setShowSplash] = useState(true);

  return (
    <AppearanceProvider>
      <TranslationProvider>
        <HomePage />
        {showSplash && <SplashScreen onDone={() => setShowSplash(false)} />}
      </TranslationProvider>
    </AppearanceProvider>
  );
}

