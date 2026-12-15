/** Platform Web currency formatting for account balances; source amounts retain decimal precision. */

/**
 * Format a balance using Platform Web's two-decimal and sub-cent display rules.
 * @param amount - validated decimal balance string.
 * @param symbol - currency symbol.
 * @returns signed currency text with grouped digits.
 */
export function formatBalance(amount: string, symbol: '¥' | '$'): string {
  const trimmed = amount.trim()
  const negative = trimmed.startsWith('-')
  const unsigned = negative || trimmed.startsWith('+') ? trimmed.slice(1) : trimmed
  const [rawInt = '0', rawFrac = ''] = unsigned.split('.')
  const intDigits = rawInt.replace(/^0+/, '') || '0'
  const isZero = intDigits === '0' && /^0*$/.test(rawFrac)
  if (isZero) return `${symbol}0.00`

  const twoFrac = rawFrac.slice(0, 2).padEnd(2, '0')
  const isSubCent = intDigits === '0' && twoFrac === '00'
  if (negative) {
    if (isSubCent) return `-${symbol}0.01`
    return `-${symbol}${addCommas(intDigits)}.${twoFrac}`
  }
  if (isSubCent) return `<${symbol}0.01`
  return `${symbol}${addCommas(intDigits)}.${twoFrac}`
}

function addCommas(integer: string): string {
  return integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}
