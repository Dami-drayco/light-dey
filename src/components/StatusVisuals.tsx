import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  HelpCircle,
  Loader2,
  MapPin,
  Plus,
  PowerOff,
  Search,
  X,
  Zap,
} from 'lucide-react';
import { getLgasForState, NIGERIA_STATES } from '../data/nigeriaHierarchy';
import {
  reverseGeocodeCoords,
  ReverseGeocodeMatch,
} from '../lib/reverseGeocode';
import {
  findNearestZone,
  formatLastKnownLabel,
  getStatusLabel,
  GPS_ZONE_SNAP_RADIUS_KM,
  OUTAGE_DURATION_OPTIONS,
} from '../lib/powerEngine';
import {
  FreshnessTier,
  LanguageFlavour,
  OutageDuration,
  PowerState,
  ZoneStatusRecord,
  ZoneWithStatus,
} from '../types/lightdey';

export const PowerStatusBadge: React.FC<{
  status: PowerState;
  flavour: LanguageFlavour;
  size?: 'sm' | 'lg';
  freshnessTier?: FreshnessTier;
  updatedAtMs?: number;
}> = ({ status, flavour, size = 'sm', freshnessTier = 'live', updatedAtMs = 0 }) => {
  const iconClass = size === 'lg' ? 'w-6 h-6 shrink-0' : 'w-4 h-4 shrink-0';

  if (freshnessTier === 'stale' && status !== 'unknown') {
    const lastKnown = formatLastKnownLabel(status, updatedAtMs, flavour);
    return (
      <span
        className={`inline-flex items-center gap-1.5 font-semibold tracking-tight text-[#6B6860] whitespace-nowrap shrink-0 ${
          size === 'lg' ? 'text-xl sm:text-2xl' : 'text-xs'
        }`}
      >
        <HelpCircle className={iconClass} />
        <span>{lastKnown}</span>
      </span>
    );
  }

  const label = getStatusLabel(status, flavour);

  if (status === 'on') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 font-extrabold tracking-tight ${
          freshnessTier === 'aging' ? 'text-[#0F7A4D]/80' : 'text-[#0F7A4D]'
        } whitespace-nowrap shrink-0 ${size === 'lg' ? 'text-3xl sm:text-4xl' : 'text-xs'}`}
      >
        <Zap className={iconClass} />
        <span>{label}</span>
      </span>
    );
  }

  if (status === 'off') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 font-extrabold tracking-tight ${
          freshnessTier === 'aging' ? 'text-[#C81E1E]/80' : 'text-[#C81E1E]'
        } whitespace-nowrap shrink-0 ${size === 'lg' ? 'text-3xl sm:text-4xl' : 'text-xs'}`}
      >
        <PowerOff className={iconClass} />
        <span>{label}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-bold tracking-tight text-[#6B6860] whitespace-nowrap shrink-0 ${
        size === 'lg' ? 'text-2xl sm:text-3xl' : 'text-xs'
      }`}
    >
      <HelpCircle className={iconClass} />
      <span>{label}</span>
    </span>
  );
};

export const Timeline24hBar: React.FC<{ timeline: PowerState[] }> = ({ timeline }) => {
  const nowHour = new Date().getHours();
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-[#5C5A55]">
        <span className="font-medium">Last 24 hours</span>
        <span className="font-mono-num">
          {timeline.filter((s) => s === 'on').length}h on · {timeline.filter((s) => s === 'off').length}h off
        </span>
      </div>
      <div className="grid grid-cols-24 gap-1" role="img" aria-label="24-hour electricity timeline">
        {timeline.map((state, idx) => {
          const hour = (nowHour - (23 - idx) + 24) % 24;
          const color =
            state === 'on'
              ? 'bg-[#0F7A4D]'
              : state === 'off'
              ? 'bg-[#C81E1E]'
              : 'bg-[#E5E2DC]';
          return (
            <div
              key={idx}
              title={`${String(hour).padStart(2, '0')}:00 — ${
                state === 'on' ? 'Light Dey' : state === 'off' ? 'No Light' : 'Unknown'
              }`}
              className={`h-6 rounded-[3px] ${color} transition-opacity hover:opacity-80`}
            />
          );
        })}
      </div>
      <div className="flex justify-between text-[11px] font-mono-num text-[#8A867E]">
        <span>24h ago</span>
        <span>12h ago</span>
        <span>Now</span>
      </div>
    </div>
  );
};

export const WeeklyHoursChart: React.FC<{ weeklyHours: number[] }> = ({ weeklyHours }) => {
  const dayNames = ['D-6', 'D-5', 'D-4', 'D-3', 'D-2', 'Yest', 'Today'];
  const avg = weeklyHours.reduce((a, b) => a + b, 0) / Math.max(1, weeklyHours.length);

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-bold text-[#141413]">7-day daily supply</span>
        <span className="text-xs font-mono-num text-[#5C5A55]">
          Avg {avg.toFixed(1)} hrs/day
        </span>
      </div>
      <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
        {weeklyHours.map((hrs, idx) => {
          const pct = Math.max(8, Math.round((hrs / 24) * 100));
          const barColor =
            hrs >= 16
              ? 'bg-[#0F7A4D]'
              : hrs >= 10
              ? 'bg-[#D97706]'
              : 'bg-[#C81E1E]';
          return (
            <div key={idx} className="flex flex-col items-center gap-1.5 h-full justify-end">
              <span className="text-[11px] font-mono-num text-[#5C5A55]">
                {hrs.toFixed(0)}h
              </span>
              <div className="w-full max-w-[26px] bg-[#F1EFEA] rounded-[4px] h-16 flex items-end overflow-hidden">
                <div
                  className={`w-full ${barColor} rounded-t-[4px]`}
                  style={{ height: `${pct}%` }}
                />
              </div>
              <span className="text-[11px] text-[#8A867E]">{dayNames[idx] || ''}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const LightScoreCard: React.FC<{ live: ZoneStatusRecord }> = ({ live }) => {
  if (!live.scorePublished) {
    const daysPct = Math.min(100, Math.round((live.daysHistory / 14) * 100));
    const reportsPct = Math.min(100, Math.round((live.totalReports / 50) * 100));
    return (
      <div className="bg-white border border-[#E5E2DC] rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-[#141413]">Area Light Score</h3>
            <p className="text-xs text-[#5C5A55] mt-0.5">
              Unlocks after 14 days and 50 verified reports.
            </p>
          </div>
          <span className="text-xs font-mono-num text-[#9A5B00] font-semibold whitespace-nowrap">
            Collecting
          </span>
        </div>

        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-xs text-[#5C5A55] mb-1">
              <span>History window</span>
              <span className="font-mono-num">{live.daysHistory} / 14 days</span>
            </div>
            <div className="h-2 rounded-full bg-[#EFECE6] overflow-hidden">
              <div className="h-full bg-[#0F7A4D] rounded-full" style={{ width: `${daysPct}%` }} />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-xs text-[#5C5A55] mb-1">
              <span>Report volume</span>
              <span className="font-mono-num">{live.totalReports} / 50 reports</span>
            </div>
            <div className="h-2 rounded-full bg-[#EFECE6] overflow-hidden">
              <div className="h-full bg-[#0F7A4D] rounded-full" style={{ width: `${reportsPct}%` }} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const gradeTone =
    live.grade === 'A' || live.grade === 'B'
      ? 'text-[#0F7A4D]'
      : live.grade === 'C'
      ? 'text-[#B45309]'
      : 'text-[#C81E1E]';

  const factors = [
    { label: 'Avg daily hours (40%)', value: `${live.avgHoursPerDay.toFixed(1)}h`, pct: Math.round((live.avgHoursPerDay / 24) * 100) },
    { label: '30-day uptime (25%)', value: `${live.uptimePct}%`, pct: live.uptimePct },
    { label: 'Night light 7pm–7am (15%)', value: `${live.nightAvailabilityPct}%`, pct: live.nightAvailabilityPct },
    { label: 'Predictability (10%)', value: `${live.predictabilityPct}%`, pct: live.predictabilityPct },
    { label: 'Outage stability (10%)', value: `${live.outageFrequencyScore}%`, pct: live.outageFrequencyScore },
  ];

  return (
    <div className="bg-white border border-[#E5E2DC] rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#EFECE6]">
        <div>
          <h3 className="text-base font-bold text-[#141413]">Area Light Score</h3>
          <p className="text-xs text-[#5C5A55] mt-0.5 font-mono-num">
            {live.daysHistory}d history · {live.totalReports} reports · Confidence High
          </p>
        </div>
        <div className="text-right">
          <div className={`text-3xl font-extrabold font-mono-num leading-none ${gradeTone}`}>
            {live.lightScore}
            <span className="text-sm font-normal text-[#8A867E]">/100</span>
          </div>
          <div className={`text-xs font-bold mt-1 ${gradeTone}`}>Grade {live.grade}</div>
        </div>
      </div>

      <div className="space-y-2.5">
        {factors.map((f) => (
          <div key={f.label} className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[#5C5A55]">{f.label}</span>
              <span className="font-mono-num font-semibold text-[#141413]">{f.value}</span>
            </div>
            <div className="h-1.5 rounded-full bg-[#EFECE6] overflow-hidden">
              <div
                className="h-full bg-[#141413] rounded-full"
                style={{ width: `${Math.min(100, Math.max(4, f.pct))}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

