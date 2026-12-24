import { useState, type ReactNode } from 'react';
import { MousePointerClick } from 'lucide-react';
import { calculatePanScaleFactor, calculatePricing } from '@shared/recipeMetrics';
import { useI18n } from '@/i18n';

export function CakePreview({ film }: { film: ReactNode }) {
  const [diameter, setDiameter] = useState(18);
  const pl = useI18n().language === 'pl';
  const locale = pl ? 'pl-PL' : 'en-GB';
  const format = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (n: number) => `${format.format(n)} ${pl ? 'zł' : 'PLN'}`;
  const factor = calculatePanScaleFactor(18, diameter);
  const ingredients = Math.round(6450 * factor) / 100;
  const packaging = Math.round(1400 * factor) / 100;
  const { suggestedGrossTotal, profitTotal } = calculatePricing({
    totalCost: ingredients, packagingCost: packaging, portions: 1, targetFoodCostPercent: 26, vatRatePercent: 8,
  });
  const grams = String(Math.round(1450 * factor)).replace(/(\d)(\d{3})$/, pl ? '$1\u00a0$2' : '$1,$2');
  return <article className="min-w-0 rounded-[22px] border border-[#E6DDD2] bg-white shadow-[0_16px_44px_-18px_#57372235] overflow-hidden">
    <div className="relative flex items-end bg-[#2B1B17] min-h-36 p-5 sm:p-7">
      <img src="/pastry-cake.webp" alt="" className="absolute inset-0 size-full object-cover object-[50%_57%]" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-transparent" />
      {film}
      <div className="relative text-white mt-8">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight">{pl ? 'Tort Czekoladowy z Maliną' : 'Chocolate Raspberry Cake'}</h2>
        <p className="mt-2 text-xs sm:text-sm font-medium drop-shadow-md">{pl ? 'Biszkopt kakaowy · Żelka malinowa · Krem ' : 'Cocoa sponge · Raspberry jelly · Cream '}<span className="tabular-nums">70%</span></p>
      </div>
    </div>
    <div className="p-4 sm:p-6">
      <fieldset>
        <legend className="text-sm font-semibold mb-3">{pl ? 'Średnica rantu' : 'Ring diameter'}</legend>
        <div className="grid grid-cols-4 gap-1.5 sm:gap-3">
          {[16,18,22,26].map(size => <button key={size} type="button" aria-pressed={diameter === size} onClick={() => setDiameter(size)}
            className={`tabular-nums text-xs sm:text-sm font-medium h-11 rounded-lg border transition-colors ${size === diameter ? 'border-primary bg-[#2B1B17] text-white' : 'border-[#E6DDD2] hover:bg-[#F7F3EE]'}`}>{size} cm</button>)}
        </div>
      </fieldset>
      <div aria-live="polite" aria-atomic="true">
        <dl key={diameter} className="mt-4 grid gap-3 text-sm motion-safe:animate-in motion-safe:fade-in-50 duration-300">
          <div className="flex justify-between gap-1"><dt>{pl ? 'Waga całkowita' : 'Total weight'}</dt><dd className="tabular-nums font-medium">{grams} g</dd></div>
          <div className="flex justify-between gap-1"><dt>{pl ? 'Koszt surowców' : 'Ingredients'}</dt><dd className="tabular-nums font-medium">{money(ingredients)}</dd></div>
          <div className="flex justify-between gap-1"><dt>{pl ? 'Opakowanie' : 'Packaging'}</dt><dd className="tabular-nums font-medium">{money(packaging)}</dd></div>
          <div className="grid grid-cols-2 gap-2 bg-[#F7F3EE] rounded-xl py-4 px-3 sm:px-5 mt-1">
            <div><dt className="text-xs font-medium">{pl ? 'Cena z VAT ' : 'Price incl. VAT '}<span className="tabular-nums">8%</span></dt><dd className="tabular-nums mt-1 text-base sm:text-xl font-bold">{money(suggestedGrossTotal)}</dd></div>
            <div className="border-l border-[#E6DDD2] pl-3 sm:pl-5 text-[#536234]"><dt className="text-xs font-medium">{pl ? 'Twój zysk na rękę*' : 'Your profit*'}</dt><dd className="tabular-nums mt-1 text-base sm:text-xl font-bold">{money(profitTotal)}</dd></div>
          </div>
        </dl>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">* Food Cost <span className="tabular-nums">26%</span>. {pl ? 'Przed odliczeniem pracy, kosztów stałych i podatku dochodowego.' : 'Before labor, overheads and income tax.'}</p>
      <p className="flex items-center gap-2 text-xs sm:text-sm text-secondary mt-4"><MousePointerClick size={18} className="shrink-0 text-accent" />{pl ? 'Kliknij średnicę rantu i zobacz, jak Pastry Pro liczy za Ciebie' : 'Tap a ring size to see Pastry Pro calculate live'}</p>
    </div>
  </article>;
}
