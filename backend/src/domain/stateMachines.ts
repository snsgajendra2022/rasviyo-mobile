import crypto from 'node:crypto';
import { db } from '../store/db.js';
import type { Order, OrderState, Reservation, ReservationStatus, UserRole } from '../types.js';

const ORDER_TRANSITIONS: Record<OrderState, OrderState[]> = {
  DRAFT: ['PAYMENT_PENDING', 'SUBMITTED', 'EXPIRED'],
  PAYMENT_PENDING: ['SUBMITTED', 'CANCELLED', 'EXPIRED'],
  SUBMITTED: ['ACCEPTED', 'REJECTED', 'CANCELLED', 'EXPIRED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY_FOR_PICKUP', 'CANCELLED'],
  READY_FOR_PICKUP: ['PICKED_UP', 'DELIVERED', 'CANCELLED'],
  PICKED_UP: ['DELIVERED', 'DELIVERY_FAILED'],
  DELIVERED: [],
  CANCELLED: [],
  REJECTED: [],
  EXPIRED: [],
  DELIVERY_FAILED: [],
};

const RESERVATION_TRANSITIONS: Record<ReservationStatus, ReservationStatus[]> = {
  REQUESTED: ['HOLD_ACTIVE', 'CONFIRMATION_PENDING', 'CONFIRMED', 'DECLINED', 'CANCELLED'],
  HOLD_ACTIVE: ['CONFIRMATION_PENDING', 'CONFIRMED', 'HOLD_EXPIRED', 'CANCELLED'],
  CONFIRMATION_PENDING: ['CONFIRMED', 'DECLINED', 'CANCELLED'],
  CONFIRMED: ['ARRIVED', 'SEATED', 'CANCELLED', 'NO_SHOW'],
  ARRIVED: ['SEATED', 'CANCELLED', 'NO_SHOW'],
  SEATED: ['COMPLETED'],
  COMPLETED: [],
  DECLINED: [],
  HOLD_EXPIRED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export function canTransitionOrder(from: OrderState, to: OrderState): boolean {
  return ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export function transitionOrder(
  order: Order,
  to: OrderState,
  actorId: string,
  actorRole: UserRole,
  eventType: string,
  reason?: string
): { ok: true } | { ok: false; error: string } {
  if (!canTransitionOrder(order.orderState, to)) {
    return {
      ok: false,
      error: `Invalid order state transition from ${order.orderState} to ${to}.`,
    };
  }
  const now = new Date().toISOString();
  const oldState = order.orderState;
  order.orderState = to;
  order.version += 1;
  order.updatedAt = now;
  const seq = order.events.length + 1;
  order.events.push({
    id: `oe_${crypto.randomBytes(5).toString('hex')}`,
    sequence: seq,
    type: eventType,
    oldState,
    newState: to,
    actorRole,
    actorId,
    reason,
    createdAt: now,
  });

  db.outboxEvents.push({
    id: `out_${crypto.randomBytes(6).toString('hex')}`,
    aggregateId: order.id,
    type: eventType,
    payload: { orderId: order.id, publicRef: order.publicRef, oldState, newState: to, sequence: seq },
    createdAt: now,
  });

  return { ok: true };
}

export function canTransitionReservation(from: ReservationStatus, to: ReservationStatus): boolean {
  return RESERVATION_TRANSITIONS[from]?.includes(to) ?? false;
}

export function transitionReservation(
  reservation: Reservation,
  to: ReservationStatus,
  eventType: string
): { ok: true } | { ok: false; error: string } {
  if (!canTransitionReservation(reservation.status, to)) {
    return {
      ok: false,
      error: `Invalid reservation transition from ${reservation.status} to ${to}.`,
    };
  }
  const now = new Date().toISOString();
  const oldStatus = reservation.status;
  reservation.status = to;
  reservation.version += 1;
  reservation.updatedAt = now;

  db.outboxEvents.push({
    id: `out_${crypto.randomBytes(6).toString('hex')}`,
    aggregateId: reservation.id,
    type: eventType,
    payload: { reservationId: reservation.id, publicRef: reservation.publicRef, oldStatus, newStatus: to },
    createdAt: now,
  });

  return { ok: true };
}