interface ZonePickerModalProps {
  open: boolean;
  onClose: () => void;
  zones: ZoneWithStatus[];
  currentZoneId: string;
  /** True only when the user already saved a home area — then preselect
   *  its State/LGA. Otherwise never imply the default/first area's
   *  State/LGA (e.g. Oyo/Ibadan North) belongs to this user. */
  hasSavedHome?: boolean;
  /** GPS result handed over from the location gate: coords + detected
   *  State/LGA to pre-fill the create-area form. */
  initialGps?: {
    lat: number;
    lng: number;
    match: ReverseGeocodeMatch | null;
  } | null;
  onSelectZone: (zoneId: string, zone?: ZoneWithStatus) => void;
  onCreateZone: (params: {
    lgaId: string;
    name: string;
    avgRentNgn: number;
    initialStatus: 'on' | 'off';
    outageDuration?: OutageDuration;
    gpsCoords?: { lat: number; lng: number };
  }) => Promise<ZoneWithStatus | null>;
}

/**
 * "How long has there been no light?" — shown after tapping No Light so
 * long outages (hours/days) can be recorded, not just "just went".
 */
export const NoLightDurationPicker: React.FC<{
  onPick: (duration: OutageDuration) => void;
  onCancel: () => void;
}> = ({ onPick, onCancel }) => (
  <div className="rounded-xl bg-[#FEF2F2] border border-[#C81E1E]/30 p-4 space-y-3">
    <div className="flex items-center justify-between gap-3">
      <p className="text-sm font-bold text-[#141413]">
        How long has there been no light?
      </p>
      <button
        type="button"
        onClick={onCancel}
        className="text-xs font-semibold text-[#5C5A55] hover:text-[#141413] cursor-pointer shrink-0"
      >
        Cancel
      </button>
    </div>
    <div className="flex flex-wrap gap-2">
      {OUTAGE_DURATION_OPTIONS.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onPick(opt.id)}
          className="min-h-[40px] px-3.5 rounded-lg bg-white border border-[#D6D2C9] hover:border-[#C81E1E] hover:text-[#C81E1E] text-sm font-semibold text-[#141413] cursor-pointer"
        >
          {opt.label}
        </button>
      ))}
    </div>
  </div>
);

