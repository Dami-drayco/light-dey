import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Bookmark, Check, CheckSquare, Share2, Square, Trash2, Trophy } from 'lucide-react';
import { NIGERIA_STATES } from '../data/nigeriaHierarchy';
import { buildRentComparisonInsight, formatNaira } from '../lib/powerEngine';
import { LanguageFlavour, SavedComparison, ZoneWithStatus } from '../types/lightdey';
import { PowerStatusBadge } from './StatusVisuals';

interface RentHelperViewProps {
  zones: ZoneWithStatus[];
  flavour: LanguageFlavour;
  savedComparisons: SavedComparison[];
  isSignedIn: boolean;
  initialCompareIds?: string[] | null;
  onOpenZoneDetail: (zoneId: string) => void;
  onSaveComparison: (zoneAId: string, zoneBId: string) => void;
  onRemoveSavedComparison: (id: string) => void;
  onOpenShareComparison: (zoneAId: string, zoneBId: string) => void;
}

const BUDGET_PRESETS = [
  { label: 'Any budget', max: 100000000 },
  { label: 'Up to ₦600k/yr', max: 600000 },
  { label: 'Up to ₦1.2M/yr', max: 1200000 },
  { label: 'Up to ₦2.0M/yr', max: 2000000 },
  { label: 'Up to ₦4.0M/yr', max: 4000000 },
];

