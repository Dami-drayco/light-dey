import QRCode from 'qrcode';
import {
  buildRentComparisonInsight,
  formatFreshness,
  formatNaira,
} from './powerEngine';
import { LanguageFlavour, ZoneWithStatus } from '../types/lightdey';

export type ShareCardFormat = 'square' | 'story';
export type ShareCardVariant = 'light-dey' | 'no-light' | 'score-reveal' | 'comparison';

export interface ShareCardOptions {
  zone: ZoneWithStatus;
  compareZone?: ZoneWithStatus | null;
  variant: ShareCardVariant;
  format: ShareCardFormat;
  flavour: LanguageFlavour;
  appOrigin: string;
  nowMs?: number;
}

export function getShareTargetUrl(
  zone: ZoneWithStatus,
  variant: ShareCardVariant,
  appOrigin: string,
  compareZone?: ZoneWithStatus | null
): string {
  const cleanOrigin = appOrigin.replace(/\/+$/, '');
  if (variant === 'comparison' && compareZone) {
    return `${cleanOrigin}/?compare=${encodeURIComponent(zone.id)},${encodeURIComponent(compareZone.id)}`;
  }
  return `${cleanOrigin}/?zone=${encodeURIComponent(zone.id)}`;
}

export function formatShortDuration(
  stateSinceMs: number,
  updatedAtMs: number,
  status: ZoneWithStatus['live']['status'],
  nowMs = Date.now()
): string {
  if (status === 'unknown') return 'Awaiting fresh neighbourhood report';
  const anchor = stateSinceMs && stateSinceMs < nowMs ? stateSinceMs : updatedAtMs;
  const diffMins = Math.max(1, Math.floor((nowMs - anchor) / 60000));

  if (diffMins < 60) {
    return `since ${diffMins} min${diffMins === 1 ? '' : 's'} ago`;
  }
  const totalHrs = Math.floor(diffMins / 60);
  const days = Math.floor(totalHrs / 24);
  const remHrs = totalHrs % 24;

  const sinceDate = new Date(anchor);
  const timeStr = sinceDate
    .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
    .toLowerCase()
    .replace(' ', '');

  if (days >= 1) {
    return `for ${days} day${days === 1 ? '' : 's'}${remHrs > 0 ? ` ${remHrs} hr${remHrs === 1 ? '' : 's'}` : ''}`;
  }
  if (totalHrs >= 2) {
    return `for ${totalHrs} hrs · since ${timeStr}`;
  }
  return `since ${timeStr}`;
}

