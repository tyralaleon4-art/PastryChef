import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown } from "lucide-react";
import type { Ingredient } from "@shared/schema";
import { useI18n } from "@/i18n";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "./ui/command";
import { Button } from "./ui/button";

export function IngredientFilter({ ids, onChange }: { ids: string[]; onChange: (ids: string[]) => void }) {
  const { language } = useI18n();
  const pl = language === "pl";
  const { data = [], isError, isLoading } = useQuery<Ingredient[]>({ queryKey: ["/api/ingredients"] });
  const label = pl ? "Składnik" : "Ingredient";
  return <Popover>
    <PopoverTrigger asChild>
      <Button variant="outline" className="min-w-0 justify-between gap-2" data-testid="ingredient-filter">
        <span className="truncate">{ids.length === 1 ? data.find(i => i.id === ids[0])?.name || label : label + (ids.length ? ` (${ids.length})` : "")}</span>
        <ChevronDown size={15} />
      </Button>
    </PopoverTrigger>
    <PopoverContent align="start" className="w-72 max-w-[92vw] p-0">
      <Command>
        <CommandInput placeholder={pl ? "Szukaj składnika..." : "Find an ingredient..."} />
        <CommandList>
          <CommandEmpty>{isLoading ? "…" : isError ? (pl ? "Błąd pobierania" : "Could not load ingredients") : (pl ? "Brak wyników" : "No results")}</CommandEmpty>
          {data.map(i => <CommandItem key={i.id} value={`${i.name} ${i.supplier || ""} ${i.id}`}
            onSelect={() => onChange(ids.includes(i.id) ? ids.filter(id => id !== i.id) : [...ids, i.id])}>
            <Check className={ids.includes(i.id) ? "text-accent" : "invisible"} />
            <span>{i.name}{i.supplier && <small className="block text-muted-foreground">{i.supplier}</small>}</span>
          </CommandItem>)}
        </CommandList>
        <div className="flex items-center justify-between border-t p-2 text-xs">
          {pl ? "Wszystkie wybrane" : "Match all selected"}
          <Button variant="ghost" size="sm" disabled={!ids.length} onClick={() => onChange([])}>{pl ? "Wyczyść" : "Clear"}</Button>
        </div>
      </Command>
    </PopoverContent>
  </Popover>;
}
