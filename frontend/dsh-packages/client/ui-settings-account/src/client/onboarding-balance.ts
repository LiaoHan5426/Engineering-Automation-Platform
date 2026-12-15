/** Available onboarding credit includes both purchased and granted wallets. */
import type { AccountSnapshot } from './AccountSection.ts'

/**
 * Check purchased and granted credit without treating a pending query as zero.
 * @param balance - current account balance result.
 * @returns whether either wallet group has positive credit.
 */
export function hasOnboardingCredit(balance: NonNullable<AccountSnapshot['details']>['balance']): boolean {
  return balance?.status === 'ready' && [...balance.value, ...balance.bonusWallets].some((wallet) => {
    const trimmed = wallet.balance.trim()
    return !trimmed.startsWith('-') && /[1-9]/.test(trimmed)
  })
}
