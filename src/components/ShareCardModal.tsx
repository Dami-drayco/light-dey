import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Share2,
  Smartphone,
  Square,
  X,
} from 'lucide-react';
import {
  buildSocialCaption,
  renderShareCardToDataUrl,
  ShareCardFormat,
  ShareCardVariant,
} from '../lib/shareCardCanvas';
import { LanguageFlavour, ZoneWithStatus } from '../types/lightdey';

interface ShareCardModalProps {
  open: boolean;
  zone: ZoneWithStatus | null;
  allZones: ZoneWithStatus[];
  initialCompareZone?: ZoneWithStatus | null;
  initialVariant?: ShareCardVariant;
  flavour: LanguageFlavour;
  onClose: () => void;
  onToast: (msg: string, tone?: 'success' | 'info' | 'warn') => void;
}

export const ShareCardModal: React.FC<ShareCardModalProps> = ({
  open,
  zone,
  allZones,
  initialCompareZone = null,
  initialVariant,
  flavour,
  onClose,
  onToast,
}) => {
  const defaultVariant: ShareCardVariant = useMemo(() => {
    if (initialVariant) return initialVariant;
    if (zone?.live.status === 'off') return 'no-light';
    return 'light-dey';
  }, [initialVariant, zone?.live.status]);

  const [variant, setVariant] = useState<ShareCardVariant>(defaultVariant);
  const [format, setFormat] = useState<ShareCardFormat>('square');
  const [compareZoneId, setCompareZoneId] = useState<string>('');
  const [caption, setCaption] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [cardBlob, setCardBlob] = useState<Blob | null>(null);
  const [targetUrl, setTargetUrl] = useState<string>('');
  const [rendering, setRendering] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);

  const appOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://lightdey.app';

  useEffect(() => {
    if (!open || !zone) return;
    setVariant(defaultVariant);
    if (initialCompareZone && initialCompareZone.id !== zone.id) {
      setCompareZoneId(initialCompareZone.id);
    } else {
      const other =
        allZones.find((z) => z.id !== zone.id && z.live.scorePublished) ||
        allZones.find((z) => z.id !== zone.id);
      setCompareZoneId(other?.id || '');
    }
  }, [open, zone, defaultVariant, initialCompareZone, allZones]);

  const compareZone = useMemo(
    () => allZones.find((z) => z.id === compareZoneId) || null,
    [allZones, compareZoneId]
  );

  useEffect(() => {
    if (!open || !zone) return;
    const nextCaption = buildSocialCaption({
      zone,
      compareZone,
      variant,
      format,
      flavour,
      appOrigin,
    });
    setCaption(nextCaption);
  }, [open, zone, compareZone, variant, format, flavour, appOrigin]);

  useEffect(() => {
    if (!open || !zone) return;
    let cancelled = false;
    setRendering(true);

    renderShareCardToDataUrl({
      zone,
      compareZone,
      variant,
      format,
      flavour,
      appOrigin,
    })
      .then((res) => {
        if (cancelled) return;
        setPreviewUrl(res.dataUrl);
        setCardBlob(res.blob);
        setTargetUrl(res.targetUrl);
        setRendering(false);
      })
      .catch((err) => {
        if (cancelled) return;
        console.warn('Share card render warning:', err);
        setRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, zone, compareZone, variant, format, flavour, appOrigin]);

  if (!open || !zone) return null;

  const fileName = `lightdey-${zone.id}-${variant}-${format}.png`;

  const triggerDownload = () => {
    if (!previewUrl) return;
    const link = document.createElement('a');
    link.href = previewUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onToast('Report card PNG downloaded', 'success');
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      setCopiedCaption(true);
      setTimeout(() => setCopiedCaption(false), 2000);
      onToast('Copied caption & area link', 'success');
    } catch {
      onToast('Select and copy the caption below', 'info');
    }
  };

  const handleNativeShare = async () => {
    if (!cardBlob) return;
    const file = new File([cardBlob], fileName, { type: 'image/png' });

    if (navigator.share) {
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `LightDey — ${zone.name}`,
            text: caption,
            files: [file],
          });
          onToast('Shared graphic card!', 'success');
          return;
        }
        await navigator.share({
          title: `LightDey — ${zone.name}`,
          text: caption,
          url: targetUrl,
        });
        triggerDownload();
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }

    triggerDownload();
    try {
      await navigator.clipboard.writeText(caption);
      onToast('Card downloaded & caption copied — ready to post!', 'success');
    } catch {
      onToast('Card image downloaded — paste caption to post!', 'success');
    }
  };

  const variants: { id: ShareCardVariant; label: string }[] = [
    { id: 'light-dey', label: 'Light Dey Flex' },
    { id: 'no-light', label: 'No Light' },
    { id: 'score-reveal', label: 'Light Score' },
    { id: 'comparison', label: 'Area vs Area' },
  ];

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(caption)}`;
  const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(caption)}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
      <div className="w-full sm:max-w-3xl max-h-[94vh] flex flex-col rounded-t-2xl sm:rounded-xl bg-[#FAF9F6] border border-[#E5E2DC] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-white border-b border-[#E5E2DC]">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[#141413] truncate">Share Report Card</h2>
            <p className="text-xs text-[#5C5A55] truncate">
              {zone.name} · {zone.stateName} · Includes QR &amp; live area link
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share card modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#5C5A55] hover:text-[#141413] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Left: Card Variant, Format, Preview */}
          <div className="md:col-span-7 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-lg bg-white border border-[#E5E2DC]">
              {variants.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVariant(v.id)}
                  className={`min-h-[36px] px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    variant === v.id
                      ? 'bg-[#141413] text-white'
                      : 'text-[#5C5A55] hover:text-[#141413]'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>

            {variant === 'comparison' && (
              <div>
                <label className="block text-xs font-medium text-[#5C5A55] mb-1">
                  Compare {zone.name} against
                </label>
                <select
                  value={compareZoneId}
                  onChange={(e) => setCompareZoneId(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg bg-white border border-[#D6D2C9] text-sm text-[#141413]"
                >
                  {allZones
                    .filter((z) => z.id !== zone.id)
                    .map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name} ({z.stateName})
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-[#5C5A55]">Card format</span>
              <div className="inline-flex p-1 rounded-lg bg-white border border-[#E5E2DC]">
                <button
                  type="button"
                  onClick={() => setFormat('square')}
                  className={`min-h-[34px] px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    format === 'square' ? 'bg-[#141413] text-white' : 'text-[#5C5A55]'
                  }`}
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>1:1 X / WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('story')}
                  className={`min-h-[34px] px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    format === 'story' ? 'bg-[#141413] text-white' : 'text-[#5C5A55]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>9:16 Status / IG</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-[#ECE9E2] border border-[#D6D2C9] p-3 flex items-center justify-center min-h-[280px]">
              {rendering && !previewUrl ? (
                <div className="flex flex-col items-center gap-2 text-[#5C5A55] py-12">
                  <Loader2 className="w-6 h-6 animate-spin text-[#0F7A4D]" />
                  <span className="text-xs">Rendering share card…</span>
                </div>
              ) : previewUrl ? (
                <img
                  src={previewUrl}
                  alt={`LightDey shareable report card for ${zone.name}`}
                  className={`rounded-lg shadow-md object-contain ${
                    format === 'story' ? 'max-h-[420px] w-auto' : 'w-full max-w-[380px] h-auto'
                  }`}
                />
              ) : null}
            </div>
          </div>

          {/* Right: Caption, Share Actions, Direct Links */}
          <div className="md:col-span-5 space-y-4">
            <div className="rounded-xl bg-white border border-[#E5E2DC] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="share-caption-input"
                  className="text-xs font-bold text-[#141413]"
                >
                  Ready-to-post caption
                </label>
                <button
                  type="button"
                  onClick={handleCopyCaption}
                  className="text-xs font-semibold text-[#0F7A4D] inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedCaption ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCaption ? 'Copied' : 'Copy text'}</span>
                </button>
              </div>
              <textarea
                id="share-caption-input"
                rows={4}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                className="w-full p-3 rounded-lg bg-[#FAF9F6] border border-[#D6D2C9] text-xs leading-relaxed text-[#141413] focus:outline-none focus:border-[#0F7A4D]"
              />
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={!cardBlob || rendering}
                onClick={handleNativeShare}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#0F7A4D] hover:bg-[#0B5D3A] disabled:opacity-50 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>Share Graphic Card</span>
              </button>

              <button
                type="button"
                disabled={!previewUrl || rendering}
                onClick={triggerDownload}
                className="w-full min-h-[44px] px-4 rounded-lg bg-white border border-[#D6D2C9] text-[#141413] font-semibold text-xs inline-flex items-center justify-center gap-2 hover:border-[#141413] cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download PNG ({format === 'story' ? '1080×1920' : '1080×1080'})</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3 rounded-lg border border-[#0F7A4D]/40 bg-[#ECFDF3] text-[#0F7A4D] font-semibold text-xs inline-flex items-center justify-center gap-1.5"
              >
                <span>WhatsApp</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <a
                href={xHref}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3 rounded-lg border border-[#D6D2C9] bg-white text-[#141413] font-semibold text-xs inline-flex items-center justify-center gap-1.5"
              >
                <span>Post on X</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
