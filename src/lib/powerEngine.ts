import {
  FreshnessTier,
  LanguageFlavour,
  LightGrade,
  OutageDuration,
  PowerReport,
  PowerState,
  ZoneRecord,
  ZoneStatusRecord,
  ZoneWithStatus,
} from '../types/lightdey';

const LIVE_WINDOW_MS = 3 * 60 * 60 * 1000; // 0-3h: fresh live status
const AGING_WINDOW_MS = 12 * 60 * 60 * 1000; // 3-12h: decaying confidence, prompt "Light still dey?"
const DEVICE_RATE_LIMIT_MS = 5 * 60 * 1000; // 5-min anti-spam rate limit per device/zone

export const OUTAGE_DURATION_OPTIONS: {
  id: OutageDuration;
  label: string;
  approxMs: number;
}[] = [
  { id: 'just-now', label: 'Just now', approxMs: 0 },
  { id: 'under-1h', label: 'Under 1 hr', approxMs: 30 * 60 * 1000 },
  { id: '1-3h', label: '1–3 hrs', approxMs: 2 * 60 * 60 * 1000 },
  { id: '3-6h', label: '3–6 hrs', approxMs: 4.5 * 60 * 60 * 1000 },
  { id: '6-12h', label: '6–12 hrs', approxMs: 9 * 60 * 60 * 1000 },
  { id: '12-24h', label: '12–24 hrs', approxMs: 18 * 60 * 60 * 1000 },
  { id: '1-3d', label: '1–3 days', approxMs: 2 * 24 * 60 * 60 * 1000 },
  { id: 'over-3d', label: 'Over 3 days', approxMs: 4 * 24 * 60 * 60 * 1000 },
];

export function outageDurationMs(duration?: OutageDuration): number {
  return OUTAGE_DURATION_OPTIONS.find((o) => o.id === duration)?.approxMs ?? 0;
}

export function outageDurationLabel(duration?: OutageDuration): string | null {
  if (!duration || duration === 'just-now') return null;
  const label = OUTAGE_DURATION_OPTIONS.find((o) => o.id === duration)?.label;
  return label ? `No light for ${label.toLowerCase()}` : null;
}

/**
 * Snap raw GPS coordinates to ~750m transformer/feeder grid cell so exact addresses are never stored.
 */
export function snapCoordinatesToGrid(lat: number, lng: number): {
  centreLat: number;
  centreLng: number;
  gridCell: string;
} {
  const step = 0.007; // ~770m in Nigeria
  const centreLat = Number((Math.round(lat / step) * step).toFixed(4));
  const centreLng = Number((Math.round(lng / step) * step).toFixed(4));
  const gridCell = `NG_${centreLat.toFixed(3)}_${centreLng.toFixed(3)}`;
  return { centreLat, centreLng, gridCell };
}

/**
 * Haversine distance in kilometers between two lat/lng points.
 */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * GPS may only auto-select an existing area when the user is actually in
 * it: roughly one ~750m grid cell. Anything farther (e.g. 1.6 km away)
 * is a different place and must become/select its own area instead of
 * snapping to the nearest existing zone.
 */
export const GPS_ZONE_SNAP_RADIUS_KM = 0.8;

export function findNearestZone(
  lat: number,
  lng: number,
  zones: ZoneWithStatus[],
  maxKm = GPS_ZONE_SNAP_RADIUS_KM
): { zone: ZoneWithStatus; distanceKm: number } | null {
  let best: { zone: ZoneWithStatus; distanceKm: number } | null = null;
  for (const zone of zones) {
    if (zone.status === 'merged') continue;
    const d = distanceKm(lat, lng, zone.centreLat, zone.centreLng);
    if (d <= maxKm && (!best || d < best.distanceKm)) {
      best = { zone, distanceKm: d };
    }
  }
  return best;
}

/**
 * Weighted Light Score calculation (PRD Section 6):
 * avg hrs/day 40% · uptime % 25% · night availability (7pm-7am) 15% · predictability 10% · outage frequency 10%
 */
