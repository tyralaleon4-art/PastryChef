import { hashKey } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "./use-auth";
import type { RecipeDraft } from "@shared/recipe-draft";
import { toast } from "./use-toast";

// Serialize writes even when switching between the dashboard and recipe list.
const writes = new Map<string, Promise<void>>();
export function useRecipeDraft(
  open: boolean,
  key: string,
  data: RecipeDraft,
  restore: (d: RecipeDraft) => void,
  pl: boolean,
) {
  const { user } = useAuth();
  const owner = user?.id;
  const enabled = !!owner && !user?.isDemo && open;
  const url = `/api/recipe-data/drafts/${encodeURIComponent(key)}`;
  const queueKey = owner + url;
  const headers = {
    "Content-Type": "application/json",
    "X-Draft-Owner": owner || "",
  };
  const [status, setStatus] = useState<
    | "loading"
    | "ready"
    | "restored"
    | "saving"
    | "saved"
    | "failed"
    | "conflict"
    | "unavailable"
  >("loading");
  const session = useRef<{
    revision: string | null;
    last: string;
    loaded?: boolean;
    stopped: boolean;
    flush?: () => void;
  }>();
  // JSONB can reorder fields; compare canonical values rather than storage order.
  const text = enabled ? hashKey([data]) : "";
  const base = useRef(text);
  base.current = text;
  useEffect(() => {
    if (!enabled) return;
    const current: NonNullable<typeof session.current> = {
      revision: null,
      last: "",
      stopped: false,
    };
    session.current = current;
    setStatus("loading");
    async function load() {
      await writes.get(queueKey);
      const result = await fetch(url, { cache: "no-store", headers });
      if (!result.ok) throw new Error();
      const draft = await result.json();
      if (session.current !== current || current.stopped) return;
      if (draft) {
        current.revision = draft.revision;
        restore(draft.data);
      }
      current.loaded = true;
      current.last = draft ? hashKey([draft.data]) : base.current;
      setStatus(draft ? "restored" : "ready");
    }
    load().catch(() => {
      if (session.current === current) setStatus("unavailable");
    });
    const flush = () => current.flush?.();
    window.addEventListener("online", flush);
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      flush();
      session.current = undefined;
      window.removeEventListener("online", flush);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
    };
  }, [enabled, queueKey]);
  const active = !["loading", "conflict", "unavailable"].includes(status);
  useEffect(() => {
    const current = session.current;
    if (!enabled || !active || !current?.loaded || current.stopped) return;
    if (current.last === text) {
      current.flush = undefined;
      return;
    }
    setStatus("saving");
    function flush() {
      if (!current || current.stopped || current.last === text) return;
      current.last = text;
      const next = (writes.get(queueKey) ?? Promise.resolve()).then(
        async () => {
          if (current.stopped) return;
          try {
            const response = await fetch(url, {
              method: "PUT",
              headers,
              keepalive: true,
              body: JSON.stringify({ revision: current.revision, data }),
            });
            if (response.status === 409) {
              current.stopped = true;
              if (current === session.current) setStatus("conflict");
              return;
            }
            if (!response.ok) throw new Error();
            current.revision = (await response.json()).revision;
            if (current === session.current && text === base.current)
              setStatus("saved");
          } catch {
            // A later edit might already be queued. Retry only the latest
            // failed write on reconnect, close, or page hide.
            if (current.last === text) {
              current.last = "";
              if (current === session.current) setStatus("failed");
            }
          }
        },
      );
      writes.set(queueKey, next);
      void next.finally(() => {
        if (writes.get(queueKey) === next) writes.delete(queueKey);
      });
    }
    current.flush = flush;
    const timer = setTimeout(flush, 450);
    return () => clearTimeout(timer);
  }, [enabled, active, text, queueKey]);
  async function discard() {
    const current = session.current;
    if (!current) return true;
    current.stopped = true;
    await writes.get(queueKey);
    if (!current.revision) return true;
    try {
      const res = await fetch(
        `${url}?revision=${encodeURIComponent(current.revision)}`,
        { method: "DELETE", headers },
      );
      if (!res.ok) throw new Error();
      return true;
    } catch {
      toast({
        title: pl
          ? "Nie usunięto szkicu. Otwórz formularz ponownie."
          : "Draft not removed. Reopen the form.",
        variant: "destructive",
      });
      if (current === session.current) setStatus("conflict");
      return false;
    }
  }
  const messages = {
    loading: ["Wczytywanie szkicu…", "Loading draft…"],
    ready: [
      "Szkic zapisze się automatycznie na Twoim koncie.",
      "Drafts autosave to your account.",
    ],
    saving: ["Zapisuję szkic…", "Saving draft…"],
    restored: [
      "Wczytano szkic. Sprawdź go przed zapisaniem.",
      "Draft restored. Review before saving.",
    ],
    saved: ["Szkic zapisany na koncie", "Draft saved to your account"],
    failed: [
      "Nie zapisano szkicu. Sprawdź połączenie.",
      "Draft not saved. Check your connection.",
    ],
    conflict: [
      "Szkic zmieniono w innym oknie. Autozapis zatrzymany.",
      "Draft changed elsewhere. Autosave stopped.",
    ],
    unavailable: [
      "Nie wczytano szkicu. Autozapis wyłączony.",
      "Draft unavailable. Autosave disabled.",
    ],
  };
  return {
    discard,
    loading: enabled && status === "loading",
    message: enabled ? messages[status][pl ? 0 : 1] : null,
    hasDraft:
      enabled && ["saved", "saving", "restored", "failed"].includes(status),
  };
}
