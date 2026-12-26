import { useFirstSteps } from "@/hooks/use-first-steps";
import { Button } from "./ui/button";
import { useStudio } from "./studio";
import { portionQuantity } from "@shared/portions";
import { useState, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BadgeDollarSign } from "lucide-react";
import { calculatePricing } from "@shared/recipeMetrics";
import { useI18n } from "@/i18n";

interface RecipePricingSectionProps {
  recipeId: string;
  totalCost: number;
  scaledPortions?: number;
  manualValue?: string;
  onPortionsChange?: (value: string) => void;
  defaultPortions?: number;
}

export default function RecipePricingSection({
  recipeId,
  totalCost,
  scaledPortions,
  manualValue,
  onPortionsChange,
  defaultPortions = 1,
}: RecipePricingSectionProps) {
  const { language } = useI18n();
  const isPl = language === "pl";
  const [targetFoodCost, setTargetFoodCost] = useState("25");
  const studio = useStudio();
  const setup = useFirstSteps();
  const [mode, setMode] = useState<string>();
  const [manualMargin, setMargin] = useState<string>();
  const [manualRate, setRate] = useState<string>();
  const [minutes, setMinutes] = useState("0");
  const rate = manualRate ?? String(studio.data?.hourlyRate ?? 0);
  const margin = manualMargin ?? String(studio.data?.margin ?? 0);
  const marginMode =
    (mode ?? (studio.data?.margin != null ? "margin" : "cost")) === "margin";
  const valid = marginMode
    ? margin !== "" && Number(margin) >= 0 && Number(margin) < 100
    : Number(targetFoodCost) > 0 && Number(targetFoodCost) <= 100;
  const [vatRate, setVatRate] = useState("8");
  const [manualPortions, setPortions] = useState(
    String(Math.max(1, defaultPortions)),
  );

  const portions = scaledPortions ?? Number(manualPortions);
  const displayedPortions =
    manualValue ??
    (scaledPortions ? portionQuantity(scaledPortions) : manualPortions);
  const [packaging, setPackaging] = useState("0");
  const [overhead, setOverhead] = useState("0");
  const pricing = useMemo(() => {
    return calculatePricing({
      totalCost,
      hourlyRate: Number(rate),
      minutes: Number(minutes),
      marginPercent: marginMode ? Number(margin) : null,
      packagingCost: Number(packaging),
      overheadCost: Number(overhead),
      portions,
      targetFoodCostPercent: parseFloat(targetFoodCost) || 0,
      vatRatePercent: parseFloat(vatRate) || 0,
    });
  }, [
    rate,
    minutes,
    margin,
    marginMode,
    totalCost,
    packaging,
    overhead,
    portions,
    targetFoodCost,
    vatRate,
  ]);

  const rows = [
    {
      label: isPl ? "Koszt wytworzenia" : "Production cost",
      total: pricing.totalProductionCost,
      unit: pricing.costPerPortion,
      id: "pricing-cost-per-portion",
    },
    {
      label: isPl ? "Cena netto" : "Net price",
      total: pricing.suggestedNetTotal,
      unit: pricing.suggestedNetPerPortion,
      id: "pricing-net-price",
    },
    {
      label: isPl ? "Cena brutto" : "Gross price",
      total: pricing.suggestedGrossTotal,
      unit: pricing.suggestedGrossPerPortion,
      id: "pricing-gross-price",
    },
    {
      label: isPl ? "Zysk" : "Profit",
      total: pricing.profitTotal,
      unit: pricing.profitPerPortion,
      id: "pricing-profit-per-portion",
    },
  ];

  return (
    <div
      className="rounded-lg border border-border bg-muted/40 p-4 space-y-4"
      data-testid="recipe-pricing-section"
    >
      <div className="flex items-center gap-2">
        <BadgeDollarSign size={16} className="text-secondary" />
        <h4 className="font-semibold text-sm text-foreground">
          {isPl
            ? "Wycena sprzedaży, Food Cost i VAT"
            : "Suggested Pricing, Food Cost & VAT"}
        </h4>
      </div>

      {studio.isError && (
        <Button
          type="button"
          variant="outline"
          onClick={() => studio.refetch()}
        >
          {isPl ? "Błąd ustawień. Ponów" : "Settings failed. Retry"}
        </Button>
      )}
      <select
        aria-label={isPl ? "Metoda wyceny" : "Pricing method"}
        className="w-full rounded-lg border bg-card px-2 min-h-11 text-sm"
        value={marginMode ? "margin" : "cost"}
        onChange={(e) => setMode(e.target.value)}
      >
        <option value="margin">{isPl ? "Marża" : "Margin"}</option>
        <option value="cost">
          {isPl ? "Udział kosztu wytworzenia" : "Production cost share"}
        </option>
      </select>
      <div className="grid grid-cols-2 sm:grid-cols-3 items-end gap-2">
        {marginMode ? (
          <label className="text-xs">
            {isPl ? "Marża %" : "Margin %"}
            <Input
              className="mt-1 bg-card"
              type="number"
              inputMode="decimal"
              min="0"
              max="99.99"
              step="0.01"
              value={margin}
              onChange={(e) => setMargin(e.target.value)}
            />
          </label>
        ) : (
          <div>
            <Label htmlFor="pricing-food-cost" className="text-xs">
              {isPl ? "Udział kosztów %" : "Cost share %"}
            </Label>
            <Input
              id="pricing-food-cost"
              type="number"
              min="1"
              max="100"
              step="1"
              value={targetFoodCost}
              onChange={(e) => setTargetFoodCost(e.target.value)}
              className="mt-1 bg-background tabular-nums"
              data-testid="input-target-food-cost"
            />
          </div>
        )}

        <div>
          <Label htmlFor="pricing-vat" className="text-xs">
            {isPl ? "Stawka VAT" : "VAT Rate"}
          </Label>
          <Select value={vatRate} onValueChange={setVatRate}>
            <SelectTrigger
              id="pricing-vat"
              className="mt-1 bg-background tabular-nums"
              data-testid="select-vat-rate"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="tabular-nums">
              <SelectItem value="8">8%</SelectItem>
              <SelectItem value="23">23%</SelectItem>
              <SelectItem value="0">0%</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label htmlFor="pricing-portions" className="text-xs">
            {isPl ? "Liczba porcji" : "Portions"}
          </Label>
          <Input
            id="pricing-portions"
            type="number"
            min="0"
            step="any"
            value={displayedPortions}
            readOnly={!!scaledPortions && !onPortionsChange}
            onChange={(e) => (onPortionsChange ?? setPortions)(e.target.value)}
            onBlur={() => {
              if (manualValue !== undefined && !(Number(manualValue) > 0))
                onPortionsChange?.(portionQuantity(portions));
            }}
            className="mt-1 bg-background tabular-nums"
            data-testid="input-pricing-portions"
          />
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold">
          {isPl
            ? "Koszty całego wyrobu (PLN)"
            : "Costs for the whole batch (PLN)"}
        </legend>
        <div className="flex items-center justify-between gap-2 text-sm">
          {isPl ? "Surowce" : "Ingredients"}
          <span className="tabular-nums pr-3" data-testid="pricing-ingredients">
            {totalCost.toFixed(2)}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs">
            {isPl ? "Stawka (PLN/h)" : "Rate (PLN/h)"}
            <Input
              className="mt-1 bg-card"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={rate}
              onChange={(e) =>
                setRate(Number(e.target.value) < 0 ? "0" : e.target.value)
              }
            />
          </label>
          <label className="text-xs">
            {isPl ? "Czas pracy (min)" : "Labour (min)"}
            <Input
              className="mt-1 bg-card"
              type="number"
              min="0"
              inputMode="numeric"
              value={minutes}
              onChange={(e) =>
                setMinutes(Number(e.target.value) < 0 ? "0" : e.target.value)
              }
            />
          </label>
        </div>
        <p className="text-xs">
          {isPl ? "Robocizna" : "Labour"}:{" "}
          {((Number(rate) * Number(minutes)) / 60).toFixed(2)} PLN
        </p>
        {[
          {
            id: "packaging",
            label: isPl ? "Opakowanie" : "Packaging",
            value: packaging,
            set: setPackaging,
          },
          {
            id: "overhead",
            label: isPl ? "Koszty dodatkowe" : "Overheads",
            value: overhead,
            set: setOverhead,
          },
        ].map(({ id, label, value, set }) => (
          <div key={id} className="flex items-center justify-between gap-2">
            <Label htmlFor={`pricing-${id}`}>{label}</Label>
            <Input
              id={`pricing-${id}`}
              data-testid={`input-${id}-cost`}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder="0.00"
              value={value}
              onFocus={(event) => event.target.select()}
              onChange={(event) =>
                set(Number(event.target.value) < 0 ? "0" : event.target.value)
              }
              className="h-9 w-28 bg-card tabular-nums text-right"
            />
          </div>
        ))}
        <p className="text-xs text-muted-foreground">
          {isPl
            ? "Marża to zysk jako procent ceny netto. Food Cost uwzględnia tylko surowce."
            : "Margin is profit as a percentage of net price. Food Cost includes ingredients only."}
        </p>
      </fieldset>

      {!valid ? (
        <p role="alert" className="text-destructive text-sm">
          {isPl
            ? "Sprawdź wartość procentową. Marża musi być niższa niż 100%."
            : "Check the percentage. Margin must be below 100%."}
        </p>
      ) : (
        <>
          {pricing.suggestedNetTotal > 0 && (
            <p className="text-sm">
              Food Cost:{" "}
              {((totalCost / pricing.suggestedNetTotal) * 100).toFixed(2)}% ·{" "}
              {isPl ? "Marża" : "Margin"}:{" "}
              {(
                (pricing.profitTotal / pricing.suggestedNetTotal) *
                100
              ).toFixed(2)}
              %
            </p>
          )}
          <div className="overflow-x-auto rounded-lg border border-border/80 bg-card">
            <table className="w-full text-xs sm:text-sm">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="p-2 text-left font-medium">PLN</th>
                  <th className="p-2 text-right font-medium">
                    {isPl ? "Całość" : "Total"}
                  </th>
                  <th className="p-2 text-right font-medium">
                    {isPl ? "Na porcję" : "Per portion"}
                  </th>
                </tr>
              </thead>
              <tbody aria-live="polite">
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-t border-border/60 last:bg-success-soft last:text-success last:font-semibold"
                  >
                    <th scope="row" className="p-2 text-left font-medium">
                      {row.label}
                    </th>
                    <td className="tabular-nums p-2 text-right">
                      {row.total.toFixed(2)}
                    </td>
                    <td
                      className="tabular-nums p-2 text-right"
                      data-testid={row.id}
                    >
                      {row.unit.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {setup.enabled &&
            setup.query.data &&
            !setup.query.data.hidden &&
            (setup.query.data.quote ? (
              setup.update.isSuccess && (
                <p role="status">
                  {isPl
                    ? "Pierwsza wycena wykonana."
                    : "First calculation complete."}
                </p>
              )
            ) : (
              <Button
                type="button"
                variant="outline"
                className="w-full whitespace-normal h-auto min-h-11"
                disabled={
                  setup.update.isPending ||
                  !studio.data ||
                  studio.isError ||
                  !(
                    portions > 0 &&
                    totalCost > 0 &&
                    pricing.suggestedNetTotal > 0
                  )
                }
                onClick={() =>
                  setup.update.mutate({
                    action: "quote",
                    id: recipeId,
                    net: pricing.suggestedNetTotal,
                  })
                }
              >
                {isPl
                  ? "Potwierdź pierwszą wycenę"
                  : "Confirm first calculation"}
              </Button>
            ))}
        </>
      )}
    </div>
  );
}
