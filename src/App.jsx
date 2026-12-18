import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { PlayerProvider, usePlayer } from './context/PlayerContext';
import Sidebar from './components/Sidebar';
import WebSidebar from './components/WebSidebar';
import TopNav from './components/TopNav';
import PlayerBar from './components/PlayerBar';
import HomeView from './components/HomeView';
import DobbyPayToast from './components/DobbyPayToast';
import BottomNav from './components/BottomNav';
import AuthGate from './components/AuthGate';
import { applyAppSurface, isWebSurface } from './utils/appSurface';

// Lazy-loaded heavy views & modals to reduce initial JS bundle size
const SearchView = lazy(() => import('./components/SearchView'));
const PlaylistView = lazy(() => import('./components/PlaylistView'));
const LibraryView = lazy(() => import('./components/LibraryView'));
const IndianMusicHub = lazy(() => import('./components/IndianMusicHub'));
const LanguagesView = lazy(() => import('./components/LanguagesView'));
const MusicDirectorsView = lazy(() => import('./components/MusicDirectorsView'));
const ActorsView = lazy(() => import('./components/ActorsView'));
const VideosView = lazy(() => import('./components/VideosView'));
const FreeToUseHub = lazy(() => import('./components/FreeToUseHub'));
const AudioVisualizer = lazy(() => import('./components/AudioVisualizer'));
const LyricsModal = lazy(() => import('./components/LyricsModal'));
const DobbyPayTipModal = lazy(() => import('./components/DobbyPayTipModal'));
const DobbyPayWalletModal = lazy(() => import('./components/DobbyPayWalletModal'));
const DobbyAuthModal = lazy(() => import('./components/DobbyAuthModal'));
const NowPlayingModal = lazy(() => import('./components/NowPlayingModal'));
const VideoPlayerModal = lazy(() => import('./components/VideoPlayerModal'));
const SuperAdminStorageModal = lazy(() => import('./components/SuperAdminStorageModal'));
const AdminPanel = lazy(() => import('./components/AdminPanel'));
const ThemeSettingsModal = lazy(() => import('./components/ThemeSettingsModal'));
const AudioControlsModal = lazy(() => import('./components/AudioControlsModal'));
const ListenTogetherModal = lazy(() => import('./components/ListenTogetherModal'));
const AiPlaylistModal = lazy(() => import('./components/AiPlaylistModal'));
const CollabPlaylistModal = lazy(() => import('./components/CollabPlaylistModal'));
const CarModeModal = lazy(() => import('./components/CarModeModal'));
const DownloadsModal = lazy(() => import('./components/DownloadsModal'));
const WrappedStatsModal = lazy(() => import('./components/WrappedStatsModal'));
const NotificationCenterModal = lazy(() => import('./components/NotificationCenterModal'));
const SoundscapesModal = lazy(() => import('./components/SoundscapesModal'));
const HumSearchModal = lazy(() => import('./components/HumSearchModal'));
const SettingsView = lazy(() => import('./components/SettingsView'));
const HistoryView = lazy(() => import('./components/HistoryView'));
const QueueSheet = lazy(() => import('./components/QueueSheet'));
const PodcastsView = lazy(() => import('./components/PodcastsView'));
const SocialActivityModal = lazy(() => import('./components/SocialActivityModal'));
const ShortcutsHelpModal = lazy(() => import('./components/ShortcutsHelpModal'));
const PlansView = lazy(() => import('./components/PlansView'));
const GamesView = lazy(() => import('./components/GamesView'));
const CastDeviceModal = lazy(() => import('./components/CastDeviceModal'));
const FamilyProfilesModal = lazy(() => import('./components/FamilyProfilesModal'));
const KidsBedtimeLock = lazy(() => import('./components/KidsBedtimeLock'));