export const ZonePickerModal: React.FC<ZonePickerModalProps> = ({
  open,
  onClose,
  zones,
  currentZoneId,
  hasSavedHome,
  initialGps,
  onSelectZone,
  onCreateZone,
}) => {
  const [selectedStateId, setSelectedStateId] = useState('');
  const [selectedLgaId, setSelectedLgaId] = useState('');
  const [searchText, setSearchText] = useState('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsStatusText, setGpsStatusText] = useState<string | null>(null);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | undefined>(undefined);
  // Nearest existing area when GPS lands outside it — offered as an
  // explicit choice, never auto-selected from kilometres away.
  const [gpsFarZone, setGpsFarZone] = useState<{ zone: ZoneWithStatus; distanceKm: number } | null>(null);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newAreaName, setNewAreaName] = useState('');
  const [newAreaRent, setNewAreaRent] = useState('650000');
  const [newAreaPower, setNewAreaPower] = useState<'on' | 'off'>('on');
  const [newAreaOutage, setNewAreaOutage] = useState<OutageDuration>('just-now');

  // Every time the picker opens: GPS handover wins, then a saved home
  // area. A user with neither gets empty State/LGA placeholders — never
  // a silent default to the first area's LGA.
  useEffect(() => {
    if (!open) return;
    setSearchText('');
    setGpsFarZone(null);
    if (initialGps) {
      setGpsCoords({ lat: initialGps.lat, lng: initialGps.lng });
      setShowCreateForm(true);
      if (initialGps.match) {
        setSelectedStateId(initialGps.match.stateId);
        setSelectedLgaId(initialGps.match.lgaId || '');
        setGpsStatusText(
          initialGps.match.lgaId
            ? `GPS found you in ${initialGps.match.detectedLabel}. No area exists there yet — name your area below to create it.`
            : `GPS found you in ${initialGps.match.stateName}. Pick your LGA below, then name your area.`
        );
      } else {
        setSelectedStateId('');
        setSelectedLgaId('');
        setGpsStatusText(
          'GPS found you, but no area exists near here yet. Pick your State and LGA below, then name this area.'
        );
      }
      return;
    }
    setShowCreateForm(false);
    setGpsCoords(undefined);
    setGpsStatusText(null);
    const current = hasSavedHome
      ? zones.find((z) => z.id === currentZoneId)
      : undefined;
    setSelectedStateId(current?.stateId || '');
    setSelectedLgaId(current?.lgaId || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Keep the create form (and its submit button) in view on small
  // phones when it opens below the area list.
  useEffect(() => {
    if (!open || !showCreateForm) return;
    const t = window.setTimeout(() => {
      document
        .getElementById('lightdey-create-area-form')
        ?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 80);
    return () => window.clearTimeout(t);
  }, [open, showCreateForm]);

  const lgas = useMemo(() => getLgasForState(selectedStateId), [selectedStateId]);

  const filteredZones = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return zones.filter((z) => {
      if (q) {
        return (
          z.name.toLowerCase().includes(q) ||
          z.lgaName.toLowerCase().includes(q) ||
          z.stateName.toLowerCase().includes(q)
        );
      }
      if (selectedLgaId) return z.lgaId === selectedLgaId;
      if (selectedStateId) return z.stateId === selectedStateId;
      return true;
    });
  }, [zones, searchText, selectedStateId, selectedLgaId]);

  if (!open) return null;

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      setGpsStatusText('GPS is unavailable on this browser. Pick your State and LGA below.');
      return;
    }
    setGpsLoading(true);
    setGpsStatusText(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setGpsCoords({ lat: latitude, lng: longitude });
        // Look wider only to tell the user what is nearby and to prefill
        // State/LGA. Auto-select ONLY within one grid cell (~0.8 km):
        // 1.6 km from an existing area is a different place, so it must
        // not snap to that area.
        const nearest = findNearestZone(latitude, longitude, zones, 25);
        if (nearest && nearest.distanceKm <= GPS_ZONE_SNAP_RADIUS_KM) {
          setGpsLoading(false);
          setGpsFarZone(null);
          onSelectZone(nearest.zone.id);
          setGpsStatusText(`You are in ${nearest.zone.name} (~${nearest.distanceKm.toFixed(1)} km away)`);
          onClose();
          return;
        }
        // No existing area here: reverse-geocode the exact coords to
        // State/LGA (single Nominatim request for this explicit tap)
        // and pre-fill the dropdowns from where the user actually is.
        setGpsStatusText('GPS found you. Detecting your State and LGA…');
        const match = await reverseGeocodeCoords(latitude, longitude);
        setGpsLoading(false);
        setGpsFarZone(nearest || null);
        if (match) {
          setSelectedStateId(match.stateId);
          setSelectedLgaId(match.lgaId || '');
          setGpsStatusText(
            match.lgaId
              ? `GPS found you in ${match.detectedLabel}. No area exists there yet — name your area below to create it.`
              : `GPS found you in ${match.stateName}. Pick your LGA below, then name your area.`
          );
        } else if (nearest) {
          setSelectedStateId('');
          setSelectedLgaId('');
          setGpsStatusText(
            `GPS found you ~${nearest.distanceKm.toFixed(1)} km from ${nearest.zone.name} — a different area, so we did not select it. Pick your State and LGA below, then name your area.`
          );
        } else {
          setSelectedStateId('');
          setSelectedLgaId('');
          setGpsStatusText('GPS found you, but no area exists near here yet. Pick your State and LGA below, then name this area.');
        }
        setShowCreateForm(true);
      },
      () => {
        setGpsLoading(false);
        setGpsStatusText('Could not get GPS signal. Select your State and LGA manually.');
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
    );
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetLgaId = selectedLgaId;
    if (!targetLgaId || newAreaName.trim().length < 2) return;
    const created = await onCreateZone({
      lgaId: targetLgaId,
      name: newAreaName.trim(),
      avgRentNgn: Number(newAreaRent) || 600000,
      initialStatus: newAreaPower,
      outageDuration: newAreaPower === 'off' ? newAreaOutage : undefined,
      gpsCoords,
    });
    if (created) {
      onSelectZone(created.id, created);
      setNewAreaName('');
      setShowCreateForm(false);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-2xl sm:rounded-xl bg-white border border-[#E5E2DC] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E2DC]">
          <div>
            <h2 className="text-lg font-bold text-[#141413]">Switch Area</h2>
            <p className="text-xs text-[#5C5A55]">
              Pick another area to view or report it — you can switch any time
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close area picker"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#5C5A55] hover:text-[#141413] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <button
            type="button"
            onClick={handleDetectGps}
            disabled={gpsLoading}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F7A4D] hover:bg-[#0B5D3A] text-white font-semibold text-sm transition-colors cursor-pointer"
          >
            {gpsLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Compass className="w-4 h-4" />
            )}
            <span>{gpsLoading ? 'Detecting your location…' : 'Use GPS to detect my area'}</span>
          </button>

          {gpsStatusText && (
            <p className="text-xs text-[#9A5B00] font-medium">{gpsStatusText}</p>
          )}

          {gpsFarZone && (
            <button
              type="button"
              onClick={() => {
                onSelectZone(gpsFarZone.zone.id);
                onClose();
              }}
              className="w-full min-h-[42px] rounded-lg border border-[#D6D2C9] text-sm font-medium text-[#141413] hover:bg-[#FAF9F6] cursor-pointer"
            >
              No, I am reporting for {gpsFarZone.zone.name} anyway
            </button>
          )}

          <div className="relative">
            <Search className="w-4 h-4 text-[#8A867E] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search neighbourhood, LGA, or state…"
              className="w-full min-h-[44px] pl-10 pr-4 rounded-lg bg-[#FAF9F6] border border-[#D6D2C9] text-sm text-[#141413] placeholder:text-[#8A867E] focus:outline-none focus:border-[#0F7A4D]"
            />
          </div>

          {!searchText && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5C5A55] mb-1">
                  State (37)
                </label>
                <select
                  value={selectedStateId}
                  onChange={(e) => {
                    setSelectedStateId(e.target.value);
                    setSelectedLgaId('');
                  }}
                  className="w-full min-h-[42px] px-3 rounded-lg bg-[#FAF9F6] border border-[#D6D2C9] text-sm text-[#141413]"
                >
                  <option value="">Select your state</option>
                  {NIGERIA_STATES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5C5A55] mb-1">
                  LGA{selectedStateId ? ` (${lgas.length})` : ''}
                </label>
                <select
                  value={selectedLgaId}
                  disabled={!selectedStateId}
                  onChange={(e) => setSelectedLgaId(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg bg-[#FAF9F6] border border-[#D6D2C9] text-sm text-[#141413] disabled:opacity-60"
                >
                  <option value="">
                    {selectedStateId ? 'Select your LGA' : 'Pick state first'}
                  </option>
                  {lgas.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="divide-y divide-[#EFECE6] rounded-lg border border-[#E5E2DC] overflow-hidden">
            {filteredZones.length === 0 ? (
              <div className="p-4 text-center space-y-2">
                <p className="text-sm text-[#5C5A55]">
                  No active areas in this LGA yet — be the first to add one.
                </p>
                <button
                  type="button"
                  onClick={() => setShowCreateForm(true)}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-lg bg-[#ECFDF3] text-[#0F7A4D] border border-[#0F7A4D]/30 font-semibold text-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add neighbourhood here</span>
                </button>
              </div>
            ) : (
              [...filteredZones].sort((a, b) => Number(b.id === currentZoneId) - Number(a.id === currentZoneId)).slice(0, 50).map((zone) => {
                const isSelected = zone.id === currentZoneId;
                return (
                  <button
                    key={zone.id}
                    type="button"
                    onClick={() => {
                      onSelectZone(zone.id);
                      onClose();
                    }}
                    className="w-full text-left px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAF9F6] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#141413] truncate flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-[#8A867E] shrink-0" />
                        <span className="truncate">{zone.name}</span>
                      </div>
                      <div className="text-xs text-[#5C5A55] mt-0.5 pl-5">
                        {zone.lgaName} · {zone.stateName}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-semibold ${
                          zone.live.status === 'on'
                            ? 'text-[#0F7A4D]'
                            : zone.live.status === 'off'
                            ? 'text-[#C81E1E]'
                            : 'text-[#8A867E]'
                        }`}
                      >
                        {zone.live.status === 'on'
                          ? 'Light Dey'
                          : zone.live.status === 'off'
                          ? 'No Light'
                          : 'Unknown'}
                      </span>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-[#0F7A4D]" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="pt-1">
            {!showCreateForm ? (
              <button
                type="button"
                onClick={() => setShowCreateForm(true)}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#D6D2C9] text-sm font-medium text-[#141413] hover:bg-[#FAF9F6] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Can&apos;t find your street? Add new area</span>
              </button>
            ) : (
              <form
                id="lightdey-create-area-form"
                onSubmit={handleCreateSubmit}
                className="rounded-lg bg-[#FAF9F6] border border-[#E5E2DC] p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-[#141413]">
                    {selectedLgaId
                      ? `Create Area in ${lgas.find((l) => l.id === selectedLgaId)?.name}`
                      : 'Create your area'}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowCreateForm(false)}
                    className="text-xs text-[#5C5A55] hover:text-[#141413] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                {gpsCoords && (
                  <p className="text-xs text-[#0F7A4D] font-medium">
                    This new area will be pinned to your GPS location, not to any existing area. Check the State/LGA above is yours before creating.
                  </p>
                )}
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={90}
                  value={newAreaName}
                  onChange={(e) => setNewAreaName(e.target.value)}
                  placeholder="Area name (e.g. Oke-Aro / Junction)"
                  className="w-full min-h-[42px] px-3 rounded-lg bg-white border border-[#D6D2C9] text-sm text-[#141413]"
                />
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#5C5A55] mb-1">
                      Typical annual rent (₦)
                    </label>
                    <input
                      type="number"
                      min={50000}
                      step={50000}
                      value={newAreaRent}
                      onChange={(e) => setNewAreaRent(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-lg bg-white border border-[#D6D2C9] text-sm font-mono-num text-[#141413]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#5C5A55] mb-1">
                      Light status now
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setNewAreaPower('on')}
                        className={`min-h-[42px] rounded-lg text-xs font-semibold border cursor-pointer ${
                          newAreaPower === 'on'
                            ? 'bg-[#0F7A4D] text-white border-[#0F7A4D]'
                            : 'bg-white border-[#D6D2C9] text-[#5C5A55]'
                        }`}
                      >
                        Light Dey
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewAreaPower('off')}
                        className={`min-h-[42px] rounded-lg text-xs font-semibold border cursor-pointer ${
                          newAreaPower === 'off'
                            ? 'bg-[#C81E1E] text-white border-[#C81E1E]'
                            : 'bg-white border-[#D6D2C9] text-[#5C5A55]'
                        }`}
                      >
                        No Light
                      </button>
                    </div>
                  </div>
                </div>
                {newAreaPower === 'off' && (
                  <div>
                    <label className="block text-xs text-[#5C5A55] mb-1">
                      How long has there been no light?
                    </label>
                    <select
                      value={newAreaOutage}
                      onChange={(e) => setNewAreaOutage(e.target.value as OutageDuration)}
                      className="w-full min-h-[42px] px-3 rounded-lg bg-white border border-[#D6D2C9] text-sm text-[#141413]"
                    >
                      {OUTAGE_DURATION_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {!selectedLgaId && (
                  <p className="text-xs font-medium text-[#9A5B00]">
                    Select your State and LGA above first — your area is created inside that LGA.
                  </p>
                )}
                <div className="sticky bottom-0 -mx-4 -mb-4 px-4 pb-4 pt-2 bg-[#FAF9F6]">
                  <button
                    type="submit"
                    disabled={!selectedLgaId || newAreaName.trim().length < 2}
                    className="w-full min-h-[46px] rounded-lg bg-[#141413] hover:bg-[#2A2A27] disabled:opacity-50 text-white font-semibold text-sm cursor-pointer"
                  >
                    Create &amp; Submit First Report
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
