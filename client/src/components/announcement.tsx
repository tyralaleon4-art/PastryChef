import { useEffect, useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useI18n } from "@/i18n";
import { apiRequest } from "@/lib/queryClient";
import { endWarsaw, dateKey, type Notice } from "@shared/owner";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Card } from "./ui/card";
import { Textarea } from "./ui/textarea";
import { useToast } from "@/hooks/use-toast";
const queryKey = ["/api/notice"];
export function Announcement({ editor = false }: { editor?: boolean }) {
  const pl = useI18n().language === "pl";
  const client = useQueryClient();
  const { toast } = useToast();
  const { data, isError } = useQuery<Notice | null>({
    queryKey,
    refetchInterval: 60000,
    staleTime: 30000,
  });
  const [body, setBody] = useState(""),
    [date, setDate] = useState("");
  const [confirmation, ask] = useState<boolean | null>(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!data) return;
    const delay = Date.parse(data.expiresAt) - Date.now();
    if (delay <= 0) return;
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.min(2147483647, delay + 1),
    );
    return () => clearTimeout(timer);
  }, [data, now]);
  const current = data && Date.parse(data.expiresAt) > Date.now() ? data : null;
  const save = useMutation({
    mutationFn: (withdraw: boolean) =>
      apiRequest(
        "PUT",
        "/api/admin/notice",
        withdraw ? { withdraw } : { body, expiresAt: endWarsaw(date) },
      ),
    onSuccess: () => {
      client.invalidateQueries({ queryKey });
      ask(null);
      setDate("");
      setBody("");
      toast({ title: pl ? "Zaktualizowano komunikat" : "Notice updated" });
    },
    onError: () =>
      toast({
        variant: "destructive",
        title: pl ? "Nie zapisano komunikatu" : "Notice not saved",
      }),
  });
  if (!editor)
    return current ? (
      <aside
        role="status"
        className="bg-muted border-t px-4 py-3 whitespace-pre-wrap break-words max-h-32 overflow-auto text-sm"
      >
        {current.body}
      </aside>
    ) : null;
  return (
    <Card className="p-4">
      <details>
        <summary className="cursor-pointer font-semibold">
          {pl ? "Komunikat dla klientów" : "Customer announcement"}
        </summary>
        <div className="space-y-3 mt-4 text-sm">
          {isError
            ? pl
              ? "Nie wczytano komunikatu"
              : "Could not load announcement"
            : current && (
                <p className="break-words">
                  {pl ? "Widoczny do" : "Visible through"}{" "}
                  {dateKey(current.expiresAt)}: {current.body}
                </p>
              )}
          <Textarea
            disabled={confirmation !== null}
            maxLength={500}
            value={body}
            placeholder={pl ? "Treść komunikatu" : "Announcement text"}
            onChange={(e) => setBody(e.target.value)}
          />
          <label className="block">
            {pl ? "Do końca dnia (Warszawa)" : "Through end of day (Warsaw)"}
            <Input
              disabled={confirmation !== null}
              type="date"
              className="max-w-full"
              min={dateKey(new Date())}
              max="9999-12-30"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          {confirmation === null ? (
            <div className="flex gap-2 flex-wrap">
              <Button
                disabled={
                  !body.trim() ||
                  !date ||
                  date < dateKey(new Date()) ||
                  save.isPending ||
                  isError
                }
                onClick={() => ask(false)}
              >
                {pl ? "Pokaż w aplikacji" : "Show in app"}
              </Button>
              {current && (
                <Button variant="outline" onClick={() => ask(true)}>
                  {pl ? "Wycofaj" : "Withdraw"}
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p>
                {confirmation
                  ? pl
                    ? "Wycofać komunikat?"
                    : "Withdraw announcement?"
                  : pl
                    ? "Zastąpić komunikat dla wszystkich aktywnych użytkowników?"
                    : "Replace announcement for all active users?"}
              </p>
              <div className="flex gap-2">
                <Button
                  disabled={save.isPending}
                  onClick={() => save.mutate(confirmation)}
                >
                  {pl ? "Potwierdź" : "Confirm"}
                </Button>
                <Button
                  disabled={save.isPending}
                  variant="outline"
                  onClick={() => ask(null)}
                >
                  {pl ? "Anuluj" : "Cancel"}
                </Button>
              </div>
            </div>
          )}
        </div>
      </details>
    </Card>
  );
}
