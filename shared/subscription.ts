export const subscriptionStatuses = ['trial', 'active', 'expired', 'canceled'] as const;
export type SubscriptionStatus = typeof subscriptionStatuses[number];

export function accessExpired(account: {
  role: string;
  subscriptionStatus?: SubscriptionStatus;
  subscriptionExpiresAt?: Date | string | null;
}, now = Date.now()) {
  return account.role !== 'admin' && (
    account.subscriptionStatus === 'expired' || account.subscriptionStatus === 'canceled' ||
    (account.subscriptionExpiresAt != null && new Date(account.subscriptionExpiresAt).getTime() < now)
  );
}
