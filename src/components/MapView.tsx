import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { ArrowUpRight, Check, Layers, Lock, MapPin, PowerOff, Share2, X, Zap } from 'lucide-react';
import {
  formatFreshness,
  formatNaira,
  formatStateDuration,
  getStatusActionCopy,
} from '../lib/powerEngine';
import { ShareCardVariant } from '../lib/shareCardCanvas';
import { LanguageFlavour, ReportOptions, ReportSource, ZoneWithStatus } from '../types/lightdey';
import { NoLightDurationPicker, PowerStatusBadge } from './StatusVisuals';

interface MapViewProps {
  zones: ZoneWithStatus[];
  flavour: LanguageFlavour;
  onOpenZoneDetail: (zoneId: string) => void;
  onReport: (zoneId: string, status: 'on' | 'off', source?: ReportSource, options?: ReportOptions) => Promise<boolean>;
  onOpenShareCard: (zoneId: string, variant?: ShareCardVariant) => void;
  reportingLocked?: boolean;
  onReportLocked?: () => void;
}

const CITY_JUMPS = [
  { label: 'All Nigeria', lat: 9.082, lng: 8.6753, zoom: 6 },
  { label: 'Lagos', lat: 6.5244, lng: 3.3992, zoom: 11 },
  { label: 'Abuja', lat: 9.0865, lng: 7.4286, zoom: 11 },
  { label: 'Ibadan', lat: 7.3986, lng: 3.907, zoom: 12 },
  { label: 'Port Harcourt', lat: 4.8296, lng: 7.0112, zoom: 12 },
  { label: 'Kano', lat: 12.0022, lng: 8.5469, zoom: 12 },
];

