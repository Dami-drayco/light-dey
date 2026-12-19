import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, MapPin, Plus, Search } from 'lucide-react';
import { ALL_LGAS, findStateById, getLgasForState, NIGERIA_STATES } from '../data/nigeriaHierarchy';
import { formatFreshness, formatNaira, OUTAGE_DURATION_OPTIONS } from '../lib/powerEngine';
import { LanguageFlavour, OutageDuration, ZoneWithStatus } from '../types/lightdey';
import { PowerStatusBadge } from './StatusVisuals';

interface BrowseViewProps {
  zones: ZoneWithStatus[];
  flavour: LanguageFlavour;
  onOpenZoneDetail: (zoneId: string) => void;
  onCreateZone: (params: {
    lgaId: string;
    name: string;
    avgRentNgn: number;
    initialStatus: 'on' | 'off';
    outageDuration?: OutageDuration;
  }) => Promise<ZoneWithStatus | null>;
}

export const BrowseView: React.FC<BrowseViewProps> = ({
  zones,
  flavour,
  onOpenZoneDetail,
  onCreateZone,
}) => {
  const [search, setSearch] = useState('');
  const [selectedStateId, setSelectedStateId] = useState<string | null>(null);
  const [selectedLgaId, setSelectedLgaId] = useState<string | null>(null);

  const [addingInLgaId, setAddingInLgaId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newRent, setNewRent] = useState('500000');
  const [newPower, setNewPower] = useState<'on' | 'off'>('on');
  const [newOutage, setNewOutage] = useState<OutageDuration>('just-now');

  const selectedState = selectedStateId ? findStateById(selectedStateId) : undefined;
  const stateLgas = useMemo(
    () => (selectedStateId ? getLgasForState(selectedStateId) : []),
    [selectedStateId]
  );
  const selectedLga = useMemo(
    () => stateLgas.find((l) => l.id === selectedLgaId),
    [stateLgas, selectedLgaId]
  );

  const stateSummaries = useMemo(() => {
    const map: Record<string, { total: number; on: number; reporting: number }> = {};
    for (const z of zones) {
      if (!map[z.stateId]) map[z.stateId] = { total: 0, on: 0, reporting: 0 };
      map[z.stateId].total += 1;
      if (z.live.status !== 'unknown') map[z.stateId].reporting += 1;
      if (z.live.status === 'on') map[z.stateId].on += 1;
    }
    return map;
  }, [zones]);

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return null;
    return {
      zones: zones.filter(
        (z) =>
          z.name.toLowerCase().includes(q) ||
          z.lgaName.toLowerCase().includes(q) ||
          z.stateName.toLowerCase().includes(q)
      ),
      lgas: ALL_LGAS.filter(
        (l) => l.name.toLowerCase().includes(q) || l.stateName.toLowerCase().includes(q)
      ).slice(0, 20),
      states: NIGERIA_STATES.filter((s) => s.name.toLowerCase().includes(q)),
    };
  }, [search, zones]);

  const activeLgaZones = useMemo(() => {
    if (!selectedLgaId) return [];
    return zones.filter((z) => z.lgaId === selectedLgaId);
  }, [zones, selectedLgaId]);

  const activeStateZones = useMemo(() => {
    if (!selectedStateId) return [];
    return zones.filter((z) => z.stateId === selectedStateId);
  }, [zones, selectedStateId]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addingInLgaId || newName.trim().length < 2) return;
    const created = await onCreateZone({
      lgaId: addingInLgaId,
      name: newName.trim(),
      avgRentNgn: Number(newRent) || 500000,
      initialStatus: newPower,
      outageDuration: newPower === 'off' ? newOutage : undefined,
    });
    if (created) {
      setAddingInLgaId(null);
      setNewName('');
      onOpenZoneDetail(created.id);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Search */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-2 border-b border-[#E5E2DC]">
        <div>
          <h1 className="text-2xl font-extrabold text-[#141413]">Browse Nigeria</h1>
          <p className="text-sm text-[#5C5A55] mt-0.5">
            36 States + FCT · 774 LGAs · Live area power directory
          </p>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[#8A867E] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search any area, LGA, or state…"
            className="w-full min-h-[42px] pl-10 pr-4 rounded-lg bg-white border border-[#D6D2C9] text-sm text-[#141413] placeholder:text-[#8A867E] focus:outline-none focus:border-[#0F7A4D]"
          />
        </div>
      </div>

      {/* Instant Search Results */}
      {searchResults && (
        <div className="space-y-4">
          {searchResults.zones.length > 0 && (
            <div className="rounded-xl bg-white border border-[#E5E2DC] divide-y divide-[#EFECE6]">
              <div className="px-4 py-2.5 text-xs font-semibold text-[#5C5A55]">
                Areas ({searchResults.zones.length})
              </div>
              {searchResults.zones.map((z) => (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => onOpenZoneDetail(z.id)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAF9F6] cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#141413] truncate">{z.name}</div>
                    <div className="text-xs text-[#5C5A55] mt-0.5 font-mono-num">
                      {z.lgaName} · {z.stateName} · {formatFreshness(z.live.updatedAtMs, z.live.status)} · {z.live.reporterCount} people
                    </div>
                  </div>
                  <PowerStatusBadge
                    status={z.live.status}
                    flavour={flavour}
                    freshnessTier={z.live.freshnessTier}
                    updatedAtMs={z.live.updatedAtMs}
                  />
                </button>
              ))}
            </div>
          )}

          {searchResults.lgas.length > 0 && (
            <div className="rounded-xl bg-white border border-[#E5E2DC] divide-y divide-[#EFECE6]">
              <div className="px-4 py-2.5 text-xs font-semibold text-[#5C5A55]">
                LGAs ({searchResults.lgas.length})
              </div>
              {searchResults.lgas.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => {
                    setSelectedStateId(l.stateId);
                    setSelectedLgaId(l.id);
                    setSearch('');
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#FAF9F6] cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#141413]">{l.name}</div>
                    <div className="text-xs text-[#5C5A55]">{l.stateName}</div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#8A867E]" />
                </button>
              ))}
            </div>
          )}

          {searchResults.zones.length === 0 &&
            searchResults.lgas.length === 0 &&
            searchResults.states.length === 0 && (
              <div className="rounded-xl bg-white border border-[#E5E2DC] p-8 text-center text-sm text-[#5C5A55]">
                No Nigerian state, LGA, or area matched &ldquo;{search}&rdquo;.
              </div>
            )}
        </div>
      )}

      {/* Drill-down: State -> LGA -> Areas */}
      {!searchResults && selectedState && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <button
              type="button"
              onClick={() => {
                setSelectedStateId(null);
                setSelectedLgaId(null);
              }}
              className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-lg bg-white border border-[#D6D2C9] text-[#141413] font-medium hover:border-[#141413] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>All States</span>
            </button>
            {selectedLga && (
              <>
                <span className="text-[#8A867E]">/</span>
                <button
                  type="button"
                  onClick={() => setSelectedLgaId(null)}
                  className="min-h-[38px] px-3 rounded-lg bg-white border border-[#D6D2C9] text-[#141413] font-medium hover:border-[#141413] cursor-pointer"
                >
                  {selectedState.name}
                </button>
              </>
            )}
          </div>

          <div className="rounded-xl bg-white border border-[#E5E2DC] p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-[#141413]">
                {selectedLga ? `${selectedLga.name} LGA` : `${selectedState.name} State`}
              </h2>
              <p className="text-xs text-[#5C5A55] mt-0.5">
                {selectedLga
                  ? `${selectedState.name} · ${activeLgaZones.length} tracked zone${activeLgaZones.length === 1 ? '' : 's'}`
                  : `${stateLgas.length} LGAs · ${activeStateZones.length} tracked areas`}
              </p>
            </div>
            {(() => {
              const s = stateSummaries[selectedState.id];
              const pct = s && s.reporting > 0 ? Math.round((s.on / s.reporting) * 100) : null;
              return (
                <div className="text-right">
                  <div className="text-lg font-bold font-mono-num text-[#0F7A4D]">
                    {pct !== null ? `${pct}% light on` : 'Awaiting reports'}
                  </div>
                  <div className="text-xs text-[#5C5A55]">
                    of reporting areas in {selectedState.name}
                  </div>
                </div>
              );
            })()}
          </div>

          {selectedLga ? (
            <div className="space-y-4">
              {activeLgaZones.length === 0 ? (
                <div className="rounded-xl bg-white border border-[#E5E2DC] p-8 text-center space-y-3">
                  <MapPin className="w-7 h-7 text-[#8A867E] mx-auto" />
                  <h3 className="text-base font-bold text-[#141413]">
                    No reports yet in {selectedLga.name} — be the first
                  </h3>
                  <p className="text-sm text-[#5C5A55] max-w-md mx-auto">
                    Create your neighbourhood or transformer zone in {selectedLga.name} so neighbours can track live light status.
                  </p>
                  <button
                    type="button"
                    onClick={() => setAddingInLgaId(selectedLga.id)}
                    className="inline-flex items-center gap-2 min-h-[42px] px-5 rounded-lg bg-[#0F7A4D] hover:bg-[#0B5D3A] text-white font-semibold text-sm cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add &amp; Report Area</span>
                  </button>
                </div>
              ) : (
                <div className="rounded-xl bg-white border border-[#E5E2DC] divide-y divide-[#EFECE6]">
                  {activeLgaZones.map((zone) => (
                    <button
                      key={zone.id}
                      type="button"
                      onClick={() => onOpenZoneDetail(zone.id)}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#FAF9F6] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#141413] truncate">{zone.name}</div>
                        <div className="text-xs text-[#5C5A55] mt-1 font-mono-num">
                          {formatFreshness(zone.live.updatedAtMs, zone.live.status)} · {zone.live.reporterCount} people
                          {zone.live.scorePublished
                            ? ` · Score ${zone.live.lightScore} (${zone.live.grade})`
                            : ' · Collecting data'}
                          {' · '}Avg rent {formatNaira(zone.avgRentNgn)}/yr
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
              )}

              {activeLgaZones.length > 0 && addingInLgaId !== selectedLga.id && (
                <button
                  type="button"
                  onClick={() => setAddingInLgaId(selectedLga.id)}
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-lg border border-[#D6D2C9] bg-white text-sm font-semibold text-[#141413] hover:border-[#141413] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add another neighbourhood in {selectedLga.name}</span>
                </button>
              )}

              {addingInLgaId === selectedLga.id && (
                <form
                  onSubmit={handleCreateSubmit}
                  className="rounded-xl bg-white border border-[#0F7A4D] p-5 space-y-4"
                >
                  <h4 className="text-sm font-bold text-[#141413]">
                    New Area in {selectedLga.name}, {selectedState.name}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Neighbourhood or bus stop name"
                      className="min-h-[42px] px-3.5 rounded-lg bg-[#FAF9F6] border border-[#D6D2C9] text-sm text-[#141413]"
                    />
                    <input
                      type="number"
                      min={50000}
                      step={50000}
                      value={newRent}
                      onChange={(e) => setNewRent(e.target.value)}
                      placeholder="Typical annual rent (₦)"
                      className="min-h-[42px] px-3.5 rounded-lg bg-[#FAF9F6] border border-[#D6D2C9] text-sm font-mono-num text-[#141413]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setNewPower('on')}
                      className={`min-h-[42px] px-4 rounded-lg text-sm font-semibold border cursor-pointer ${
                        newPower === 'on'
                          ? 'bg-[#0F7A4D] text-white border-[#0F7A4D]'
                          : 'bg-white border-[#D6D2C9] text-[#5C5A55]'
                      }`}
                    >
                      Light Dey Now
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewPower('off')}
                      className={`min-h-[42px] px-4 rounded-lg text-sm font-semibold border cursor-pointer ${
                        newPower === 'off'
                          ? 'bg-[#C81E1E] text-white border-[#C81E1E]'
                          : 'bg-white border-[#D6D2C9] text-[#5C5A55]'
                      }`}
                    >
                      No Light Now
                    </button>
                    {newPower === 'off' && (
                      <select
                        aria-label="How long has there been no light?"
                        value={newOutage}
                        onChange={(e) => setNewOutage(e.target.value as OutageDuration)}
                        className="min-h-[42px] px-3 rounded-lg bg-white border border-[#D6D2C9] text-sm text-[#141413]"
                      >
                        {OUTAGE_DURATION_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            No light: {opt.label}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="submit"
                      className="min-h-[42px] px-5 rounded-lg bg-[#141413] hover:bg-[#2A2A27] text-white font-semibold text-sm ml-auto cursor-pointer"
                    >
                      Create &amp; Report
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-[#E5E2DC] border border-[#E5E2DC] rounded-xl overflow-hidden">
              {stateLgas.map((lga) => {
                const lgaZones = zones.filter((z) => z.lgaId === lga.id);
                const onCount = lgaZones.filter((z) => z.live.status === 'on').length;
                return (
                  <button
                    key={lga.id}
                    type="button"
                    onClick={() => setSelectedLgaId(lga.id)}
                    className="min-h-[70px] p-4 bg-white hover:bg-[#FAF9F6] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#141413] truncate">{lga.name}</div>
                      <div className="text-xs text-[#5C5A55] mt-0.5 font-mono-num">
                        {lgaZones.length > 0
                          ? `${lgaZones.length} area${lgaZones.length > 1 ? 's' : ''} · ${onCount} with light`
                          : 'No reports yet — be first'}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#8A867E] shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* All 37 States Directory Grid */}
      {!searchResults && !selectedState && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-[#E5E2DC] border border-[#E5E2DC] rounded-xl overflow-hidden">
          {NIGERIA_STATES.map((state) => {
            const summary = stateSummaries[state.id];
            const pct =
              summary && summary.reporting > 0
                ? Math.round((summary.on / summary.reporting) * 100)
                : null;
            return (
              <button
                key={state.id}
                type="button"
                onClick={() => {
                  setSelectedStateId(state.id);
                  setSelectedLgaId(null);
                }}
                className="min-h-[76px] p-4 bg-white hover:bg-[#FAF9F6] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-base font-bold text-[#141413] truncate">{state.name}</div>
                  <div className="text-xs text-[#5C5A55] mt-0.5 font-mono-num">
                    {state.lgas.length} LGAs · {state.region}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  {pct !== null ? (
                    <div className="text-sm font-bold font-mono-num text-[#0F7A4D]">{pct}% on</div>
                  ) : (
                    <div className="text-xs text-[#8A867E]">Open LGAs</div>
                  )}
                  <div className="text-[11px] text-[#8A867E] font-mono-num">
                    {summary ? `${summary.total} area${summary.total > 1 ? 's' : ''}` : '0 areas'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
