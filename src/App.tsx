import React, { Suspense, useEffect, useState } from 'react';
import {
  Building2,
  Compass,
  Home,
  Map as MapIcon,
  Share2,
  User as UserIcon,
  WifiOff,
  Zap,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { LocationGateSheet } from './components/LocationGateSheet';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ZonePickerModal } from './components/StatusVisuals';

// Code-split heavy screens/modals so first load stays light on low-end
// phones and slow networks. HomeView stays eager (first screen).
const BrowseView = React.lazy(() =>
  import('./components/BrowseView').then((m) => ({ default: m.BrowseView }))
);
const MapView = React.lazy(() =>
  import('./components/MapView').then((m) => ({ default: m.MapView }))
);
const RentHelperView = React.lazy(() =>
  import('./components/RentHelperView').then((m) => ({ default: m.RentHelperView }))
);
const ProfileView = React.lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const AreaDetailModal = React.lazy(() =>
  import('./components/AreaDetailModal').then((m) => ({ default: m.AreaDetailModal }))
);
const ShareCardModal = React.lazy(() =>
  import('./components/ShareCardModal').then((m) => ({ default: m.ShareCardModal }))
);
const OnboardingModal = React.lazy(() =>
  import('./components/OnboardingModal').then((m) => ({ default: m.OnboardingModal }))
);
const AdminView = React.lazy(() =>
  import('./components/AdminView').then((m) => ({ default: m.AdminView }))
);
import { useLightDeyStore } from './hooks/useLightDeyStore';
import { ShareCardVariant } from './lib/shareCardCanvas';
import { AppTab } from './types/lightdey';

