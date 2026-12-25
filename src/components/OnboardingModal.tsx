import React, { useState } from 'react';
import { ArrowRight, Lock, MapPin, PowerOff, Zap } from 'lucide-react';
import { ReportOptions, ReportSource, ZoneWithStatus } from '../types/lightdey';

interface OnboardingModalProps {
  open: boolean;
  homeZone: ZoneWithStatus;
  onOpenPicker: () => void;
  onReport: (zoneId: string, status: 'on' | 'off', source?: ReportSource, options?: ReportOptions) => Promise<boolean>;
  onFinish: () => void;
  reportingLocked?: boolean;
  onReportLocked?: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  homeZone,
  onOpenPicker,
  onReport,
  onFinish,
  reportingLocked,
  onReportLocked,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4">
      <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-xl bg-white border border-[#E5E2DC] p-6 space-y-6 shadow-2xl">
        <div className="flex items-center justify-between text-xs font-mono-num text-[#5C5A55]">
          <span>Step {step} of 3</span>
          <button
            type="button"
            onClick={onFinish}
            className="text-[#5C5A55] hover:text-[#141413] font-sans font-medium cursor-pointer"
          >
            Skip
          </button>
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-2xl font-extrabold text-[#141413] leading-tight">
              Live electricity tracking across Nigeria
            </h2>
            <p className="text-sm text-[#5C5A55] leading-relaxed">
              Check if light dey before heading home, track daily hours, and compare real Area Light Scores before renting.
            </p>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="w-full min-h-[46px] rounded-lg bg-[#141413] hover:bg-[#2A2A27] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Set your area</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold text-[#141413]">
              Pick or detect your neighbourhood
            </h2>
            <p className="text-sm text-[#5C5A55]">
              Currently set to <strong>{homeZone.name}</strong> ({homeZone.stateName}). Exact street addresses are never stored.
            </p>
            <button
              type="button"
              onClick={onOpenPicker}
              className="w-full min-h-[46px] rounded-lg border border-[#D6D2C9] bg-[#FAF9F6] text-sm font-semibold text-[#141413] inline-flex items-center justify-center gap-2 hover:border-[#141413] cursor-pointer"
            >
              <MapPin className="w-4 h-4 text-[#0F7A4D]" />
              <span>Detect GPS or pick State / LGA</span>
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="w-full min-h-[46px] rounded-lg bg-[#141413] hover:bg-[#2A2A27] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Continue</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold text-[#141413]">
              Light dey {homeZone.name} right now?
            </h2>
            <p className="text-sm text-[#5C5A55]">
              Tap once to help neighbours know the live power status, or jump straight into the app.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={async () => {
                  if (reportingLocked) { onReportLocked?.(); return; }
                  await onReport(homeZone.id, 'on', 'manual');
                  onFinish();
                }}
                className={`min-h-[54px] rounded-lg bg-[#0F7A4D] hover:bg-[#0B5D3A] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer ${reportingLocked ? 'opacity-60' : ''}`}
              >
                {reportingLocked ? <Lock className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
                <span>Light Dey</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (reportingLocked) { onReportLocked?.(); return; }
                  await onReport(homeZone.id, 'off', 'manual');
                  onFinish();
                }}
                className={`min-h-[54px] rounded-lg bg-[#C81E1E] hover:bg-[#A61717] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer ${reportingLocked ? 'opacity-60' : ''}`}
              >
                {reportingLocked ? <Lock className="w-4 h-4" /> : <PowerOff className="w-4 h-4" />}
                <span>No Light</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onFinish}
              className="w-full min-h-[40px] text-xs font-medium text-[#5C5A55] hover:text-[#141413] cursor-pointer"
            >
              Just check status first
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
