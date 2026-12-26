import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initOfflineMatchStore } from './data/offlineMatchStore';

if (typeof window !== 'undefined') {
  const preventGesture = (e: Event) => e.preventDefault();
  document.addEventListener('gesturestart', preventGesture, { passive: false });
  document.addEventListener('gesturechange', preventGesture, { passive: false });
  document.addEventListener('gestureend', preventGesture, { passive: false });
  window.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) e.preventDefault();
    },
    { passive: false }
  );
}

createRoot(document.getElementById('root')!).render(<App />);

if (typeof window !== 'undefined') {
  // Hydrate MatchWidget store right after first render; stagger secondary stores gently across idle windows
  setTimeout(() => {
    void initOfflineMatchStore();
  }, 50);

  const scheduleAfter = (delayMs: number, fn: () => void) => {
    setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(fn, { timeout: 600 });
      } else {
        fn();
      }
    }, delayMs);
  };

  scheduleAfter(500, () => {
    void import('./data/liveSyncClient').then((m) => m.initLiveSyncClient());
    void import('./data/adminStore').then((m) => m.fetchPublicLiveNews(24));
    void import('./data/offlinePhotoStore').then(async (m) => {
      await m.initOfflinePhotoStore();
      const mod = await import('./assets/images/match_stadium_night_1795440157643.jpg');
      if (mod?.default) {
        void m.warmStaticImages([mod.default], 5000);
      }
    });
  });

  scheduleAfter(1600, () => {
    void import('./data/offlineLeaguesStore').then((m) => m.initManagedLeaguesStore());
    void import('./data/offlineStatsStore').then((m) => m.initOfflineStatsStore());
    void import('./data/offlineAnalystStore').then((m) => m.initOfflineAnalystStore());
  });

  scheduleAfter(3000, () => {
    void import('./data/offlineVideoStore').then((m) => m.preloadOfflineVideos());
    void import('./data/offlineClubStore').then((m) => m.initOfflineClubStore());
    void import('./data/offlinePlayerStore').then((m) => m.initOfflinePlayerStore());
  });
}

