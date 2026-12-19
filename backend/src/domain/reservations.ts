import crypto from 'node:crypto';
import { db } from '../store/db.js';
import type { Reservation, ReservationHold } from '../types.js';

export const STANDARD_SLOTS = [
  { label: '12:30 PM', startHour: 12, startMin: 30, durationMin: 90 },
  { label: '01:30 PM', startHour: 13, startMin: 30, durationMin: 90 },
  { label: '07:00 PM', startHour: 19, startMin: 0, durationMin: 90 },
  { label: '08:00 PM', startHour: 20, startMin: 0, durationMin: 90 },
  { label: '09:00 PM', startHour: 21, startMin: 0, durationMin: 90 },
];

export function reclaimExpiredHolds() {
  const now = Date.now();
  for (const hold of db.reservationHolds.values()) {
    if (hold.status === 'ACTIVE' && new Date(hold.expiresAt).getTime() <= now) {
      hold.status = 'EXPIRED';
    }
  }
}

export function getBookedSeatsForSlot(outletId: string, date: string, slotLabel: string, excludeHoldId?: string): number {
  reclaimExpiredHolds();
  let used = 0;

  for (const r of db.reservations.values()) {
    if (
      r.outletId === outletId &&
      r.date === date &&
      r.slotLabel === slotLabel &&
      !['CANCELLED', 'DECLINED', 'HOLD_EXPIRED', 'NO_SHOW', 'COMPLETED'].includes(r.status)
    ) {
      used += r.partySize;
    }
  }

  for (const hold of db.reservationHolds.values()) {
    if (
      hold.id !== excludeHoldId &&
      hold.outletId === outletId &&
      hold.date === date &&
      hold.slotLabel === slotLabel &&
      hold.status === 'ACTIVE'
    ) {
      used += hold.partySize;
    }
  }

  for (const walkIn of db.walkIns) {
    if (walkIn.outletId === outletId && walkIn.date === date && walkIn.slotLabel === slotLabel) {
      used += walkIn.partySize;
    }
  }

  return used;
}

export function getAvailableSlots(outletId: string, date: string, partySize: number) {
  const outlet = db.outlets.get(outletId);
  if (!outlet || !outlet.dineInEnabled || outlet.totalTableSeats <= 0) {
    return [];
  }

  return STANDARD_SLOTS.map((s) => {
    const used = getBookedSeatsForSlot(outletId, date, s.label);
    const remaining = Math.max(0, outlet.totalTableSeats - used);
    const startAt = `${date}T${String(s.startHour).padStart(2, '0')}:${String(s.startMin).padStart(2, '0')}:00+05:30`;
    const endHour = s.startHour + Math.floor((s.startMin + s.durationMin) / 60);
    const endMin = (s.startMin + s.durationMin) % 60;
    const endAt = `${date}T${String(endHour).padStart(2, '0')}:${String(endMin).padStart(2, '0')}:00+05:30`;
    return {
      slotId: `${outletId}_${date}_${s.label.replace(/\s+/g, '')}`,
      outletId,
      date,
      label: s.label,
      startAt,
      endAt,
      availableSeats: remaining,
      bookable: remaining >= partySize,
      depositRequiredMinor: outlet.depositRequiredMinor,
      seatingAreas: outlet.seatingAreas,
      cancellationPolicy: outlet.cancellationPolicy,
    };
  });
}

export function createReservationHold(params: {
  outletId: string;
  customerId: string;
  date: string;
  slotLabel: string;
  partySize: number;
  seatingPreference?: string;
  ttlSeconds?: number;
}): { ok: true; hold: ReservationHold } | { ok: false; code: string; message: string } {
  const outlet = db.outlets.get(params.outletId);
  if (!outlet || !outlet.dineInEnabled) {
    return { ok: false, code: 'CAPABILITY_UNSUPPORTED', message: 'Table reservations are not enabled for this outlet.' };
  }
  const slot = STANDARD_SLOTS.find((s) => s.label === params.slotLabel);
  if (!slot) {
    return { ok: false, code: 'SLOT_UNAVAILABLE', message: 'Selected time slot is invalid.' };
  }

  const used = getBookedSeatsForSlot(params.outletId, params.date, params.slotLabel);
  if (used + params.partySize > outlet.totalTableSeats) {
    return {
      ok: false,
      code: 'SLOT_UNAVAILABLE',
      message: 'Not enough table capacity left for this slot. Please choose another time.',
    };
  }

  const startAt = `${params.date}T${String(slot.startHour).padStart(2, '0')}:${String(slot.startMin).padStart(2, '0')}:00+05:30`;
  const endHour = slot.startHour + Math.floor((slot.startMin + slot.durationMin) / 60);
  const endMin = (slot.startMin + slot.durationMin) % 60;
  const endAt = `${params.date}T${String(endHour).padStart(2, '0')}:${String(endMin).padStart(2, '0')}:00+05:30`;

  const hold: ReservationHold = {
    id: `hold_${crypto.randomBytes(5).toString('hex')}`,
    outletId: params.outletId,
    customerId: params.customerId,
    date: params.date,
    slotLabel: params.slotLabel,
    startAt,
    endAt,
    partySize: params.partySize,
    seatingPreference: params.seatingPreference,
    expiresAt: new Date(Date.now() + (params.ttlSeconds ?? 300) * 1000).toISOString(),
    status: 'ACTIVE',
  };
  db.reservationHolds.set(hold.id, hold);
  return { ok: true, hold };
}