export const RentHelperView: React.FC<RentHelperViewProps> = ({
  zones,
  flavour,
  savedComparisons,
  isSignedIn,
  initialCompareIds,
  onOpenZoneDetail,
  onSaveComparison,
  onRemoveSavedComparison,
  onOpenShareComparison,
}) => {
  const [stateFilter, setStateFilter] = useState<string>('all');
  const [maxBudget, setMaxBudget] = useState<number>(100000000);
  const [compareIds, setCompareIds] = useState<string[]>([
    'lagos-lekki-phase1',
    'lagos-ajah-sangotedo',
  ]);

  useEffect(() => {
    if (initialCompareIds && initialCompareIds.length === 2) {
      setCompareIds(initialCompareIds);
    }
  }, [initialCompareIds]);

  const rankedZones = useMemo(() => {
    return zones
      .filter((z) => z.live.scorePublished)
      .filter((z) => (stateFilter === 'all' ? true : z.stateId === stateFilter))
      .filter((z) => z.avgRentNgn <= maxBudget)
      .sort((a, b) => b.live.lightScore - a.live.lightScore);
  }, [zones, stateFilter, maxBudget]);

  const stateLeaderboard = useMemo(() => {
    const byState: Record<string, { stateName: string; scores: number[]; avgHours: number[] }> = {};
    for (const z of zones) {
      if (!z.live.scorePublished) continue;
      if (!byState[z.stateId]) {
        byState[z.stateId] = { stateName: z.stateName, scores: [], avgHours: [] };
      }
      byState[z.stateId].scores.push(z.live.lightScore);
      byState[z.stateId].avgHours.push(z.live.avgHoursPerDay);
    }
    return Object.entries(byState)
      .map(([stateId, item]) => ({
        stateId,
        stateName: item.stateName,
        avgScore: Math.round(item.scores.reduce((a, b) => a + b, 0) / item.scores.length),
        avgHrs: item.avgHours.reduce((a, b) => a + b, 0) / item.avgHours.length,
        zonesCount: item.scores.length,
      }))
      .sort((a, b) => b.avgScore - a.avgScore);
  }, [zones]);

  const toggleCompare = (zoneId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(zoneId)) return prev.filter((id) => id !== zoneId);
      if (prev.length >= 2) return [prev[1], zoneId];
      return [...prev, zoneId];
    });
  };

  const compareA = zones.find((z) => z.id === compareIds[0]);
  const compareB = zones.find((z) => z.id === compareIds[1]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2 border-b border-[#E5E2DC]">
        <div>
          <h1 className="text-2xl font-extrabold text-[#141413]">
            Rent Helper &amp; Light Rankings
          </h1>
          <p className="text-sm text-[#5C5A55]">
            Ranked strictly by confidence-gated 30-day Area Light Scores (≥14 days &amp; ≥50 reports)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            aria-label="Filter by state"
            className="min-h-[42px] px-3.5 rounded-lg bg-white border border-[#D6D2C9] text-sm text-[#141413]"
          >
            <option value="all">All Nigeria (Published)</option>
            {NIGERIA_STATES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={maxBudget}
            onChange={(e) => setMaxBudget(Number(e.target.value))}
            aria-label="Filter by annual rent budget"
            className="min-h-[42px] px-3.5 rounded-lg bg-white border border-[#D6D2C9] text-sm text-[#141413]"
          >
            {BUDGET_PRESETS.map((b) => (
              <option key={b.label} value={b.max}>
                {b.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Side-by-Side Comparison Matrix */}
      {compareA && compareB && (
        <section className="rounded-xl bg-white border border-[#E5E2DC] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#141413] inline-flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-[#0F7A4D]" />
              <span>Side-by-Side Comparison</span>
            </h2>
            <div className="flex items-center gap-2.5">
              <span className="text-xs text-[#5C5A55] hidden sm:inline">
                Select any 2 areas below to swap
              </span>
              {(() => {
                const pairKey = [compareA.id, compareB.id]
                  .sort()
                  .join('__')
                  .replace(/[^a-zA-Z0-9_-]/g, '_')
                  .slice(0, 120);
                const alreadySaved = savedComparisons.some((c) => c.id === pairKey);
                return (
                  <button
                    type="button"
                    onClick={() => onSaveComparison(compareA.id, compareB.id)}
                    className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      alreadySaved
                        ? 'border-[#0F7A4D] bg-[#ECFDF3] text-[#0F7A4D]'
                        : 'border-[#D6D2C9] bg-[#FAF9F6] text-[#141413] hover:border-[#141413]'
                    }`}
                  >
                    {alreadySaved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                    <span>{alreadySaved ? 'Saved' : 'Save pair'}</span>
                  </button>
                );
              })()}
              <button
                type="button"
                onClick={() => onOpenShareComparison(compareA.id, compareB.id)}
                className="min-h-[36px] px-3 rounded-lg bg-[#141413] hover:bg-[#2A2A27] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share Card</span>
              </button>
            </div>
          </div>

          <p className="text-sm text-[#141413] bg-[#FAF9F6] border border-[#E5E2DC] rounded-lg px-4 py-3 leading-relaxed">
            {buildRentComparisonInsight(compareA, compareB)}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#E5E2DC] border border-[#E5E2DC] rounded-lg">
            {[compareA, compareB].map((z) => (
              <div key={z.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-[#5C5A55]">
                      {z.lgaName} · {z.stateName}
                    </div>
                    <h3 className="text-base font-bold text-[#141413]">{z.name}</h3>
                  </div>
                  <div className="text-right font-mono-num">
                    <div className="text-2xl font-extrabold text-[#0F7A4D]">{z.live.lightScore}</div>
                    <div className="text-xs font-semibold text-[#5C5A55]">
                      Grade {z.live.grade}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs font-mono-num pt-2 border-t border-[#EFECE6]">
                  <div>
                    <div className="text-[#5C5A55]">Daily avg</div>
                    <div className="font-bold text-[#141413] mt-0.5">
                      {z.live.avgHoursPerDay.toFixed(1)} hrs
                    </div>
                  </div>
                  <div>
                    <div className="text-[#5C5A55]">Night light</div>
                    <div className="font-bold text-[#141413] mt-0.5">
                      {z.live.nightAvailabilityPct}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[#5C5A55]">Est. rent</div>
                    <div className="font-bold text-[#141413] mt-0.5">
                      {formatNaira(z.avgRentNgn)}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {savedComparisons.length > 0 && (
            <div className="pt-3 border-t border-[#EFECE6] space-y-2">
              <div className="flex items-center justify-between text-xs text-[#5C5A55]">
                <span className="font-bold text-[#141413]">
                  Saved comparisons ({savedComparisons.length})
                </span>
                <span>
                  {isSignedIn ? 'Synced to your account' : 'Saved on this device · sign in optional'}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {savedComparisons.map((item) => {
                  const zA = zones.find((z) => z.id === item.zoneAId);
                  const zB = zones.find((z) => z.id === item.zoneBId);
                  if (!zA || !zB) return null;
                  return (
                    <div
                      key={item.id}
                      className="inline-flex items-center rounded-lg border border-[#D6D2C9] bg-[#FAF9F6] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setCompareIds([zA.id, zB.id])}
                        className="px-3 py-1.5 text-xs font-medium text-[#141413] hover:text-[#0F7A4D] cursor-pointer"
                      >
                        {zA.name} vs {zB.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveSavedComparison(item.id)}
                        aria-label={`Delete saved comparison ${zA.name} vs ${zB.name}`}
                        className="px-2 py-1.5 text-[#8A867E] hover:text-[#C81E1E] border-l border-[#D6D2C9] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Ranked Area Table + State Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          {rankedZones.length === 0 ? (
            <div className="rounded-xl bg-white border border-[#E5E2DC] p-8 text-center space-y-2">
              <h3 className="text-base font-bold text-[#141413]">
                No published Light Scores match this filter yet
              </h3>
              <p className="text-sm text-[#5C5A55]">
                Try increasing your budget ceiling or selecting &ldquo;All Nigeria (Published)&rdquo;. Areas unlock scores after 14 days and 50 verified reports.
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-white border border-[#E5E2DC] divide-y divide-[#EFECE6]">
              {rankedZones.map((zone, idx) => {
                const isCompared = compareIds.includes(zone.id);
                return (
                  <div
                    key={zone.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 text-xs text-[#5C5A55] font-mono-num">
                        <span className="font-bold text-[#0F7A4D]">#{idx + 1}</span>
                        <span>·</span>
                        <span>
                          {zone.lgaName}, {zone.stateName}
                        </span>
                        <span>·</span>
                        <span>Rent ~{formatNaira(zone.avgRentNgn)}/yr</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenZoneDetail(zone.id)}
                        className="text-left text-base font-bold text-[#141413] hover:text-[#0F7A4D] transition-colors cursor-pointer"
                      >
                        {zone.name}
                      </button>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-num text-[#5C5A55]">
                        <span>{zone.live.avgHoursPerDay.toFixed(1)} hrs/day</span>
                        <span>·</span>
                        <span>{zone.live.nightAvailabilityPct}% night light</span>
                        <span>·</span>
                        <span>{zone.live.totalReports} reports</span>
                        <span>·</span>
                        <PowerStatusBadge
                          status={zone.live.status}
                          flavour={flavour}
                          freshnessTier={zone.live.freshnessTier}
                          updatedAtMs={zone.live.updatedAtMs}
                        />
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0">
                      <div className="text-left sm:text-right font-mono-num">
                        <div className="text-2xl font-extrabold text-[#141413]">
                          {zone.live.lightScore}
                          <span className="text-sm font-bold text-[#0F7A4D] ml-1">
                            {zone.live.grade}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#8A867E]">Light Score</div>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleCompare(zone.id)}
                        className={`min-h-[38px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                          isCompared
                            ? 'border-[#0F7A4D] bg-[#ECFDF3] text-[#0F7A4D]'
                            : 'border-[#D6D2C9] bg-[#FAF9F6] text-[#141413] hover:border-[#141413]'
                        }`}
                      >
                        {isCompared ? (
                          <CheckSquare className="w-3.5 h-3.5" />
                        ) : (
                          <Square className="w-3.5 h-3.5" />
                        )}
                        <span>{isCompared ? 'Comparing' : 'Compare'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* State Leaderboard */}
        <aside className="lg:col-span-4 rounded-xl bg-white border border-[#E5E2DC] p-5 space-y-3">
          <h3 className="text-base font-bold text-[#141413] inline-flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#0F7A4D]" />
            <span>State Light Leaderboard</span>
          </h3>
          <p className="text-xs text-[#5C5A55]">
            Average published Light Score across active zones
          </p>

          <div className="divide-y divide-[#EFECE6]">
            {stateLeaderboard.map((st, idx) => (
              <button
                key={st.stateId}
                type="button"
                onClick={() => setStateFilter(st.stateId)}
                className="w-full py-3 flex items-center justify-between text-left hover:opacity-75 cursor-pointer"
              >
                <div>
                  <div className="text-sm font-semibold text-[#141413]">
                    {idx + 1}. {st.stateName}
                  </div>
                  <div className="text-xs text-[#5C5A55] font-mono-num">
                    {st.avgHrs.toFixed(1)} hrs/day · {st.zonesCount} zone{st.zonesCount > 1 ? 's' : ''}
                  </div>
                </div>
                <span className="text-base font-bold font-mono-num text-[#0F7A4D]">
                  {st.avgScore}
                </span>
              </button>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
};