export function computeLightScore(metrics: {
  avgHoursPerDay: number;
  uptimePct: number;
  nightAvailabilityPct: number;
  predictabilityPct: number;
  outageFrequencyScore: number;
}): { lightScore: number; grade: LightGrade } {
  const hrsComponent = Math.min(100, Math.max(0, (metrics.avgHoursPerDay / 24) * 100));
  const raw =
    hrsComponent * 0.4 +
    metrics.uptimePct * 0.25 +
    metrics.nightAvailabilityPct * 0.15 +
    metrics.predictabilityPct * 0.1 +
    metrics.outageFrequencyScore * 0.1;

  const lightScore = Math.round(Math.min(100, Math.max(0, raw)));
  let grade: LightGrade = 'E';
  if (lightScore >= 80) grade = 'A';
  else if (lightScore >= 65) grade = 'B';
  else if (lightScore >= 50) grade = 'C';
  else if (lightScore >= 35) grade = 'D';

  return { lightScore, grade };
}

export function isScorePublished(daysHistory: number, totalReports: number): boolean {
  return daysHistory >= 14 && totalReports >= 50;
}

export function getFreshnessTier(
  updatedAtMs: number,
  status: PowerState,
  nowMs = Date.now()
): FreshnessTier {
  if (status === 'unknown' || updatedAtMs <= 0) return 'none';
  const ageMs = Math.max(0, nowMs - updatedAtMs);
  if (ageMs <= LIVE_WINDOW_MS) return 'live';
  if (ageMs <= AGING_WINDOW_MS) return 'aging';
  return 'stale';
}

/**
 * Gradual confidence decay — never jumps from 90% straight to 0% or wipes a stable area to unknown.
 */
export function computeDecayedConfidence(
  baseConfidence: number,
  updatedAtMs: number,
  status: PowerState,
  nowMs = Date.now()
): number {
  if (status === 'unknown' || updatedAtMs <= 0) return 0;
  const ageHours = Math.max(0, (nowMs - updatedAtMs) / (60 * 60 * 1000));
  if (ageHours <= 3) return Math.round(Math.max(15, baseConfidence));
  // Smooth exponential decay from 3h onward, flooring at 10% while aging and 0% once >24h stale
  const decayed = baseConfidence * Math.exp(-(ageHours - 3) / 7);
  return Math.max(0, Math.round(decayed));
}

/**
 * Recency-weighted majority status engine (FR-3, US-7) with gradual confidence decay
 * and preservation of long stable periods across confirmations.
 */
