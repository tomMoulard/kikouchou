/**
 * Person Repository
 *
 * Provides CRUD operations for Person entities with automatic color assignment.
 * All operations use the Dexie.js database and branded types for type safety.
 *
 * @module lib/db/repositories/person-repository
 */

import { db } from '@/lib/db/database';
import {
  MAX_LENGTHS,
  normalizeChildSeat,
  normalizeDietaryTags,
  normalizeExtraStays,
  sanitizeOptionalText,
  sanitizePersonData,
} from '@/lib/db/sanitize';
import { computeStayWidening } from '@/lib/db/stay-widening';
import { createPersonId } from '@/lib/db/utils';
import type { Expense, ISODateString, Person, PersonFormData, PersonId, TripId } from '@/types';
import { getDefaultPersonColor, normalizePersonHeadcount } from '@/types';
import { repositoryError } from '@/lib/db/repository-error';
import { announceGuestChange, authorPatch } from '@/lib/notifications/guest-change';
import { recordGuestAdded } from '@/lib/achievements/store';

/**
 * Creates a new person in the database.
 *
 * @param tripId - The trip this person belongs to
 * @param data - The person form data (name, color)
 * @returns The created Person object
 *
 * @example
 * ```typescript
 * const person = await createPerson(tripId, {
 *   name: 'Marie',
 *   color: '#ef4444',
 * });
 * ```
 */
export async function createPerson(
  tripId: TripId,
  data: PersonFormData,
): Promise<Person> {
  // Sanitize input data (trim whitespace, enforce max lengths)
  const sanitizedData = sanitizePersonData(data);

  try {
    const person: Person = {
      id: createPersonId(),
      tripId,
      ...sanitizedData,
      ...authorPatch(tripId, 'create'),
    };

    await db.persons.add(person);
    announceGuestChange(tripId, 'guests', person.id);
    void recordGuestAdded();
    return person;
  } catch (error) {
    throw repositoryError(`Failed to create person "${sanitizedData.name}" for trip ${tripId}`, error);
  }
}

/**
 * Creates a new person with an automatically assigned color.
 *
 * The color is selected from the default palette based on the current
 * number of persons in the trip, cycling through if needed.
 *
 * @param tripId - The trip this person belongs to
 * @param name - The person's display name
 * @returns The created Person object with auto-assigned color
 *
 * @example
 * ```typescript
 * const person = await createPersonWithAutoColor(tripId, 'Marie');
 * // Color is automatically assigned
 * ```
 */
export async function createPersonWithAutoColor(
  tripId: TripId,
  name: string,
): Promise<Person> {
  try {
    const existingCount = await db.persons.where('tripId').equals(tripId).count(),
     color = getDefaultPersonColor(existingCount);

    return createPerson(tripId, { name, color });
  } catch (error) {
    // If it's already our wrapped error from createPerson, re-throw as-is
    if (error instanceof Error && error.message.startsWith('Failed to create person')) {
      throw error;
    }
    throw repositoryError(`Failed to create person "${name}" with auto color for trip ${tripId}`, error);
  }
}

/**
 * Retrieves all persons for a trip, ordered by name.
 *
 * Uses the compound index [tripId+name] for efficient querying.
 *
 * @param tripId - The trip ID to filter by
 * @returns Array of persons sorted by name ascending
 *
 * @example
 * ```typescript
 * const persons = await getPersonsByTripId(tripId);
 * ```
 */
export async function getPersonsByTripId(tripId: TripId): Promise<Person[]> {
  return db.persons.where('[tripId+name]').between([tripId, ''], [tripId, '\uffff']).toArray();
}

/**
 * Retrieves a person by their unique ID.
 *
 * @param id - The person's unique identifier
 * @returns The person if found, undefined otherwise
 *
 * @example
 * ```typescript
 * const person = await getPersonById(personId);
 * if (person) {
 *   console.log(person.name);
 * }
 * ```
 */
export async function getPersonById(id: PersonId): Promise<Person | undefined> {
  return db.persons.get(id);
}

/**
 * Updates an existing person with partial data.
 *
 * Only the provided fields in `data` are updated.
 *
 * @deprecated Use {@link updatePersonWithOwnershipCheck} instead.
 * This function will be removed in a future version.
 *
 * @param id - The person's unique identifier
 * @param data - Partial person form data to update
 * @throws {Error} If the person with the given ID does not exist
 *
 * @example
 * ```typescript
 * await updatePerson(personId, { name: 'New Name' });
 * await updatePerson(personId, { color: '#3b82f6' });
 * ```
 */