export function confirmReservationFromHoldOrDirect(params: {
  customerId: string;
  guestName: string;
  guestPhoneMasked: string;
  outletId: string;
  date: string;
  slotLabel: string;
  partySize: number;
  seatingPreference?: string;
  notes?: string;
  holdId?: string;
}): { ok: true; reservation: Reservation } | { ok: false; code: string; message: string } {
  reclaimExpiredHolds();
  const outlet = db.outlets.get(params.outletId);
  if (!outlet || !outlet.dineInEnabled) {
    return { ok: false, code: 'CAPABILITY_UNSUPPORTED', message: 'Table booking is not enabled at this venue.' };
  }

  let hold: ReservationHold | undefined;
  if (params.holdId) {
    hold = db.reservationHolds.get(params.holdId);
    if (!hold || hold.status !== 'ACTIVE' || hold.customerId !== params.customerId) {
      return {
        ok: false,
        code: 'BOOKING_HOLD_EXPIRED',
        message: 'Your table hold expired. Please select a slot again.',
      };
    }
  }

  const used = getBookedSeatsForSlot(params.outletId, params.date, params.slotLabel, hold?.id);
  if (used + params.partySize > outlet.totalTableSeats) {
    return {
      ok: false,
      code: 'SLOT_UNAVAILABLE',
      message: 'This table slot was just filled. Please choose another time.',
    };
  }

  if (hold) hold.status = 'CONSUMED';

  const slot = STANDARD_SLOTS.find((s) => s.label === params.slotLabel) ?? STANDARD_SLOTS[0];
  const startAt = `${params.date}T${String(slot.startHour).padStart(2, '0')}:${String(slot.startMin).padStart(2, '0')}:00+05:30`;
  const endHour = slot.startHour + Math.floor((slot.startMin + slot.durationMin) / 60);
  const endMin = (slot.startMin + slot.durationMin) % 60;
  const endAt = `${params.date}T${String(endHour).padStart(2, '0')}:${String(endMin).padStart(2, '0')}:00+05:30`;

  const now = new Date().toISOString();
  const isFirstParty = outlet.sourceClass === 'FIRST_PARTY_POS';
  const id = `res_${crypto.randomBytes(5).toString('hex')}`;
  const publicRef = `KKB-${Math.floor(1000 + Math.random() * 9000)}`;

  const reservation: Reservation = {
    id,
    publicRef,
    customerId: params.customerId,
    guestName: params.guestName,
    guestPhoneMasked: params.guestPhoneMasked,
    outletId: outlet.id,
    outletName: outlet.name,
    date: params.date,
    slotLabel: params.slotLabel,
    startAt,
    endAt,
    timezone: 'Asia/Kolkata',
    partySize: params.partySize,
    seatingPreference: params.seatingPreference,
    notes: params.notes,
    // First-party POS confirms immediately; external website starts CONFIRMATION_PENDING until verified ack
    status: isFirstParty ? 'CONFIRMED' : 'CONFIRMATION_PENDING',
    confirmationCode: isFirstParty ? `TBL-${Math.floor(1000 + Math.random() * 9000)}` : undefined,
    depositMinor: outlet.depositRequiredMinor,
    depositStatus: outlet.depositRequiredMinor > 0 ? 'PAID' : 'NOT_REQUIRED',
    cancellationPolicy: outlet.cancellationPolicy,
    sourceClass: outlet.sourceClass,
    externalReservationId: isFirstParty ? `pos_bk_${id}` : null,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };

  db.reservations.set(reservation.id, reservation);
  return { ok: true, reservation };
}
