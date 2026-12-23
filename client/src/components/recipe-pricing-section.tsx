import { useState, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BadgeDollarSign } from "lucide-react";
import { calculatePricing } from "@shared/recipeMetrics";
import { useI18n } from "@/i18n";

interface RecipePricingSectionProps {
  totalCost: number;
  defaultPortions?: number;
}

export default function RecipePricingSection({
  totalCost,
  defaultPortions = 1,
}: RecipePricingSectionProps) {
  const { language } = useI18n();
  const isPl = language === "pl";
  const [targetFoodCost, setTargetFoodCost] = useState("25");
  const [vatRate, setVatRate] = useState("8");
  const [portions, setPortions] = useState(String(Math.max(1, defaultPortions)));

  const pricing = useMemo(() => {
    return calculatePricing({
      totalCost,
      portions: Math.max(1, parseInt(portions, 10) || 1),
      targetFoodCostPercent: parseFloat(targetFoodCost) || 0,
      vatRatePercent: parseFloat(vatRate) || 0,
    });
  }, [totalCost, portions, targetFoodCost, vatRate]);

  const portionsNum = Math.max(1, parseInt(portions, 10) || 1);

  return (
    <div className="rounded-lg border border-border bg-muted/40 p-4 space-y-4" data-testid="recipe-pricing-section">
      <div className="flex items-center gap-2">
        <BadgeDollarSign size={16} className="text-secondary" />
        <h4 className="font-semibold text-sm text-foreground">
          {isPl ? "Wycena sprzedaży, Food Cost i VAT" : "Suggested Pricing, Food Cost & VAT"}
        </h4>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div>
          <Label htmlFor="pricing-food-cost" className="text-xs">
            {isPl ? "Docelowy Food Cost %" : "Target Food Cost %"}
          </Label>
          <Input
            id="pricing-food-cost"
            type="number"
            min="1"
            max="100"
            step="1"
            value={targetFoodCost}
            onChange={(e) => setTargetFoodCost(e.target.value)}
            className="mt-1 bg-background"
            data-testid="input-target-food-cost"
          />
        </div>

        <div>
          <Label htmlFor="pricing-vat" className="text-xs">
            {isPl ? "Stawka VAT" : "VAT Rate"}
          </Label>
          <Select value={vatRate} onValueChange={setVatRate}>
            <SelectTrigger id="pricing-vat" className="mt-1 bg-background" data-testid="select-vat-rate">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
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
            min="1"
            step="1"
            value={portions}
            onChange={(e) => setPortions(e.target.value)}
            className="mt-1 bg-background"
            data-testid="input-pricing-portions"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-md bg-background border border-border/60 p-2.5 text-center">
          <p className="text-[11px] text-muted-foreground">
            {isPl ? "Koszt / porcję" : "Cost / portion"}
          </p>
          <p className="tabular-nums font-bold text-sm text-foreground mt-0.5" data-testid="pricing-cost-per-portion">
            {pricing.costPerPortion.toFixed(2)} PLN
          </p>
        </div>

        <div className="rounded-md bg-background border border-border/60 p-2.5 text-center">
          <p className="text-[11px] text-muted-foreground">
            {isPl ? "Cena netto" : "Net price"}
          </p>
          <p className="tabular-nums font-bold text-sm text-foreground mt-0.5" data-testid="pricing-net-price">
            {pricing.suggestedNetPerPortion.toFixed(2)} PLN
          </p>
          {portionsNum > 1 && (
            <p className="text-[10px] text-muted-foreground">
              {isPl ? "całość:" : "total:"} {pricing.suggestedNetTotal.toFixed(2)} PLN
            </p>
          )}
        </div>

        <div className="rounded-md bg-secondary/10 border border-secondary/30 p-2.5 text-center">
          <p className="text-[11px] text-muted-foreground">
            {isPl ? `Cena brutto (${vatRate}% VAT)` : `Gross price (${vatRate}% VAT)`}
          </p>
          <p className="tabular-nums font-bold text-sm text-secondary mt-0.5" data-testid="pricing-gross-price">
            {pricing.suggestedGrossPerPortion.toFixed(2)} PLN
          </p>
          {portionsNum > 1 && (
            <p className="text-[10px] text-muted-foreground">
              {isPl ? "całość:" : "total:"} {pricing.suggestedGrossTotal.toFixed(2)} PLN
            </p>
          )}
        </div>

        <div className="rounded-md bg-success-soft border border-success/20 p-2.5 text-center">
          <p className="text-[11px] text-success">
            {isPl ? "Zysk netto / porcję" : "Net profit / portion"}
          </p>
          <p className="tabular-nums font-bold text-sm text-success mt-0.5" data-testid="pricing-profit-per-portion">
            {pricing.profitPerPortion.toFixed(2)} PLN
          </p>
          <p className="text-[10px] text-success">
            {isPl ? "całość:" : "total:"} {pricing.profitTotal.toFixed(2)} PLN
          </p>
        </div>
      </div>
    </div>
  );
}
