import { and, eq, isNotNull, inArray } from "drizzle-orm";
import { db } from "./db";
import { mailLog, users } from "@shared/schema";
import { annualPlan, subscriptionInfo } from "@shared/subscription";

export const appUrl = () =>
  (process.env.APP_URL || "https://pastrypro.pl").replace(/\/$/, "");
export const mailReady = () => !!process.env.RESEND_API_KEY;

export type Mail = {
  subject: string;
  lines: string[];
  button?: { label: string; url: string };
};
const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function renderMail(mail: Mail, pl: boolean) {
  const help = pl ? "Pytania? Napisz na" : "Questions? Write to";
  const contact = "kontakt@pastrypro.pl";
  const html = `<!doctype html><html lang="${pl ? "pl" : "en"}"><body style="margin:0;padding:24px 12px;background:#f7f3ee;font-family:Arial,sans-serif;color:#2b1b17">
<div style="max-width:520px;margin:auto;background:#ffffff;border-radius:12px;padding:28px">
<h1 style="font-size:20px;margin:0 0 16px">${escape(mail.subject)}</h1>
${mail.lines.map((l) => `<p style="font-size:15px;line-height:1.6">${escape(l)}</p>`).join("")}
${mail.button ? `<p style="margin:24px 0"><a href="${escape(mail.button.url)}" style="background:#2b1b17;color:#f7f3ee;text-decoration:none;padding:12px 20px;border-radius:8px;display:inline-block">${escape(mail.button.label)}</a></p>` : ""}
<hr style="border:0;border-top:1px solid #e8ded3;margin:24px 0">
<img src="${appUrl()}/pastry-pro-horizontal.png" width="220" alt="Pastry Pro by Leon Tyrała" style="display:block;border-radius:8px;max-width:100%">
<p style="font-size:12px;color:#7a6258">${help} <a href="mailto:${contact}" style="color:#7a6258">${contact}</a><br><a href="${appUrl()}" style="color:#7a6258">${appUrl().replace(/^https?:\/\//, "")}</a></p>
</div></body></html>`;
  const text = [
    ...mail.lines,
    ...(mail.button ? [`${mail.button.label}: ${mail.button.url}`] : []),
    `Pastry Pro · ${contact}`,
  ].join("\n\n");
  return { subject: mail.subject, html, text };
}

export async function sendMail(to: string, mail: Mail, pl: boolean, key?: string) {
  if (!mailReady()) return false;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        ...(key ? { "Idempotency-Key": key } : {}),
      },
      body: JSON.stringify({
        from: process.env.MAIL_FROM || "Pastry Pro <kontakt@pastrypro.pl>",
        reply_to: "kontakt@pastrypro.pl",
        to: [to],
        ...renderMail(mail, pl),
      }),
    });
    // Never log the address or content: reset links are secrets.
    if (!response.ok) console.error(`[mail] send failed: ${response.status}`);
    return response.ok;
  } catch {
    console.error("[mail] send failed: network");
    return false;
  }
}

// The welcome deliberately contains no user-supplied text, so signup cannot be
// used to send someone else a custom message.
export const welcomeMail = (pl: boolean): Mail => ({
  subject: pl ? "Witaj w Pastry Pro" : "Welcome to Pastry Pro",
  lines: pl
    ? [
        `Twoje konto jest gotowe. Masz ${annualPlan.trialDays} dni za darmo, bez podawania karty.`,
        "Na początek uzupełnij ustawienia pracowni, sprawdź ceny składników i policz pierwszą recepturę.",
        "Jeśli to nie Ty zakładałeś konto, zignoruj tę wiadomość lub napisz do nas.",
      ]
    : [
        `Your account is ready. You have ${annualPlan.trialDays} days free, no card required.`,
        "Start by setting up your studio, checking ingredient prices and costing your first recipe.",
        "If you did not create this account, ignore this message or contact us.",
      ],
  button: { label: pl ? "Otwórz Pastry Pro" : "Open Pastry Pro", url: appUrl() },
});

export const passwordChangedMail = (pl: boolean): Mail => ({
  subject: pl ? "Hasło do Pastry Pro zostało zmienione" : "Your Pastry Pro password was changed",
  lines: [
    pl
      ? "Hasło do Twojego konta właśnie zostało zmienione. Jeśli to nie Ty, od razu do nas napisz."
      : "Your account password was just changed. If this was not you, contact us right away.",
  ],
});

const day = 86400000;
export function reminderFor(
  account: Parameters<typeof subscriptionInfo>[0],
  now = Date.now(),
) {
  if (!account.subscriptionExpiresAt || account.subscriptionStatus === "canceled") return null;
  const until = new Date(account.subscriptionExpiresAt);
  const info = subscriptionInfo(account, now);
  if (info.status === "admin" || info.status === "demo") return null;
  if (until.getTime() < now)
    return now - until.getTime() <= 3 * day ? { kind: "expired", until } : null;
  return info.warning ? { kind: String(info.warning), until } : null;
}

export function reminderMail(kind: string, until: Date, pl: boolean): Mail {
  const date = new Intl.DateTimeFormat(pl ? "pl-PL" : "en-GB", {
    dateStyle: "long",
    timeZone: "Europe/Warsaw",
  }).format(until);
  const ended = kind === "expired";
  return {
    subject: ended
      ? pl ? "Dostęp do Pastry Pro wygasł" : "Your Pastry Pro access has expired"
      : pl ? "Dostęp do Pastry Pro niedługo się kończy" : "Your Pastry Pro access ends soon",
    lines: [
      ended
        ? pl ? `Twój dostęp wygasł ${date}.` : `Your access expired on ${date}.`
        : pl ? `Twój dostęp jest ważny do ${date}.` : `Your access is valid until ${date}.`,
      pl
        ? "Aby go przedłużyć, wyślij wiadomość z ekranu subskrypcji lub odpowiedz na ten e-mail."
        : "To extend it, send a message from the subscription screen or reply to this email.",
    ],
    button: {
      label: pl ? "Moja subskrypcja" : "My subscription",
      url: `${appUrl()}/settings?tab=subscription`,
    },
  };
}

export async function sendReminders(now = Date.now()) {
  const accounts = await db.select().from(users).where(
    and(
      eq(users.role, "user"),
      isNotNull(users.email),
      isNotNull(users.subscriptionExpiresAt),
      inArray(users.subscriptionStatus, ["trial", "active", "expired"]),
    ),
  );
  for (const user of accounts) {
    const due = reminderFor(user, now);
    if (!due) continue;
    const key = `reminder:${user.id}:${due.until.toISOString()}:${due.kind}`;
    const claimed = await db.insert(mailLog).values({ key }).onConflictDoNothing().returning();
    if (!claimed.length) continue;
    const pl = user.language !== "en";
    if (!(await sendMail(user.email!, reminderMail(due.kind, due.until, pl), pl, key)))
      await db.delete(mailLog).where(eq(mailLog.key, key)); // retried next hour
    await new Promise((done) => setTimeout(done, 600)); // provider rate limit
  }
}

export function startReminders() {
  if (!mailReady()) return console.log("[mail] RESEND_API_KEY not set, automatic email is off");
  const run = () => void sendReminders().catch(() => console.error("[mail] reminder run failed"));
  setTimeout(run, 30000).unref();
  setInterval(run, 60 * 60 * 1000).unref();
}
