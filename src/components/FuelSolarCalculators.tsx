import React, { useEffect, useState } from 'react';
import { Fuel, Sun } from 'lucide-react';
import { formatNaira } from '../lib/powerEngine';

interface FuelSolarCalculatorsProps {
  areaName: string;
  avgHoursPerDay: number;
}

const GEN_PRESETS = [
  { label: '1kVA Small Gen', litresPerHr: 0.65 },
  { label: '3.5kVA Sumec', litresPerHr: 1.15 },
  { label: '6.5kVA Big Gen', litresPerHr: 2.1 },
];

const SOLAR_PRESETS = [
  { label: '1.5kVA Inverter + Battery', cost: 950000, fuelReplacedPct: 0.55 },
  { label: '3.5kVA Hybrid Solar', cost: 2400000, fuelReplacedPct: 0.85 },
  { label: '5kVA Full Solar', cost: 4100000, fuelReplacedPct: 0.96 },
];

export const FuelSolarCalculators: React.FC<FuelSolarCalculatorsProps> = ({
  areaName,
  avgHoursPerDay,
}) => {
  const [mode, setMode] = useState<'fuel' | 'solar'>('fuel');
  const defaultOutageHrs = Number(Math.max(2, Math.min(18, 24 - avgHoursPerDay)).toFixed(1));
  const [genHoursPerDay, setGenHoursPerDay] = useState<number>(Math.min(12, defaultOutageHrs));
  const [fuelPrice, setFuelPrice] = useState<number>(1050);
  const [litresPerHr, setLitresPerHr] = useState<number>(1.15);
  const [solarIdx, setSolarIdx] = useState<number>(1);

  useEffect(() => {
    setGenHoursPerDay(Math.min(12, Number(Math.max(2, 24 - avgHoursPerDay).toFixed(1))));
  }, [avgHoursPerDay]);

  const dailyFuel = genHoursPerDay * litresPerHr * fuelPrice;
  const weeklyFuel = dailyFuel * 7;
  const monthlyFuel = dailyFuel * 30;
  const yearlyFuel = dailyFuel * 365;

  const solarPkg = SOLAR_PRESETS[solarIdx];
  const monthlySaved = monthlyFuel * solarPkg.fuelReplacedPct;
  const paybackMonths = monthlySaved > 0 ? Math.ceil(solarPkg.cost / monthlySaved) : 0;
  const threeYearSavings = monthlySaved * 36 - solarPkg.cost;

  return (
    <div className="rounded-xl bg-white border border-[#E5E2DC] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#141413]">
            Generator Fuel &amp; Solar Payback
          </h3>
          <p className="text-xs text-[#5C5A55] mt-0.5">
            Based on {areaName} averaging {avgHoursPerDay.toFixed(1)}h grid power/day
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-[#FAF9F6] border border-[#E5E2DC]">
          <button
            type="button"
            onClick={() => setMode('fuel')}
            className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'fuel'
                ? 'bg-[#141413] text-white'
                : 'text-[#5C5A55] hover:text-[#141413]'
            }`}
          >
            <Fuel className="w-3.5 h-3.5" />
            <span>Fuel Cost</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('solar')}
            className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'solar'
                ? 'bg-[#141413] text-white'
                : 'text-[#5C5A55] hover:text-[#141413]'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            <span>Solar Payback</span>
          </button>
        </div>
      </div>

      {mode === 'fuel' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {GEN_PRESETS.map((preset) => {
              const active = Math.abs(litresPerHr - preset.litresPerHr) < 0.05;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setLitresPerHr(preset.litresPerHr)}
                  className={`min-h-[44px] px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#0F7A4D] bg-[#ECFDF3] text-[#141413]'
                      : 'border-[#E5E2DC] bg-[#FAF9F6] text-[#5C5A55]'
                  }`}
                >
                  <div className="text-xs font-semibold truncate">{preset.label}</div>
                  <div className="text-[11px] font-mono-num text-[#8A867E]">
                    {preset.litresPerHr} L/hr
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="flex justify-between text-xs text-[#5C5A55] mb-1.5">
                <span>Gen runtime/day</span>
                <span className="font-mono-num font-semibold text-[#141413]">
                  {genHoursPerDay} hrs
                </span>
              </label>
              <input
                type="range"
                min={1}
                max={20}
                step={0.5}
                value={genHoursPerDay}
                onChange={(e) => setGenHoursPerDay(Number(e.target.value))}
                className="w-full accent-[#0F7A4D]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5C5A55] mb-1">
                Petrol price (₦ / litre)
              </label>
              <input
                type="number"
                min={500}
                max={3000}
                step={25}
                value={fuelPrice}
                onChange={(e) => setFuelPrice(Math.max(100, Number(e.target.value)))}
                className="w-full min-h-[40px] px-3 rounded-lg bg-[#FAF9F6] border border-[#D6D2C9] text-sm font-mono-num text-[#141413]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E2DC] border border-[#E5E2DC] rounded-lg bg-[#FAF9F6]">
            <div className="p-3.5">
              <div className="text-xs text-[#5C5A55]">Daily</div>
              <div className="text-base font-bold font-mono-num text-[#141413] mt-0.5">
                {formatNaira(dailyFuel)}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-xs text-[#5C5A55]">Weekly</div>
              <div className="text-base font-bold font-mono-num text-[#141413] mt-0.5">
                {formatNaira(weeklyFuel)}
              </div>
            </div>
            <div className="p-3.5 bg-[#FEF7E6]">
              <div className="text-xs text-[#9A5B00]">Monthly</div>
              <div className="text-base font-bold font-mono-num text-[#9A5B00] mt-0.5">
                {formatNaira(monthlyFuel)}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-xs text-[#5C5A55]">Yearly</div>
              <div className="text-base font-bold font-mono-num text-[#141413] mt-0.5">
                {formatNaira(yearlyFuel)}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {SOLAR_PRESETS.map((pkg, idx) => (
              <button
                key={pkg.label}
                type="button"
                onClick={() => setSolarIdx(idx)}
                className={`min-h-[46px] p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                  solarIdx === idx
                    ? 'border-[#0F7A4D] bg-[#ECFDF3] text-[#141413]'
                    : 'border-[#E5E2DC] bg-[#FAF9F6] text-[#5C5A55]'
                }`}
              >
                <div className="text-xs font-semibold">{pkg.label}</div>
                <div className="text-xs font-mono-num text-[#8A867E] mt-0.5">
                  {formatNaira(pkg.cost)}
                </div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E2DC] border border-[#E5E2DC] rounded-lg bg-[#FAF9F6]">
            <div className="p-3.5">
              <div className="text-xs text-[#5C5A55]">Fuel replaced/mo</div>
              <div className="text-lg font-bold font-mono-num text-[#0F7A4D] mt-0.5">
                {formatNaira(monthlySaved)}
              </div>
            </div>
            <div className="p-3.5 bg-[#ECFDF3]">
              <div className="text-xs text-[#0F7A4D]">Break-even</div>
              <div className="text-lg font-bold font-mono-num text-[#0F7A4D] mt-0.5">
                {paybackMonths} months
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-xs text-[#5C5A55]">3-year net savings</div>
              <div className="text-lg font-bold font-mono-num text-[#141413] mt-0.5">
                {threeYearSavings >= 0
                  ? formatNaira(threeYearSavings)
                  : `-${formatNaira(Math.abs(threeYearSavings))}`}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
