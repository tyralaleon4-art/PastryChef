import { sandboxOrigin } from "./stripeClient";
import { and, eq, isNotNull, inArray,sql } from "drizzle-orm";
import { db } from "./db";
import { mailLog, users } from "@shared/schema";
import { annualPlan, subscriptionInfo } from "@shared/subscription";
import { emailConfirmed } from "@shared/email";

export const appUrl = () =>
  (process.env.APP_URL || "https://pastrypro.pl").replace(/\/$/, "");
export const mailReady = () => !!process.env.RESEND_API_KEY;

export type Mail = {
  subject: string;
  lines: string[];
  steps?: string[];
  note?: string;
  button?: { label: string; url: string };
};
const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// One layout for every message: app colours, tables and inline styles so that
// Gmail, Apple Mail and Outlook draw it the same way.
export function renderMail(mail: Mail, pl: boolean) {
  const help = pl ? "Masz pytanie? Odpisz na tę wiadomość lub napisz na" : "Questions? Reply to this email or write to";
  const contact = "kontakt@pastrypro.pl";
  const site = appUrl().replace(/^https?:\/\//, "");
  const serif = "Georgia,'Times New Roman',serif";
  const sans = "-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif";
  const steps = (mail.steps ?? [])
    .map((step, i) => `<tr><td width="40" valign="top" style="padding:0 0 12px"><div style="width:28px;height:28px;border-radius:14px;background:#f7f3ee;color:#a47551;font:bold 14px/28px ${sans};text-align:center">${i + 1}</div></td><td valign="top" style="padding:4px 0 12px;font:15px/1.5 ${sans};color:#2b1b17">${escape(step)}</td></tr>`)
    .join("");
  const html = `<!doctype html><html lang="${pl ? "pl" : "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0;background:#f7f3ee">
<div style="display:none;max-height:0;overflow:hidden">${escape(mail.lines[0] ?? "")}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f3ee"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e8ded3;border-radius:14px;overflow:hidden">
<tr><td align="center" bgcolor="#2b1b17" style="background:#2b1b17;padding:22px 24px"><img src="${appUrl()}/pastry-pro-horizontal.png" width="240" alt="Pastry Pro by Leon Tyrała" style="display:block;border:0;max-width:100%;height:auto;color:#f7f3ee;font:20px ${serif}"></td></tr>
<tr><td style="height:3px;background:#a47551;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:32px 32px 28px">
<h1 style="margin:0 0 18px;font:normal 26px/1.3 ${serif};color:#2b1b17">${escape(mail.subject)}</h1>
${mail.lines.map((l) => `<p style="margin:0 0 14px;font:15px/1.65 ${sans};color:#2b1b17">${escape(l)}</p>`).join("")}
${steps ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:20px 0 0">${steps}</table>` : ""}
${mail.button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 0"><tr><td bgcolor="#2b1b17" style="border-radius:10px"><a href="${escape(mail.button.url)}" style="display:inline-block;padding:14px 28px;font:bold 15px ${sans};color:#f7f3ee;text-decoration:none">${escape(mail.button.label)}</a></td></tr></table>` : ""}
${mail.note ? `<p style="margin:22px 0 0;font:12px/1.6 ${sans};color:#7a6258">${escape(mail.note)}</p>` : ""}
</td></tr>
<tr><td style="padding:20px 32px 24px;border-top:1px solid #e8ded3;background:#fbf9f6;font:12px/1.7 ${sans};color:#7a6258">${help} <a href="mailto:${contact}" style="color:#7a6258">${contact}</a>.<br><a href="${appUrl()}" style="color:#a47551;text-decoration:none;font-weight:bold">${site}</a></td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    mail.subject,
    ...mail.lines,
    ...(mail.steps ?? []).map((step, i) => `${i + 1}. ${step}`),
    ...(mail.button ? [`${mail.button.label}: ${mail.button.url}`] : []),
    ...(mail.note ? [mail.note] : []),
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
        "Na dobry początek:",
      ]
    : [
        `Your account is ready. You have ${annualPlan.trialDays} days free, no card required.`,
        "To get started:",
      ],
  note: pl
    ? "Jeśli to nie Ty zakładałeś konto, zignoruj tę wiadomość lub napisz do nas."
    : "If you did not create this account, ignore this message or contact us.",
  steps: pl
    ? ["Uzupełnij ustawienia pracowni i dodaj logo.", "Sprawdź ceny składników albo wczytaj fakturę.", "Zapisz pierwszą recepturę i policz jej koszt."]
    : ["Set up your studio and add your logo.", "Check ingredient prices or import an invoice.", "Save your first recipe and cost it."],
  button: { label: pl ? "Otwórz Pastry Pro" : "Open Pastry Pro", url: appUrl() },
});

// No user-supplied text, for the same reason as the welcome.
export const verifyMail = (url: string, pl: boolean): Mail => ({
  subject: pl ? "Potwierdź swój adres e-mail" : "Confirm your email address",
  lines: [
    pl
      ? "Kliknij przycisk, aby potwierdzić adres w Pastry Pro. Dzięki temu odzyskasz hasło, gdy je zapomnisz."
      : "Click the button to confirm your address in Pastry Pro. It lets you recover a forgotten password.",
  ],
  button: { label: pl ? "Potwierdź e-mail" : "Confirm email", url },
  note: pl
    ? "Link działa przez 48 godzin. Jeśli to nie Ty zakładałeś konto, zignoruj tę wiadomość."
    : "The link works for 48 hours. If you did not create this account, ignore this message.",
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
  const skip = new Set<string>();
  if(sandboxOrigin() && (await db.execute(sql`SELECT to_regclass('public.sandbox_agreements') AS present`)).rows[0]?.present){
    const sandbox=await db.execute<{user_id:string}>(sql`SELECT DISTINCT user_id FROM sandbox_agreements`);
    for(const r of sandbox.rows)skip.add(r.user_id);
  }
  for (const user of accounts) {
    if(skip.has(user.id))continue;
    if (!emailConfirmed(user)) continue;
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