function LightDeyShell() {
  const store = useLightDeyStore();
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerInitialGps, setPickerInitialGps] = useState<{
    lat: number;
    lng: number;
    match: import('./lib/reverseGeocode').ReverseGeocodeMatch | null;
  } | null>(null);
  const [locationSheetOpen, setLocationSheetOpen] = useState(false);
  const [locationFromReport, setLocationFromReport] = useState(false);
  const [detailZoneId, setDetailZoneId] = useState<string | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [initialCompareIds, setInitialCompareIds] = useState<string[] | null>(null);
  const [shareState, setShareState] = useState<{
    zoneId: string;
    compareZoneId?: string;
    variant?: ShareCardVariant;
  } | null>(null);

  // Support shareable ?zone= and ?compare=a,b links from WhatsApp / X / QR codes
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const linkedZoneId = params.get('zone');
    const linkedCompare = params.get('compare');
    if (linkedZoneId && store.zones.some((z) => z.id === linkedZoneId)) {
      setDetailZoneId(linkedZoneId);
    } else if (linkedCompare) {
      const [idA, idB] = linkedCompare.split(',');
      if (
        idA &&
        idB &&
        store.zones.some((z) => z.id === idA) &&
        store.zones.some((z) => z.id === idB)
      ) {
        setInitialCompareIds([idA, idB]);
        setActiveTab('rent');
      }
    }
  }, [store.zones]);

  // Location-first: first open with no secured location shows the sheet.
  // Dismissing keeps browsing open; report taps re-open it (below).
  useEffect(() => {
    if (!store.locationSet) {
      const t = window.setTimeout(() => setLocationSheetOpen(true), 600);
      return () => window.clearTimeout(t);
    }
    setLocationSheetOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.locationSet]);

  const gatedReport: typeof store.submitReport = async (...args) => {
    if (!store.locationSet) {
      setLocationFromReport(true);
      setLocationSheetOpen(true);
      return false;
    }
    return store.submitReport(...args);
  };
  const reportingLocked = !store.locationSet;
  const openLocationGate = () => {
    setLocationFromReport(true);
    setLocationSheetOpen(true);
  };

  const detailZone = detailZoneId
    ? store.zones.find((z) => z.id === detailZoneId) || null
    : null;
  const shareZone = shareState
    ? store.zones.find((z) => z.id === shareState.zoneId) || null
    : null;
  const shareCompareZone =
    shareState?.compareZoneId
      ? store.zones.find((z) => z.id === shareState.compareZoneId) || null
      : null;

  const openShareCard = (zoneId: string, variant?: ShareCardVariant, compareZoneId?: string) => {
    setShareState({ zoneId, variant, compareZoneId });
  };

  const unreadAlerts = store.alerts.filter((a) => !a.read).length;

  const navItems: { id: AppTab; label: string; mobileLabel: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Home', mobileLabel: 'Home', icon: <Home className="w-5 h-5" /> },
    { id: 'browse', label: 'Browse', mobileLabel: 'Browse', icon: <Compass className="w-5 h-5" /> },
    { id: 'map', label: 'Live Map', mobileLabel: 'Map', icon: <MapIcon className="w-5 h-5" /> },
    { id: 'rent', label: 'Rent Helper', mobileLabel: 'Rent', icon: <Building2 className="w-5 h-5" /> },
    { id: 'profile', label: 'Profile', mobileLabel: 'Profile', icon: <UserIcon className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#141413] pb-20 md:pb-12">
      {/* Desktop Top Bar (3-zone contract) & Mobile Compact Top Bar */}
      <header className="sticky top-0 z-30 h-[54px] md:h-16 bg-white border-b border-[#E5E2DC]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="inline-flex items-center gap-2 text-lg font-extrabold tracking-tight text-[#141413] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Zap className="w-5 h-5 text-[#0F7A4D] fill-[#0F7A4D] shrink-0" />
            <span>LightDey</span>
          </button>

          {/* Zone 2: 5 concise single-line text nav links (Desktop) */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    active
                      ? 'text-[#141413] border-[#0F7A4D] font-semibold'
                      : 'text-[#5C5A55] border-transparent hover:text-[#141413]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#141413] hover:bg-[#2A2A27] text-white font-semibold text-xs sm:text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              Switch Area
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 space-y-6">
        {!store.isOnline && (
          <div className="rounded-lg bg-[#FEF7E6] border border-[#E5B85C] px-4 py-2.5 flex items-center gap-2.5 text-xs font-medium text-[#7A4B00]">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              Offline mode active — cached area data loaded and reports are queued to sync automatically.
            </span>
          </div>
        )}

        {/* Inline Non-Blocking Setup & Install Strip */}
        {!store.prefs.onboardingDone && activeTab === 'home' && (
          <div className="bg-white border border-[#E5E2DC] rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-[#5C5A55]">
              <strong className="text-[#141413]">First time on LightDey?</strong>{' '}
              Detect your neighbourhood or pick from 774 LGAs — no account needed.
            </div>
            <div className="flex items-center gap-2">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={() => setOnboardingOpen(true)}
                className="min-h-[38px] px-3.5 rounded-lg bg-[#0F7A4D] hover:bg-[#0B5D3A] text-white font-semibold text-xs whitespace-nowrap cursor-pointer"
              >
                Quick Setup
              </button>
              <button
                type="button"
                onClick={() => store.updateSettings({ onboardingDone: true })}
                className="min-h-[38px] px-2.5 text-xs text-[#5C5A55] hover:text-[#141413] cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <Suspense
          fallback={
            <div className="py-16 text-center text-sm font-medium text-[#5C5A55]">
              Loading…
            </div>
          }
        >
        {activeTab === 'home' && (
          <HomeView
            homeZone={store.homeZone}
            zones={store.zones}
            flavour={store.prefs.languageFlavour}
            pendingQueueCount={store.pendingQueueCount}
            onReport={gatedReport}
            reportingLocked={reportingLocked}
            onReportLocked={openLocationGate}
            onOpenPicker={() => setPickerOpen(true)}
            onNavigateTab={setActiveTab}
            onOpenZoneDetail={setDetailZoneId}
            onOpenShareCard={(zId, variant) => openShareCard(zId, variant)}
          />
        )}

        {activeTab === 'browse' && (
          <BrowseView
            zones={store.zones}
            flavour={store.prefs.languageFlavour}
            onOpenZoneDetail={setDetailZoneId}
            onCreateZone={store.createZoneInLga}
          />
        )}

        {activeTab === 'map' && (
          <MapView
            zones={store.zones}
            flavour={store.prefs.languageFlavour}
            onOpenZoneDetail={setDetailZoneId}
            onReport={gatedReport}
            reportingLocked={reportingLocked}
            onReportLocked={openLocationGate}
            onOpenShareCard={(zId, variant) => openShareCard(zId, variant)}
          />
        )}

        {activeTab === 'rent' && (
          <RentHelperView
            zones={store.zones}
            flavour={store.prefs.languageFlavour}
            savedComparisons={store.prefs.savedComparisons}
            isSignedIn={Boolean(store.user)}
            initialCompareIds={initialCompareIds}
            onOpenZoneDetail={setDetailZoneId}
            onSaveComparison={store.saveComparison}
            onRemoveSavedComparison={store.removeSavedComparison}
            onOpenShareComparison={(zoneAId, zoneBId) =>
              openShareCard(zoneAId, 'comparison', zoneBId)
            }
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            user={store.user}
            isOnline={store.isOnline}
            prefs={store.prefs}
            homeZone={store.homeZone}
            zones={store.zones}
            localReports={store.localReports}
            pendingQueueCount={store.pendingQueueCount}
            alerts={store.alerts}
            onOpenPicker={() => setPickerOpen(true)}
            onOpenZoneDetail={setDetailZoneId}
            onToggleFollow={store.toggleFollowZone}
            onUpdateSettings={store.updateSettings}
            onLogin={store.loginWithGoogle}
            onLogout={store.logout}
            onFlushQueue={store.flushQueuedReports}
            onMarkAlertsRead={store.markAlertsRead}
            onAdminMerge={store.adminMergeZones}
            onClearDemo={store.clearDemoData}
            onRestoreDemo={store.restoreDemoData}
          />
        )}
        </Suspense>
      </main>

      {/* Mobile Bottom Tab Bar (<= 58px height) */}
      <nav
        aria-label="Primary mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[58px] pb-safe bg-white border-t border-[#E5E2DC] grid grid-cols-5 items-center"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`h-full flex flex-col items-center justify-center gap-0.5 relative cursor-pointer ${
                active ? 'text-[#0F7A4D] font-semibold' : 'text-[#5C5A55]'
              }`}
            >
              {item.icon}
              <span className="text-[10px] tracking-tight">{item.mobileLabel}</span>
              {item.id === 'profile' && unreadAlerts > 0 && (
                <span className="absolute top-1.5 right-1/4 text-[9px] font-mono-num font-bold text-[#0F7A4D]">
                  {unreadAlerts}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <LocationGateSheet
        open={locationSheetOpen && !store.locationSet}
        zones={store.zones}
        fromReportTap={locationFromReport}
        onClose={() => setLocationSheetOpen(false)}
        onSelectZone={(zoneId, zone, how) => store.setHomeZone(zoneId, zone, how)}
        onPickManually={(gps) => {
          setLocationSheetOpen(false);
          setPickerInitialGps(gps || null);
          setPickerOpen(true);
        }}
      />

      <ZonePickerModal
        open={pickerOpen}
        onClose={() => {
          setPickerOpen(false);
          setPickerInitialGps(null);
        }}
        zones={store.zones}
        currentZoneId={store.homeZone.id}
        hasSavedHome={store.locationSet}
        initialGps={pickerInitialGps}
        onSelectZone={(zoneId, zone) => {
          store.setHomeZone(zoneId, zone);
          setActiveTab('home');
        }}
        onCreateZone={store.createZoneInLga}
      />

      <Suspense fallback={null}>
      <AreaDetailModal
        zone={detailZone}
        flavour={store.prefs.languageFlavour}
        isFollowed={detailZone ? store.prefs.followedZoneIds.includes(detailZone.id) : false}
        isHome={detailZone ? detailZone.id === store.homeZone.id : false}
        onClose={() => setDetailZoneId(null)}
        onReport={gatedReport}
            reportingLocked={reportingLocked}
            onReportLocked={openLocationGate}
        onToggleFollow={store.toggleFollowZone}
        onSetHome={store.setHomeZone}
        onFlagZone={store.flagZone}
        onOpenShareCard={(zId, variant) => openShareCard(zId, variant)}
      />

      <ShareCardModal
        open={Boolean(shareState && shareZone)}
        zone={shareZone}
        allZones={store.zones}
        initialCompareZone={shareCompareZone}
        initialVariant={shareState?.variant}
        flavour={store.prefs.languageFlavour}
        onClose={() => setShareState(null)}
        onToast={store.showToast}
      />

      <OnboardingModal
        open={onboardingOpen}
        homeZone={store.homeZone}
        onOpenPicker={() => setPickerOpen(true)}
        onReport={gatedReport}
            reportingLocked={reportingLocked}
            onReportLocked={openLocationGate}
        onFinish={() => {
          store.updateSettings({ onboardingDone: true });
          setOnboardingOpen(false);
        }}
      />
      </Suspense>

      {/* Feedback Toast with 1-tap Post-Report Share Card Action */}
      {store.toast && (
        <div
          role="status"
          className={`fixed bottom-[70px] md:bottom-6 right-4 left-4 sm:left-auto sm:max-w-md z-50 rounded-xl px-4 py-3 text-sm font-medium shadow-lg border flex items-center justify-between gap-3 ${
            store.toast.tone === 'success'
              ? 'bg-[#141413] border-[#141413] text-white'
              : store.toast.tone === 'warn'
              ? 'bg-[#FEF7E6] border-[#D97706] text-[#7A4B00]'
              : 'bg-white border-[#D6D2C9] text-[#141413]'
          }`}
        >
          <span>{store.toast.message}</span>
          {store.toast.shareAction && (
            <button
              type="button"
              onClick={() => {
                const action = store.toast?.shareAction;
                if (action) openShareCard(action.zoneId, action.variant);
              }}
              className="min-h-[34px] px-3 rounded-lg bg-[#0F7A4D] hover:bg-[#0B5D3A] text-white font-semibold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share Card</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState(
    () => window.location.hash.startsWith('#/admin')
  );
  useEffect(() => {
    const onHashChange = () =>
      setIsAdminRoute(window.location.hash.startsWith('#/admin'));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  return (
    <ErrorBoundary>
      {isAdminRoute ? (
        <Suspense fallback={<div className="p-6 text-sm">Loading admin…</div>}>
          <AdminView />
        </Suspense>
      ) : (
        <LightDeyShell />
      )}
    </ErrorBoundary>
  );
}
