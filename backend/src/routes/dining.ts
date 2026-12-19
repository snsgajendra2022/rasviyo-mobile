import { Router } from 'express';
import { z } from 'zod';
import {
  confirmReservationFromHoldOrDirect,
  createReservationHold,
  getAvailableSlots,
  getBookedSeatsForSlot,
} from '../domain/reservations.js';
import { transitionReservation } from '../domain/stateMachines.js';
import { checkIdempotency, fail, ok, requireAuth } from '../middleware/core.js';
import { db } from '../store/db.js';

export const diningRouter = Router();

diningRouter.get('/dining/restaurants', (req, res) => {
  const list = Array.from(db.outlets.values()).filter((o) => o.dineInEnabled && o.isOpen);
  return ok(req, res, list);
});

diningRouter.get('/dining/outlets/:id/slots', (req, res) => {
  const outlet = db.outlets.get(String(req.params.id));
  if (!outlet || !outlet.dineInEnabled) {
    return fail(req, res, 404, 'CAPABILITY_UNSUPPORTED', 'Table reservations are not available for this restaurant.');
  }
  const date = String(req.query.date ?? new Date().toISOString().slice(0, 10));
  const partySize = Math.max(1, Math.min(16, Number(req.query.partySize ?? 2)));
  const slots = getAvailableSlots(outlet.id, date, partySize);
  return ok(req, res, {
    outletId: outlet.id,
    outletName: outlet.name,
    date,
    partySize,
    totalTableSeats: outlet.totalTableSeats,
    slots,
  });
});

diningRouter.post('/reservations/holds', requireAuth(), (req, res) => {
  const parsed = z
    .object({
      outletId: z.string(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      slotLabel: z.string(),
      partySize: z.number().int().min(1).max(16),
      seatingPreference: z.string().optional(),
      ttlSeconds: z.number().int().min(1).max(600).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_HOLD', 'Select outlet, date, slot and party size.');

  const result = createReservationHold({
    ...parsed.data,
    customerId: req.user!.id,
  });
  if (!result.ok) return fail(req, res, 409, result.code, result.message);
  return ok(req, res, result.hold, 201);
});

diningRouter.post('/reservations', requireAuth(), (req, res) => {
  const idem = checkIdempotency(req, res, 'POST /reservations');
  if (idem.handled) return;

  const parsed = z
    .object({
      outletId: z.string(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      slotLabel: z.string(),
      partySize: z.number().int().min(1).max(16),
      seatingPreference: z.string().optional(),
      notes: z.string().max(200).optional(),
      holdId: z.string().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_RESERVATION', 'Check your booking details.');

  const user = req.user!;
  const maskedPhone = `${user.phoneE164.slice(0, 5)}••••${user.phoneE164.slice(-2)}`;
  const result = confirmReservationFromHoldOrDirect({
    ...parsed.data,
    customerId: user.id,
    guestName: user.name,
    guestPhoneMasked: maskedPhone,
  });
  if (!result.ok) return fail(req, res, 409, result.code, result.message);

  const responsePayload = { data: result.reservation, meta: { requestId: req.requestId } };
  idem.save?.(201, responsePayload);
  return res.status(201).json(responsePayload);
});

diningRouter.get('/me/reservations', requireAuth(), (req, res) => {
  const list = Array.from(db.reservations.values())
    .filter((r) => r.customerId === req.user!.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return ok(req, res, list);
});

diningRouter.get('/reservations/:id', requireAuth(), (req, res) => {
  const reservation = db.reservations.get(String(req.params.id));
  if (!reservation) return fail(req, res, 404, 'RESERVATION_NOT_FOUND', 'Booking not found.');
  const isOwner = reservation.customerId === req.user!.id;
  const isStaff = req.user!.roles.some((r) => ['OPS_ADMIN', 'PARTNER_OWNER', 'PARTNER_MANAGER'].includes(r));
  if (!isOwner && !isStaff) return fail(req, res, 403, 'ACCESS_DENIED', 'Access denied.');
  return ok(req, res, reservation);
});

diningRouter.post('/reservations/:id/modify', requireAuth(), (req, res) => {
  const reservation = db.reservations.get(String(req.params.id));
  if (!reservation || reservation.customerId !== req.user!.id) {
    return fail(req, res, 404, 'RESERVATION_NOT_FOUND', 'Booking not found.');
  }
  if (!['CONFIRMED', 'CONFIRMATION_PENDING', 'REQUESTED'].includes(reservation.status)) {
    return fail(req, res, 409, 'BOOKING_STATE_CONFLICT', 'This booking can no longer be modified.');
  }
  const parsed = z
    .object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      slotLabel: z.string(),
      partySize: z.number().int().min(1).max(16),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_MODIFY', 'Provide valid date, slot and party size.');

  const outlet = db.outlets.get(reservation.outletId);
  if (!outlet) return fail(req, res, 404, 'OUTLET_NOT_FOUND', 'Venue not found.');

  const used = getBookedSeatsForSlot(outlet.id, parsed.data.date, parsed.data.slotLabel);
  const adjustedUsed =
    parsed.data.date === reservation.date && parsed.data.slotLabel === reservation.slotLabel
      ? Math.max(0, used - reservation.partySize)
      : used;

  if (adjustedUsed + parsed.data.partySize > outlet.totalTableSeats) {
    return fail(req, res, 409, 'SLOT_UNAVAILABLE', 'Selected new slot does not have enough seats. Original booking kept.');
  }

  reservation.date = parsed.data.date;
  reservation.slotLabel = parsed.data.slotLabel;
  reservation.partySize = parsed.data.partySize;
  reservation.version += 1;
  reservation.updatedAt = new Date().toISOString();
  return ok(req, res, reservation);
});

diningRouter.post('/reservations/:id/cancel', requireAuth(), (req, res) => {
  const reservation = db.reservations.get(String(req.params.id));
  if (!reservation || reservation.customerId !== req.user!.id) {
    return fail(req, res, 404, 'RESERVATION_NOT_FOUND', 'Booking not found.');
  }
  const tr = transitionReservation(reservation, 'CANCELLED', 'reservation.cancelled');
  if (!tr.ok) return fail(req, res, 409, 'BOOKING_STATE_CONFLICT', tr.error);
  if (reservation.depositStatus === 'PAID') {
    reservation.depositStatus = 'REFUNDED';
  }
  return ok(req, res, reservation);
});