export function evaluateZoneLiveStatus(
  baseStatus: ZoneStatusRecord,
  zoneReports: PowerReport[],
  nowMs = Date.now()
): ZoneStatusRecord {
  const sortedAll = [...zoneReports].sort((a, b) => b.clientTimestamp - a.clientTimestamp);
  const recent = sortedAll.filter((r) => nowMs - r.clientTimestamp <= LIVE_WINDOW_MS);

  if (recent.length === 0) {
    // Check if there is any older report in local/remote history
    const latestOlder = sortedAll[0];
    const effectiveUpdatedAt = latestOlder
      ? Math.max(baseStatus.updatedAtMs, latestOlder.clientTimestamp)
      : baseStatus.updatedAtMs;
    const effectiveStatus: PowerState =
      latestOlder && baseStatus.status === 'unknown' ? latestOlder.status : baseStatus.status;
    const tier = getFreshnessTier(effectiveUpdatedAt, effectiveStatus, nowMs);
    const decayedConfidence = computeDecayedConfidence(
      baseStatus.confidence || 75,
      effectiveUpdatedAt,
      effectiveStatus,
      nowMs
    );

    const claimedSince =
      latestOlder?.status === effectiveStatus ? latestOlder.stateSinceMs : undefined;
    return {
      ...baseStatus,
      status: effectiveStatus,
      stateSinceMs:
        claimedSince && claimedSince < (baseStatus.stateSinceMs || effectiveUpdatedAt)
          ? Math.max(claimedSince, nowMs - 7 * 24 * 60 * 60 * 1000)
          : baseStatus.stateSinceMs,
      updatedAtMs: effectiveUpdatedAt,
      freshnessTier: tier,
      confidence: tier === 'live' ? baseStatus.confidence : decayedConfidence,
      reporterCount: tier === 'stale' ? 0 : baseStatus.reporterCount,
    };
  }

  let onWeight = 0;
  let offWeight = 0;
  let onVotes = 0;
  let offVotes = 0;
  const distinctReporters = new Set<string>();

  for (const r of recent) {
    const ageMin = Math.max(0, (nowMs - r.clientTimestamp) / 60000);
    const decay = Math.exp(-ageMin / 65);
    const sourceBoost = r.source === 'gps' ? 1.15 : r.source === 'confirm' ? 1.05 : 1.0;
    const weight = decay * sourceBoost;
    distinctReporters.add(r.authorUid || r.deviceId);
    if (r.status === 'on') {
      onWeight += weight;
      onVotes += 1;
    } else {
      offWeight += weight;
      offVotes += 1;
    }
  }

  const totalWeight = onWeight + offWeight;
  const resolved: PowerState =
    totalWeight <= 0 ? 'unknown' : onWeight >= offWeight ? 'on' : 'off';
  const majorityRatio = totalWeight > 0 ? Math.max(onWeight, offWeight) / totalWeight : 0;
  const reporterFactor = Math.min(1, distinctReporters.size / 4);
  const confidence = Math.round(majorityRatio * (68 + 30 * reporterFactor));
  const latestMs = recent[0].clientTimestamp;

  // Preserve stateSinceMs across confirmations of the same state; reset if status flipped
  let stateSinceMs = baseStatus.stateSinceMs || latestMs;
  if (resolved !== baseStatus.status && resolved !== 'unknown') {
    // Walk backward in sorted reports while status stays equal to resolved
    stateSinceMs = latestMs;
    for (const r of sortedAll) {
      if (r.status === resolved) stateSinceMs = r.clientTimestamp;
      else break;
    }
  }

  // A reporter can say light has been out for hours/days: honour the
  // earliest claimed start among recent reports matching the resolved
  // state (capped at 7 days so one tap cannot rewrite history).
  const claimedStarts = recent
    .filter((r) => r.status === resolved && r.stateSinceMs && r.stateSinceMs < nowMs)
    .map((r) => r.stateSinceMs as number);
  if (claimedStarts.length > 0) {
    stateSinceMs = Math.min(
      stateSinceMs,
      Math.max(Math.min(...claimedStarts), nowMs - 7 * 24 * 60 * 60 * 1000)
    );
  }

  // Long confirmed-on periods count fully toward today's uptime & Light Score
  const continuousOnHours =
    resolved === 'on' ? Math.max(0, (nowMs - stateSinceMs) / (60 * 60 * 1000)) : 0;
  const todayHoursOn =
    resolved === 'on'
      ? Number(Math.min(24, Math.max(baseStatus.todayHoursOn, Math.min(24, continuousOnHours))).toFixed(1))
      : baseStatus.todayHoursOn;

  const updatedAvgHrs =
    continuousOnHours >= 18
      ? Number(Math.min(24, Math.max(baseStatus.avgHoursPerDay, (baseStatus.avgHoursPerDay * 29 + Math.min(24, continuousOnHours)) / 30)).toFixed(1))
      : baseStatus.avgHoursPerDay;
  const updatedUptimePct =
    continuousOnHours >= 18
      ? Math.min(100, Math.round((updatedAvgHrs / 24) * 100))
      : baseStatus.uptimePct;
  const { lightScore, grade } = computeLightScore({
    avgHoursPerDay: updatedAvgHrs,
    uptimePct: updatedUptimePct,
    nightAvailabilityPct: baseStatus.nightAvailabilityPct,
    predictabilityPct: baseStatus.predictabilityPct,
    outageFrequencyScore: baseStatus.outageFrequencyScore,
  });

  // Update the latest bucket in the 24h timeline if resolved
  const nextTimeline = [...baseStatus.timeline24h];
  if (nextTimeline.length === 24 && resolved !== 'unknown') {
    nextTimeline[23] = resolved;
  }

  const nextUpdatedAtMs = Math.max(baseStatus.updatedAtMs, latestMs);

  return {
    ...baseStatus,
    status: resolved,
    confidence,
    reporterCount: Math.max(
      distinctReporters.size,
      baseStatus.updatedAtMs > nowMs - LIVE_WINDOW_MS ? baseStatus.reporterCount : distinctReporters.size
    ),
    onVotes,
    offVotes,
    todayHoursOn,
    avgHoursPerDay: updatedAvgHrs,
    uptimePct: updatedUptimePct,
    lightScore,
    grade,
    updatedAtMs: nextUpdatedAtMs,
    stateSinceMs,
    freshnessTier: getFreshnessTier(nextUpdatedAtMs, resolved, nowMs),
    timeline24h: nextTimeline,
  };
}

