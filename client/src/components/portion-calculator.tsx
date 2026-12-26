import RecipeScaleDialog from "./recipe-scale-dialog";
import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Calculator } from "lucide-react";
import { portionScale } from "@shared/portions";
import { useI18n } from "@/i18n";

export default function PortionCalculator() {
  const { t, language } = useI18n();
  const [originalServings, setOriginalServings] = useState("12");
  const [targetServings, setTargetServings] = useState("24");
  const ratio = portionScale(originalServings, targetServings);

  return (
    <Card
      className="bg-card border border-border"
      data-testid="portion-calculator"
    >
      <CardContent className="p-6">
        <h4 className="font-semibold text-foreground mb-4 flex items-center">
          <Calculator className="text-secondary mr-2" size={20} />
          {t("calculator.portions")}
        </h4>
        <div className="space-y-4">
          <div>
            <Label className="block text-sm font-medium text-muted-foreground mb-1">
              {t("calculator.originalYield")}
            </Label>
            <Input
              inputMode="numeric"
              maxLength={7}
              value={originalServings}
              onChange={(e) => setOriginalServings(e.target.value)}
              data-testid="input-original-servings"
              style={{ fontSize: "16px" }}
            />
          </div>
          <div>
            <Label className="block text-sm font-medium text-muted-foreground mb-1">
              {t("calculator.targetYield")}
            </Label>
            <Input
              inputMode="numeric"
              maxLength={7}
              value={targetServings}
              onChange={(e) => setTargetServings(e.target.value)}
              data-testid="input-target-servings"
              style={{ fontSize: "16px" }}
            />
          </div>
          <div className="bg-muted p-3 rounded-md">
            <p className="text-xs text-muted-foreground">
              {t("calculator.scalingFactor")}
            </p>
            <p
              className="text-lg font-bold text-secondary"
              data-testid="scaling-factor"
            >
              {ratio
                ? `${ratio.factor.toFixed(3)}×`
                : language === "pl"
                  ? "Podaj dodatnie liczby całkowite"
                  : "Enter positive whole numbers"}
            </p>
          </div>
          <RecipeScaleDialog
            defaultMode="portions"
            trigger={
              <Button
                variant="outline"
                className="w-full min-h-11 whitespace-normal"
              >
                {language === "pl"
                  ? "Przelicz zapisaną recepturę"
                  : "Scale a saved recipe"}
              </Button>
            }
          />
        </div>
      </CardContent>
    </Card>
  );
}