function MainLayout() {
  const {
    activeView,
    sidebarOpen,
    setSidebarOpen,
    searchQuery,
    featureFlags,
    currentTrack,
    kidsGate,
  } = usePlayer();
  const kidsHideSocial = !!kidsGate?.hideSocial;
  const kidsHideHum = !!kidsGate?.hideHumSearch;
  const contentRef = useRef(null);
  const [isWeb, setIsWeb] = useState(() => isWebSurface());

  useEffect(() => {
    const syncSurface = () => setIsWeb(applyAppSurface() === 'web');
    syncSurface();
    window.addEventListener('resize', syncSurface);
    return () => window.removeEventListener('resize', syncSurface);
  }, []);

  // Open a fresh page at the top — never leave the user scrolled mid-page
  useEffect(() => {
    const root = contentRef.current;
    if (!root) return;
    const scroller = root.querySelector('.view-content');
    if (scroller) scroller.scrollTop = 0;
    root.scrollTop = 0;
    window.scrollTo(0, 0);
  }, [activeView, searchQuery]);

  return (
    <div className={`app-container ${isWeb ? 'app-container--web' : 'app-container--mobile'}`}>
      <a href="#main-content" className="skip-to-content">Skip to main content</a>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {currentTrack ? `Now playing: ${currentTrack.title}${currentTrack.artist ? ` by ${currentTrack.artist}` : ''}` : ''}
      </div>
      <div className="main-viewport">
        {sidebarOpen && (
          <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />
        )}
        {isWeb ? <WebSidebar /> : null}
        <Sidebar />
        <main id="main-content" tabIndex={-1} className="content-wrapper" ref={contentRef}>
          <TopNav />
          <Suspense fallback={null}>
            {activeView === 'home' && <HomeView />}
            {activeView === 'languages' && <LanguagesView />}
            {activeView === 'directors' && <MusicDirectorsView />}
            {activeView === 'actors' && <ActorsView />}
            {activeView === 'videos' && featureFlags?.videosPage && <VideosView />}
            {activeView === 'indian' && <IndianMusicHub />}
            {activeView === 'freetouse' && <FreeToUseHub />}
            {activeView === 'search' && <SearchView />}
            {activeView === 'library' && <LibraryView />}
            {activeView === 'playlist' && <PlaylistView />}
            {activeView === 'liked' && <LibraryView />}
            {activeView === 'settings' && <SettingsView />}
            {activeView === 'history' && <HistoryView />}
            {activeView === 'podcasts' && <PodcastsView />}
            {activeView === 'plans' && featureFlags?.premiumCheckout !== false && <PlansView />}
            {activeView === 'games' && featureFlags?.musicQuiz !== false && <GamesView />}
          </Suspense>
        </main>
        <Suspense fallback={null}>
          <LyricsModal />
          <AudioVisualizer />
          <NowPlayingModal />
          <VideoPlayerModal />
          <QueueSheet />
          <ThemeSettingsModal />
          <AudioControlsModal />
          <ListenTogetherModal />
          <AiPlaylistModal />
          <CollabPlaylistModal />
          <CarModeModal />
          <DownloadsModal />
          <WrappedStatsModal />
          <NotificationCenterModal />
          <SoundscapesModal />
          {!kidsHideHum ? <HumSearchModal /> : null}
          {!kidsHideSocial ? <SocialActivityModal /> : null}
          <ShortcutsHelpModal />
          <DobbyPayTipModal />
          <DobbyPayWalletModal />
          <DobbyAuthModal />
          <SuperAdminStorageModal />
          <AdminPanel />
          {featureFlags?.castConnect !== false ? <CastDeviceModal /> : null}
          {featureFlags?.familyProfiles !== false ? <FamilyProfilesModal /> : null}
          {featureFlags?.familyProfiles !== false ? <KidsBedtimeLock /> : null}
        </Suspense>
        <DobbyPayToast />
      </div>
      <PlayerBar />
      <BottomNav />
    </div>
  );
}

function AppShell() {
  const { isLoggedIn } = usePlayer();

  useEffect(() => {
    applyAppSurface();
  }, []);

  if (!isLoggedIn) {
    return <AuthGate />;
  }

  return <MainLayout />;
}

export default function App() {
  useEffect(() => {
    applyAppSurface();
  }, []);

  return (
    <PlayerProvider>
      <AppShell />
    </PlayerProvider>
  );
}
