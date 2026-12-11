import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, db, signInWithGooglePopup, signOutUser } from '../lib/firebase';

const ADMIN_EMAILS = ['olugbemidamilare@gmail.com', 'mrdamilareofficial@gmail.com'];

interface AdminZone {
  id: string;
  name: string;
  lgaName: string;
  stateName: string;
  status: string;
  mergedIntoZoneId?: string;
  createdAtMs: number;
  liveStatus?: string;
  totalReports?: number;
  reporterCount?: number;
}

interface AdminReport {
  id: string;
  zoneId: string;
  status: string;
  authorLabel: string;
  source: string;
  clientTimestamp: number;
}

function tsToMs(v: unknown): number {
  if (v && typeof v === 'object' && 'toMillis' in v) {
    return (v as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export function AdminView() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [zones, setZones] = useState<AdminZone[]>([]);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mergeTarget, setMergeTarget] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const isAdmin = !!user && !user.isAnonymous && !!user.email && ADMIN_EMAILS.includes(user.email);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [zonesSnap, statusSnap, reportsSnap] = await Promise.all([
        getDocs(query(collection(db, 'zones'), where('visibility', '==', 'public'), limit(500))),
        getDocs(query(collection(db, 'zone_status'), where('visibility', '==', 'public'), limit(500))),
        // No orderBy here: avoids needing a composite index; sorted client-side below.
        getDocs(
          query(collection(db, 'reports'), where('visibility', '==', 'public'), limit(200))
        ),
      ]);
      const statusByZone = new Map<string, Record<string, unknown>>();
      statusSnap.forEach((d) => statusByZone.set(d.id, d.data()));
      const zoneList: AdminZone[] = [];
      zonesSnap.forEach((d) => {
        const data = d.data();
        const st = statusByZone.get(d.id);
        zoneList.push({
          id: d.id,
          name: String(data.name || d.id),
          lgaName: String(data.lgaName || ''),
          stateName: String(data.stateName || ''),
          status: String(data.status || 'active'),
          mergedIntoZoneId: data.mergedIntoZoneId ? String(data.mergedIntoZoneId) : undefined,
          createdAtMs: tsToMs(data.createdAt),
          liveStatus: st ? String(st.status || '') : undefined,
          totalReports: st ? Number(st.totalReports || 0) : 0,
          reporterCount: st ? Number(st.reporterCount || 0) : 0,
        });
      });
      zoneList.sort((a, b) => b.createdAtMs - a.createdAtMs);
      setZones(zoneList);

      const reportList: AdminReport[] = [];
      reportsSnap.forEach((d) => {
        const data = d.data();
        reportList.push({
          id: d.id,
          zoneId: String(data.zoneId || ''),
          status: String(data.status || ''),
          authorLabel: String(data.authorLabel || 'Neighbour'),
          source: String(data.source || ''),
          clientTimestamp: Number(data.clientTimestamp || 0),
        });
      });
      reportList.sort((a, b) => b.clientTimestamp - a.clientTimestamp);
      setReports(reportList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) load();
  }, [isAdmin, load]);

  const stats = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    return {
      areas: zones.filter((z) => z.status === 'active').length,
      flagged: zones.filter((z) => z.status === 'flagged').length,
      merged: zones.filter((z) => z.status === 'merged').length,
      reportsLoaded: reports.length,
      reportsToday: reports.filter((r) => r.clientTimestamp >= todayStart.getTime()).length,
      areasWithLight: zones.filter((z) => z.liveStatus === 'on').length,
    };
  }, [zones, reports]);

  async function act(id: string, fn: () => Promise<void>) {
    setBusyId(id);
    setError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  }

  const setZoneStatus = (zone: AdminZone, status: 'active' | 'flagged') =>
    act(zone.id, async () => {
      await updateDoc(doc(db, 'zones', zone.id), { status, updatedAt: serverTimestamp() });
    });

  const mergeZone = (zone: AdminZone) => {
    const target = mergeTarget[zone.id];
    if (!target) return;
    if (!window.confirm(`Merge "${zone.name}" into "${target}"? It will disappear from the app.`)) return;
    act(zone.id, async () => {
      await updateDoc(doc(db, 'zones', zone.id), {
        status: 'merged',
        mergedIntoZoneId: target,
        updatedAt: serverTimestamp(),
      });
    });
  };

  const deleteZone = (zone: AdminZone) => {
    if (!window.confirm(`Delete area "${zone.name}" and its live status? Reports stay in the database.`)) return;
    act(zone.id, async () => {
      await deleteDoc(doc(db, 'zone_status', zone.id)).catch(() => {});
      await deleteDoc(doc(db, 'zones', zone.id));
    });
  };

  const deleteReport = (report: AdminReport) => {
    if (!window.confirm('Delete this report?')) return;
    act(report.id, async () => {
      await deleteDoc(doc(db, 'reports', report.id));
    });
  };

  if (!authReady) {
    return <div className="p-6 text-sm text-[#5C5A55]">Loading admin…</div>;
  }

  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto p-6 space-y-4">
        <h1 className="text-xl font-bold text-[#141413]">⚡ LightDey Admin</h1>
        <p className="text-sm text-[#5C5A55]">
          This page is for the LightDey owner only. Sign in with the admin Google account to
          manage areas, merge duplicates, and remove spam reports.
        </p>
        {user && !user.isAnonymous && (
          <p className="text-sm text-[#C81E1E]">
            Signed in as {user.email} — not the admin account.
          </p>
        )}
        <button
          type="button"
          onClick={() => signInWithGooglePopup().catch(() => {})}
          className="min-h-[44px] px-5 rounded-lg bg-[#141413] text-white text-sm font-semibold cursor-pointer"
        >
          Sign in with Google
        </button>
        <p className="text-xs text-[#5C5A55]">
          <a href="#/" className="underline">← Back to LightDey</a>
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-[#141413]">⚡ LightDey Admin</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="min-h-[38px] px-4 rounded-lg border border-[#D6D2C9] bg-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
          <button
            type="button"
            onClick={() => signOutUser().catch(() => {})}
            className="min-h-[38px] px-4 rounded-lg border border-[#D6D2C9] bg-white text-xs font-semibold cursor-pointer"
          >
            Sign out
          </button>
          <a href="#/" className="text-xs font-semibold underline px-2">← App</a>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-[#FEF2F2] border border-[#C81E1E]/30 text-[#C81E1E] text-sm p-3">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          ['Active areas', stats.areas],
          ['With light now', stats.areasWithLight],
          ['Reports today', stats.reportsToday],
          ['Reports loaded', stats.reportsLoaded],
          ['Flagged', stats.flagged],
          ['Merged', stats.merged],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-white border border-[#E5E2DC] p-4">
            <div className="text-2xl font-bold text-[#141413]">{value}</div>
            <div className="text-xs text-[#5C5A55]">{label}</div>
          </div>
        ))}
      </div>

      <section className="rounded-xl bg-white border border-[#E5E2DC] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#141413]">Areas ({zones.length})</h2>
        {zones.length === 0 && (
          <p className="text-sm text-[#5C5A55]">No areas yet — they appear when people report.</p>
        )}
        <div className="space-y-3">
          {zones.map((zone) => (
            <div key={zone.id} className="border border-[#EFECE6] rounded-lg p-3 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-sm text-[#141413]">{zone.name}</span>
                <span className="text-xs text-[#5C5A55]">
                  {zone.lgaName} · {zone.stateName}
                </span>
                {zone.liveStatus && (
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      zone.liveStatus === 'on'
                        ? 'bg-[#E6F4EA] text-[#0F7A4D]'
                        : 'bg-[#FEF2F2] text-[#C81E1E]'
                    }`}
                  >
                    {zone.liveStatus === 'on' ? 'LIGHT DEY' : 'NO LIGHT'}
                  </span>
                )}
                {zone.status !== 'active' && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#FFF7E6] text-[#8A5A00]">
                    {zone.status}
                    {zone.mergedIntoZoneId ? ` → ${zone.mergedIntoZoneId}` : ''}
                  </span>
                )}
              </div>
              <div className="text-xs text-[#5C5A55]">
                {zone.id} · {zone.totalReports ?? 0} reports · {zone.reporterCount ?? 0} reporters
                {zone.createdAtMs
                  ? ` · created ${new Date(zone.createdAtMs).toLocaleString()}`
                  : ''}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {zone.status === 'flagged' ? (
                  <button
                    type="button"
                    disabled={busyId === zone.id}
                    onClick={() => setZoneStatus(zone, 'active')}
                    className="min-h-[34px] px-3 rounded-lg border border-[#D6D2C9] text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Unflag
                  </button>
                ) : zone.status === 'active' ? (
                  <button
                    type="button"
                    disabled={busyId === zone.id}
                    onClick={() => setZoneStatus(zone, 'flagged')}
                    className="min-h-[34px] px-3 rounded-lg border border-[#D6D2C9] text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Flag
                  </button>
                ) : null}
                {zone.status !== 'merged' && zones.length > 1 && (
                  <>
                    <select
                      value={mergeTarget[zone.id] || ''}
                      onChange={(e) =>
                        setMergeTarget((prev) => ({ ...prev, [zone.id]: e.target.value }))
                      }
                      className="min-h-[34px] rounded-lg border border-[#D6D2C9] text-xs px-2 bg-white"
                    >
                      <option value="">Merge into…</option>
                      {zones
                        .filter((z) => z.id !== zone.id && z.status === 'active')
                        .map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.name} ({z.lgaName})
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={busyId === zone.id || !mergeTarget[zone.id]}
                      onClick={() => mergeZone(zone)}
                      className="min-h-[34px] px-3 rounded-lg border border-[#D6D2C9] text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Merge
                    </button>
                  </>
                )}
                <button
                  type="button"
                  disabled={busyId === zone.id}
                  onClick={() => deleteZone(zone)}
                  className="min-h-[34px] px-3 rounded-lg border border-[#C81E1E]/40 text-xs font-semibold text-[#C81E1E] cursor-pointer disabled:opacity-50"
                >
                  Delete area
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl bg-white border border-[#E5E2DC] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#141413]">Recent reports ({reports.length})</h2>
        {reports.length === 0 && <p className="text-sm text-[#5C5A55]">No reports yet.</p>}
        <div className="space-y-2">
          {reports.map((report) => (
            <div
              key={report.id}
              className="flex flex-wrap items-center gap-2 border border-[#EFECE6] rounded-lg px-3 py-2"
            >
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  report.status === 'on'
                    ? 'bg-[#E6F4EA] text-[#0F7A4D]'
                    : 'bg-[#FEF2F2] text-[#C81E1E]'
                }`}
              >
                {report.status === 'on' ? 'LIGHT DEY' : 'NO LIGHT'}
              </span>
              <span className="text-sm text-[#141413]">{report.zoneId}</span>
              <span className="text-xs text-[#5C5A55]">
                by {report.authorLabel} · {report.source} ·{' '}
                {report.clientTimestamp
                  ? new Date(report.clientTimestamp).toLocaleString()
                  : 'unknown time'}
              </span>
              <button
                type="button"
                disabled={busyId === report.id}
                onClick={() => deleteReport(report)}
                className="ml-auto min-h-[30px] px-3 rounded-lg border border-[#C81E1E]/40 text-xs font-semibold text-[#C81E1E] cursor-pointer disabled:opacity-50"
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
