/**
 * @fileoverview Widens a guest's stated stay so that it covers a room booking.
 *
 * A booking is drawn clipped to the stay it overlaps most (calendar and room
 * timelines), so a booking edited to start before the guest arrives, or to
 * end after they leave, used to save and then show nothing new. A room night
 * means the guest is there, so the booking moves the stay instead: presence,
 * meals, counts and the bar then all agree.
 *
 * Only a stated stay is widened. A guest whose stay is read from their travel
 * or from the trip's dates has nothing stored to widen, and turning a derived
 * stay into a stated one would stop it following their travel.
 *
 * @module lib/db/stay-widening
 */

import type { GuestStayPeriod, ISODateString, Person } from '@/types';

// ============================================================================
// Type Definitions
// ============================================================================

/** The fields of a person that a widening rewrites. */
export type StayWideningPatch = Pick<Person, 'stayStartDate' | 'stayEndDate' | 'extraStays'>;

interface BookingWindow {
  readonly startDate: ISODateString;
  readonly endDate: ISODateString;
}

// ============================================================================
// Constants
// ============================================================================

const DAY_MS = 24 * 60 * 60 * 1000;

// ============================================================================
// Helpers
// ============================================================================

/** Whole days from `from` to `to`, both `YYYY-MM-DD`, read at UTC. */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

/** Nights the two windows share (check-out days excluded), 0 for none. */
function sharedNights(stay: GuestStayPeriod, booking: BookingWindow): number {
  const start = stay.startDate > booking.startDate ? stay.startDate : booking.startDate;
  const end = stay.endDate < booking.endDate ? stay.endDate : booking.endDate;
  return Math.max(0, daysBetween(start, end));
}

/** Days between the two windows when they do not touch, 0 when they do. */
function gapDays(stay: GuestStayPeriod, booking: BookingWindow): number {
  if (booking.endDate < stay.startDate) return daysBetween(booking.endDate, stay.startDate);
  if (stay.endDate < booking.startDate) return daysBetween(stay.endDate, booking.startDate);
  return 0;
}

// ============================================================================
// Exports
// ============================================================================

/**
 * Answers the patch that makes the guest's stays cover the booking, or null
 * when they already do, the booking covers no night, or the guest has no
 * stated stay.
 *
 * The stay widened is the one the booking shares most nights with, or the
 * nearest one when it shares none, so a booking in a further stay never
 * stretches the first one across the gap.
 */
export function computeStayWidening(
  person: Pick<Person, 'stayStartDate' | 'stayEndDate' | 'extraStays'>,
  booking: BookingWindow,
): StayWideningPatch | null {
  if (!person.stayStartDate || !person.stayEndDate) return null;
  if (booking.startDate >= booking.endDate) return null;

  const stays: GuestStayPeriod[] = [
    { startDate: person.stayStartDate, endDate: person.stayEndDate },
    ...(person.extraStays ?? []),
  ];
  const covered = stays.some(
    (stay) => stay.startDate <= booking.startDate && booking.endDate <= stay.endDate,
  );
  if (covered) return null;

  let hostIndex = 0;
  for (let index = 1; index < stays.length; index += 1) {
    const candidate = stays[index]!;
    const host = stays[hostIndex]!;
    const candidateNights = sharedNights(candidate, booking);
    const hostNights = sharedNights(host, booking);
    if (
      candidateNights > hostNights ||
      (candidateNights === 0 && hostNights === 0 && gapDays(candidate, booking) < gapDays(host, booking))
    ) {
      hostIndex = index;
    }
  }

  const host = stays[hostIndex]!;
  const widened: GuestStayPeriod = {
    startDate: host.startDate < booking.startDate ? host.startDate : booking.startDate,
    endDate: host.endDate > booking.endDate ? host.endDate : booking.endDate,
  };

  if (hostIndex === 0) {
    return { stayStartDate: widened.startDate, stayEndDate: widened.endDate };
  }
  const extraStays = (person.extraStays ?? []).map((stay, index) =>
    index === hostIndex - 1 ? widened : stay,
  );
  return { extraStays };
}
