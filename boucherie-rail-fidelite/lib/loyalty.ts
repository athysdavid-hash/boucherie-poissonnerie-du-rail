export interface LoyaltyTierInfo {
  name: string;
  discountRate: number;
  minAmount: number;
  nextTierName: string | null;
  nextTierMin: number | null;
  cardClass: string;
  badgeClass: string;
  accentTextClass: string;
}

export function getTierFromSpent(totalSpent: number): LoyaltyTierInfo {
  const safeSpent = Math.max(0, Number(totalSpent) || 0);

  if (safeSpent >= 500000) {
    return {
      name: 'Platine VIP',
      discountRate: 3,
      minAmount: 500000,
      nextTierName: null,
      nextTierMin: null,
      cardClass:
        'bg-gradient-to-br from-zinc-950 via-purple-950 to-zinc-900 text-white border-purple-400/40',
      badgeClass: 'bg-purple-500/20 text-purple-200 border-purple-400/40',
      accentTextClass: 'text-purple-200',
    };
  }

  if (safeSpent >= 100000) {
    return {
      name: 'Or',
      discountRate: 2,
      minAmount: 100000,
      nextTierName: 'Platine VIP (3%)',
      nextTierMin: 500000,
      cardClass:
        'bg-gradient-to-br from-amber-500 via-yellow-600 to-amber-800 text-white border-amber-200/50',
      badgeClass: 'bg-amber-950/35 text-amber-100 border-amber-200/40',
      accentTextClass: 'text-amber-100',
    };
  }

  if (safeSpent >= 50000) {
    return {
      name: 'Argent',
      discountRate: 1,
      minAmount: 50000,
      nextTierName: 'Or (2%)',
      nextTierMin: 100000,
      cardClass:
        'bg-gradient-to-br from-slate-600 via-slate-500 to-zinc-700 text-white border-slate-200/40',
      badgeClass: 'bg-white/15 text-slate-100 border-white/30',
      accentTextClass: 'text-slate-100',
    };
  }

  return {
    name: 'Standard',
    discountRate: 0,
    minAmount: 0,
    nextTierName: 'Argent (1%)',
    nextTierMin: 50000,
    cardClass: 'bg-gradient-to-br from-red-600 to-red-700 text-white border-red-400/40',
    badgeClass: 'bg-white/15 text-red-50 border-white/25',
    accentTextClass: 'text-red-100',
  };
}