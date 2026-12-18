// Domain helpers for deals: late-deal detection and expected revenue.

import type { Deal } from '../types';
import { isOpenStage } from './constants';
import { todayString } from './format';

// A deal is late when it is still open and its expected close date is in the
// past. Late deals stand out in the deals table and on pipeline cards.
export function isDealLate(deal: Deal, today: string = todayString()): boolean {
    if (!isOpenStage(deal.stage)) return false;
    if (deal.expected_close_date === null) return false;
    return deal.expected_close_date < today;
}

// Expected revenue for one deal: value x probability / 100, in cents.
export function expectedRevenueCents(deal: Deal): number {
    return Math.round((deal.value_cents * deal.probability) / 100);
}