export function buildSocialCaption(options: ShareCardOptions): string {
  const { zone, compareZone, variant, appOrigin } = options;
  const nowMs = options.nowMs ?? Date.now();
  const url = getShareTargetUrl(zone, variant, appOrigin, compareZone);
  const dur = formatShortDuration(zone.live.stateSinceMs, zone.live.updatedAtMs, zone.live.status, nowMs);

  if (variant === 'comparison' && compareZone) {
    const scoreA = zone.live.scorePublished ? `${zone.live.lightScore}/100 (${zone.live.grade})` : `${zone.live.avgHoursPerDay.toFixed(1)}h/day`;
    const scoreB = compareZone.live.scorePublished ? `${compareZone.live.lightScore}/100 (${compareZone.live.grade})` : `${compareZone.live.avgHoursPerDay.toFixed(1)}h/day`;
    return `${zone.name} (${scoreA}) vs ${compareZone.name} (${scoreB}) ⚡ Compare NEPA reliability before renting 👇\n${url}\n#LightDey #NEPA #RentInNigeria`;
  }

  if (variant === 'score-reveal') {
    if (zone.live.scorePublished) {
      return `${zone.name} Light Score: ${zone.live.lightScore}/100 (Grade ${zone.live.grade}) · ${zone.live.avgHoursPerDay.toFixed(1)} hrs/day avg ⚡ Check any area before you rent 👇\n${url}\n#LightDey #NEPA #NigeriaRent`;
    }
    return `${zone.name} (${zone.stateName}) averages ${zone.live.avgHoursPerDay.toFixed(1)} hrs/day ⚡ Help unlock its official Area Light Score 👇\n${url}\n#LightDey #NEPA`;
  }

  if (variant === 'no-light') {
    const outageText = zone.live.status === 'off' ? ` ${dur}` : ' right now';
    return `No light for ${zone.name} (${zone.stateName})! 🔴 Out${outageText}. Check live feeder updates in your area 👇\n${url}\n#LightDey #NEPA #NoLight`;
  }

  const streakText = zone.live.status === 'on' ? ` ${dur}` : ' right now';
  return `Light dey for ${zone.name}! 🟢 Steady ${streakText}. Check your area live 👇\n${url}\n#LightDey #NEPA`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawLightningBolt(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.translate(x, y);
  const scale = size / 24;
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(13, 2);
  ctx.lineTo(4, 14);
  ctx.lineTo(11.5, 14);
  ctx.lineTo(10.5, 22);
  ctx.lineTo(20, 10);
  ctx.lineTo(12.5, 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    // Remaining words if we hit maxLines
    const usedWordCount = lines.join(' ').split(/\s+/).filter(Boolean).length;
    const remainder = words.slice(usedWordCount).join(' ');
    let finalLine = remainder || current;
    while (finalLine.length > 4 && ctx.measureText(finalLine + '…').width > maxWidth && ctx.measureText(finalLine).width > maxWidth) {
      finalLine = finalLine.slice(0, -1);
    }
    if (finalLine !== remainder && ctx.measureText(remainder).width > maxWidth) {
      finalLine = `${finalLine.trimEnd()}…`;
    }
    lines.push(finalLine);
  }
  return lines;
}

export async function renderShareCardToDataUrl(
  options: ShareCardOptions
): Promise<{ dataUrl: string; blob: Blob; targetUrl: string }> {
  const { zone, compareZone, variant, format, flavour, appOrigin } = options;
  const nowMs = options.nowMs ?? Date.now();
  const isStory = format === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1080;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  const targetUrl = getShareTargetUrl(zone, variant, appOrigin, compareZone);

  // Palette per card variant
  const theme =
    variant === 'light-dey'
      ? {
          accent: '#10B981',
          accentSoft: 'rgba(16, 185, 129, 0.22)',
          accentGlow: 'rgba(16, 185, 129, 0.34)',
          border: 'rgba(16, 185, 129, 0.45)',
          pillText: '#34D399',
        }
      : variant === 'no-light'
      ? {
          accent: '#EF4444',
          accentSoft: 'rgba(239, 68, 68, 0.22)',
          accentGlow: 'rgba(239, 68, 68, 0.34)',
          border: 'rgba(239, 68, 68, 0.45)',
          pillText: '#F87171',
        }
      : variant === 'score-reveal'
      ? {
          accent: '#F59E0B',
          accentSoft: 'rgba(245, 158, 11, 0.20)',
          accentGlow: 'rgba(245, 158, 11, 0.30)',
          border: 'rgba(245, 158, 11, 0.48)',
          pillText: '#FBBF24',
        }
      : {
          accent: '#F59E0B',
          accentSoft: 'rgba(16, 185, 129, 0.16)',
          accentGlow: 'rgba(245, 158, 11, 0.28)',
          border: 'rgba(245, 158, 11, 0.45)',
          pillText: '#FBBF24',
        };

  // 1. Deep Dark Background
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#070A0F');
  bgGrad.addColorStop(0.55, '#0B1018');
  bgGrad.addColorStop(1, '#080C12');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural grid lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
  ctx.lineWidth = 1;
  for (let gx = 72; gx < width; gx += 72) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = 72; gy < height; gy += 72) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }

  // Atmospheric Glow
  const glowCenterY = isStory ? height * 0.40 : height * 0.42;
  const radial = ctx.createRadialGradient(width * 0.5, glowCenterY, 40, width * 0.5, glowCenterY, isStory ? 620 : 480);
  radial.addColorStop(0, theme.accentGlow);
  radial.addColorStop(0.45, theme.accentSoft);
  radial.addColorStop(1, 'rgba(11, 15, 20, 0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, width, height);

  // Secondary subtle corner glow
  const secGlow = ctx.createRadialGradient(width * 0.85, height * 0.14, 10, width * 0.85, height * 0.14, 340);
  secGlow.addColorStop(0, 'rgba(245, 158, 11, 0.14)');
  secGlow.addColorStop(1, 'rgba(11, 15, 20, 0)');
  ctx.fillStyle = secGlow;
  ctx.fillRect(0, 0, width, height);

  // Outer Frame
  const pad = 56;
  drawRoundedRect(ctx, 28, 28, width - 56, height - 56, 36);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 2. Top Branding Header
  drawRoundedRect(ctx, pad, pad + 6, 48, 48, 14);
  ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawLightningBolt(ctx, pad + 10, pad + 16, 28, '#F59E0B');

  ctx.font = '800 34px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#F8FAFC';
  ctx.textBaseline = 'top';
  ctx.fillText('LightDey', pad + 64, pad + 4);

  ctx.font = '600 17px "JetBrains Mono", monospace';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('LIVE NIGERIA POWER TRACKER', pad + 64, pad + 43);

  // Top-right timestamp
  const dateObj = new Date(nowMs);
  const stampDate = dateObj.toLocaleDateString('en-NG', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const stampTime = dateObj.toLocaleTimeString('en-NG', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  ctx.textAlign = 'right';
  ctx.font = '600 20px "JetBrains Mono", monospace';
  ctx.fillStyle = '#CBD5E1';
  ctx.fillText(`${stampDate} · ${stampTime}`, width - pad, pad + 18);
  ctx.textAlign = 'left';

  // Hairline divider
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad, pad + 82);
  ctx.lineTo(width - pad, pad + 82);
  ctx.stroke();

  // 3. Main Content Zone
  const contentTop = isStory ? 210 : 172;
  const footerHeight = isStory ? 265 : 225;
  const footerTop = height - pad - footerHeight;
  const contentBottom = footerTop - 36;

  if (variant === 'comparison' && compareZone) {
    // === AREA-VS-AREA COMPARISON CARD ===
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillStyle = '#FBBF24';
    ctx.fillText('AREA VS AREA · RENT & LIGHT CHECK', pad, contentTop);

    ctx.font = '800 56px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Where light steady pass?', pad, contentTop + 38);

    const cardTop = contentTop + (isStory ? 150 : 122);
    const insightHeight = isStory ? 210 : 148;
    const cardsHeight = contentBottom - cardTop - insightHeight - 28;

    const pairs = [zone, compareZone];
    if (isStory) {
      // Vertical stack for 9:16 stories
      const boxH = Math.floor((cardsHeight - 28) / 2);
      pairs.forEach((item, idx) => {
        const y = cardTop + idx * (boxH + 28);
        drawComparisonBox(ctx, pad, y, width - pad * 2, boxH, item, idx === 0);
      });
    } else {
      // Side-by-side 2 columns for 1:1 square
      const colW = Math.floor((width - pad * 2 - 28) / 2);
      pairs.forEach((item, idx) => {
        const x = pad + idx * (colW + 28);
        drawComparisonBox(ctx, x, cardTop, colW, cardsHeight, item, idx === 0);
      });
    }

    // Insight strip at bottom of comparison body
    const insightY = cardTop + cardsHeight + 28;
    drawRoundedRect(ctx, pad, insightY, width - pad * 2, insightHeight, 24);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.10)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.38)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const insightText = buildRentComparisonInsight(zone, compareZone);
    ctx.font = isStory ? '600 27px "Plus Jakarta Sans", system-ui, sans-serif' : '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#FDE68A';
    const insightLines = wrapTextLines(ctx, insightText, width - pad * 2 - 64, 3);
    insightLines.forEach((ln, i) => {
      ctx.fillText(ln, pad + 32, insightY + 28 + i * (isStory ? 40 : 34));
    });
  } else {
    // === SINGLE AREA CARD (light-dey | no-light | score-reveal) ===
    // Area Location & Name
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(`${zone.lgaName.toUpperCase()} · ${zone.stateName.toUpperCase()}`, pad, contentTop);

    ctx.font = isStory ? '800 72px "Plus Jakarta Sans", system-ui, sans-serif' : '800 50px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    const nameLines = wrapTextLines(ctx, zone.name, width - pad * 2, 2);
    nameLines.forEach((line, i) => {
      ctx.fillText(line, pad, contentTop + 38 + i * (isStory ? 84 : 60));
    });

    const heroBoxTop = contentTop + (nameLines.length > 1 ? (isStory ? 235 : 178) : (isStory ? 160 : 118));
    const heroBoxHeight = contentBottom - heroBoxTop;

    // Main Glowing Hero Card
    drawRoundedRect(ctx, pad, heroBoxTop, width - pad * 2, heroBoxHeight, 34);
    ctx.fillStyle = 'rgba(19, 25, 34, 0.88)';
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const innerPad = 48;
    const innerX = pad + innerPad;

    if (variant === 'score-reveal') {
      ctx.font = '700 22px "JetBrains Mono", monospace';
      ctx.fillStyle = '#FBBF24';
      ctx.fillText('30-DAY AREA LIGHT SCORE', innerX, heroBoxTop + innerPad);

      if (zone.live.scorePublished) {
        // Big Score + Grade Pill
        ctx.font = isStory ? '800 176px "JetBrains Mono", monospace' : '800 132px "JetBrains Mono", monospace';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(`${zone.live.lightScore}`, innerX, heroBoxTop + innerPad + 54);
        const scoreW = ctx.measureText(`${zone.live.lightScore}`).width;

        ctx.font = isStory ? '700 44px "JetBrains Mono", monospace' : '700 36px "JetBrains Mono", monospace';
        ctx.fillStyle = '#64748B';
        ctx.fillText('/100', innerX + scoreW + 10, heroBoxTop + innerPad + (isStory ? 156 : 122));

        // Grade Box on Right
        const gradeBoxSize = isStory ? 176 : 138;
        const gradeX = width - pad - innerPad - gradeBoxSize;
        const gradeY = heroBoxTop + innerPad + 48;
        const gradeColor =
          zone.live.grade === 'A' || zone.live.grade === 'B'
            ? '#10B981'
            : zone.live.grade === 'C'
            ? '#F59E0B'
            : '#EF4444';
        drawRoundedRect(ctx, gradeX, gradeY, gradeBoxSize, gradeBoxSize, 28);
        ctx.fillStyle = `${gradeColor}26`;
        ctx.fill();
        ctx.strokeStyle = gradeColor;
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.font = '700 18px "JetBrains Mono", monospace';
        ctx.fillStyle = gradeColor;
        ctx.fillText('GRADE', gradeX + gradeBoxSize / 2, gradeY + 20);
        ctx.font = isStory ? '800 92px "Plus Jakarta Sans", system-ui, sans-serif' : '800 72px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(zone.live.grade, gradeX + gradeBoxSize / 2, gradeY + (isStory ? 52 : 42));
        ctx.textAlign = 'left';
      } else {
        ctx.font = isStory ? '800 68px "Plus Jakarta Sans", system-ui, sans-serif' : '800 54px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText('Collecting Score Data', innerX, heroBoxTop + innerPad + 64);
        ctx.font = '600 28px "JetBrains Mono", monospace';
        ctx.fillStyle = '#CBD5E1';
        ctx.fillText(
          `${zone.live.daysHistory}/14 days · ${zone.live.totalReports}/50 reports`,
          innerX,
          heroBoxTop + innerPad + (isStory ? 158 : 140)
        );
      }

      // Live Status Strip (capped above the metrics row, no overlap)
      const scoreMetricsY = heroBoxTop + heroBoxHeight - (isStory ? 270 : 152);
      const statusY = Math.min(heroBoxTop + (isStory ? 330 : 250), scoreMetricsY - 52);
      const isLiveOn = zone.live.status === 'on';
      ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = isLiveOn ? '#34D399' : zone.live.status === 'off' ? '#F87171' : '#94A3B8';
      const liveText =
        zone.live.status === 'on'
          ? `● Live now: LIGHT DEY (${formatShortDuration(zone.live.stateSinceMs, zone.live.updatedAtMs, 'on', nowMs)})`
          : zone.live.status === 'off'
          ? `● Live now: NO LIGHT (${formatShortDuration(zone.live.stateSinceMs, zone.live.updatedAtMs, 'off', nowMs)})`
          : '● Live status: Unknown';
      ctx.fillText(liveText, innerX, statusY);

      // 3-stat metric row at bottom of hero card
      const metricsY = scoreMetricsY;
      const metrics = [
        { label: 'DAILY AVG', value: `${zone.live.avgHoursPerDay.toFixed(1)} hrs/day` },
        { label: 'NIGHT LIGHT', value: `${zone.live.nightAvailabilityPct}%` },
        { label: 'TYPICAL RENT', value: `${formatNaira(zone.avgRentNgn)}/yr` },
      ];
      drawMetricStrip(ctx, innerX, metricsY, width - pad * 2 - innerPad * 2, metrics, isStory);
    } else {
      // LIGHT DEY FLEX or NO LIGHT COMPLAINT
      const isOnVariant = variant === 'light-dey';
      const dotColor = isOnVariant ? '#10B981' : '#EF4444';
      const mainHeadline = isOnVariant
        ? flavour === 'pidgin'
          ? 'LIGHT DEY'
          : 'POWER ON'
        : flavour === 'pidgin'
        ? 'NO LIGHT'
        : 'POWER OFF';

      // Status indicator circle + label
      ctx.beginPath();
      ctx.arc(innerX + 26, heroBoxTop + innerPad + 26, 26, 0, Math.PI * 2);
      ctx.fillStyle = dotColor;
      ctx.fill();
      if (isOnVariant) {
        drawLightningBolt(ctx, innerX + 12, heroBoxTop + innerPad + 12, 28, '#052E16');
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(innerX + 16, heroBoxTop + innerPad + 23, 20, 6);
      }

      ctx.font = '700 22px "JetBrains Mono", monospace';
      ctx.fillStyle = theme.pillText;
      ctx.fillText(
        isOnVariant ? 'CONFIRMED ELECTRICITY SUPPLY' : 'POWER OUTAGE REPORTED',
        innerX + 70,
        heroBoxTop + innerPad + 14
      );

      // Giant Bold Status Headline (flow layout: every line below is
      // positioned from the previous one so nothing can overlap, even
      // when a long area name wraps to two lines and shrinks the hero)
      const headlineSize = isStory ? 128 : Math.min(104, Math.floor(heroBoxHeight * 0.22));
      const headlineY = heroBoxTop + innerPad + (isStory ? 96 : 72);
      ctx.font = `800 ${headlineSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(mainHeadline, innerX, headlineY);

      // Duration Line
      const durText = formatShortDuration(
        zone.live.stateSinceMs,
        zone.live.updatedAtMs,
        isOnVariant ? 'on' : 'off',
        nowMs
      );
      const durY = headlineY + headlineSize + (isStory ? 36 : 22);
      ctx.font = isStory ? '700 44px "JetBrains Mono", monospace' : '700 36px "JetBrains Mono", monospace';
      ctx.fillStyle = theme.pillText;
      ctx.fillText(durText, innerX, durY);

      // Freshness + reporters line
      const subY = durY + (isStory ? 62 : 50);
      ctx.font = '500 25px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#CBD5E1';
      const freshnessText = formatFreshness(zone.live.updatedAtMs, zone.live.status, nowMs);
      ctx.fillText(
        `Updated ${freshnessText} · ${Math.max(1, zone.live.reporterCount)} neighbour${zone.live.reporterCount === 1 ? '' : 's'} reporting`,
        innerX,
        subY
      );

      // Divider inside hero card — metrics sit below the freshness line
      // with a guaranteed gap, never on top of it
      const metricsY = Math.max(
        subY + (isStory ? 90 : 64),
        heroBoxTop + heroBoxHeight - (isStory ? 275 : 150)
      );
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(innerX, metricsY - 28);
      ctx.lineTo(width - pad - innerPad, metricsY - 28);
      ctx.stroke();

      const metrics = zone.live.scorePublished
        ? [
            { label: 'LIGHT SCORE', value: `${zone.live.lightScore}/100 (${zone.live.grade})` },
            { label: 'DAILY AVG', value: `${zone.live.avgHoursPerDay.toFixed(1)} hrs/day` },
            { label: 'TODAY ON', value: `${zone.live.todayHoursOn.toFixed(1)} hrs` },
          ]
        : [
            { label: 'TODAY ON', value: `${zone.live.todayHoursOn.toFixed(1)} hrs` },
            { label: 'DAILY AVG', value: `${zone.live.avgHoursPerDay.toFixed(1)} hrs/day` },
            { label: 'AREA SCORE', value: `${zone.live.totalReports}/50 reports` },
          ];
      drawMetricStrip(ctx, innerX, metricsY, width - pad * 2 - innerPad * 2, metrics, isStory);
    }
  }

  // 4. Footer with QR Code + Viral App Link
  drawRoundedRect(ctx, pad, footerTop, width - pad * 2, footerHeight, 28);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const qrSize = isStory ? 184 : 156;
  const qrPad = Math.floor((footerHeight - qrSize) / 2);
  const qrX = width - pad - qrPad - qrSize;
  const qrY = footerTop + qrPad;

  // Render QR code to an offscreen canvas and draw crisp rounded white tile
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, targetUrl, {
    width: qrSize - 16,
    margin: 1,
    color: {
      dark: '#0B0F14',
      light: '#FFFFFF',
    },
  });

  drawRoundedRect(ctx, qrX, qrY, qrSize, qrSize, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.drawImage(qrCanvas, qrX + 8, qrY + 8, qrSize - 16, qrSize - 16);

  // Left Footer Callout + Link
  const textX = pad + 34;
  const maxFooterTextW = qrX - textX - 28;
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillStyle = '#F59E0B';
  ctx.fillText('CHECK YOUR STREET LIVE', textX, footerTop + 34);

  ctx.font = isStory ? '800 34px "Plus Jakarta Sans", system-ui, sans-serif' : '800 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  const ctaText =
    variant === 'comparison'
      ? 'Compare areas before renting'
      : 'Scan QR or open link to report';
  ctx.fillText(ctaText, textX, footerTop + 66);

  const shortDisplayUrl = targetUrl.replace(/^https?:\/\//, '');
  ctx.font = '500 19px "JetBrains Mono", monospace';
  ctx.fillStyle = '#94A3B8';
  const urlLines = wrapTextLines(ctx, shortDisplayUrl, maxFooterTextW, 2);
  urlLines.forEach((uLine, i) => {
    ctx.fillText(uLine, textX, footerTop + (isStory ? 130 : 118) + i * 28);
  });

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Failed to export PNG blob'));
    }, 'image/png');
  });

  return { dataUrl, blob, targetUrl };
}

function drawMetricStrip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  totalWidth: number,
  items: { label: string; value: string }[],
  isStory: boolean
) {
  const colW = totalWidth / items.length;
  items.forEach((item, idx) => {
    const cx = x + idx * colW;
    ctx.font = '700 17px "JetBrains Mono", monospace';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(item.label, cx, y);

    ctx.font = isStory ? '800 34px "JetBrains Mono", monospace' : '800 29px "JetBrains Mono", monospace';
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(item.value, cx, y + 32);
  });
}

function drawComparisonBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  zone: ZoneWithStatus,
  isPrimary: boolean
) {
  const borderCol = isPrimary ? 'rgba(16, 185, 129, 0.48)' : 'rgba(245, 158, 11, 0.45)';
  drawRoundedRect(ctx, x, y, w, h, 26);
  ctx.fillStyle = 'rgba(19, 25, 34, 0.90)';
  ctx.fill();
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 2;
  ctx.stroke();

  const p = 28;
  ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText(`${zone.lgaName.toUpperCase()} · ${zone.stateName.toUpperCase()}`, x + p, y + p);

  ctx.font = '800 34px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  const nameLines = wrapTextLines(ctx, zone.name, w - p * 2, 2);
  nameLines.forEach((ln, i) => {
    ctx.fillText(ln, x + p, y + p + 30 + i * 40);
  });

  const scoreY = y + p + (nameLines.length > 1 ? 124 : 96);
  ctx.font = '800 58px "JetBrains Mono", monospace';
  ctx.fillStyle = isPrimary ? '#34D399' : '#FBBF24';
  const scoreDisplay = zone.live.scorePublished ? `${zone.live.lightScore}` : '—';
  ctx.fillText(scoreDisplay, x + p, scoreY);

  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillStyle = '#CBD5E1';
  const badgeText = zone.live.scorePublished
    ? `Grade ${zone.live.grade} · ${zone.live.avgHoursPerDay.toFixed(1)}h/day`
    : `${zone.live.avgHoursPerDay.toFixed(1)}h/day avg`;
  ctx.fillText(badgeText, x + p, scoreY + 68);

  const bottomY = y + h - 54;
  ctx.font = '600 21px "JetBrains Mono", monospace';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText(
    `Night ${zone.live.nightAvailabilityPct}% · Rent ~${formatNaira(zone.avgRentNgn)}/yr`,
    x + p,
    bottomY
  );
}
