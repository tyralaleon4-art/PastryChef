import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link2, Link2Off } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useI18n } from '@/i18n';
import { apiRequest } from '@/lib/queryClient';
import { Button } from './ui/button';
import { Input } from './ui/input';

export default function RecipeShare({ id, shared }: { id: string; shared: boolean }) {
  const pl = useI18n().language === 'pl';
  const { toast } = useToast();
  const client = useQueryClient();
  const [active, setActive] = useState(shared);
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState('');

  async function update(enable: boolean) {
    setBusy(true);
    try {
      const response = await apiRequest(enable ? 'POST' : 'DELETE', `/api/recipes/${id}/share`);
      setManual('');
      setActive(enable);
      void client.invalidateQueries({ queryKey: ['/api/recipes'] });
      if (!enable) {
        toast({ title: pl ? 'Link wyłączony' : 'Link disabled' });
        return;
      }
      const { token } = await response.json();
      const url = `${window.location.origin}/share/${token}${pl ? '' : '?lang=en'}`;
      try {
        await navigator.clipboard.writeText(url);
        toast({ title: pl ? 'Link do karty skopiowany' : 'Card link copied' });
      } catch {
        setManual(url);
      }
    } catch {
      toast({ title: pl ? 'Nie udało się zmienić udostępniania' : 'Could not update sharing', variant: 'destructive' });
    } finally { setBusy(false); }
  }

  return <div className="space-y-2">
    <Button className="w-full gap-2 whitespace-normal h-auto min-h-10" disabled={busy} onClick={() => update(true)}>
      <Link2 size={16} />{pl ? 'Udostępnij skład klientowi' : 'Share ingredients with customer'}
    </Button>
    <p className="text-xs text-muted-foreground">{pl ? 'Każdy z linkiem zobaczy aktualny skład, alergeny i cechy dietetyczne, bez ilości i cen.' : 'Anyone with the link can see current ingredients, allergens and dietary information, without quantities or prices.'}</p>
    {manual && <label className="block text-sm" role="status">
      {pl ? 'Skopiuj link ręcznie:' : 'Copy the link manually:'}
      <Input readOnly value={manual} onFocus={event => event.target.select()} onClick={event => event.currentTarget.select()} />
    </label>}
    {active && <Button variant="outline" size="sm" className="gap-2" disabled={busy} onClick={() => update(false)}>
      <Link2Off size={14} />{pl ? 'Wyłącz link' : 'Disable link'}
    </Button>}
  </div>;
}
