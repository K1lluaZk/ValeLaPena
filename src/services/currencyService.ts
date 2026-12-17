import type { Currency } from '../types/device';

export const USD_TO_DOP_RATE = 61.76;
export const RATE_AS_OF = '17 dic. 2026';

export function formatMoney(amountUsd: number, currency: Currency): string {
  const amount = currency === 'DOP' ? Math.round(amountUsd * USD_TO_DOP_RATE) : amountUsd;
  const formatted = new Intl.NumberFormat('es-DO', { maximumFractionDigits: 0 }).format(amount);
  return `${currency === 'DOP' ? 'RD$' : 'US$'}${formatted}`;
}
