import React, { useState } from 'react';
import {
  Award,
  Bell,
  BellOff,
  Check,
  Flag,
  Home,
  Lock,
  PowerOff,
  Share2,
  X,
  Zap,
} from 'lucide-react';
import {
  formatFreshness,
  formatNaira,
  formatStateDuration,
  getStatusActionCopy,
} from '../lib/powerEngine';
import { ShareCardVariant } from '../lib/shareCardCanvas';
import { LanguageFlavour, ReportOptions, ReportSource, ZoneWithStatus } from '../types/lightdey';
import {
  LightScoreCard,
  NoLightDurationPicker,
  PowerStatusBadge,
  Timeline24hBar,
  WeeklyHoursChart,
} from './StatusVisuals';

interface AreaDetailModalProps {
  zone: ZoneWithStatus | null;
  flavour: LanguageFlavour;
  isFollowed: boolean;
  isHome: boolean;
  onClose: () => void;
  onReport: (zoneId: string, status: 'on' | 'off', source?: ReportSource, options?: ReportOptions) => Promise<boolean>;
  onToggleFollow: (zoneId: string) => void;
  onSetHome: (zoneId: string) => void;
  onFlagZone: (zoneId: string) => void;
  onOpenShareCard: (zoneId: string, variant?: ShareCardVariant) => void;
  reportingLocked?: boolean;
  onReportLocked?: () => void;
}

