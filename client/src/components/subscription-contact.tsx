import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type SubscriptionRequest, annualPlan } from "@shared/subscription";
import { type User, useAuth } from "@/hooks/use-auth";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";

const path = "/api/auth/subscription-request";
const inbox = "/api/admin/subscription-requests";
const options = {
  staleTime: 0,
  refetchInterval: 30000,
  refetchOnWindowFocus: true,
};
function MessageForm({ pl, requestId }: { pl: boolean; requestId?: string }) {
  const [value, setValue] = useState("");
  const client = useQueryClient();
  const owner = useAuth().user?.id;
  const submit = useMutation({
    mutationFn: async () => {
      if (requestId)
        await apiRequest("POST", `${inbox}/${requestId}`, { reply: value });
      else return (await apiRequest("POST", path, { message: value })).json();
    },
    onSuccess: (data) => {
      if (!requestId) client.setQueryData([path, owner], data);
      setValue("");
    },
    onSettled: () =>
      client.invalidateQueries({ queryKey: [requestId ? inbox : path] }),
  });
  const label = requestId
    ? pl
      ? "Odpowiedź"
      : "Reply"
    : pl
      ? "Wiadomość do administratora"
      : "Message to administrator";
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit.mutate();
      }}
    >
      <label className="block font-medium">
        {label}
        <Textarea
          className="mt-2 text-base"
          maxLength={500}
          required
          disabled={submit.isPending}
          placeholder={
            requestId
              ? label
              : pl
                ? "Chcę przedłużyć dostęp na rok. Jak to zrobić?"
                : "How can I renew for one year?"
          }
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <Button className="min-h-11" disabled={!value.trim() || submit.isPending}>
        {submit.isPending ? "…" : pl ? "Wyślij" : "Send"}
      </Button>
      {submit.isError && (
        <p role="alert">
          {pl
            ? "Nie wysłano. Sprawdź stan zgłoszenia i spróbuj ponownie."
            : "Not sent. Check the request and try again."}
        </p>
      )}
    </form>
  );
}
export function Contact({ pl }: { pl: boolean }) {
  const owner = useAuth().user?.id;
  const query = useQuery<SubscriptionRequest | null>({
    queryKey: [path, owner],
    queryFn: async () => (await apiRequest("GET", path)).json(),
    ...options,
  });
  const row = query.data;
  return (
    <div className="space-y-3 text-sm text-left border-t pt-4">
      <h3 className="font-semibold text-base">
        {pl ? "Odnowienie i pomoc" : "Renewal and support"}
      </h3>
      <p>
        {pl
          ? "Napisz do administratora. Odpowiedź pojawi się tutaj, także po wygaśnięciu dostępu. Nie podawaj hasła ani danych karty."
          : "Contact the administrator. Their reply will appear here even after expiry. Never include passwords or card details."}
      </p>
      {annualPlan.contact && (
        <a
          className="block underline break-all"
          href={`mailto:${annualPlan.contact}`}
        >
          {annualPlan.contact}
        </a>
      )}
      {query.isError ? (
        <Button variant="outline" onClick={() => query.refetch()}>
          {pl ? "Ponów wczytywanie" : "Retry loading"}
        </Button>
      ) : query.isLoading ? (
        "…"
      ) : (
        <>
          {row && (
            <div
              role="status"
              className="bg-muted p-3 rounded-lg space-y-2 break-words"
            >
              <p>
                {pl ? "Ty: " : "You: "}
                {row.message}
              </p>
              <p className="font-semibold">
                {row.reply
                  ? `Administrator: ${row.reply}`
                  : pl
                    ? "Wysłano. Czekasz na odpowiedź."
                    : "Sent. Waiting for a reply."}
              </p>
            </div>
          )}
          {!row ? (
            <MessageForm pl={pl} />
          ) : (
            row.reply && (
              <details>
                <summary className="cursor-pointer py-2 underline">
                  {pl
                    ? "Nowa wiadomość zastąpi poprzednią rozmowę"
                    : "New message replaces this conversation"}
                </summary>
                <MessageForm pl={pl} />
              </details>
            )
          )}
        </>
      )}
    </div>
  );
}
export function SubscriptionInbox({
  users,
  edit,
  pl,
}: {
  users: User[];
  edit: (user: User) => void;
  pl: boolean;
}) {
  const query = useQuery<SubscriptionRequest[]>({
    queryKey: [inbox],
    ...options,
  });
  if (query.isError)
    return (
      <Button onClick={() => query.refetch()}>
        {pl ? "Ponów pobieranie zgłoszeń" : "Retry loading requests"}
      </Button>
    );
  if (!query.data?.length) return null;
  return (
    <section className="rounded-xl border bg-card p-5 space-y-3">
      <h2 className="font-semibold">
        {pl ? "Odnowienia i pomoc" : "Renewal and support"} ({query.data.length}
        )
      </h2>
      {query.data.map((row) => {
        const user = users.find((u) => u.id === row.userId);
        return (
          <div
            key={row.requestId}
            className="border-t pt-3 text-sm space-y-3 break-words"
          >
            {user && (
              <Button variant="outline" onClick={() => edit(user)}>
                {pl ? "Edytuj konto" : "Edit account"} @{user.username}
              </Button>
            )}
            <p>
              {new Date(row.createdAt).toLocaleString(pl ? "pl-PL" : "en-GB")} ·{" "}
              {row.message}
            </p>
            <p className="text-muted-foreground">
              {pl
                ? "Odpowiedź zamyka zgłoszenie. Dostęp zmień osobno w edycji konta."
                : "Replying closes the request. Edit the account separately to change access."}
            </p>
            <MessageForm pl={pl} requestId={row.requestId} />
          </div>
        );
      })}
    </section>
  );
}
