export interface LoyaltyTierInfo {
  name: string;
  discountRate: number;
  minAmount: number;
  nextTierName: string | null;
  nextTierMin: number | null;
}

export function getTierFromSpent(totalSpent: number): LoyaltyTierInfo {
  const safeSpent = Math.max(0, Number(totalSpent) || 0);

  if (safeSpent >= 300000) {
    return {
      name: 'Platine VIP',
      discountRate: 6,
      minAmount: 300000,
      nextTierName: null,
      nextTierMin: null,
    };
  }

  if (safeSpent >= 150000) {
    return {
      name: 'Or',
      discountRate: 4,
      minAmount: 150000,
      nextTierName: 'Platine VIP (6%)',
      nextTierMin: 300000,
    };
  }

  if (safeSpent >= 50000) {
    return {
      name: 'Argent',
      discountRate: 2,
      minAmount: 50000,
      nextTierName: 'Or (4%)',
      nextTierMin: 150000,
    };
  }

  return {
    name: 'Standard',
    discountRate: 0,
    minAmount: 0,
    nextTierName: 'Argent (2%)',
    nextTierMin: 50000,
  };
}