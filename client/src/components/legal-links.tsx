import { legalReady } from "@shared/legal";

export function LegalLinks({ pl, className = "" }: { pl: boolean; className?: string }) {
  if (!legalReady()) return null;
  const lang = pl ? "pl" : "en";
  return (
    <nav className={`flex flex-wrap justify-center gap-4 text-xs ${className}`}>
      <a className="underline py-2" href={`/regulamin?lang=${lang}`} target="_blank">{pl ? "Regulamin" : "Terms"}</a>
      <a className="underline py-2" href={`/prywatnosc?lang=${lang}`} target="_blank">{pl ? "Prywatność i cookies" : "Privacy and cookies"}</a>
    </nav>
  );
}