export async function updatePerson(
  id: PersonId,
  data: Partial<PersonFormData>,
): Promise<void> {
  // Sanitize input data (trim whitespace, enforce max lengths)
  const sanitizedData: Partial<PersonFormData> = { ...data };
  if (sanitizedData.name !== undefined) {
    sanitizedData.name = sanitizePersonData({
      name: sanitizedData.name,
      color: '#000000',
    }).name;
  }
  if (sanitizedData.notes !== undefined) {
    sanitizedData.notes = sanitizeOptionalText(sanitizedData.notes, MAX_LENGTHS.personNotes);
  }
  if (sanitizedData.phone !== undefined) {
    sanitizedData.phone = sanitizeOptionalText(sanitizedData.phone, MAX_LENGTHS.personPhone);
  }
  if (sanitizedData.headcount !== undefined) {
    sanitizedData.headcount = normalizePersonHeadcount(sanitizedData.headcount);
  }
  if (sanitizedData.childSeat !== undefined) {
    sanitizedData.childSeat = normalizeChildSeat(sanitizedData.childSeat);
  }
  if (sanitizedData.dietaryTags !== undefined) {
    sanitizedData.dietaryTags = normalizeDietaryTags(sanitizedData.dietaryTags);
  }
  if (sanitizedData.dietaryNote !== undefined) {
    sanitizedData.dietaryNote = sanitizeOptionalText(
      sanitizedData.dietaryNote,
      MAX_LENGTHS.personDietaryNote,
    );
  }
  if (sanitizedData.extraStays !== undefined) {
    const extraStays = normalizeExtraStays(sanitizedData.extraStays);
    sanitizedData.extraStays = extraStays.length > 0 ? extraStays : undefined;
  }
  // Note: color field is not sanitized (it's a hex color, not free text)

  const updatedCount = await db.persons.update(id, sanitizedData);

  if (updatedCount === 0) {
    throw new Error(`Person with id "${id}" not found`);
  }
}

/**
 * Deletes a person and all their associated data.
 *
 * Removes in a single atomic transaction:
 * - Room assignments for this person
 * - Transports (arrivals/departures) for this person
 * - The person record itself
 *
 * Also clears driverId references in transports where this person was the driver.
 *
 * @deprecated Use {@link deletePersonWithOwnershipCheck} instead.
 * This function will be removed in a future version.
 *
 * @param id - The person's unique identifier
 *
 * @example
 * ```typescript
 * await deletePerson(personId);
 * // Person, their assignments, and transports are deleted
 * ```
 */
export async function deletePerson(id: PersonId): Promise<void> {
  try {
    await db.transaction(
      'rw',
      [
        db.persons,
        db.roomAssignments,
        db.transports,
        db.rides,
        db.vehicles,
        db.activities,
        db.expenses,
        db.meals,
        db.shoppingItems,
      ],
      async () => {
        // Delete related records in parallel
        await Promise.all([
          // Delete room assignments for this person
          db.roomAssignments.where('personId').equals(id).delete(),

          // Delete transports for this person
          db.transports.where('personId').equals(id).delete(),

          // Clear driverId references where this person was the driver
          db.transports
            .where('driverId')
            .equals(id)
            .modify({ driverId: undefined }),

          // Same, for the rides they were driving. The ride itself survives:
          // the others still need to get to the station, and a ride with no
          // driver is exactly the "needs somebody to volunteer" state.
          db.rides.where('driverId').equals(id).modify({ driverId: undefined }),

          // And for a car they owned. The car survives too — it is still parked
          // outside and still seats five — but a dangling `ownerId` renders as
          // a blank owner and makes the row unfilterable by owner forever.
          db.vehicles.where('ownerId').equals(id).modify({ ownerId: undefined }),

          // Drop the guest from every activity they had joined or organized
          removePersonFromActivities(id),

          // Take the guest out of the trip's accounts
          removePersonFromExpenses(id),

          // Take the guest off the meals they were in charge of, and off the
          // shopping lines they said they would buy. Both survive: dinner still
          // happens, and the bread still has to be bought.
          removePersonFromMeals(id),
        ]);

        // Delete the person
        await db.persons.delete(id);
      },
    );
  } catch (error) {
    throw repositoryError(`Failed to delete person ${id}`, error);
  }
}

/**
 * Gets the count of persons for a trip.
 *
 * @param tripId - The trip ID to count persons for
 * @returns Number of persons in the trip
 *
 * @example
 * ```typescript
 * const count = await getPersonCount(tripId);
 * ```
 */
export async function getPersonCount(tripId: TripId): Promise<number> {
  return db.persons.where('tripId').equals(tripId).count();
}

/**
 * Searches for persons by name within a trip.
 *
 * Case-insensitive partial match search.
 *
 * @param tripId - The trip ID to search within
 * @param query - The search query string
 * @returns Array of matching persons
 *
 * @example
 * ```typescript
 * const results = await searchPersonsByName(tripId, 'mar');
 * // Returns persons like "Marie", "Marc", etc.
 * ```
 */