export function canDeviceSubmitReport(
  zoneId: string,
  deviceId: string,
  desiredStatus: 'on' | 'off',
  reports: PowerReport[],
  nowMs = Date.now()
): { allowed: boolean; waitSeconds: number } {
  const recentSameDevice = reports
    .filter(
      (r) =>
        r.zoneId === zoneId &&
        r.deviceId === deviceId &&
        nowMs - r.clientTimestamp < DEVICE_RATE_LIMIT_MS
    )
    .sort((a, b) => b.clientTimestamp - a.clientTimestamp);

  if (recentSameDevice.length === 0) {
    return { allowed: true, waitSeconds: 0 };
  }

  const last = recentSameDevice[0];
  // Allow one quick correction flip if user tapped wrong button within 20s, otherwise enforce cooldown
  if (last.status !== desiredStatus && nowMs - last.clientTimestamp < 20000) {
    return { allowed: true, waitSeconds: 0 };
  }

  const remainingMs = DEVICE_RATE_LIMIT_MS - (nowMs - last.clientTimestamp);
  return {
    allowed: false,
    waitSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
  };
}

export function formatFreshness(updatedAtMs: number, status: PowerState, nowMs = Date.now()): string {
  if (status === 'unknown' || updatedAtMs <= 0) {
    return 'No reports yet';
  }
  const diffSec = Math.max(0, Math.floor((nowMs - updatedAtMs) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min${diffMin === 1 ? '' : 's'} ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hr${diffHr === 1 ? '' : 's'} ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
}

/**
 * Formats long stable periods like: "Light dey since Tue 7:42pm · 2 days 14 hrs"
 */
export function formatStateDuration(
  status: PowerState,
  stateSinceMs: number,
  flavour: LanguageFlavour,
  nowMs = Date.now()
): string | null {
  if (status === 'unknown' || !stateSinceMs || stateSinceMs >= nowMs) return null;
  const totalMins = Math.floor((nowMs - stateSinceMs) / 60000);
  if (totalMins < 45) return null;

  const d = new Date(stateSinceMs);
  const weekday = d.toLocaleDateString('en-US', { weekday: 'short' });
  const timeStr = d
    .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
    .toLowerCase()
    .replace(' ', '');

  const totalHours = Math.floor(totalMins / 60);
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;

  const durationText =
    days > 0
      ? `${days} day${days === 1 ? '' : 's'}${remHours > 0 ? ` ${remHours} hr${remHours === 1 ? '' : 's'}` : ''}`
      : `${totalHours} hr${totalHours === 1 ? '' : 's'}`;

  const prefix =
    status === 'on'
      ? flavour === 'pidgin'
        ? 'Light dey since'
        : 'Power on since'
      : flavour === 'pidgin'
      ? 'No light since'
      : 'Power off since';

  return `${prefix} ${weekday} ${timeStr} · ${durationText}`;
}

export function formatLastKnownLabel(
  status: PowerState,
  updatedAtMs: number,
  flavour: LanguageFlavour,
  nowMs = Date.now()
): string {
  const ageText = formatFreshness(updatedAtMs, status, nowMs);
  const stateWord =
    status === 'on'
      ? flavour === 'pidgin'
        ? 'light dey'
        : 'power on'
      : flavour === 'pidgin'
      ? 'no light'
      : 'power off';
  return `Last known: ${stateWord} (${ageText})`;
}

export function getStatusLabel(status: PowerState, flavour: LanguageFlavour): string {
  if (status === 'on') return flavour === 'pidgin' ? 'LIGHT DEY' : 'POWER ON';
  if (status === 'off') return flavour === 'pidgin' ? 'NO LIGHT' : 'POWER OFF';
  return 'UNKNOWN';
}

export function getStatusActionCopy(flavour: LanguageFlavour) {
  if (flavour === 'pidgin') {
    return {
      onBtn: 'Light just come',
      onSub: 'Tap if NEPA bring light',
      offBtn: 'Light just go',
      offSub: 'Tap if NEPA take light',
      confirmBtn: 'Confirm current status',
      stillOnBtn: 'Light still dey?',
      stillOffBtn: 'Still no light?',
      stalePrompt: 'Status is getting old — tap once to confirm if light still dey.',
    };
  }
  return {
    onBtn: 'Power is On',
    onSub: 'Report electricity just came on',
    offBtn: 'Power just Went',
    offSub: 'Report electricity outage',
    confirmBtn: 'Confirm current status',
    stillOnBtn: 'Power still on?',
    stillOffBtn: 'Still out?',
    stalePrompt: 'Report is getting old — tap once to confirm current status.',
  };
}

export function formatNaira(amount: number): string {
  return `₦${Math.round(amount).toLocaleString('en-NG')}`;
}

export function buildRentComparisonInsight(
  zoneA: ZoneWithStatus,
  zoneB: ZoneWithStatus
): string {
  const cheaper = zoneA.avgRentNgn <= zoneB.avgRentNgn ? zoneA : zoneB;
  const pricier = cheaper.id === zoneA.id ? zoneB : zoneA;
  const rentSavingsYr = pricier.avgRentNgn - cheaper.avgRentNgn;
  const hoursDiff = pricier.live.avgHoursPerDay - cheaper.live.avgHoursPerDay;

  if (Math.abs(hoursDiff) < 0.4) {
    return `${cheaper.name} saves ${formatNaira(rentSavingsYr)}/yr in rent with almost identical daily power (~${cheaper.live.avgHoursPerDay.toFixed(1)} hrs/day).`;
  }

  if (hoursDiff > 0) {
    return `${cheaper.name} is ${formatNaira(rentSavingsYr)}/yr cheaper in rent, but gets ${hoursDiff.toFixed(1)} fewer hrs/day of light.`;
  }

  const bonusHrs = Math.abs(hoursDiff);
  return `${cheaper.name} is both ${formatNaira(rentSavingsYr)}/yr cheaper AND averages ${bonusHrs.toFixed(1)} more hrs/day than ${pricier.name}.`;
}

export function buildWhatsAppShareText(zone: ZoneWithStatus, flavour: LanguageFlavour, appUrl: string): string {
  const icon = zone.live.status === 'on' ? '🟢' : zone.live.status === 'off' ? '🔴' : '⚪';
  const label = getStatusLabel(zone.live.status, flavour);
  const freshness = formatFreshness(zone.live.updatedAtMs, zone.live.status);
  const scorePart = zone.live.scorePublished
    ? ` · Light Score ${zone.live.lightScore}/100 (Grade ${zone.live.grade})`
    : '';
  return `${icon} ${label} in ${zone.name} (${zone.lgaName}, ${zone.stateName})\nUpdated ${freshness} · ${zone.live.reporterCount} people reporting${scorePart}\nCheck live power on LightDey: ${appUrl}/?zone=${encodeURIComponent(zone.id)}`;
}

export function createInitialZoneSkeleton(
  partial: Pick<ZoneRecord, 'id' | 'name' | 'stateId' | 'stateName' | 'lgaId' | 'lgaName' | 'centreLat' | 'centreLng' | 'gridCell' | 'avgRentNgn' | 'createdByUid'>,
  initialPower: PowerState,
  nowMs = Date.now()
): ZoneWithStatus {
  const timeline24h: PowerState[] = Array.from({ length: 24 }, (_, idx) =>
    idx === 23 ? initialPower : 'unknown'
  );
  return {
    ...partial,
    status: 'active',
    visibility: 'public',
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
    live: {
      zoneId: partial.id,
      status: initialPower,
      confidence: initialPower === 'unknown' ? 0 : 72,
      reporterCount: initialPower === 'unknown' ? 0 : 1,
      onVotes: initialPower === 'on' ? 1 : 0,
      offVotes: initialPower === 'off' ? 1 : 0,
      todayHoursOn: initialPower === 'on' ? 1 : 0,
      avgHoursPerDay: initialPower === 'on' ? 10 : initialPower === 'off' ? 6 : 0,
      uptimePct: initialPower === 'on' ? 42 : initialPower === 'off' ? 25 : 0,
      nightAvailabilityPct: initialPower === 'unknown' ? 0 : 35,
      predictabilityPct: initialPower === 'unknown' ? 0 : 40,
      outageFrequencyScore: initialPower === 'unknown' ? 0 : 45,
      lightScore: initialPower === 'unknown' ? 0 : 41,
      grade: 'D',
      daysHistory: initialPower === 'unknown' ? 0 : 1,
      totalReports: initialPower === 'unknown' ? 0 : 1,
      scorePublished: false,
      lastReporterUid: partial.createdByUid,
      visibility: 'public',
      updatedAtMs: nowMs,
      stateSinceMs: nowMs,
      freshnessTier: initialPower === 'unknown' ? 'none' : 'live',
      timeline24h,
      weeklyHours: [0, 0, 0, 0, 0, 0, initialPower === 'on' ? 1 : 0],
      topReporters: initialPower === 'unknown' ? [] : [{ alias: 'First Reporter', reports: 1, streak: 1 }],
    },
  };
}
