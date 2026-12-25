import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInAnonymously, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { findLgaById, makeSlugId } from '../data/nigeriaHierarchy';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGooglePopup,
  signOutUser,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  canDeviceSubmitReport,
  createInitialZoneSkeleton,
  evaluateZoneLiveStatus,
  getFreshnessTier,
  outageDurationLabel,
  outageDurationMs,
  snapCoordinatesToGrid,
} from '../lib/powerEngine';
import {
  FlipAlert,
  OutageDuration,
  PowerReport,
  ReportOptions,
  ReportSource,
  SavedComparison,
  UserPreferences,
  ZoneRecord,
  ZoneStatusRecord,
  ZoneWithStatus,
} from '../types/lightdey';
import { useOnlineStatus } from './useOnlineStatus';

const STORAGE_KEYS = {
  DEVICE_ID: 'lightdey_device_id_v1',
  PREFS: 'lightdey_user_prefs_v1',
  // Dedicated key for the explicitly chosen reporting area. Written
  // synchronously on switch and never overwritten by profile sync, so
  // "Report another area" cannot snap back to the previous area.
  HOME_ZONE: 'lightdey_home_zone_id_v1',
  // Location-first gate: 'gps' | 'manual' once the user has secured
  // their exact area. Reporting stays locked until this is set.
  LOCATION_SET: 'lightdey_location_set_v1',
  CUSTOM_ZONES: 'lightdey_custom_zones_v1',
  LOCAL_REPORTS: 'lightdey_local_reports_v1',
  ALERTS: 'lightdey_flip_alerts_v1',
};