export async function searchPersonsByName(
  tripId: TripId,
  query: string,
): Promise<Person[]> {
  const lowerQuery = query.toLowerCase();
  return db.persons
    .where('tripId')
    .equals(tripId)
    .filter((person) => person.name.toLowerCase().includes(lowerQuery))
    .toArray();
}

// ============================================================================
// Transactional Operations with Ownership Validation (CR-2 fix)
// ============================================================================

/**
 * Updates a person with ownership validation in a single transaction.
 * Prevents TOCTOU race condition by combining validation and mutation atomically.
 *
 * @param id - The person's unique identifier
 * @param tripId - The expected trip ID for ownership validation
 * @param data - Partial person form data to update
 * @throws {Error} If person not found or doesn't belong to the specified trip
 *
 * @example
 * ```typescript
 * await updatePersonWithOwnershipCheck(personId, currentTripId, { name: 'New Name' });
 * ```
 */
export async function updatePersonWithOwnershipCheck(
  id: PersonId,
  tripId: TripId,
  data: Partial<PersonFormData>,
): Promise<void> {
  await db.transaction('rw', db.persons, async () => {
    const person = await db.persons.get(id);

    if (!person) {
      throw new Error(`Person with ID "${id}" not found`);
    }
    if (person.tripId !== tripId) {
      throw new Error('Cannot update person: person does not belong to current trip');
    }

    const patch: Partial<PersonFormData> = { ...data };
    if (patch.name !== undefined) {
      patch.name = sanitizePersonData({ name: patch.name, color: '#000000' }).name;
    }
    if (patch.notes !== undefined) {
      patch.notes = sanitizeOptionalText(patch.notes, MAX_LENGTHS.personNotes);
    }
    if (patch.phone !== undefined) {
      patch.phone = sanitizeOptionalText(patch.phone, MAX_LENGTHS.personPhone);
    }
    if (patch.headcount !== undefined) {
      patch.headcount = normalizePersonHeadcount(patch.headcount);
    }
    if (patch.childSeat !== undefined) {
      patch.childSeat = normalizeChildSeat(patch.childSeat);
    }
    if (patch.dietaryTags !== undefined) {
      patch.dietaryTags = normalizeDietaryTags(patch.dietaryTags);
    }
    if (patch.dietaryNote !== undefined) {
      patch.dietaryNote = sanitizeOptionalText(patch.dietaryNote, MAX_LENGTHS.personDietaryNote);
    }
    if (patch.extraStays !== undefined) {
      const extraStays = normalizeExtraStays(patch.extraStays);
      patch.extraStays = extraStays.length > 0 ? extraStays : undefined;
    }

    await db.persons.update(id, { ...patch, ...authorPatch(tripId, 'update') });
  });
  announceGuestChange(tripId, 'guests', id);
}

/**
 * Widens the guest's stated stay so that it covers a room booking.
 *
 * Called by every booking write. A room night means the guest is there, and
 * the timelines draw a booking clipped to the stay, so a booking outside the
 * stay saved and showed nothing new until the stay moved with it. See
 * `lib/db/stay-widening` for which stay is widened and which guests are left
 * alone.
 *
 * @param tripId - The trip the booking belongs to
 * @param personId - The guest the booking is for
 * @param startDate - The booking's check-in day
 * @param endDate - The booking's check-out day
 */
export async function widenGuestStayToCoverBooking(
  tripId: TripId,
  personId: PersonId,
  startDate: ISODateString,
  endDate: ISODateString,
): Promise<void> {
  const person = await db.persons.get(personId);
  if (!person || person.tripId !== tripId) return;

  const patch = computeStayWidening(person, { startDate, endDate });
  if (!patch) return;

  await updatePersonWithOwnershipCheck(personId, tripId, patch);
}

/**
 * Deletes a person with ownership validation in a single transaction.
 * Prevents TOCTOU race condition by combining validation and deletion atomically.
 * Also deletes associated room assignments and transports.
 *
 * @param id - The person's unique identifier
 * @param tripId - The expected trip ID for ownership validation
 * @throws {Error} If person not found or doesn't belong to the specified trip
 *
 * @example
 * ```typescript
 * await deletePersonWithOwnershipCheck(personId, currentTripId);
 * ```
 */
