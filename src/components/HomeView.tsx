import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  Clock,
  Compass,
  Lock,
  Map as MapIcon,
  MapPin,
  PowerOff,
  Share2,
  Zap,
} from 'lucide-react';
import {
  formatFreshness,
  formatStateDuration,
  getStatusActionCopy,
} from '../lib/powerEngine';
import { ShareCardVariant } from '../lib/shareCardCanvas';
import { AppTab, LanguageFlavour, ReportOptions, ReportSource, ZoneWithStatus } from '../types/lightdey';
import {
  LightScoreCard,
  NoLightDurationPicker,
  PowerStatusBadge,
  Timeline24hBar,
  WeeklyHoursChart,
} from './StatusVisuals';

interface HomeViewProps {
  homeZone: ZoneWithStatus;
  zones: ZoneWithStatus[];
  flavour: LanguageFlavour;
  pendingQueueCount: number;
  onReport: (zoneId: string, status: 'on' | 'off', source?: ReportSource, options?: ReportOptions) => Promise<boolean>;
  onOpenPicker: () => void;
  onNavigateTab: (tab: AppTab) => void;
  onOpenZoneDetail: (zoneId: string) => void;
  onOpenShareCard: (zoneId: string, variant?: ShareCardVariant) => void;
  reportingLocked?: boolean;
  onReportLocked?: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  homeZone,
  zones,
  flavour,
  pendingQueueCount,
  onReport,
  onOpenPicker,
  onNavigateTab,
  onOpenZoneDetail,
  onOpenShareCard,
  reportingLocked,
  onReportLocked,
}) => {
  const copy = getStatusActionCopy(flavour);
  const guardReport = (fn: () => void) => (reportingLocked ? onReportLocked?.() : fn());
  const freshness = formatFreshness(homeZone.live.updatedAtMs, homeZone.live.status);
  const durationLine = formatStateDuration(
    homeZone.live.status,
    homeZone.live.stateSinceMs,
    flavour
  );
  const isAgingOrStale =
    homeZone.live.freshnessTier === 'aging' || homeZone.live.freshnessTier === 'stale';
  const isUnknown = homeZone.live.status === 'unknown';

  const statusTopRule =
    homeZone.live.status === 'on'
      ? 'border-t-4 border-t-[#0F7A4D]'
      : homeZone.live.status === 'off'
      ? 'border-t-4 border-t-[#C81E1E]'
      : 'border-t-4 border-t-[#D6D2C9]';

  const [showOutagePicker, setShowOutagePicker] = useState(false);

  const handleShare = () => {
    onOpenShareCard(homeZone.id, homeZone.live.status === 'off' ? 'no-light' : 'light-dey');
  };

  const topLiveZones = zones.slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Primary Live Status & One-Tap Reporting Anchor */}
        <section className="lg:col-span-7 space-y-5">
          <div
            className={`rounded-xl bg-white border border-[#E5E2DC] ${statusTopRule} p-5 sm:p-7 space-y-6`}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={onOpenPicker}
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-[#141413] hover:text-[#0F7A4D] cursor-pointer"
                >
                  <MapPin className="w-4 h-4 text-[#0F7A4D] shrink-0" />
                  <span className="truncate">{homeZone.name}</span>
                  <span className="text-[#0F7A4D] font-medium">· Change</span>
                </button>
                <div className="text-xs text-[#5C5A55] mt-1">
                  {homeZone.lgaName} · {homeZone.stateName} · Grid {homeZone.gridCell}
                  
                </div>
              </div>

              <button
                type="button"
                onClick={handleShare}
                aria-label="Share area status card"
                className="min-h-[40px] min-w-[40px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D6D2C9] bg-[#FAF9F6] hover:border-[#141413] text-xs font-semibold text-[#141413] shrink-0 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
            </div>

            {/* Primary Status Readout */}
            <div className="py-1 space-y-2">
              <PowerStatusBadge
                status={homeZone.live.status}
                flavour={flavour}
                size="lg"
                freshnessTier={homeZone.live.freshnessTier}
                updatedAtMs={homeZone.live.updatedAtMs}
              />
              {durationLine && homeZone.live.freshnessTier !== 'stale' && (
                <div className="text-sm font-semibold text-[#0F7A4D] font-mono-num">
                  {durationLine}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#5C5A55]">
                <span className="inline-flex items-center gap-1.5 font-mono-num">
                  <Clock className="w-4 h-4 text-[#8A867E]" />
                  {isUnknown
                    ? freshness
                    : homeZone.live.freshnessTier === 'stale'
                    ? `Last update ${freshness}`
                    : `reported ${freshness} by ${homeZone.live.reporterCount} people`}
                </span>
                {homeZone.live.confidence > 0 && (
                  <>
                    <span aria-hidden="true" className="text-[#C7C2B8]">
                      ·
                    </span>
                    <span className="font-mono-num text-[#5C5A55]">
                      {homeZone.live.confidence}% confidence
                    </span>
                  </>
                )}
              </div>
              {(isUnknown || isAgingOrStale) && (
                <p className="text-sm text-[#9A5B00] pt-1">{copy.stalePrompt}</p>
              )}
            </div>

            {/* One-tap confirmation prompt when an area is aging/stale */}
            {!isUnknown && isAgingOrStale && (
              <button
                type="button"
                onClick={() =>
                  guardReport(() =>
                    onReport(
                      homeZone.id,
                      homeZone.live.status === 'on' ? 'on' : 'off',
                      'confirm'
                    )
                  )
                }
                className="w-full min-h-[50px] px-4 rounded-lg bg-[#FEF7E6] hover:bg-[#FDECC8] border border-[#D97706] text-[#7A4B00] font-bold text-sm flex items-center justify-between gap-3 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Check className="w-5 h-5 shrink-0" />
                  <span>
                    {homeZone.live.status === 'on' ? copy.stillOnBtn : copy.stillOffBtn}
                  </span>
                </span>
                <span className="text-xs font-semibold">1-tap confirm</span>
              </button>
            )}

            {/* Primary Tactile Report Buttons */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => guardReport(() => onReport(homeZone.id, 'on', 'manual'))}
                className={`min-h-[64px] px-4 py-3 rounded-xl bg-[#0F7A4D] hover:bg-[#0B5D3A] active:translate-y-px text-white font-bold text-left transition-all flex items-center justify-between gap-2 cursor-pointer ${reportingLocked ? 'opacity-60' : ''}`}
              >
                <div>
                  <div className="text-base leading-tight">{copy.onBtn}</div>
                  <div className="text-xs font-normal text-white/80 mt-0.5">{reportingLocked ? 'Set your location first' : copy.onSub}</div>
                </div>
                {reportingLocked ? <Lock className="w-5 h-5 shrink-0" /> : <Zap className="w-5 h-5 shrink-0" />}
              </button>

              <button
                type="button"
                onClick={() => guardReport(() => setShowOutagePicker((v) => !v))}
                className={`min-h-[64px] px-4 py-3 rounded-xl bg-[#C81E1E] hover:bg-[#A61717] active:translate-y-px text-white font-bold text-left transition-all flex items-center justify-between gap-2 cursor-pointer ${reportingLocked ? 'opacity-60' : ''}`}
              >
                <div>
                  <div className="text-base leading-tight">{copy.offBtn}</div>
                  <div className="text-xs font-normal text-white/80 mt-0.5">{reportingLocked ? 'Set your location first' : copy.offSub}</div>
                </div>
                {reportingLocked ? <Lock className="w-5 h-5 shrink-0" /> : <PowerOff className="w-5 h-5 shrink-0" />}
              </button>
            </div>

            {showOutagePicker && (
              <NoLightDurationPicker
                onCancel={() => setShowOutagePicker(false)}
                onPick={(outageDuration) => {
                  setShowOutagePicker(false);
                  onReport(homeZone.id, 'off', 'manual', { outageDuration });
                }}
              />
            )}

            <button
              type="button"
              onClick={onOpenPicker}
              className="w-full min-h-[46px] px-4 rounded-lg border border-[#D6D2C9] bg-[#FAF9F6] hover:border-[#141413] text-sm font-semibold text-[#141413] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <MapPin className="w-4 h-4 text-[#0F7A4D]" />
              <span>Report another area</span>
            </button>

            {!isUnknown && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                {!isAgingOrStale ? (
                  <button
                    type="button"
                    onClick={() =>
                      guardReport(() =>
                        onReport(
                          homeZone.id,
                          homeZone.live.status === 'on' ? 'on' : 'off',
                          'confirm'
                        )
                      )
                    }
                    className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-lg border border-[#D6D2C9] bg-[#FAF9F6] text-sm font-medium text-[#141413] hover:border-[#141413] transition-colors cursor-pointer"
                  >
                    <Check className="w-4 h-4 text-[#0F7A4D]" />
                    <span>{copy.confirmBtn}</span>
                  </button>
                ) : (
                  <span className="text-xs text-[#5C5A55]">
                    Duration preserved when confirmed
                  </span>
                )}

                <div className="text-sm font-mono-num text-[#5C5A55]">
                  Today:{' '}
                  <strong className="text-[#141413]">{homeZone.live.todayHoursOn.toFixed(1)}h</strong>{' '}
                  on so far
                </div>
              </div>
            )}

            {pendingQueueCount > 0 && (
              <div className="text-xs text-[#9A5B00] font-mono-num">
                {pendingQueueCount} report{pendingQueueCount > 1 ? 's' : ''} queued locally · will sync automatically
              </div>
            )}

            <div className="pt-4 border-t border-[#EFECE6]">
              <Timeline24hBar timeline={homeZone.live.timeline24h} />
            </div>
          </div>

          {/* Clean Hairline Navigation Directory */}
          <div className="bg-white border border-[#E5E2DC] rounded-xl divide-y divide-[#EFECE6] sm:divide-y-0 sm:divide-x grid grid-cols-1 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => onNavigateTab('browse')}
              className="p-4 text-left hover:bg-[#FAF9F6] transition-colors cursor-pointer flex sm:flex-col items-center sm:items-start justify-between gap-2"
            >
              <div className="flex items-center gap-2.5 sm:w-full sm:justify-between">
                <Compass className="w-4 h-4 text-[#0F7A4D]" />
                <ArrowRight className="w-4 h-4 text-[#8A867E] hidden sm:inline" />
              </div>
              <div>
                <div className="text-sm font-bold text-[#141413] sm:mt-2">Browse 774 LGAs</div>
                <div className="text-xs text-[#5C5A55]">All 36 states + FCT</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('map')}
              className="p-4 text-left hover:bg-[#FAF9F6] transition-colors cursor-pointer flex sm:flex-col items-center sm:items-start justify-between gap-2"
            >
              <div className="flex items-center gap-2.5 sm:w-full sm:justify-between">
                <MapIcon className="w-4 h-4 text-[#0F7A4D]" />
                <ArrowRight className="w-4 h-4 text-[#8A867E] hidden sm:inline" />
              </div>
              <div>
                <div className="text-sm font-bold text-[#141413] sm:mt-2">Live Power Map</div>
                <div className="text-xs text-[#5C5A55]">Green &amp; red zones</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('rent')}
              className="p-4 text-left hover:bg-[#FAF9F6] transition-colors cursor-pointer flex sm:flex-col items-center sm:items-start justify-between gap-2"
            >
              <div className="flex items-center gap-2.5 sm:w-full sm:justify-between">
                <Building2 className="w-4 h-4 text-[#0F7A4D]" />
                <ArrowRight className="w-4 h-4 text-[#8A867E] hidden sm:inline" />
              </div>
              <div>
                <div className="text-sm font-bold text-[#141413] sm:mt-2">Rent Helper</div>
                <div className="text-xs text-[#5C5A55]">Rank areas by score</div>
              </div>
            </button>
          </div>
        </section>

        {/* Right Column: Weekly Chart, Light Score, Live Pulse */}
        <aside className="lg:col-span-5 space-y-5">
          <div className="rounded-xl bg-white border border-[#E5E2DC] p-5">
            <WeeklyHoursChart weeklyHours={homeZone.live.weeklyHours} />
          </div>

          <LightScoreCard live={homeZone.live} />

          <div className="rounded-xl bg-white border border-[#E5E2DC] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#141413]">Active areas right now</h3>
              <button
                type="button"
                onClick={() => onNavigateTab('browse')}
                className="text-xs font-semibold text-[#0F7A4D] hover:underline cursor-pointer"
              >
                See all
              </button>
            </div>
            <div className="divide-y divide-[#EFECE6]">
              {topLiveZones.map((zone) => (
                <button
                  key={zone.id}
                  type="button"
                  onClick={() => onOpenZoneDetail(zone.id)}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:opacity-75 transition-opacity cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#141413] truncate">
                      {zone.name}
                    </div>
                    <div className="text-xs text-[#5C5A55] font-mono-num">
                      {zone.stateName} · {formatFreshness(zone.live.updatedAtMs, zone.live.status)}
                    </div>
                  </div>
                  <PowerStatusBadge
                    status={zone.live.status}
                    flavour={flavour}
                    freshnessTier={zone.live.freshnessTier}
                    updatedAtMs={zone.live.updatedAtMs}
                  />
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>

    </div>
  );
};
