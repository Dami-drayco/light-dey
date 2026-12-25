import React, { useState } from 'react';
import { Compass, Loader2, Lock, MapPin, X } from 'lucide-react';
import { findNearestZone, GPS_ZONE_SNAP_RADIUS_KM } from '../lib/powerEngine';
import {
  reverseGeocodeCoords,
  ReverseGeocodeMatch,
} from '../lib/reverseGeocode';
import { ZoneWithStatus } from '../types/lightdey';

interface LocationGateSheetProps {
  open: boolean;
  zones: ZoneWithStatus[];
  /** True when opened from a locked report button (explains the lock). */
  fromReportTap?: boolean;
  onClose: () => void;
  onSelectZone: (zoneId: string, zone?: ZoneWithStatus, how?: 'gps' | 'manual') => void;
  /** Opens the area picker; carries GPS coords + detected State/LGA
   *  when GPS succeeded but no existing area is near. */
  onPickManually: (gps?: {
    lat: number;
    lng: number;
    match: ReverseGeocodeMatch | null;
  }) => void;
}

/**
 * Location-first gate: browsing stays open, reporting unlocks only after
 * the user's exact area is secured by GPS (auto-select only within the
 * 0.8 km snap radius — never snap from kilometres away) or picked
 * manually. Exact coordinates stay on the device; only the area is set.
 */
export const LocationGateSheet: React.FC<LocationGateSheetProps> = ({
  open,
  zones,
  fromReportTap,
  onClose,
  onSelectZone,
  onPickManually,
}) => {
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [farZone, setFarZone] = useState<{ zone: ZoneWithStatus; distanceKm: number } | null>(null);
  const [detectedGps, setDetectedGps] = useState<{
    lat: number;
    lng: number;
    match: ReverseGeocodeMatch | null;
  } | null>(null);

  if (!open) return null;

  const handleAllowLocation = () => {
    if (!navigator.geolocation) {
      setErrorText('Location is unavailable on this browser. Pick your area manually to unlock reporting.');
      return;
    }
    setLoading(true);
    setErrorText(null);
    setFarZone(null);
    setDetectedGps(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const nearest = findNearestZone(latitude, longitude, zones, 25);
        if (nearest && nearest.distanceKm <= GPS_ZONE_SNAP_RADIUS_KM) {
          setLoading(false);
          onSelectZone(nearest.zone.id, nearest.zone, 'gps');
          onClose();
          return;
        }
        // Exact location secured, no existing area here — do not snap
        // to a far area. Reverse-geocode to State/LGA (single Nominatim
        // request for this explicit tap; exact coords are not stored)
        // and hand it to the picker so dropdowns are pre-filled.
        const match = await reverseGeocodeCoords(latitude, longitude);
        setLoading(false);
        setDetectedGps({ lat: latitude, lng: longitude, match });
        if (nearest) setFarZone(nearest);
        setErrorText(
          match?.lgaId
            ? `Location found in ${match.detectedLabel}. No area exists there yet — tap below and name your area to unlock reporting.`
            : match
              ? `Location found in ${match.stateName}. Tap below, pick your LGA and name your area to unlock reporting.`
              : 'Location found, but no area exists near here yet. Pick your State and LGA manually and name your area to unlock reporting.'
        );
      },
      (err) => {
        setLoading(false);
        setErrorText(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was denied. Reporting stays locked until you pick your area manually below.'
            : 'Could not get your exact location. Pick your area manually below to unlock reporting.'
        );
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 }
    );
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Set your location to report"
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-xl bg-white border border-[#E5E2DC] p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="inline-flex items-center gap-2 rounded-lg bg-[#ECFDF3] border border-[#0F7A4D]/30 px-3 py-1.5 text-xs font-semibold text-[#0F7A4D]">
            <MapPin className="w-4 h-4" />
            <span>Your exact area first</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close location sheet and keep browsing"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#5C5A55] hover:text-[#141413] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2">
          <h2 className="text-2xl font-extrabold text-[#141413] leading-tight">
            Allow location so LightDey shows your exact area
          </h2>
          <p className="text-sm text-[#5C5A55] leading-relaxed">
            {fromReportTap
              ? 'Reporting is locked until your location is set, so reports come from exactly where people are. '
              : 'Browsing is open to everyone. Reporting unlocks once your location is set, so reports come from exactly where people are. '}
            Your precise coordinates stay on your phone — only your area is shared. You can change area later.
          </p>
        </div>

        {errorText && (
          <p className="rounded-lg bg-[#FEF7E6] border border-[#E5B85C] px-3.5 py-2.5 text-xs font-medium text-[#7A4B00]">
            {errorText}
          </p>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleAllowLocation}
            disabled={loading}
            className="w-full min-h-[50px] rounded-lg bg-[#0F7A4D] hover:bg-[#0B5D3A] disabled:opacity-70 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Compass className="w-4 h-4" />}
            <span>{loading ? 'Getting your exact location…' : 'Allow location'}</span>
          </button>

          <button
            type="button"
            onClick={() => onPickManually(detectedGps || undefined)}
            className="w-full min-h-[50px] rounded-lg border border-[#D6D2C9] bg-[#FAF9F6] hover:border-[#141413] text-sm font-semibold text-[#141413] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <MapPin className="w-4 h-4 text-[#0F7A4D]" />
            <span>{detectedGps ? 'Name my area' : 'Pick my area manually'}</span>
          </button>

          {farZone && (
            <button
              type="button"
              onClick={() => {
                onSelectZone(farZone.zone.id, farZone.zone, 'gps');
                onClose();
              }}
              className="w-full min-h-[44px] rounded-lg text-sm font-medium text-[#5C5A55] hover:text-[#141413] cursor-pointer"
            >
              No, I am reporting for {farZone.zone.name} anyway
            </button>
          )}
        </div>

        <p className="flex items-center gap-1.5 text-xs text-[#8A867E]">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>Light Dey / No Light reporting stays locked until your area is set.</span>
        </p>
      </div>
    </div>
  );
};