export async function deletePersonWithOwnershipCheck(
  id: PersonId,
  tripId: TripId,
): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.persons,
      db.roomAssignments,
      db.transports,
      db.rides,
      db.vehicles,
      db.activities,
      db.expenses,
      db.meals,
      db.shoppingItems,
    ],
    async () => {
      const person = await db.persons.get(id);

      if (!person) {
        throw new Error(`Person with ID "${id}" not found`);
      }
      if (person.tripId !== tripId) {
        throw new Error('Cannot delete person: person does not belong to current trip');
      }

      // Delete related records in parallel
      await Promise.all([
        // Delete room assignments for this person
        db.roomAssignments.where('personId').equals(id).delete(),

        // Delete transports for this person
        db.transports.where('personId').equals(id).delete(),

        // Clear driverId references where this person was the driver
        db.transports
          .where('driverId')
          .equals(id)
          .modify({ driverId: undefined }),

        // Same, for the rides they were driving. The ride itself survives:
        // the others still need to get to the station, and a ride with no
        // driver is exactly the "needs somebody to volunteer" state.
        db.rides.where('driverId').equals(id).modify({ driverId: undefined }),

        // And for a car they owned. The car survives too — it is still parked
        // outside and still seats five — but a dangling `ownerId` renders as
        // a blank owner and makes the row unfilterable by owner forever.
        db.vehicles.where('ownerId').equals(id).modify({ ownerId: undefined }),

        // Drop the guest from every activity they had joined or organized
        removePersonFromActivities(id),

        // Take the guest out of the trip's accounts
        removePersonFromExpenses(id),

        // Take the guest off the meals they were in charge of, and off the
        // shopping lines they said they would buy. Both survive: dinner still
        // happens, and the bread still has to be bought.
        removePersonFromMeals(id),
      ]);

      // Delete the person
      await db.persons.delete(id);
    },
  );
}

/**
 * Removes a guest from the shared agenda: drops them from every activity's
 * participant list and clears them as organizer.
 *
 * Activities themselves are kept — an outing does not disappear because the
 * person who proposed it left the trip.
 *
 * @param id - The person being deleted
 *
 * @internal Called from within the person delete transactions.
 */
async function removePersonFromActivities(id: PersonId): Promise<void> {
  await db.activities
    .where('participantIds')
    .equals(id)
    .modify((activity) => {
      activity.participantIds = (activity.participantIds ?? []).filter(
        (participantId) => participantId !== id,
      );
    });

  await db.activities
    .where('organizerId')
    .equals(id)
    .modify({ organizerId: undefined });

  // Invitations have no index, so the activities a guest was only invited to
  // are found by a filter. Not through the guest's row: this runs beside its
  // deletion, and the row may be gone already.
  await db.activities
    .filter(
      (activity) =>
        Boolean(activity.invitedIds?.includes(id)) ||
        Boolean(activity.declinedIds?.includes(id)) ||
        activity.invitedBy === id,
    )
    .modify((activity) => {
      if (activity.invitedIds) {
        activity.invitedIds = activity.invitedIds.filter((invited) => invited !== id);
      }
      if (activity.declinedIds) {
        activity.declinedIds = activity.declinedIds.filter((declined) => declined !== id);
      }
      if (activity.invitedBy === id) {
        delete activity.invitedBy;
      }
    });
}

/**
 * Removes a guest from the meal planner: drops them from every meal they were
 * in charge of and clears them as buyer on the shopping list.
 *
 * @param id - The person being deleted
 *
 * @internal Called from within the person delete transactions.
 */
async function removePersonFromMeals(id: PersonId): Promise<void> {
  await db.meals
    .where('organizerIds')
    .equals(id)
    .modify((meal) => {
      meal.organizerIds = (meal.organizerIds ?? []).filter(
        (organizerId) => organizerId !== id,
      );
    });

  await db.shoppingItems.where('buyerId').equals(id).modify({ buyerId: undefined });
}

/**
 * Takes a guest out of the trip's accounts.
 *
 * Two different things happen, because a payer and a beneficiary are not the
 * same kind of reference:
 *
 * - a line the guest **paid** is deleted. The arithmetic has no reading for a
 *   payer who is not on the trip: their balance would name somebody the page
 *   cannot show, and no settling payment could ever clear it;
 * - a line the guest merely **benefited** from keeps its other shares and loses
 *   theirs, which is the rule the agenda already applies to a participant.
 *
 * A line that had only this guest as its beneficiary is left with an empty
 * split list, which the money page reads as a line that moves nobody's money.
 * That is deliberate: the payer's own record of what they spent survives the
 * departure of the person it was for.
 *
 * @param id - The person being deleted
 *
 * @internal Called from within the person delete transactions.
 */
async function removePersonFromExpenses(id: PersonId): Promise<void> {
  await db.expenses.where('payerId').equals(id).delete();

  await db.expenses.toCollection().modify((expense: Expense) => {
    const splits = expense.splits ?? [];
    if (!splits.some((split) => split.personId === id)) {
      return;
    }
    expense.splits = splits.filter((split) => split.personId !== id);
  });
}
