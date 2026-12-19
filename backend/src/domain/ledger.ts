import crypto from 'node:crypto';
import { db } from '../store/db.js';
import type { LedgerEntry, LedgerJournal, Order } from '../types.js';

/**
 * Double-entry ledger engine (Blueprint 03 & 05).
 * Invariant: For every journal, sum(debitMinor) === sum(creditMinor).
 * Deduplicated by eventId so duplicate webhooks/replays never double-post.
 */
export function postJournal(
  sourceType: LedgerJournal['sourceType'],
  sourceId: string,
  eventId: string,
  entries: LedgerEntry[]
): LedgerJournal {
  const existing = db.ledgerJournals.find((j) => j.eventId === eventId);
  if (existing) return existing;

  const totalDebit = entries.reduce((sum, e) => sum + e.debitMinor, 0);
  const totalCredit = entries.reduce((sum, e) => sum + e.creditMinor, 0);
  if (totalDebit !== totalCredit || totalDebit <= 0) {
    throw new Error(`UNBALANCED_LEDGER_JOURNAL: debit=${totalDebit}, credit=${totalCredit}`);
  }

  const journal: LedgerJournal = {
    id: `jrn_${crypto.randomBytes(5).toString('hex')}`,
    sourceType,
    sourceId,
    eventId,
    entries,
    postedAt: new Date().toISOString(),
  };
  db.ledgerJournals.unshift(journal);
  return journal;
}

export function postOrderCaptureJournal(order: Order, eventId: string): LedgerJournal {
  const outlet = db.outlets.get(order.outletId);
  const commissionBps = outlet?.commissionBps ?? 1500; // 15%
  const itemsComponent = order.components.find((c) => c.kind === 'ITEMS')?.amountMinor ?? order.totalMinor;
  const commissionMinor = Math.round((itemsComponent * commissionBps) / 10000);
  const merchantPayableMinor = Math.max(0, order.totalMinor - commissionMinor);

  const entries: LedgerEntry[] = [
    { account: 'GATEWAY_CLEARING', debitMinor: order.totalMinor, creditMinor: 0, currency: 'INR' },
    { account: `MERCHANT_PAYABLE:${order.outletId}`, debitMinor: 0, creditMinor: merchantPayableMinor, currency: 'INR' },
  ];
  if (commissionMinor > 0) {
    entries.push({
      account: 'PLATFORM_COMMISSION_REVENUE',
      debitMinor: 0,
      creditMinor: commissionMinor,
      currency: 'INR',
    });
  }
  return postJournal('ORDER_CAPTURE', order.id, eventId, entries);
}

export function postCodCollectionJournal(order: Order, riderId: string, eventId: string): LedgerJournal {
  const outlet = db.outlets.get(order.outletId);
  const commissionBps = outlet?.commissionBps ?? 1500;
  const itemsComponent = order.components.find((c) => c.kind === 'ITEMS')?.amountMinor ?? order.totalMinor;
  const commissionMinor = Math.round((itemsComponent * commissionBps) / 10000);
  const merchantPayableMinor = Math.max(0, order.totalMinor - commissionMinor);

  return postJournal('COD_COLLECT', order.id, eventId, [
    { account: `RIDER_CASH_RECEIVABLE:${riderId}`, debitMinor: order.totalMinor, creditMinor: 0, currency: 'INR' },
    { account: `MERCHANT_PAYABLE:${order.outletId}`, debitMinor: 0, creditMinor: merchantPayableMinor, currency: 'INR' },
    { account: 'PLATFORM_COMMISSION_REVENUE', debitMinor: 0, creditMinor: commissionMinor, currency: 'INR' },
  ]);
}

export function postRefundJournal(order: Order, refundId: string, amountMinor: number): LedgerJournal {
  return postJournal('REFUND', refundId, `refund:${refundId}`, [
    { account: 'REFUND_EXPENSE_ADJUSTMENT', debitMinor: amountMinor, creditMinor: 0, currency: 'INR' },
    { account: 'GATEWAY_CLEARING', debitMinor: 0, creditMinor: amountMinor, currency: 'INR' },
  ]);
}
