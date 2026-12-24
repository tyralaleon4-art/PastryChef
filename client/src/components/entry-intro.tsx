import { useEffect, useRef } from 'react';
import { SkipForward } from 'lucide-react';
import { useI18n } from '@/i18n';

export function EntryIntro({ onFinish }: { onFinish: () => void }) {
  const { language } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const panel = dialog.current!;
    const clip = video.current!;
    panel.showModal();
    let active = true;
    // Never hold up entry on slow connections or devices blocking playback.
    const timeout = window.setTimeout(onFinish, 2500);
    clip.play().catch(() => { if (active) onFinish(); });
    return () => {
      active = false;
      window.clearTimeout(timeout);
      panel.close();
    };
  }, [onFinish]);

  return <dialog ref={dialog} aria-label="Pastry Pro" onCancel={onFinish}
    className="fixed inset-0 m-0 h-dvh w-full max-w-none max-h-none overflow-hidden bg-[#2b1b17] p-0 text-[#F7F3EE] backdrop:bg-[#2b1b17] open:animate-in open:fade-in duration-150">
    <video ref={video} muted playsInline aria-hidden="true" src="/pastry-intro.mp4"
      className="absolute inset-0 size-full object-contain max-sm:scale-125"
      onEnded={onFinish} onError={onFinish} />
    <button onClick={onFinish} className="absolute right-5 bottom-[max(1.5rem,env(safe-area-inset-bottom))] flex gap-2 items-center rounded-full px-4 py-3 text-sm border border-white/30 hover:bg-white/10">
      {language === 'en' ? 'Skip' : 'Pomiń'} <SkipForward size={16} />
    </button>
  </dialog>;
}
