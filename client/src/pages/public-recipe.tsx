import { useEffect, useState } from 'react';
import { AlertTriangle, Leaf } from 'lucide-react';
import { translator, type Language } from '@/i18n';
import { allergenLabels } from '@/lib/allergens';
import type { PublicRecipe } from '@shared/public-recipe';
import { Badge } from '@/components/ui/badge';

export default function PublicRecipePage({ token }: { token: string }) {
  const [language, setLanguage] = useState<Language>(new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'pl');
  const [card, setCard] = useState<PublicRecipe | 'loading' | 'missing' | 'error'>('loading');
  const pl = language === 'pl';
  const t = translator(language);
  const title = pl ? 'Karta składu i alergenów' : 'Ingredients and allergens';
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = `${title} · Pastry Pro`;
  }, [language, title]);
  useEffect(() => {
    if (!/^[a-f0-9]{64}$/.test(token)) { setCard('missing'); return; }
    const controller = new AbortController();
    fetch(`/api/public/recipes/${token}`, { credentials: 'omit', cache: 'no-store', signal: controller.signal })
      .then(async response => setCard(response.ok ? await response.json() : response.status === 404 ? 'missing' : 'error'))
      .catch(() => { if (!controller.signal.aborted) setCard('error'); });
    const restore = (event: PageTransitionEvent) => { if (event.persisted) location.reload(); };
    window.addEventListener('pageshow', restore);
    return () => { controller.abort(); window.removeEventListener('pageshow', restore); };
  }, [token]);
  const diets = typeof card === 'string' ? [] : [card.isVegan && t('recipe.vegan'), card.isGlutenFree && t('recipe.glutenFree'), card.isLactoseFree && t('recipe.lactoseFree')].filter(Boolean);
  return <main className="min-h-screen bg-background px-4 py-8 sm:py-16">
    <article className="max-w-xl mx-auto rounded-2xl border bg-card overflow-hidden shadow-sm break-words">
      <header className="bg-primary text-primary-foreground px-6 py-5 flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <img src="/pastry-pro-horizontal.png" className="w-40 h-auto" alt="Pastry Pro by Leon Tyrała" />
        </div>
        {(['pl', 'en'] as const).map(lang => <button key={lang} aria-pressed={language === lang} onClick={() => setLanguage(lang)} className="text-sm p-2 rounded-md aria-pressed:bg-white/20">{lang.toUpperCase()}</button>)}
      </header>
      <div className="p-6 sm:p-8 space-y-6" aria-live="polite">
        <h1 className="text-sm font-semibold text-secondary">{title}</h1>
        {typeof card === 'string' ? <p>{card === 'loading' ? (pl ? 'Ładowanie…' : 'Loading…') : card === 'missing' ? (pl ? 'Karta jest niedostępna. Poproś o aktualny link.' : 'This card is unavailable. Please request a current link.') : (pl ? 'Nie udało się pobrać karty. Odśwież stronę.' : 'Unable to load the card. Refresh the page.')}</p> : <>
          <h2 className="text-3xl font-bold tracking-tight">{card.name}</h2>
          <section className="border-t pt-5 space-y-2">
            <h3 className="font-semibold">{pl ? 'Skład' : 'Ingredients'}</h3>
            <p className="leading-7">{card.ingredients.join(', ') || (pl ? 'Brak danych o składzie' : 'Ingredients not recorded')}</p>
          </section>
          <section className="rounded-xl bg-allergen-soft p-4 space-y-3">
            <h3 className="font-semibold flex items-center gap-2 text-allergen"><AlertTriangle size={17}/>{pl ? 'Alergeny' : 'Allergens'}</h3>
            <div className="flex flex-wrap gap-2">{card.allergens.length ? allergenLabels(card.allergens,t).map(name => <Badge variant="allergen" key={name}>{name}</Badge>) : (pl ? 'Nie podano alergenów.' : 'No allergens listed.')}</div>
          </section>
          {diets.length > 0 && <div className="flex flex-wrap gap-2">{diets.map(label => <Badge variant="diet" key={String(label)}><Leaf size={13} className="mr-1"/>{label}</Badge>)}</div>}
          <p className="text-sm text-muted-foreground">{pl ? 'Jeśli masz alergię, zapytaj cukiernika także o możliwy kontakt z innymi alergenami.' : 'If you have an allergy, ask the pastry chef about potential cross-contact with other allergens.'}</p>
        </>}
      </div>
    </article>
  </main>;
}
