import { useState, type ComponentProps } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';

export function PasswordInput({ className, style, ...props }: Omit<ComponentProps<'input'>, 'type' | 'ref'>) {
  const [visible, setVisible] = useState(false);
  const pl = useI18n().language === 'pl';
  const label = visible ? (pl ? 'Ukryj hasło' : 'Hide password') : (pl ? 'Pokaż hasło' : 'Show password');
  const Icon = visible ? EyeOff : Eye;
  return <div className="relative">
    <Input {...props} type={visible ? 'text' : 'password'} className={cn(className, 'pr-10')} style={{ ...style, fontSize: 16 }} />
    <button type="button" aria-label={label} aria-controls={props.id} disabled={props.disabled}
      onClick={() => setVisible(v => !v)} onMouseDown={event => event.preventDefault()}
      className="absolute right-0 inset-y-0 w-10 rounded-md grid place-items-center text-muted-foreground hover:text-primary focus-visible:ring-2 ring-ring">
      <Icon size={18} aria-hidden="true" />
    </button>
  </div>;
}