export const AreaDetailModal: React.FC<AreaDetailModalProps> = ({
  zone,
  flavour,
  isFollowed,
  isHome,
  onClose,
  onReport,
  onToggleFollow,
  onSetHome,
  onFlagZone,
  onOpenShareCard,
  reportingLocked,
  onReportLocked,
}) => {
  const guardReport = (fn: () => void) => (reportingLocked ? onReportLocked?.() : fn());
  const [showOutagePicker, setShowOutagePicker] = useState(false);
  if (!zone) return null;
  const copy = getStatusActionCopy(flavour);
  const durationLine = formatStateDuration(zone.live.status, zone.live.stateSinceMs, flavour);
  const isAgingOrStale =
    zone.live.freshnessTier === 'aging' || zone.live.freshnessTier === 'stale';

  const handleShare = () => {
    onOpenShareCard(zone.id, zone.live.status === 'off' ? 'no-light' : 'light-dey');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4">
      <div className="w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-xl bg-[#FAF9F6] border border-[#E5E2DC] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 bg-white border-b border-[#E5E2DC]">
          <div className="min-w-0">
            <div className="text-xs text-[#5C5A55]">
              {zone.lgaName} · {zone.stateName} · Typical rent {formatNaira(zone.avgRentNgn)}/yr
            </div>
            <h2 className="text-xl font-bold text-[#141413] truncate mt-0.5">{zone.name}</h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close area details"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#5C5A55] hover:text-[#141413] shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Live Status Card */}
          <div className="rounded-xl bg-white border border-[#E5E2DC] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <PowerStatusBadge
                  status={zone.live.status}
                  flavour={flavour}
                  size="lg"
                  freshnessTier={zone.live.freshnessTier}
                  updatedAtMs={zone.live.updatedAtMs}
                />
                {durationLine && zone.live.freshnessTier !== 'stale' && (
                  <p className="text-xs font-semibold text-[#0F7A4D] font-mono-num mt-1">
                    {durationLine}
                  </p>
                )}
                <p className="text-xs font-mono-num text-[#5C5A55] mt-1">
                  {formatFreshness(zone.live.updatedAtMs, zone.live.status)}
                  {zone.live.freshnessTier !== 'stale' ? ` · ${zone.live.reporterCount} people` : ''}
                  {zone.live.confidence > 0 ? ` · ${zone.live.confidence}% confidence` : ''}
                </p>
              </div>
              <div className="text-right font-mono-num">
                <div className="text-sm font-bold text-[#141413]">
                  {zone.live.todayHoursOn.toFixed(1)}h today
                </div>
                <div className="text-xs text-[#5C5A55]">
                  {zone.live.avgHoursPerDay.toFixed(1)}h 30-day avg
                </div>
              </div>
            </div>

            {zone.live.status !== 'unknown' && isAgingOrStale && (
              <button
                type="button"
                onClick={() =>
                  guardReport(() =>
                    onReport(zone.id, zone.live.status === 'on' ? 'on' : 'off', 'confirm')
                  )
                }
                className="w-full min-h-[46px] px-4 rounded-lg bg-[#FEF7E6] hover:bg-[#FDECC8] border border-[#D97706] text-[#7A4B00] font-bold text-sm flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  <span>{zone.live.status === 'on' ? copy.stillOnBtn : copy.stillOffBtn}</span>
                </span>
                <span className="text-xs font-semibold">1-tap confirm</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => guardReport(() => onReport(zone.id, 'on', 'manual'))}
                className={`min-h-[50px] px-4 rounded-lg bg-[#0F7A4D] hover:bg-[#0B5D3A] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer ${reportingLocked ? 'opacity-60' : ''}`}
              >
                {reportingLocked ? <Lock className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
                <span>{copy.onBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => guardReport(() => setShowOutagePicker((v) => !v))}
                className={`min-h-[50px] px-4 rounded-lg bg-[#C81E1E] hover:bg-[#A61717] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer ${reportingLocked ? 'opacity-60' : ''}`}
              >
                {reportingLocked ? <Lock className="w-4 h-4" /> : <PowerOff className="w-4 h-4" />}
                <span>{copy.offBtn}</span>
              </button>
            </div>

            {showOutagePicker && (
              <NoLightDurationPicker
                onCancel={() => setShowOutagePicker(false)}
                onPick={(outageDuration) => {
                  setShowOutagePicker(false);
                  onReport(zone.id, 'off', 'manual', { outageDuration });
                }}
              />
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {zone.live.status !== 'unknown' && !isAgingOrStale && (
                <button
                  type="button"
                  onClick={() =>
                    guardReport(() =>
                      onReport(zone.id, zone.live.status === 'on' ? 'on' : 'off', 'confirm')
                    )
                  }
                  className="min-h-[40px] px-3.5 rounded-lg border border-[#D6D2C9] bg-[#FAF9F6] text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 hover:border-[#141413] cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 text-[#0F7A4D]" />
                  <span>Confirm</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onToggleFollow(zone.id)}
                className={`min-h-[40px] px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  isFollowed
                    ? 'border-[#0F7A4D] bg-[#ECFDF3] text-[#0F7A4D]'
                    : 'border-[#D6D2C9] bg-[#FAF9F6] text-[#141413]'
                }`}
              >
                {isFollowed ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                <span>{isFollowed ? 'Alerts On' : 'Follow Alerts'}</span>
              </button>

              {!isHome && (
                <button
                  type="button"
                  onClick={() => onSetHome(zone.id)}
                  className="min-h-[40px] px-3.5 rounded-lg border border-[#D6D2C9] bg-[#FAF9F6] text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 hover:border-[#141413] cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Set as Home</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleShare}
                className="min-h-[40px] px-3.5 rounded-lg bg-[#141413] hover:bg-[#2A2A27] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share Card</span>
              </button>
            </div>

            <div className="pt-3 border-t border-[#EFECE6]">
              <Timeline24hBar timeline={zone.live.timeline24h} />
            </div>
          </div>

          <div className="rounded-xl bg-white border border-[#E5E2DC] p-5">
            <WeeklyHoursChart weeklyHours={zone.live.weeklyHours} />
          </div>

          <LightScoreCard live={zone.live} />

          {/* Top Reporters in Area */}
          <div className="rounded-xl bg-white border border-[#E5E2DC] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#141413] inline-flex items-center gap-2">
                <Award className="w-4 h-4 text-[#0F7A4D]" />
                <span>Top Reporters in {zone.name}</span>
              </h3>
              <button
                type="button"
                onClick={() => onFlagZone(zone.id)}
                className="text-xs text-[#5C5A55] hover:text-[#C81E1E] inline-flex items-center gap-1 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Flag duplicate</span>
              </button>
            </div>

            {zone.live.topReporters.length === 0 ? (
              <p className="text-xs text-[#5C5A55]">
                Be the first regular reporter to lead this neighbourhood board.
              </p>
            ) : (
              <div className="divide-y divide-[#EFECE6]">
                {zone.live.topReporters.map((rep, idx) => (
                  <div key={rep.alias} className="py-2.5 flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-num text-xs text-[#8A867E] w-5">
                        0{idx + 1}
                      </span>
                      <span className="font-medium text-[#141413]">{rep.alias}</span>
                    </div>
                    <div className="text-xs font-mono-num text-[#5C5A55]">
                      {rep.reports} reports · {rep.streak}d streak
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