function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_KEYS.DEVICE_ID);
    if (existing) return existing;
    const created = `dev_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
    localStorage.setItem(STORAGE_KEYS.DEVICE_ID, created);
    return created;
  } catch {
    return `dev_mem_${Date.now().toString(36)}`;
  }
}

const DEFAULT_PREFS: UserPreferences = {
  homeZoneId: 'lagos-yaba-unilag',
  displayAlias: 'Neighbour',
  languageFlavour: 'pidgin',
  alertsEnabled: true,
  streak: 1,
  totalReports: 0,
  badges: ['Early Spotter'],
  lastReportDate: null,
  followedZoneIds: ['lagos-yaba-unilag', 'lagos-lekki-phase1'],
  onboardingDone: false,
  demoDataCleared: true,
  savedComparisons: [],
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

function deriveBadges(totalReports: number, streak: number, current: string[]): string[] {
  const next = new Set(current);
  if (totalReports >= 1) next.add('First Report');
  if (totalReports >= 5) next.add('Street Watch');
  if (totalReports >= 20) next.add('Feeder Guardian');
  if (streak >= 3) next.add('3-Day Streak');
  if (streak >= 7) next.add('7-Day Grid Hero');
  return Array.from(next).slice(0, 12);
}

export function useLightDeyStore() {
  const isOnline = useOnlineStatus();
  const [deviceId] = useState<string>(() => getOrCreateDeviceId());
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [firestoreReachable, setFirestoreReachable] = useState(true);

  const [prefs, setPrefs] = useState<UserPreferences>(() => {
    const stored = {
      ...DEFAULT_PREFS,
      ...readStorage<Partial<UserPreferences>>(STORAGE_KEYS.PREFS, DEFAULT_PREFS),
    };
    try {
      const explicitHome = localStorage.getItem(STORAGE_KEYS.HOME_ZONE);
      if (explicitHome) stored.homeZoneId = explicitHome;
    } catch {
      // storage unavailable; fall back to prefs
    }
    return stored;
  });
  // Location-first reporting gate. Existing users (explicit home area,
  // finished onboarding, or past reports) count as already set and are
  // never re-prompted or locked out.
  const [locationSet, setLocationSet] = useState<boolean>(() => {
    try {
      if (localStorage.getItem(STORAGE_KEYS.LOCATION_SET)) return true;
      if (localStorage.getItem(STORAGE_KEYS.HOME_ZONE)) return true;
      const storedPrefs = readStorage<Partial<UserPreferences>>(STORAGE_KEYS.PREFS, {});
      return Boolean(storedPrefs.onboardingDone || (storedPrefs.totalReports ?? 0) > 0);
    } catch {
      return false;
    }
  });
  const locationSetRef = useRef(locationSet);
  useEffect(() => {
    locationSetRef.current = locationSet;
  }, [locationSet]);
  const markLocationSet = useCallback((how: 'gps' | 'manual') => {
    locationSetRef.current = true;
    setLocationSet(true);
    try {
      localStorage.setItem(STORAGE_KEYS.LOCATION_SET, how);
    } catch {
      // state still unlocks for this session
    }
  }, []);
  const [customZones, setCustomZones] = useState<ZoneWithStatus[]>(() =>
    readStorage<ZoneWithStatus[]>(STORAGE_KEYS.CUSTOM_ZONES, [])
  );
  const [localReports, setLocalReports] = useState<PowerReport[]>(() =>
    readStorage<PowerReport[]>(STORAGE_KEYS.LOCAL_REPORTS, [])
  );
  const [alerts, setAlerts] = useState<FlipAlert[]>(() =>
    readStorage<FlipAlert[]>(STORAGE_KEYS.ALERTS, [])
  );

  // Remote Firestore overlays
  const [remoteZones, setRemoteZones] = useState<Record<string, ZoneRecord>>({});
  const [remoteStatuses, setRemoteStatuses] = useState<Record<string, ZoneStatusRecord>>({});
  const [remoteReports, setRemoteReports] = useState<PowerReport[]>([]);

  // Feedback toast
  const [toast, setToast] = useState<{
    id: number;
    message: string;
    tone: 'success' | 'info' | 'warn';
    shareAction?: { zoneId: string; variant: 'light-dey' | 'no-light' };
  } | null>(null);

  const showToast = useCallback(
    (
      message: string,
      tone: 'success' | 'info' | 'warn' = 'info',
      shareAction?: { zoneId: string; variant: 'light-dey' | 'no-light' }
    ) => {
      setToast({ id: Date.now(), message, tone, shareAction });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const duration = toast.shareAction ? 7000 : 4200;
    const t = setTimeout(() => setToast(null), duration);
    return () => clearTimeout(t);
  }, [toast]);

  // Ensure light-only mode and persist preferences
  useEffect(() => {
    document.documentElement.classList.remove('dark');
    writeStorage(STORAGE_KEYS.PREFS, prefs);
  }, [prefs]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.CUSTOM_ZONES, customZones);
  }, [customZones]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.LOCAL_REPORTS, localReports);
  }, [localReports]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.ALERTS, alerts);
  }, [alerts]);

  // Boot Firestore connection check & auth listener
  useEffect(() => {
    testFirestoreConnection().then(setFirestoreReachable);
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      // No-login reporting: sign in anonymously so reports can sync live.
      if (!firebaseUser) {
        signInAnonymously(auth).catch(() => {});
      }
    });
    return unsub;
  }, []);

  // Load public zones & subscribe to live zone_status updates
  useEffect(() => {
    if (!isOnline) return;
    let cancelled = false;

    async function loadPublicZonesAndReports() {
      try {
        const zonesQ = query(
          collection(db, 'zones'),
          where('visibility', '==', 'public'),
          limit(100)
        );
        const zonesSnap = await getDocs(zonesQ);
        if (!cancelled) {
          const map: Record<string, ZoneRecord> = {};
          zonesSnap.forEach((docSnap) => {
            const d = docSnap.data();
            // Normalize so Map and Browse counts always agree: derive
            // state/LGA from the seeded hierarchy when IDs mismatch, and
            // fall back to the LGA centre when coords are missing/invalid
            // (otherwise the zone counts on the map but its pin sits at 0,0).
            const lga = findLgaById(String(d.lgaId || ''));
            const rawLat = Number(d.centreLat || 0);
            const rawLng = Number(d.centreLng || 0);
            const coordsValid =
              rawLat >= 4 && rawLat <= 14 && rawLng >= 2.5 && rawLng <= 15;
            map[docSnap.id] = {
              id: docSnap.id,
              name: String(d.name || ''),
              stateId: lga?.stateId || String(d.stateId || ''),
              stateName: lga?.stateName || String(d.stateName || ''),
              lgaId: lga?.id || String(d.lgaId || ''),
              lgaName: lga?.name || String(d.lgaName || ''),
              centreLat: coordsValid ? rawLat : lga?.lat ?? 9.082,
              centreLng: coordsValid ? rawLng : lga?.lng ?? 8.6753,
              gridCell: String(d.gridCell || ''),
              avgRentNgn: Number(d.avgRentNgn || 600000),
              createdByUid: String(d.createdByUid || ''),
              status: (d.status as ZoneRecord['status']) || 'active',
              mergedIntoZoneId: d.mergedIntoZoneId ? String(d.mergedIntoZoneId) : undefined,
              visibility: 'public',
              createdAtMs: d.createdAt?.toMillis?.() ?? Date.now(),
              updatedAtMs: d.updatedAt?.toMillis?.() ?? Date.now(),
            };
          });
          setRemoteZones(map);
        }

        const reportsQ = query(
          collection(db, 'reports'),
          where('visibility', '==', 'public'),
          orderBy('createdAt', 'desc'),
          limit(100)
        );
        const reportsSnap = await getDocs(reportsQ);
        if (!cancelled) {
          const loaded: PowerReport[] = [];
          reportsSnap.forEach((docSnap) => {
            const d = docSnap.data();
            loaded.push({
              id: docSnap.id,
              zoneId: String(d.zoneId || ''),
              authorUid: String(d.authorUid || ''),
              authorLabel: String(d.authorLabel || 'Neighbour'),
              status: d.status === 'on' ? 'on' : 'off',
              source: (d.source as ReportSource) || 'manual',
              deviceId: String(d.deviceId || ''),
              outageDuration: d.outageDuration as PowerReport['outageDuration'],
              stateSinceMs: d.stateSinceMs ? Number(d.stateSinceMs) : undefined,
              clientTimestamp: Number(d.clientTimestamp || d.createdAt?.toMillis?.() || Date.now()),
              visibility: 'public',
              synced: true,
            });
          });
          setRemoteReports(loaded);
        }
      } catch (err) {
        console.warn('Initial public Firestore load skipped or offline:', err);
      }
    }

    loadPublicZonesAndReports();

    // Live listener for zone_status updates
    const statusQ = query(
      collection(db, 'zone_status'),
      where('visibility', '==', 'public'),
      limit(100)
    );
    const unsubStatus = onSnapshot(
      statusQ,
      (snap) => {
        const next: Record<string, ZoneStatusRecord> = {};
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          const daysHistory = Number(d.daysHistory || 1);
          const totalReports = Number(d.totalReports || 1);
          const status = (d.status as ZoneStatusRecord['status']) || 'unknown';
          const updatedAtMs = d.updatedAt?.toMillis?.() ?? Date.now();
          next[docSnap.id] = {
            zoneId: docSnap.id,
            status,
            confidence: Number(d.confidence || 0),
            reporterCount: Number(d.reporterCount || 0),
            onVotes: Number(d.onVotes || 0),
            offVotes: Number(d.offVotes || 0),
            todayHoursOn: Number(d.todayHoursOn || 0),
            avgHoursPerDay: Number(d.avgHoursPerDay || 10),
            uptimePct: Number(d.uptimePct || 42),
            nightAvailabilityPct: Number(d.nightAvailabilityPct || 45),
            predictabilityPct: Number(d.predictabilityPct || 45),
            outageFrequencyScore: Number(d.outageFrequencyScore || 45),
            lightScore: Number(d.lightScore || 45),
            grade: (d.grade as ZoneStatusRecord['grade']) || 'C',
            daysHistory,
            totalReports,
            scorePublished: Boolean(d.scorePublished),
            lastReporterUid: String(d.lastReporterUid || ''),
            visibility: 'public',
            updatedAtMs,
            stateSinceMs: d.stateSinceMs ? Number(d.stateSinceMs) : updatedAtMs,
            freshnessTier: getFreshnessTier(updatedAtMs, status),
            timeline24h: Array.from({ length: 24 }, (_, idx) =>
              idx === 23 ? status : 'unknown'
            ),
            weeklyHours: [0, 0, 0, 0, 0, 0, Number(d.todayHoursOn || 0)],
            topReporters: [],
          };
        });
        setRemoteStatuses(next);
      },
      (error) => {
        console.warn('zone_status listener notice:', error.message);
      }
    );

    return () => {
      cancelled = true;
      unsubStatus();
    };
  }, [isOnline]);

  // Sync authenticated user's profile, private PII doc, and follows from Firestore
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    const currentUser = user;
    async function syncUserProfileAndFollows() {
      const userRef = doc(db, 'users', currentUser.uid);
      try {
        const snap = await getDoc(userRef);
        const alias = (currentUser.displayName || 'Neighbour').slice(0, 60);
        if (!snap.exists()) {
          await setDoc(userRef, {
            uid: currentUser.uid,
            displayAlias: alias,
            homeZoneId: prefs.homeZoneId,
            streak: prefs.streak,
            totalReports: prefs.totalReports,
            badges: prefs.badges.slice(0, 12),
            languageFlavour: prefs.languageFlavour,
            alertsEnabled: prefs.alertsEnabled,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const data = snap.data();
          // An explicit local area choice always wins over the stored
          // profile home — otherwise switching area snaps back to the
          // old area (e.g. Legit) on reload/login. Push local up instead.
          let explicitHome: string | null = null;
          try {
            explicitHome = localStorage.getItem(STORAGE_KEYS.HOME_ZONE);
          } catch {
            explicitHome = null;
          }
          if (explicitHome && data.homeZoneId !== explicitHome) {
            updateDoc(userRef, {
              homeZoneId: explicitHome,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
          setPrefs((prev) => ({
            ...prev,
            homeZoneId: explicitHome || data.homeZoneId || prev.homeZoneId,
            displayAlias: data.displayAlias || prev.displayAlias,
            streak: Math.max(prev.streak, Number(data.streak || 0)),
            totalReports: Math.max(prev.totalReports, Number(data.totalReports || 0)),
            badges: Array.isArray(data.badges) && data.badges.length > 0 ? data.badges : prev.badges,
            languageFlavour: data.languageFlavour === 'english' ? 'english' : 'pidgin',
            alertsEnabled: Boolean(data.alertsEnabled ?? prev.alertsEnabled),
          }));
        }

        // Isolated PII document
        const privateRef = doc(db, 'users', currentUser.uid, 'private', 'info');
        await setDoc(
          privateRef,
          {
            uid: currentUser.uid,
            email: (currentUser.email || '').slice(0, 160),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        // Load user's follows
        const followsQ = query(
          collection(db, 'follows'),
          where('userId', '==', currentUser.uid),
          limit(50)
        );
        const followsSnap = await getDocs(followsQ);
        const remoteFollowed: string[] = [];
        followsSnap.forEach((f) => {
          const zId = f.data().zoneId;
          if (typeof zId === 'string') remoteFollowed.push(zId);
        });
        if (remoteFollowed.length > 0) {
          setPrefs((prev) => ({
            ...prev,
            followedZoneIds: Array.from(new Set([...prev.followedZoneIds, ...remoteFollowed])),
          }));
        }

        // Load saved rent comparisons for optional cross-device sync
        const compSnap = await getDocs(
          query(collection(db, 'users', currentUser.uid, 'comparisons'), limit(25))
        );
        const remoteComps: SavedComparison[] = [];
        compSnap.forEach((docSnap) => {
          const cd = docSnap.data();
          if (typeof cd.zoneAId === 'string' && typeof cd.zoneBId === 'string') {
            remoteComps.push({
              id: docSnap.id,
              zoneAId: cd.zoneAId,
              zoneBId: cd.zoneBId,
              createdAtMs: Number(cd.createdAtMs || Date.now()),
            });
          }
        });
        if (remoteComps.length > 0) {
          setPrefs((prev) => {
            const byId = new Map<string, SavedComparison>();
            for (const c of prev.savedComparisons) byId.set(c.id, c);
            for (const c of remoteComps) byId.set(c.id, c);
            return {
              ...prev,
              savedComparisons: Array.from(byId.values()).sort((a, b) => b.createdAtMs - a.createdAtMs),
            };
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${currentUser.uid}`);
      }
    }

    syncUserProfileAndFollows();
    // Intentionally depend only on authReady and user?.uid
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid]);

  // Combine local custom zones, remote Firestore zones, and all reports.
  // No demo/seed neighbourhoods: only real areas created by reporters.

  const allReports = useMemo(() => {
    const byId = new Map<string, PowerReport>();
    for (const r of remoteReports) byId.set(r.id, r);
    for (const r of localReports) byId.set(r.id, r);
    return Array.from(byId.values()).sort((a, b) => b.clientTimestamp - a.clientTimestamp);
  }, [remoteReports, localReports]);

  const zones: ZoneWithStatus[] = useMemo(() => {
    const byId = new Map<string, ZoneWithStatus>();

    for (const cz of customZones) {
      byId.set(cz.id, cz);
    }
    for (const [id, rz] of Object.entries(remoteZones)) {
      const existing = byId.get(id);
      if (existing) {
        byId.set(id, {
          ...existing,
          ...rz,
          live: existing.live,
        });
      } else {
        const rs = remoteStatuses[id];
        const skel = createInitialZoneSkeleton(rz, rs?.status === 'off' ? 'off' : 'on', rz.createdAtMs);
        byId.set(id, {
          ...rz,
          live: rs ? { ...skel.live, ...rs } : skel.live,
        });
      }
    }

    // Apply remote live status overrides & evaluate recency-weighted local/remote reports
    const nowMs = Date.now();
    return Array.from(byId.values())
      .filter((z) => z.status !== 'merged')
      .map((zone) => {
        const rs = remoteStatuses[zone.id];
        const baseLive = rs
          ? {
              ...zone.live,
              status: rs.status,
              confidence: rs.confidence,
              reporterCount: Math.max(zone.live.reporterCount, rs.reporterCount),
              onVotes: rs.onVotes,
              offVotes: rs.offVotes,
              todayHoursOn: rs.todayHoursOn,
              totalReports: Math.max(zone.live.totalReports, rs.totalReports),
              updatedAtMs: Math.max(zone.live.updatedAtMs, rs.updatedAtMs),
              stateSinceMs:
                rs.status === zone.live.status
                  ? Math.min(zone.live.stateSinceMs || rs.stateSinceMs, rs.stateSinceMs || zone.live.stateSinceMs)
                  : rs.stateSinceMs,
            }
          : zone.live;

        const zoneReports = allReports.filter((r) => r.zoneId === zone.id);
        const evaluated = evaluateZoneLiveStatus(baseLive, zoneReports, nowMs);
        return {
          ...zone,
          live: evaluated,
        };
      });
  }, [customZones, remoteZones, remoteStatuses, allReports]);

  // Watch followed zones for status flips (US-5 debounced flip alerts)
  const prevStatusMapRef = useRef<Record<string, ZoneStatusRecord['status']>>({});
  useEffect(() => {
    if (!prefs.alertsEnabled) return;
    const prevMap = prevStatusMapRef.current;
    const newAlerts: FlipAlert[] = [];

    for (const zone of zones) {
      if (!prefs.followedZoneIds.includes(zone.id)) continue;
      const oldStatus = prevMap[zone.id];
      const newStatus = zone.live.status;
      if (oldStatus && oldStatus !== newStatus && newStatus !== 'unknown') {
        newAlerts.push({
          id: `alert_${zone.id}_${Date.now()}`,
          zoneId: zone.id,
          zoneName: zone.name,
          previousStatus: oldStatus,
          newStatus,
          timestampMs: Date.now(),
          read: false,
        });
      }
      prevMap[zone.id] = newStatus;
    }

    if (newAlerts.length > 0) {
      setAlerts((prev) => [...newAlerts, ...prev].slice(0, 25));
      const latest = newAlerts[0];
      showToast(
        latest.newStatus === 'on'
          ? `Light just came in ${latest.zoneName}`
          : `Light just went in ${latest.zoneName}`,
        latest.newStatus === 'on' ? 'success' : 'warn'
      );
    }
  }, [zones, prefs.followedZoneIds, prefs.alertsEnabled, showToast]);

  // Flush queued offline reports to Firestore whenever online & signed in
  const flushQueuedReports = useCallback(async () => {
    if (!isOnline || !user) return;
    const pending = localReports.filter((r) => !r.synced);
    if (pending.length === 0) return;

    const syncedIds: string[] = [];
    for (const report of pending.slice(0, 10)) {
      const targetZone = zones.find((z) => z.id === report.zoneId);
      if (!targetZone) continue;

      try {
        // Ensure zone & zone_status exist in Firestore first
        const zoneRef = doc(db, 'zones', targetZone.id);
        const zoneSnap = await getDoc(zoneRef);
        if (!zoneSnap.exists()) {
          await setDoc(zoneRef, {
            id: targetZone.id,
            name: targetZone.name.slice(0, 100),
            stateId: targetZone.stateId,
            stateName: targetZone.stateName,
            lgaId: targetZone.lgaId,
            lgaName: targetZone.lgaName,
            centreLat: targetZone.centreLat,
            centreLng: targetZone.centreLng,
            gridCell: targetZone.gridCell,
            avgRentNgn: targetZone.avgRentNgn,
            createdByUid: user.uid,
            status: 'active',
            visibility: 'public',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const statusRef = doc(db, 'zone_status', targetZone.id);
        const statusSnap = await getDoc(statusRef);
        if (!statusSnap.exists()) {
          await setDoc(statusRef, {
            zoneId: targetZone.id,
            status: targetZone.live.status,
            confidence: targetZone.live.confidence,
            reporterCount: targetZone.live.reporterCount,
            onVotes: targetZone.live.onVotes,
            offVotes: targetZone.live.offVotes,
            todayHoursOn: targetZone.live.todayHoursOn,
            avgHoursPerDay: targetZone.live.avgHoursPerDay,
            uptimePct: targetZone.live.uptimePct,
            nightAvailabilityPct: targetZone.live.nightAvailabilityPct,
            predictabilityPct: targetZone.live.predictabilityPct,
            outageFrequencyScore: targetZone.live.outageFrequencyScore,
            lightScore: targetZone.live.lightScore,
            grade: targetZone.live.grade,
            daysHistory: targetZone.live.daysHistory,
            totalReports: targetZone.live.totalReports,
            scorePublished: targetZone.live.scorePublished,
            lastReporterUid: user.uid,
            visibility: 'public',
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(statusRef, {
            status: targetZone.live.status,
            confidence: targetZone.live.confidence,
            reporterCount: targetZone.live.reporterCount,
            onVotes: targetZone.live.onVotes,
            offVotes: targetZone.live.offVotes,
            todayHoursOn: targetZone.live.todayHoursOn,
            totalReports: targetZone.live.totalReports + 1,
            lastReporterUid: user.uid,
            updatedAt: serverTimestamp(),
          });
        }

        const reportRef = doc(db, 'reports', report.id);
        const reportPayload = {
          zoneId: report.zoneId,
          authorUid: user.uid,
          authorLabel: (prefs.displayAlias || 'Neighbour').slice(0, 60),
          status: report.status,
          source: report.source,
          deviceId: report.deviceId,
          ...(report.outageDuration ? { outageDuration: report.outageDuration } : {}),
          ...(report.stateSinceMs ? { stateSinceMs: report.stateSinceMs } : {}),
          clientTimestamp: report.clientTimestamp,
          visibility: 'public',
          createdAt: serverTimestamp(),
        };
        try {
          await setDoc(reportRef, reportPayload);
        } catch {
          // Older deployed Firestore rules reject the new duration
          // fields; retry without them so the report still syncs.
          const { outageDuration: _o, stateSinceMs: _s, ...legacyPayload } = reportPayload;
          await setDoc(reportRef, legacyPayload);
        }

        syncedIds.push(report.id);
      } catch (err) {
        console.warn('Queued report sync error:', err);
      }
    }

    if (syncedIds.length > 0) {
      setLocalReports((prev) =>
        prev.map((r) => (syncedIds.includes(r.id) ? { ...r, synced: true } : r))
      );
      showToast(`Synced ${syncedIds.length} queued report${syncedIds.length > 1 ? 's' : ''} live`, 'success');
    }
  }, [isOnline, user, localReports, zones, prefs.displayAlias, showToast]);

  useEffect(() => {
    if (isOnline && user) {
      flushQueuedReports();
    }
  }, [isOnline, user, flushQueuedReports]);

  const submitReport = useCallback(
    async (
      zoneId: string,
      status: 'on' | 'off',
      source: ReportSource = 'manual',
      options?: ReportOptions
    ) => {
      // Backstop for the location-first gate: UI opens the location
      // sheet, but no report path may slip through before location set.
      if (!locationSetRef.current) {
        showToast('Set your exact location first, then report your area.', 'warn');
        return false;
      }
      const nowMs = Date.now();
      const gate = canDeviceSubmitReport(zoneId, deviceId, status, localReports, nowMs);
      if (!gate.allowed) {
        showToast(
          `Already reported this area recently. Update again in ${Math.ceil(gate.waitSeconds / 60)} min — or switch area to report another place.`,
          'warn'
        );
        return false;
      }

      const reportId = `rep_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
      const newReport: PowerReport = {
        id: reportId,
        zoneId,
        authorUid: user?.uid || deviceId,
        authorLabel: prefs.displayAlias || 'Neighbour',
        status,
        source,
        deviceId,
        outageDuration: status === 'off' ? options?.outageDuration : undefined,
        stateSinceMs:
          status === 'off' && options?.outageDuration
            ? nowMs - outageDurationMs(options.outageDuration)
            : undefined,
        clientTimestamp: nowMs,
        visibility: 'public',
        synced: false,
      };

      setLocalReports((prev) => [newReport, ...prev].slice(0, 200));

      // Update streak & badges
      const todayKey = new Date(nowMs).toISOString().slice(0, 10);
      const yesterdayKey = new Date(nowMs - 86400000).toISOString().slice(0, 10);
      setPrefs((prev) => {
        const nextTotal = prev.totalReports + 1;
        let nextStreak = prev.streak;
        if (prev.lastReportDate === yesterdayKey) nextStreak += 1;
        else if (prev.lastReportDate !== todayKey) nextStreak = Math.max(1, prev.streak);
        const nextBadges = deriveBadges(nextTotal, nextStreak, prev.badges);

        if (user && user.emailVerified && isOnline) {
          updateDoc(doc(db, 'users', user.uid), {
            streak: nextStreak,
            totalReports: nextTotal,
            badges: nextBadges,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }

        return {
          ...prev,
          totalReports: nextTotal,
          streak: nextStreak,
          lastReportDate: todayKey,
          badges: nextBadges,
        };
      });

      const targetZone = zones.find((z) => z.id === zoneId);
      if (isOnline && user && targetZone) {
        try {
          const zoneRef = doc(db, 'zones', targetZone.id);
          const zoneSnap = await getDoc(zoneRef);
          if (!zoneSnap.exists()) {
            await setDoc(zoneRef, {
              id: targetZone.id,
              name: targetZone.name.slice(0, 100),
              stateId: targetZone.stateId,
              stateName: targetZone.stateName,
              lgaId: targetZone.lgaId,
              lgaName: targetZone.lgaName,
              centreLat: targetZone.centreLat,
              centreLng: targetZone.centreLng,
              gridCell: targetZone.gridCell,
              avgRentNgn: targetZone.avgRentNgn,
              createdByUid: user.uid,
              status: 'active',
              visibility: 'public',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          const statusRef = doc(db, 'zone_status', targetZone.id);
          const statusSnap = await getDoc(statusRef);
          const updatedLive = evaluateZoneLiveStatus(
            targetZone.live,
            [newReport, ...allReports.filter((r) => r.zoneId === zoneId)],
            nowMs
          );

          const writeStatus = async (withStateSince: boolean) => {
            const stateSince = withStateSince
              ? { stateSinceMs: updatedLive.stateSinceMs }
              : {};
            if (!statusSnap.exists()) {
              await setDoc(statusRef, {
              zoneId: targetZone.id,
              status: updatedLive.status,
              confidence: updatedLive.confidence,
              reporterCount: updatedLive.reporterCount,
              onVotes: updatedLive.onVotes,
              offVotes: updatedLive.offVotes,
              todayHoursOn: updatedLive.todayHoursOn,
              avgHoursPerDay: updatedLive.avgHoursPerDay,
              uptimePct: updatedLive.uptimePct,
              nightAvailabilityPct: updatedLive.nightAvailabilityPct,
              predictabilityPct: updatedLive.predictabilityPct,
              outageFrequencyScore: updatedLive.outageFrequencyScore,
              lightScore: updatedLive.lightScore,
              grade: updatedLive.grade,
              daysHistory: updatedLive.daysHistory,
              totalReports: updatedLive.totalReports + 1,
              scorePublished: updatedLive.scorePublished,
              lastReporterUid: user.uid,
              visibility: 'public',
              ...stateSince,
              updatedAt: serverTimestamp(),
              });
            } else {
              await updateDoc(statusRef, {
                status: updatedLive.status,
                confidence: updatedLive.confidence,
                reporterCount: updatedLive.reporterCount,
                onVotes: updatedLive.onVotes,
                offVotes: updatedLive.offVotes,
                todayHoursOn: updatedLive.todayHoursOn,
                totalReports: updatedLive.totalReports + 1,
                lastReporterUid: user.uid,
                ...stateSince,
                updatedAt: serverTimestamp(),
              });
            }
          };
          try {
            await writeStatus(true);
          } catch {
            // Older deployed rules reject stateSinceMs; retry without it.
            await writeStatus(false);
          }

          const reportPayload = {
            zoneId,
            authorUid: user.uid,
            authorLabel: (prefs.displayAlias || 'Neighbour').slice(0, 60),
            status,
            source,
            deviceId,
            ...(newReport.outageDuration
              ? { outageDuration: newReport.outageDuration }
              : {}),
            ...(newReport.stateSinceMs ? { stateSinceMs: newReport.stateSinceMs } : {}),
            clientTimestamp: nowMs,
            visibility: 'public',
            createdAt: serverTimestamp(),
          };
          try {
            await setDoc(doc(db, 'reports', reportId), reportPayload);
          } catch {
            const { outageDuration: _o, stateSinceMs: _s, ...legacyPayload } =
              reportPayload;
            await setDoc(doc(db, 'reports', reportId), legacyPayload);
          }

          setLocalReports((prev) =>
            prev.map((r) => (r.id === reportId ? { ...r, synced: true } : r))
          );
          showToast(
            source === 'confirm'
              ? 'Confirmed! Freshness updated live across community.'
              : status === 'on'
              ? 'Reported: Light Dey! Live across community.'
              : `Reported: ${outageDurationLabel(newReport.outageDuration) || 'No Light'}! Live across community. Switch area to report another place.`, 
            'success',
            { zoneId, variant: status === 'on' ? 'light-dey' : 'no-light' }
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `reports/${reportId}`);
        }
      } else {
        showToast(
          !isOnline
            ? 'Saved offline — queued to sync automatically when network returns.'
            : source === 'confirm'
            ? 'Confirmed! Freshness updated on your device (no login needed).'
            : status === 'on'
            ? 'Reported: Light Dey! Updated on your device (no login needed).'
            : `Reported: ${outageDurationLabel(newReport.outageDuration) || 'No Light'}! Switch area to report another place.`, 
          'success',
          { zoneId, variant: status === 'on' ? 'light-dey' : 'no-light' }
        );
      }

      return true;
    },
    [deviceId, localReports, user, prefs.displayAlias, zones, isOnline, allReports, showToast]
  );

  const createZoneInLga = useCallback(
    async (params: {
      lgaId: string;
      name: string;
      avgRentNgn: number;
      initialStatus: 'on' | 'off';
      outageDuration?: OutageDuration;
      gpsCoords?: { lat: number; lng: number };
    }): Promise<ZoneWithStatus | null> => {
      const lga = findLgaById(params.lgaId);
      if (!lga) return null;
      const cleanName = params.name.trim().slice(0, 100);
      if (cleanName.length < 2) return null;

      const rawLat = params.gpsCoords?.lat ?? lga.lat;
      const rawLng = params.gpsCoords?.lng ?? lga.lng;
      const snapped = snapCoordinatesToGrid(rawLat, rawLng);
      const id = makeSlugId(lga.id, cleanName);
      const nowMs = Date.now();

      const newZone = createInitialZoneSkeleton(
        {
          id,
          name: cleanName,
          stateId: lga.stateId,
          stateName: lga.stateName,
          lgaId: lga.id,
          lgaName: lga.name,
          centreLat: snapped.centreLat,
          centreLng: snapped.centreLng,
          gridCell: snapped.gridCell,
          avgRentNgn: Math.max(50000, params.avgRentNgn),
          createdByUid: user?.uid || deviceId,
        },
        params.initialStatus,
        nowMs
      );

      setCustomZones((prev) => [newZone, ...prev.filter((z) => z.id !== newZone.id)]);
      // Naming your own area is a manual location set — unlock before
      // the initial-status report so the gate does not block it.
      markLocationSet(params.gpsCoords ? 'gps' : 'manual');
      await submitReport(newZone.id, params.initialStatus, params.gpsCoords ? 'gps' : 'manual', {
        outageDuration: params.outageDuration,
      });
      showToast(`Added ${cleanName} (${lga.name}, ${lga.stateName})`, 'success');
      return newZone;
    },
    [deviceId, submitReport, user?.uid, showToast, markLocationSet]
  );

  const toggleFollowZone = useCallback(
    async (zoneId: string) => {
      const isCurrentlyFollowed = prefs.followedZoneIds.includes(zoneId);
      setPrefs((prev) => ({
        ...prev,
        followedZoneIds: isCurrentlyFollowed
          ? prev.followedZoneIds.filter((id) => id !== zoneId)
          : [...prev.followedZoneIds, zoneId],
      }));

      if (user && user.emailVerified && isOnline) {
        const followId = `${user.uid}_${zoneId}`;
        try {
          if (isCurrentlyFollowed) {
            await deleteDoc(doc(db, 'follows', followId));
          } else {
            await setDoc(doc(db, 'follows', followId), {
              userId: user.uid,
              zoneId,
              alertsEnabled: true,
              createdAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.warn('Follow sync note:', err);
        }
      }

      showToast(
        isCurrentlyFollowed ? 'Unfollowed area alerts' : 'Following area — you will get flip alerts',
        'info'
      );
    },
    [prefs.followedZoneIds, user, isOnline, showToast]
  );

  const setHomeZone = useCallback(
    async (zoneId: string, knownZone?: ZoneWithStatus, how: 'gps' | 'manual' = 'manual') => {
      // Choosing an area (GPS-matched or manual) secures the location
      // and unlocks reporting; switching later keeps it unlocked.
      markLocationSet(how);
      // Cache the chosen area locally so switching always sticks, even
      // if it falls outside the 100-zone remote load limit. knownZone
      // covers a just-created area that is not in `zones` yet (stale
      // closure) — without it the new area was never cached and home
      // fell back to the previous area.
      const chosen = knownZone || zones.find((z) => z.id === zoneId);
      if (chosen) {
        setCustomZones((prev) => [chosen, ...prev.filter((z) => z.id !== zoneId)]);
      }
      // Persist synchronously, before any async profile sync can race it.
      try {
        localStorage.setItem(STORAGE_KEYS.HOME_ZONE, zoneId);
      } catch {
        // prefs effect below is the fallback
      }
      setPrefs((prev) => ({ ...prev, homeZoneId: zoneId }));
      if (user && user.emailVerified && isOnline) {
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            homeZoneId: zoneId,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Ignore non-fatal profile sync error
        }
      }
      showToast(
        chosen ? `Now reporting for ${chosen.name}` : 'Home area updated',
        'success'
      );
    },
    [user, isOnline, showToast, zones, markLocationSet]
  );

  const updateSettings = useCallback(
    async (patch: Partial<Pick<UserPreferences, 'displayAlias' | 'languageFlavour' | 'alertsEnabled' | 'onboardingDone'>>) => {
      setPrefs((prev) => ({ ...prev, ...patch }));
      if (user && user.emailVerified && isOnline) {
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            ...(patch.displayAlias ? { displayAlias: patch.displayAlias.slice(0, 60) } : {}),
            ...(patch.languageFlavour ? { languageFlavour: patch.languageFlavour } : {}),
            ...(patch.alertsEnabled !== undefined ? { alertsEnabled: patch.alertsEnabled } : {}),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-fatal
        }
      }
    },
    [user, isOnline]
  );

  // Admin moderation: flag, rename, or merge duplicate zone (FR-10)
  const flagZone = useCallback(
    async (zoneId: string) => {
      setCustomZones((prev) =>
        prev.map((z) => (z.id === zoneId ? { ...z, status: 'flagged' } : z))
      );
      if (user && user.emailVerified && isOnline) {
        try {
          await updateDoc(doc(db, 'zones', zoneId), {
            status: 'flagged',
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Zone may be seeded locally only
        }
      }
      showToast('Area flagged for moderator review', 'info');
    },
    [user, isOnline, showToast]
  );

  const adminMergeZones = useCallback(
    async (sourceZoneId: string, targetZoneId: string) => {
      if (sourceZoneId === targetZoneId) return;
      setCustomZones((prev) =>
        prev.map((z) =>
          z.id === sourceZoneId ? { ...z, status: 'merged', mergedIntoZoneId: targetZoneId } : z
        )
      );
      setLocalReports((prev) =>
        prev.map((r) => (r.zoneId === sourceZoneId ? { ...r, zoneId: targetZoneId } : r))
      );
      if (user?.email === 'olugbemidamilare@gmail.com' && isOnline) {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'zones', sourceZoneId), {
            status: 'merged',
            mergedIntoZoneId: targetZoneId,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } catch {
          // Local merge already applied
        }
      }
      showToast('Duplicate zone merged into target area', 'success');
    },
    [user?.email, isOnline, showToast]
  );

  const loginWithGoogle = useCallback(async () => {
    try {
      await signInWithGooglePopup();
      showToast('Signed in with Google — community sync active', 'success');
    } catch (err) {
      showToast('Sign-in cancelled or blocked by popup blocker', 'warn');
      console.warn('Google login error:', err);
    }
  }, [showToast]);

  const logout = useCallback(async () => {
    await signOutUser();
    showToast('Signed out — local mode active', 'info');
  }, [showToast]);

  const markAlertsRead = useCallback(() => {
    setAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
  }, []);

  const clearDemoData = useCallback(() => {}, []);

  const restoreDemoData = useCallback(() => {}, []);

  const saveComparison = useCallback(
    async (zoneAId: string, zoneBId: string) => {
      if (!zoneAId || !zoneBId || zoneAId === zoneBId) return;
      const pairKey = [zoneAId, zoneBId].sort().join('__').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
      const entry: SavedComparison = {
        id: pairKey,
        zoneAId,
        zoneBId,
        createdAtMs: Date.now(),
      };
      setPrefs((prev) => {
        const filtered = prev.savedComparisons.filter((c) => c.id !== pairKey);
        return {
          ...prev,
          savedComparisons: [entry, ...filtered].slice(0, 20),
        };
      });
      if (user && user.emailVerified && isOnline) {
        try {
          await setDoc(doc(db, 'users', user.uid, 'comparisons', pairKey), {
            id: pairKey,
            userId: user.uid,
            zoneAId,
            zoneBId,
            createdAtMs: entry.createdAtMs,
            createdAt: serverTimestamp(),
          });
        } catch {
          // Local save already succeeded
        }
      }
      showToast('Saved rent comparison', 'success');
    },
    [user, isOnline, showToast]
  );

  const removeSavedComparison = useCallback(
    async (id: string) => {
      setPrefs((prev) => ({
        ...prev,
        savedComparisons: prev.savedComparisons.filter((c) => c.id !== id),
      }));
      if (user && user.emailVerified && isOnline) {
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'comparisons', id));
        } catch {
          // Local removal already succeeded
        }
      }
    },
    [user, isOnline]
  );

  const homeZone = useMemo(() => {
    const chosen = zones.find((z) => z.id === prefs.homeZoneId);
    if (chosen) return chosen;
    // Only fall back to the first area when the user never explicitly
    // chose one. With an explicit choice that has not loaded yet, show
    // the placeholder instead of silently snapping back to another area.
    let hasExplicitHome = false;
    try {
      hasExplicitHome = Boolean(localStorage.getItem(STORAGE_KEYS.HOME_ZONE));
    } catch {
      hasExplicitHome = false;
    }
    if (!hasExplicitHome && zones[0]) return zones[0];
    return createInitialZoneSkeleton(
        {
          id: 'lagos-yaba-placeholder',
          name: 'Select or add your area',
          stateId: 'lagos',
          stateName: 'Lagos',
          lgaId: 'lagos-lagos-mainland',
          lgaName: 'Lagos Mainland',
          centreLat: 6.5158,
          centreLng: 3.3898,
          gridCell: 'NG_6.517_3.388',
          avgRentNgn: 1000000,
          createdByUid: deviceId,
        },
        'unknown'
      );
  }, [zones, prefs.homeZoneId, deviceId]);

  const pendingQueueCount = useMemo(
    () => localReports.filter((r) => !r.synced).length,
    [localReports]
  );

  return {
    isOnline,
    firestoreReachable,
    authReady,
    user,
    deviceId,
    prefs,
    zones,
    homeZone,
    locationSet,
    markLocationSet,
    allReports,
    localReports,
    pendingQueueCount,
    alerts,
    toast,
    showToast,
    submitReport,
    createZoneInLga,
    toggleFollowZone,
    setHomeZone,
    updateSettings,
    flagZone,
    adminMergeZones,
    loginWithGoogle,
    logout,
    markAlertsRead,
    flushQueuedReports,
    clearDemoData,
    restoreDemoData,
    saveComparison,
    removeSavedComparison,
  };
}