export const MapView: React.FC<MapViewProps> = ({
  zones,
  flavour,
  onOpenZoneDetail,
  onReport,
  onOpenShareCard,
  reportingLocked,
  onReportLocked,
}) => {
  const guardReport = (fn: () => void) => (reportingLocked ? onReportLocked?.() : fn());
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  // No default selection: opening on zones[0] made every visitor land on
  // the first reported area (Legit Hub). Start neutral, tap a pin to inspect.
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'on' | 'off'>('all');
  const [showOutagePicker, setShowOutagePicker] = useState(false);

  const filteredZones = useMemo(() => {
    if (statusFilter === 'all') return zones;
    return zones.filter((z) => z.live.status === statusFilter);
  }, [zones, statusFilter]);

  const selectedZone = useMemo(
    () => zones.find((z) => z.id === selectedZoneId) || null,
    [zones, selectedZoneId]
  );

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      // Open on all of Nigeria, not one reported area.
      center: [9.082, 8.6753],
      zoom: 6,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    // Free keyless tiles only — no API key anywhere. Do NOT use CARTO
    // basemaps: since 2026 they return "API KEY REQUIRED" placeholder
    // tiles that load successfully, so tileerror never fires and the
    // map looks broken. OpenStreetMap primary, OSM Germany mirror and
    // Esri World Street Map as fallbacks — all free, no key.
    const tileSources = [
      {
        url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        attribution: '&copy; OpenStreetMap contributors',
        subdomains: undefined as string | undefined,
        maxZoom: 19,
      },
      {
        url: 'https://tile.openstreetmap.de/{z}/{x}/{y}.png',
        attribution: '&copy; OpenStreetMap contributors',
        subdomains: undefined as string | undefined,
        maxZoom: 19,
      },
      {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        attribution: 'Tiles &copy; Esri',
        subdomains: undefined as string | undefined,
        maxZoom: 18,
      },
    ];
    let sourceIndex = 0;
    let tileErrors = 0;
    let tilesLoaded = false;
    let loadTimer: number | undefined;
    const addTiles = () => {
      const src = tileSources[sourceIndex];
      const layer = L.tileLayer(src.url, {
        attribution: src.attribution,
        subdomains: src.subdomains ?? 'abc',
        maxZoom: src.maxZoom,
        keepBuffer: 4,
        updateWhenIdle: false,
      });
      const swapToNext = () => {
        if (sourceIndex >= tileSources.length - 1) return;
        sourceIndex += 1;
        tileErrors = 0;
        tilesLoaded = false;
        map.removeLayer(layer);
        addTiles();
      };
      layer.on('tileerror', () => {
        tileErrors += 1;
        // A few failed tiles can be transient; a run of them means this
        // CDN is unreachable here — swap to the next free source.
        if (tileErrors >= 4) swapToNext();
      });
      layer.on('tileload', () => {
        tileErrors = 0;
        tilesLoaded = true;
        window.clearTimeout(loadTimer);
      });
      layer.addTo(map);
      // If no tile arrives at all within 7s, this source is hanging on
      // the user's network — move on instead of showing a blank map.
      window.clearTimeout(loadTimer);
      loadTimer = window.setTimeout(() => {
        if (!tilesLoaded) swapToNext();
      }, 7000);
    };
    addTiles();

    // Container may have been sized after mount (lazy chunk / tab switch):
    // without this Leaflet can render a blank/grey map.
    const sizeTimer = window.setTimeout(() => map.invalidateSize(), 150);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersLayerRef.current = layerGroup;

    // Stay on the all-Nigeria view. Fitting bounds to reported zones made
    // every visitor open zoomed into the first area (Legit Hub).

    return () => {
      window.clearTimeout(sizeTimer);
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    for (const zone of filteredZones) {
      const color =
        zone.live.status === 'on'
          ? '#0F7A4D'
          : zone.live.status === 'off'
          ? '#C81E1E'
          : '#6B6860';
      const isSelected = zone.id === selectedZoneId;

      const marker = L.circleMarker([zone.centreLat, zone.centreLng], {
        radius: isSelected ? 13 : 9,
        color: isSelected ? '#141413' : '#FFFFFF',
        weight: isSelected ? 3 : 2,
        fillColor: color,
        fillOpacity: 0.94,
      });

      marker.bindTooltip(
        `${zone.name} (${zone.live.status === 'on' ? 'Light Dey' : zone.live.status === 'off' ? 'No Light' : 'Unknown'})`,
        { direction: 'top', offset: [0, -8] }
      );

      marker.on('click', () => {
        setSelectedZoneId(zone.id);
        mapRef.current?.panTo([zone.centreLat, zone.centreLng], { animate: true });
      });

      marker.addTo(layer);
    }
  }, [filteredZones, selectedZoneId]);

  const handleJump = (lat: number, lng: number, zoom: number) => {
    mapRef.current?.setView([lat, lng], zoom, { animate: true });
  };

  const counts = useMemo(
    () => ({
      on: zones.filter((z) => z.live.status === 'on').length,
      off: zones.filter((z) => z.live.status === 'off').length,
      unknown: zones.filter((z) => z.live.status === 'unknown').length,
    }),
    [zones]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#141413]">Live Power Map</h1>
          <p className="text-xs text-[#5C5A55] font-mono-num">
            {zones.length} area{zones.length === 1 ? '' : 's'} · {counts.on} Light Dey · {counts.off} No Light · {counts.unknown} Unknown
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-white border border-[#E5E2DC]">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'on', label: 'Light Dey' },
              { id: 'off', label: 'No Light' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`min-h-[34px] px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === f.id
                  ? 'bg-[#141413] text-white'
                  : 'text-[#5C5A55] hover:text-[#141413]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quick City Jump Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {CITY_JUMPS.map((city) => (
          <button
            key={city.label}
            type="button"
            onClick={() => handleJump(city.lat, city.lng, city.zoom)}
            className="min-h-[36px] px-3.5 rounded-lg bg-white border border-[#D6D2C9] hover:border-[#141413] text-xs font-semibold text-[#141413] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {city.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Map Canvas */}
        <div className="lg:col-span-8 relative rounded-xl overflow-hidden border border-[#D6D2C9] h-[440px] sm:h-[520px]">
          <div ref={mapContainerRef} className="w-full h-full z-10" />

          <div className="absolute top-3 left-3 z-20 rounded-lg bg-white/95 border border-[#D6D2C9] px-3 py-1.5 flex items-center gap-3 text-xs font-medium text-[#141413] shadow-sm">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0F7A4D]" />
              Light Dey
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#C81E1E]" />
              No Light
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#6B6860]" />
              Unknown
            </span>
          </div>
        </div>

        {/* Selected Zone Inspector */}
        <div className="lg:col-span-4 flex flex-col">
          {selectedZone ? (
            <div className="rounded-xl bg-white border border-[#E5E2DC] p-5 space-y-4 flex-1 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-[#5C5A55]">
                      {selectedZone.lgaName} · {selectedZone.stateName}
                    </div>
                    <h2 className="text-lg font-bold text-[#141413] mt-0.5">
                      {selectedZone.name}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedZoneId(null)}
                    aria-label="Clear selected area"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#8A867E] hover:text-[#141413] lg:hidden cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="py-1 space-y-1">
                  <PowerStatusBadge
                    status={selectedZone.live.status}
                    flavour={flavour}
                    size="lg"
                    freshnessTier={selectedZone.live.freshnessTier}
                    updatedAtMs={selectedZone.live.updatedAtMs}
                  />
                  {(() => {
                    const dur = formatStateDuration(
                      selectedZone.live.status,
                      selectedZone.live.stateSinceMs,
                      flavour
                    );
                    if (dur && selectedZone.live.freshnessTier !== 'stale') {
                      return (
                        <p className="text-xs font-semibold text-[#0F7A4D] font-mono-num">
                          {dur}
                        </p>
                      );
                    }
                    return null;
                  })()}
                  <p className="text-xs font-mono-num text-[#5C5A55]">
                    {formatFreshness(selectedZone.live.updatedAtMs, selectedZone.live.status)}
                    {selectedZone.live.freshnessTier !== 'stale'
                      ? ` · ${selectedZone.live.reporterCount} people`
                      : ''}
                  </p>
                </div>

                <div className="grid grid-cols-2 divide-x divide-[#EFECE6] border-y border-[#EFECE6] py-3 text-xs">
                  <div className="pr-3">
                    <div className="text-[#5C5A55]">Avg Light</div>
                    <div className="text-sm font-bold font-mono-num text-[#141413] mt-0.5">
                      {selectedZone.live.avgHoursPerDay.toFixed(1)} hrs/day
                    </div>
                  </div>
                  <div className="pl-3">
                    <div className="text-[#5C5A55]">Light Score</div>
                    <div className="text-sm font-bold font-mono-num text-[#141413] mt-0.5">
                      {selectedZone.live.scorePublished
                        ? `${selectedZone.live.lightScore}/100 (${selectedZone.live.grade})`
                        : 'Collecting data'}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-[#5C5A55] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" />
                  <span>Typical rent: {formatNaira(selectedZone.avgRentNgn)}/yr</span>
                </div>
              </div>

              <div className="space-y-2.5 pt-2">
                {selectedZone.live.status !== 'unknown' &&
                  (selectedZone.live.freshnessTier === 'aging' ||
                    selectedZone.live.freshnessTier === 'stale') && (
                    <button
                      type="button"
                      onClick={() =>
                        guardReport(() =>
                          onReport(
                            selectedZone.id,
                            selectedZone.live.status === 'on' ? 'on' : 'off',
                            'confirm'
                          )
                        )
                      }
                      className="w-full min-h-[42px] px-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FEF7E6] border border-[#D97706] text-[#7A4B00] font-semibold text-xs cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>
                        {selectedZone.live.status === 'on'
                          ? getStatusActionCopy(flavour).stillOnBtn
                          : getStatusActionCopy(flavour).stillOffBtn}
                      </span>
                    </button>
                  )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => guardReport(() => onReport(selectedZone.id, 'on', 'manual'))}
                    className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F7A4D] hover:bg-[#0B5D3A] text-white font-semibold text-xs cursor-pointer ${reportingLocked ? 'opacity-60' : ''}`}
                  >
                    {reportingLocked ? <Lock className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
                    <span>Light Dey</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => guardReport(() => setShowOutagePicker((v) => !v))}
                    className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#C81E1E] hover:bg-[#A61717] text-white font-semibold text-xs cursor-pointer ${reportingLocked ? 'opacity-60' : ''}`}
                  >
                    {reportingLocked ? <Lock className="w-4 h-4" /> : <PowerOff className="w-4 h-4" />}
                    <span>No Light</span>
                  </button>
                </div>

                {showOutagePicker && (
                  <NoLightDurationPicker
                    onCancel={() => setShowOutagePicker(false)}
                    onPick={(outageDuration) => {
                      setShowOutagePicker(false);
                      onReport(selectedZone.id, 'off', 'manual', { outageDuration });
                    }}
                  />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenZoneDetail(selectedZone.id)}
                    className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#141413] hover:bg-[#2A2A27] text-white font-semibold text-sm cursor-pointer"
                  >
                    <span>Area details</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenShareCard(
                        selectedZone.id,
                        selectedZone.live.status === 'off' ? 'no-light' : 'light-dey'
                      )
                    }
                    aria-label="Share graphic card"
                    className="min-h-[42px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D6D2C9] bg-[#FAF9F6] text-[#141413] hover:border-[#141413] font-semibold text-xs cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Share</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-white border border-[#E5E2DC] p-6 flex flex-col items-center justify-center text-center flex-1 space-y-2">
              <MapPin className="w-7 h-7 text-[#8A867E]" />
              <div className="text-sm font-bold text-[#141413]">Tap any coloured pin</div>
              <p className="text-xs text-[#5C5A55]">
                Inspect live status, Light Score, and recent reports for that zone.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
