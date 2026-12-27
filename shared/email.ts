export const emailConfirmed = (u: { email: string | null; verifiedEmail?: string | null }) =>
  !!u.email && u.verifiedEmail === u.email.trim().toLowerCase();
