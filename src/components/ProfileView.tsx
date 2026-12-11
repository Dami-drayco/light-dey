import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  Award,
  Bell,
  Flame,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { formatFreshness } from '../lib/powerEngine';
import {
  FlipAlert,
  PowerReport,
  UserPreferences,
  ZoneWithStatus,
} from '../types/lightdey';
import { PWAInstallButton } from './PWAInstallButton';
import { PowerStatusBadge } from './StatusVisuals';

interface ProfileViewProps {
  user: User | null;
  isOnline: boolean;
  prefs: UserPreferences;
  homeZone: ZoneWithStatus;
  zones: ZoneWithStatus[];
  localReports: PowerReport[];
  pendingQueueCount: number;
  alerts: FlipAlert[];
  onOpenPicker: () => void;
  onOpenZoneDetail: (zoneId: string) => void;
  onToggleFollow: (zoneId: string) => void;
  onUpdateSettings: (
    patch: Partial<
      Pick<UserPreferences, 'displayAlias' | 'languageFlavour' | 'alertsEnabled'>
    >
  ) => void;
  onLogin: () => void;
  onLogout: () => void;
  onFlushQueue: () => void;
  onMarkAlertsRead: () => void;
  onAdminMerge: (sourceId: string, targetId: string) => Promise<void>;
  onClearDemo: () => void;
  onRestoreDemo: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  isOnline,
  prefs,
  homeZone,
  zones,
  localReports,
  pendingQueueCount,
  alerts,
  onOpenPicker,
  onOpenZoneDetail,
  onToggleFollow,
  onUpdateSettings,
  onLogin,
  onLogout,
  onFlushQueue,
  onMarkAlertsRead,
  onAdminMerge,
  onClearDemo,
  onRestoreDemo,
}) => {
  const [aliasDraft, setAliasDraft] = useState(prefs.displayAlias);
  const [mergeSource, setMergeSource] = useState('');
  const [mergeTarget, setMergeTarget] = useState('');

  const followedZones = zones.filter((z) => prefs.followedZoneIds.includes(z.id));
  const flaggedZones = zones.filter((z) => z.status === 'flagged');
  const isAdmin = user?.email === 'olugbemidamilare@gmail.com';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-[#E5E2DC]">
        <div>
          <h1 className="text-2xl font-extrabold text-[#141413]">Profile &amp; Settings</h1>
          <p className="text-sm text-[#5C5A55]">
            Home area, report streaks, followed alerts, and offline sync
          </p>
        </div>
        <PWAInstallButton />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column */}
        <div className="lg:col-span-6 space-y-5">
          {/* Google Sync / Identity Card */}
          <div className="rounded-xl bg-white border border-[#E5E2DC] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#141413]">
                  {user ? user.displayName || 'Verified Reporter' : 'Device-Only Mode'}
                </h2>
                <p className="text-xs text-[#5C5A55] mt-0.5">
                  {user
                    ? `Signed in as ${user.email} · Cross-device sync active for alerts, alias & saved rent comparisons`
                    : 'No login needed to view or report. Optional Google Sign-In syncs followed alerts, leaderboard alias & saved rent comparisons across devices.'}
                </p>
              </div>
              {user ? (
                <button
                  type="button"
                  onClick={onLogout}
                  className="min-h-[38px] px-3 rounded-lg border border-[#D6D2C9] bg-[#FAF9F6] text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign out</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onLogin}
                  className="min-h-[40px] px-4 rounded-lg bg-[#141413] hover:bg-[#2A2A27] text-white font-semibold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Google Sign-In</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 divide-x divide-[#E5E2DC] border border-[#E5E2DC] rounded-lg bg-[#FAF9F6]">
              <div className="p-3">
                <div className="text-xs text-[#5C5A55] flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-[#0F7A4D]" />
                  <span>Streak</span>
                </div>
                <div className="text-xl font-bold font-mono-num text-[#141413] mt-0.5">
                  {prefs.streak}d
                </div>
              </div>
              <div className="p-3">
                <div className="text-xs text-[#5C5A55]">My Reports</div>
                <div className="text-xl font-bold font-mono-num text-[#141413] mt-0.5">
                  {prefs.totalReports}
                </div>
              </div>
              <div className="p-3">
                <div className="text-xs text-[#5C5A55]">Offline Queue</div>
                <div className="text-xl font-bold font-mono-num text-[#141413] mt-0.5">
                  {pendingQueueCount}
                </div>
              </div>
            </div>

            {pendingQueueCount > 0 && isOnline && user && (
              <button
                type="button"
                onClick={onFlushQueue}
                className="w-full min-h-[40px] rounded-lg border border-[#0F7A4D] bg-[#ECFDF3] text-[#0F7A4D] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sync {pendingQueueCount} queued reports now</span>
              </button>
            )}
          </div>

          {/* Home Area + Alias */}
          <div className="rounded-xl bg-white border border-[#E5E2DC] p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#141413]">Home Area</h3>
                <p className="text-sm text-[#5C5A55] mt-0.5">
                  {homeZone.name} · {homeZone.stateName}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenPicker}
                className="min-h-[38px] px-3.5 rounded-lg border border-[#D6D2C9] bg-[#FAF9F6] text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 hover:border-[#141413] cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-[#0F7A4D]" />
                <span>Change</span>
              </button>
            </div>

            <div className="pt-3 border-t border-[#EFECE6] space-y-2">
              <label className="block text-xs font-medium text-[#5C5A55]">
                Public reporter alias
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={50}
                  value={aliasDraft}
                  onChange={(e) => setAliasDraft(e.target.value)}
                  className="flex-1 min-h-[40px] px-3 rounded-lg bg-[#FAF9F6] border border-[#D6D2C9] text-sm text-[#141413]"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ displayAlias: aliasDraft.trim() || 'Neighbour' })
                  }
                  className="min-h-[40px] px-4 rounded-lg bg-[#141413] text-white text-xs font-semibold cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          </div>

          {/* Badges */}
          <div className="rounded-xl bg-white border border-[#E5E2DC] p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#141413] inline-flex items-center gap-2">
              <Award className="w-4 h-4 text-[#0F7A4D]" />
              <span>Earned Badges</span>
            </h3>
            <div className="flex flex-wrap gap-2">
              {prefs.badges.map((badge) => (
                <span
                  key={badge}
                  className="px-3 py-1.5 rounded-md bg-[#FAF9F6] border border-[#E5E2DC] text-xs font-semibold text-[#141413]"
                >
                  {badge}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="lg:col-span-6 space-y-5">
          {/* App Preferences (Dark mode removed cleanly) */}
          <div className="rounded-xl bg-white border border-[#E5E2DC] p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#141413]">Preferences</h3>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-[#141413]">Language flavour</div>
                <div className="text-xs text-[#5C5A55]">
                  Switch between &ldquo;Light Dey&rdquo; pidgin and formal English
                </div>
              </div>
              <div className="inline-flex p-1 rounded-lg bg-[#FAF9F6] border border-[#E5E2DC]">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ languageFlavour: 'pidgin' })}
                  className={`min-h-[32px] px-3 rounded-md text-xs font-semibold cursor-pointer ${
                    prefs.languageFlavour === 'pidgin'
                      ? 'bg-[#141413] text-white'
                      : 'text-[#5C5A55]'
                  }`}
                >
                  Pidgin
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ languageFlavour: 'english' })}
                  className={`min-h-[32px] px-3 rounded-md text-xs font-semibold cursor-pointer ${
                    prefs.languageFlavour === 'english'
                      ? 'bg-[#141413] text-white'
                      : 'text-[#5C5A55]'
                  }`}
                >
                  English
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 pt-3 border-t border-[#EFECE6]">
              <div>
                <div className="text-sm font-medium text-[#141413]">Flip alerts</div>
                <div className="text-xs text-[#5C5A55]">
                  Notify when followed areas turn on or off
                </div>
              </div>
              <button
                type="button"
                onClick={() => onUpdateSettings({ alertsEnabled: !prefs.alertsEnabled })}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  prefs.alertsEnabled
                    ? 'bg-[#ECFDF3] text-[#0F7A4D] border border-[#0F7A4D]/40'
                    : 'border border-[#D6D2C9] text-[#5C5A55]'
                }`}
              >
                {prefs.alertsEnabled ? 'Enabled' : 'Paused'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 pt-3 border-t border-[#EFECE6]">
              <div>
                <div className="text-sm font-medium text-[#141413]">Demo neighbourhoods</div>
                <div className="text-xs text-[#5C5A55]">
                  {prefs.demoDataCleared
                    ? 'Demo neighbourhoods cleared (37 states & 774 LGAs intact)'
                    : 'Sample Nigerian neighbourhoods loaded for instant testing'}
                </div>
              </div>
              {prefs.demoDataCleared ? (
                <button
                  type="button"
                  onClick={onRestoreDemo}
                  className="min-h-[38px] px-3.5 rounded-lg border border-[#D6D2C9] bg-[#FAF9F6] text-xs font-semibold text-[#141413] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Restore demo
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClearDemo}
                  className="min-h-[38px] px-3.5 rounded-lg border border-[#C81E1E]/40 text-xs font-semibold text-[#C81E1E] hover:bg-[#FEF2F2] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Delete demo data
                </button>
              )}
            </div>
          </div>

          {/* Followed Areas */}
          <div className="rounded-xl bg-white border border-[#E5E2DC] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#141413] inline-flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#0F7A4D]" />
                <span>Followed Areas ({followedZones.length})</span>
              </h3>
              {alerts.some((a) => !a.read) && (
                <button
                  type="button"
                  onClick={onMarkAlertsRead}
                  className="text-xs text-[#0F7A4D] font-semibold hover:underline cursor-pointer"
                >
                  Mark alerts read
                </button>
              )}
            </div>

            {followedZones.length === 0 ? (
              <p className="text-xs text-[#5C5A55]">
                Follow any neighbourhood to track live flips here.
              </p>
            ) : (
              <div className="divide-y divide-[#EFECE6]">
                {followedZones.map((zone) => (
                  <div key={zone.id} className="py-3 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenZoneDetail(zone.id)}
                      className="text-left min-w-0 cursor-pointer"
                    >
                      <div className="text-sm font-semibold text-[#141413] truncate">
                        {zone.name}
                      </div>
                      <div className="text-xs text-[#5C5A55] font-mono-num">
                        {formatFreshness(zone.live.updatedAtMs, zone.live.status)}
                      </div>
                    </button>
                    <div className="flex items-center gap-3 shrink-0">
                      <PowerStatusBadge
                        status={zone.live.status}
                        flavour={prefs.languageFlavour}
                        freshnessTier={zone.live.freshnessTier}
                        updatedAtMs={zone.live.updatedAtMs}
                      />
                      <button
                        type="button"
                        onClick={() => onToggleFollow(zone.id)}
                        className="text-xs text-[#8A867E] hover:text-[#C81E1E] cursor-pointer"
                      >
                        Unfollow
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* My Recent Reports */}
          <div className="rounded-xl bg-white border border-[#E5E2DC] p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#141413]">My Recent Reports</h3>
            {localReports.length === 0 ? (
              <p className="text-xs text-[#5C5A55]">
                Your reports will appear here with timestamps and sync status.
              </p>
            ) : (
              <div className="divide-y divide-[#EFECE6]">
                {localReports.slice(0, 6).map((r) => {
                  const z = zones.find((item) => item.id === r.zoneId);
                  return (
                    <div key={r.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-[#141413] truncate">
                          {z?.name || r.zoneId}
                        </div>
                        <div className="text-[#5C5A55] font-mono-num">
                          {new Date(r.clientTimestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          · {r.synced ? 'Synced live' : 'Saved locally'}
                        </div>
                      </div>
                      <span
                        className={`font-bold ${
                          r.status === 'on' ? 'text-[#0F7A4D]' : 'text-[#C81E1E]'
                        }`}
                      >
                        {r.status === 'on' ? 'Light Dey' : 'No Light'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Admin Moderation Tools */}
          {(isAdmin || flaggedZones.length > 0) && (
            <div className="rounded-xl bg-white border border-[#E5E2DC] p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#141413] inline-flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#0F7A4D]" />
                <span>Zone Moderation</span>
              </h3>
              <p className="text-xs text-[#5C5A55]">
                Merge duplicate user-created zones into an active area ({flaggedZones.length} flagged).
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={mergeSource}
                  onChange={(e) => setMergeSource(e.target.value)}
                  className="min-h-[40px] px-3 rounded-lg bg-[#FAF9F6] border border-[#D6D2C9] text-xs text-[#141413]"
                >
                  <option value="">Duplicate source zone…</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} ({z.stateName})
                    </option>
                  ))}
                </select>
                <select
                  value={mergeTarget}
                  onChange={(e) => setMergeTarget(e.target.value)}
                  className="min-h-[40px] px-3 rounded-lg bg-[#FAF9F6] border border-[#D6D2C9] text-xs text-[#141413]"
                >
                  <option value="">Target primary zone…</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} ({z.stateName})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={!mergeSource || !mergeTarget || mergeSource === mergeTarget}
                onClick={() => onAdminMerge(mergeSource, mergeTarget)}
                className="min-h-[40px] px-4 rounded-lg bg-[#141413] disabled:opacity-40 text-white font-semibold text-xs cursor-pointer"
              >
                Merge duplicate into target
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
