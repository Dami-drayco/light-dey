export type PowerState = 'on' | 'off' | 'unknown';
export type FreshnessTier = 'live' | 'aging' | 'stale' | 'none';
export type ReportSource = 'gps' | 'manual' | 'confirm';
export type OutageDuration =
  | 'just-now'
  | 'under-1h'
  | '1-3h'
  | '3-6h'
  | '6-12h'
  | '12-24h'
  | '1-3d'
  | 'over-3d';

export interface ReportOptions {
  outageDuration?: OutageDuration;
}
export type LightGrade = 'A' | 'B' | 'C' | 'D' | 'E';
export type LanguageFlavour = 'pidgin' | 'english';
export type AppTab = 'home' | 'browse' | 'map' | 'rent' | 'profile';

export interface ZoneRecord {
  id: string;
  name: string;
  stateId: string;
  stateName: string;
  lgaId: string;
  lgaName: string;
  centreLat: number;
  centreLng: number;
  gridCell: string;
  avgRentNgn: number;
  createdByUid: string;
  status: 'active' | 'merged' | 'flagged';
  mergedIntoZoneId?: string;
  visibility: 'public';
  isDemo?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ZoneStatusRecord {
  zoneId: string;
  status: PowerState;
  confidence: number;
  reporterCount: number;
  onVotes: number;
  offVotes: number;
  todayHoursOn: number;
  avgHoursPerDay: number;
  uptimePct: number;
  nightAvailabilityPct: number;
  predictabilityPct: number;
  outageFrequencyScore: number;
  lightScore: number;
  grade: LightGrade;
  daysHistory: number;
  totalReports: number;
  scorePublished: boolean;
  lastReporterUid: string;
  visibility: 'public';
  updatedAtMs: number;
  stateSinceMs: number;
  freshnessTier: FreshnessTier;
  timeline24h: PowerState[]; // 24 hourly buckets from 23h ago -> current hour
  weeklyHours: number[]; // 7-day hours/day [Mon..Sun or D-6..Today]
  topReporters: { alias: string; reports: number; streak: number }[];
}

export interface PowerReport {
  id: string;
  zoneId: string;
  authorUid: string;
  authorLabel: string;
  status: 'on' | 'off';
  source: ReportSource;
  outageDuration?: OutageDuration;
  /** Claimed start of the current state (for long no-light reports). */
  stateSinceMs?: number;
  deviceId: string;
  clientTimestamp: number;
  visibility: 'public';
  synced: boolean;
}

export interface ZoneWithStatus extends ZoneRecord {
  live: ZoneStatusRecord;
}

export interface SavedComparison {
  id: string;
  zoneAId: string;
  zoneBId: string;
  createdAtMs: number;
}

export interface UserPreferences {
  homeZoneId: string;
  displayAlias: string;
  languageFlavour: LanguageFlavour;
  alertsEnabled: boolean;
  streak: number;
  totalReports: number;
  badges: string[];
  lastReportDate: string | null;
  followedZoneIds: string[];
  onboardingDone: boolean;
  demoDataCleared?: boolean;
  savedComparisons: SavedComparison[];
}

export interface FlipAlert {
  id: string;
  zoneId: string;
  zoneName: string;
  previousStatus: PowerState;
  newStatus: PowerState;
  timestampMs: number;
  read: boolean;
}
