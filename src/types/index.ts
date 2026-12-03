// ============================================================================
// Kikouchou PWA - Type Definitions
// A vacation house room assignment and arrivals/departures tracking application
// ============================================================================

// ============================================================================
// Branded Types for Type-Safe IDs
// ============================================================================

/**
 * Branded type pattern for nominal typing.
 * Prevents accidentally mixing IDs of different entity types.
 */
declare const __brand: unique symbol;

/**
 * Creates a branded type that is structurally a string but nominally distinct.
 * Exported for consumers who need to create custom branded types.
 * @template T - The brand identifier
 */
export type Brand<T extends string> = string & { readonly [__brand]: T };

/** Type-safe Trip identifier (nanoid generated) */
export type TripId = Brand<'TripId'>;

/** Type-safe Room identifier (nanoid generated) */
export type RoomId = Brand<'RoomId'>;

/** Type-safe Person identifier (nanoid generated) */
export type PersonId = Brand<'PersonId'>;

/** Type-safe RoomAssignment identifier (nanoid generated) */
export type RoomAssignmentId = Brand<'RoomAssignmentId'>;

/** Type-safe Transport identifier (nanoid generated) */
export type TransportId = Brand<'TransportId'>;

/** Type-safe Activity identifier (nanoid generated) */
export type ActivityId = Brand<'ActivityId'>;

/** Type-safe Expense identifier (nanoid generated) */
export type ExpenseId = Brand<'ExpenseId'>;

/** Type-safe Ride identifier (nanoid generated) */
export type RideId = Brand<'RideId'>;

/**
 * Names one train, flight or coach that several guests take together.
 *
 * Its value is the id of the first leg of the group, or a fresh nanoid for a
 * leg that left a group it had founded. Read it through `getSharedLegKey()`.
 */
export type SharedLegId = Brand<'SharedLegId'>;

/** Type-safe Vehicle identifier (nanoid generated) */
export type VehicleId = Brand<'VehicleId'>;

/** Type-safe Meal identifier (nanoid generated) */
export type MealId = Brand<'MealId'>;

/** Type-safe ShoppingItem identifier (nanoid generated) */
export type ShoppingItemId = Brand<'ShoppingItemId'>;

/** Type-safe Share identifier (shorter nanoid for sharing URLs) */
export type ShareId = Brand<'ShareId'>;

/** Type-safe GuestGroup identifier (nanoid generated) */
export type GuestGroupId = Brand<'GuestGroupId'>;

/** Type-safe GuestGroupMember identifier (nanoid generated) */
export type GuestGroupMemberId = Brand<'GuestGroupMemberId'>;

/** Type-safe cover photo identifier (nanoid generated) */
export type PhotoId = Brand<'PhotoId'>;

// ============================================================================
// Primitive Utility Types
// ============================================================================

/**
 * ISO 8601 date string in YYYY-MM-DD format (branded type).
 *
 * A calendar day as the viewer sees it. Use `toISODateStringFromString()` to
 * create one from a validated string and `toLocalISODateString()` from a Date;
 * `toISODateString()` reads UTC components and is not the day-key convention
 * (see `lib/utils/trip-days`).
 *
 * @example "2024-07-15"
 */
export type ISODateString = Brand<'ISODateString'>;

/**
 * ISO 8601 datetime string with timezone.
 * @example "2024-07-15T14:30:00.000Z"
 */
export type ISODateTimeString = string;

/**
 * Hexadecimal color string (branded type).
 * Use `toHexColor()` to create from a validated string.
 * @example "#ef4444"
 */
export type HexColor = Brand<'HexColor'>;

/**
 * Unix timestamp in milliseconds.
 * @example 1720000000000
 */
export type UnixTimestamp = number;

// ============================================================================
// Enumeration Types
// ============================================================================

/**
 * Transport event type indicating direction of travel.
 */
export type TransportType = 'arrival' | 'departure';

/**
 * Mode of transportation for arrivals and departures.
 */
export type TransportMode = 'train' | 'plane' | 'car' | 'bus' | 'other';

/**
 * Which way a car journey runs relative to the house.
 *
 * `pickup` fetches guests from a station or airport and brings them back;
 * `dropoff` takes them out to one. It is the ride's own direction, not the
 * direction of the legs it serves — a ride that drops Tom at the airport and
 * collects Alice on the way home is two rides, because it is two meetings.
 */
export type RideDirection = 'pickup' | 'dropoff';

/**
 * All ride directions, in the order they are offered in the form.
 */
export const RIDE_DIRECTIONS: readonly RideDirection[] = [
  'pickup',
  'dropoff',
] as const;

/**
 * What shape of car journey a ride is.
 *
 * `shuttle` is a car based at the house that meets guests at one place, a
 * station or an airport, and comes back. `carpool` is a guest driving their
 * own way to the trip, or home from it, and collecting other guests at their
 * own stops along the route. The {@link RideDirection} keeps its meaning for
 * both: `pickup` ends at the house, `dropoff` starts there.
 *
 * Absent on every ride written before carpools existed, and read as `shuttle`.
 */
export type RideKind = 'shuttle' | 'carpool';

/**
 * All ride kinds, in the order they are offered in the form.
 */
export const RIDE_KINDS: readonly RideKind[] = ['shuttle', 'carpool'] as const;

/**
 * Kind of child restraint a guest needs in a car.
 *
 * Deliberately *declared* rather than derived. Which seat a child needs is a
 * legal question answered by national regulation (R129/i-Size against the older
 * R44), it depends on height as well as age and weight, and it changes. The app
 * stores no birthdate and no weight, and encoding a compliance table in a
 * holiday-house planner would be a promise it cannot keep. The parent knows the
 * answer; this records it.
 */
export type ChildSeatKind = 'rearFacing' | 'forwardFacing' | 'booster';

/**
 * All child seat kinds, in increasing order of child size.
 */
export const CHILD_SEAT_KINDS: readonly ChildSeatKind[] = [
  'rearFacing',
  'forwardFacing',
  'booster',
] as const;

/**
 * A diet a guest follows, as a fixed tag the meal planner can count.
 *
 * Tags rather than free text, because the cook's question is a number: "how
 * many of the twelve at dinner eat no meat?". An allergy is too varied for a
 * list and stays in {@link Person.dietaryNote}.
 */
export type DietaryTag =
  | 'vegetarian'
  | 'vegan'
  | 'pescatarian'
  | 'glutenFree'
  | 'lactoseFree'
  | 'noPork';

/**
 * All diet tags, in the order the guest form offers them.
 */
export const DIETARY_TAGS: readonly DietaryTag[] = [
  'vegetarian',
  'vegan',
  'pescatarian',
  'glutenFree',
  'lactoseFree',
  'noPork',
] as const;

/**
 * Which meal of the day a {@link Meal} is.
 *
 * Lunch and dinner only: breakfast is the meal everybody serves themselves,
 * and a grid with a third empty row per day buried the two that need a cook.
 */
export type MealSlot = 'lunch' | 'dinner';

/**
 * All meal slots, in the order of the day.
 */
export const MEAL_SLOTS: readonly MealSlot[] = ['lunch', 'dinner'] as const;

/**
 * Where a meal happens, which decides what the planner asks of it.
 *
 * - `home`: cooked in the house. Somebody cooks and somebody shops.
 * - `restaurant`: eaten out. Somebody books, nobody cooks.
 * - `picnic`: carried out. Somebody packs it.
 */
export type MealKind = 'home' | 'restaurant' | 'picnic';

/**
 * All meal kinds, in the order the meal form offers them.
 */
export const MEAL_KINDS: readonly MealKind[] = ['home', 'restaurant', 'picnic'] as const;

/**
 * Kind given to a meal created without one.
 */
export const DEFAULT_MEAL_KIND: MealKind = 'home';

/**
 * Minutes before a ride's meeting time that the driver must set off, when the
 * ride does not say otherwise.
 */
export const DEFAULT_LEAD_TIME_MINUTES = 30;

/**
 * Bounds for {@link Ride.leadTimeMinutes}.
 *
 * Zero is allowed — a guest already at the station leaves now — and the upper
 * bound exists because this value is subtracted from an instant and rendered:
 * an unbounded one arriving over sync would put a "leave now" alert years in
 * the past and keep it permanently on screen.
 */
export const MIN_LEAD_TIME_MINUTES = 0;
export const MAX_LEAD_TIME_MINUTES = 24 * 60;

/**
 * Bounds for {@link Vehicle.seatCount}.
 *
 * The upper bound is a minibus, not a coach, and it is a guard rather than a
 * product limit: an unbounded capacity arriving from a peer used to reach
 * `Array.from({length: capacity})` elsewhere in this codebase and permanently
 * OOM the tab.
 */
export const MIN_VEHICLE_SEAT_COUNT = 1;
export const MAX_VEHICLE_SEAT_COUNT = 99;

/**
 * Bounds for {@link Room.capacity}.
 *
 * This is the bound AGENTS.md's "unbounded `capacity` reached
 * `Array.from({length: capacity})` and OOM'd the tab permanently" paragraph is
 * about. The room timeline still renders one element per bed
 * (`RoomOccupancyTimeline`), so the value has to be a real number of beds
 * before it is stored, not merely before it is drawn.
 *
 * `lib/sync/templates.ts` carried a private copy of the upper bound; both
 * boundaries read this one, so a template and a CRDT projection cannot disagree
 * about what a room may hold.
 */
export const MIN_ROOM_CAPACITY = 1;
export const MAX_ROOM_CAPACITY = 50;

/**
 * Kind of shared activity planned during a trip.
 *
 * Categories drive the icon and colour used on the activity list, the
 * activity timeline and the calendar, so guests can scan the agenda at a glance.
 */
export type ActivityCategory =
  | 'horticulture' // Garden visits, plant fairs, greenhouse tours
  | 'visit'        // Sightseeing, museums, monuments
  | 'hike'         // Walks, hikes, bike rides
  | 'beach'        // Beach, pool, swimming
  | 'sport'        // Sports and games outdoors
  | 'meal'         // Shared meals, restaurants, barbecues
  | 'culture'      // Concerts, cinema, festivals
  | 'market'       // Markets, groceries, shopping
  | 'workshop'     // Workshops, cooking, crafts
  | 'other';       // Anything else

/**
 * All activity categories, in the order they are offered in the form.
 */
export const ACTIVITY_CATEGORIES: readonly ActivityCategory[] = [
  'horticulture',
  'visit',
  'hike',
  'beach',
  'sport',
  'meal',
  'culture',
  'market',
  'workshop',
  'other',
] as const;

/**
 * Default category used when none is selected.
 */
export const DEFAULT_ACTIVITY_CATEGORY: ActivityCategory = 'other';

/**
 * Category colour used for activity pills on the calendar and timeline.
 * Pre-validated hex colours cast to the branded type.
 */
export const ACTIVITY_CATEGORY_COLORS: Readonly<Record<ActivityCategory, HexColor>> = {
  horticulture: '#16a34a' as HexColor, // Green
  visit: '#0ea5e9' as HexColor,        // Sky
  hike: '#65a30d' as HexColor,         // Lime
  beach: '#06b6d4' as HexColor,        // Cyan
  sport: '#f97316' as HexColor,        // Orange
  meal: '#e11d48' as HexColor,         // Rose
  culture: '#8b5cf6' as HexColor,      // Violet
  market: '#d97706' as HexColor,       // Amber
  workshop: '#0891b2' as HexColor,     // Teal
  other: '#6b7280' as HexColor,        // Grey
} as const;

/**
 * Returns the display colour for an activity category, falling back to the
 * neutral colour for records stored with an unknown category.
 *
 * @param category - The activity category (may be undefined on legacy records)
 * @returns A hex colour for the category
 */
export function getActivityCategoryColor(
  category: ActivityCategory | undefined,
): HexColor {
  return (
    (category && ACTIVITY_CATEGORY_COLORS[category]) ??
    ACTIVITY_CATEGORY_COLORS.other
  );
}

/**
 * The currency a trip is spent in, as an ISO 4217 code.
 *
 * One per trip, not one per line. A group renting a house in Brittany pays for
 * everything in euros, and asking them which currency each receipt was in
 * before they can type it would be a question with one answer every time. A
 * trip that genuinely mixes currencies is a real thing and this does not model
 * it: converting between them needs a rate, a rate needs a date and a source,
 * and none of that belongs in a holiday-house planner.
 */
export type CurrencyCode = string;

/**
 * The currencies the trip form offers, in the order it offers them.
 *
 * Not every ISO 4217 code: a list of two hundred is a worse control than a list
 * of a dozen, and the field is stored as a plain code, so a trip that needs one
 * that is missing can still carry it. These are the currencies of the places
 * this app is used from and travelled to.
 */
export const SUPPORTED_CURRENCIES: readonly CurrencyCode[] = [
  'EUR',
  'USD',
  'GBP',
  'CHF',
  'CAD',
  'SEK',
  'NOK',
  'DKK',
  'PLN',
  'CZK',
  'MAD',
  'JPY',
] as const;

/**
 * Currency used by a trip that has not said otherwise.
 *
 * Deliberately a constant rather than a guess from the browser's locale: the
 * trip is a shared record, so the currency has to be the same for every member
 * whatever phone they open it on, and a guess made on one device would be
 * pushed to the others as though the group had chosen it.
 */
export const DEFAULT_CURRENCY: CurrencyCode = 'EUR';

/**
 * Reads a stored or remote currency code, falling back to the default.
 *
 * The code goes straight into `Intl.NumberFormat`, which **throws** on a
 * malformed one — a page rendering a peer's trip would go blank rather than
 * show an odd currency. Three uppercase letters is the ISO 4217 shape, and
 * anything else is not a currency this app can format.
 *
 * @param value - Raw code (stored row, form input, peer document)
 * @returns A three-letter uppercase code
 */
export function normalizeCurrency(value: unknown): CurrencyCode {
  if (typeof value !== 'string') {
    return DEFAULT_CURRENCY;
  }
  const upper = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(upper) ? upper : DEFAULT_CURRENCY;
}

/**
 * What one money line does to the group's accounts.
 *
 * The three kinds are one signed model rather than three code paths: an expense
 * moves money from the payer to the people it benefited, an income moves it the
 * other way (a deposit that came back, a refund one guest received for
 * everybody), and a transfer is one guest handing money to another to settle up.
 */
export type ExpenseKind = 'expense' | 'income' | 'transfer';

/**
 * All money line kinds, in the order they are offered in the form.
 */
export const EXPENSE_KINDS: readonly ExpenseKind[] = [
  'expense',
  'income',
  'transfer',
] as const;

/**
 * Kind of spending, driving the icon shown on the money page.
 */
export type ExpenseCategory =
  | 'lodging'   // Rent, the house, the deposit
  | 'groceries' // Supermarket runs, the market
  | 'meal'      // Restaurants, takeaway, the bar
  | 'transport' // Fuel, tolls, train and plane tickets
  | 'activity'  // Tickets, entries, guides
  | 'supplies'  // Cleaning, firewood, what the house lacked
  | 'other';    // Anything else

/**
 * All expense categories, in the order they are offered in the form.
 */
export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'lodging',
  'groceries',
  'meal',
  'transport',
  'activity',
  'supplies',
  'other',
] as const;

/**
 * Default category used when none is selected.
 */
export const DEFAULT_EXPENSE_CATEGORY: ExpenseCategory = 'other';

/**
 * How the amount of one line is divided between the people it benefited.
 *
 * - `equal` — one share each, which is what a group means by "we split it";
 * - `shares` — weights, for "Alice ate five parts of that pizza and Bob one";
 * - `nights` — each person's nights on the trip, the rule a rent split needs;
 * - `amounts` — the exact figure per person, for a receipt read line by line.
 */
export type ExpenseSplitMode = 'equal' | 'shares' | 'nights' | 'amounts';

/**
 * All split modes, in the order they are offered in the form.
 */
export const EXPENSE_SPLIT_MODES: readonly ExpenseSplitMode[] = [
  'equal',
  'shares',
  'nights',
  'amounts',
] as const;

/**
 * Default split mode used when none is chosen.
 */
export const DEFAULT_EXPENSE_SPLIT_MODE: ExpenseSplitMode = 'equal';

/**
 * Room icon type for visual identification across views.
 * Icons are from lucide-react library.
 *
 * A room stores this key as a plain string, so the list only ever grows: a
 * room saved by an older build carries one of the first eleven keys, and a key
 * a build does not know falls back to the default icon rather than failing.
 */
export type RoomIcon =
  // The original eleven. They keep their order in the picker, so a trip
  // organiser finds the icon where it has always been.
  | 'bed-double'   // Default bedroom
  | 'bed-single'   // Single bed room
  | 'bath'         // Bathroom
  | 'sofa'         // Living room
  | 'tent'         // Tent/outdoor
  | 'caravan'      // Mobile home
  | 'warehouse'    // Garage/storage
  | 'home'         // General room
  | 'door-open'    // Entryway
  | 'baby'         // Kids room
  | 'armchair'     // Lounge
  // Added for the places people actually sleep in a holiday house.
  | 'bunk-bed'     // Bunk beds / an extra bed
  | 'hammock'      // Hammock, outdoors
  | 'camper-van'   // Camper van
  | 'campsite'     // Pitch under the trees
  | 'hotel'        // Hotel room nearby
  | 'rocking-chair'// Nursery
  | 'shower'       // Shower room
  | 'boat'         // Boat cabin
  | 'bed-twin';    // Two single beds, a twin room

/**
 * Default room icon when none is selected.
 */
export const DEFAULT_ROOM_ICON: RoomIcon = 'bed-double';

/**
 * Every icon a room may carry, as values rather than as a type.
 *
 * The union above is erased at build time, so nothing can check a string
 * against it at run time — and a room arriving from a template link, a peer or
 * a QR import is a string until something does. The picker renders whatever
 * this value says, so an icon added to the union belongs here too.
 */
export const ROOM_ICONS: readonly RoomIcon[] = [
  'bed-double',
  'bed-single',
  'bath',
  'sofa',
  'tent',
  'caravan',
  'warehouse',
  'home',
  'door-open',
  'baby',
  'armchair',
  'bunk-bed',
  'hammock',
  'camper-van',
  'campsite',
  'hotel',
  'rocking-chair',
  'shower',
  'boat',
  'bed-twin',
] as const;

/**
 * Reads a stored or remote icon name, falling back to the default.
 *
 * An unknown icon is not an error: a room saved by a newer build and read by an
 * older one still has to render, and it renders as a bed.
 *
 * @param value - Raw icon name (stored row, template payload, peer document)
 * @returns An icon this build can draw
 */
export function normalizeRoomIcon(value: unknown): RoomIcon {
  if (typeof value !== 'string') {
    return DEFAULT_ROOM_ICON;
  }
  return ROOM_ICONS.includes(value as RoomIcon) ? (value as RoomIcon) : DEFAULT_ROOM_ICON;
}

// ============================================================================
// Beds
// ============================================================================

/**
 * Kind of bed in a room. The kind says how many people the bed sleeps and
 * gives the size used when the organiser does not type one.
 *
 * A floor mattress or a child in the parents' bed is not a bed kind: it is
 * an extra sleeping spot ({@link Room.extraSpots}).
 */
export type BedKind =
  | 'single'   // 90 × 190, one person
  | 'double'   // 140 × 190, "lit 140"
  | 'queen'    // 160 × 200, "lit 160"
  | 'king'     // 180 × 200, "lit 180"
  | 'bunk'     // A bunk bed: two levels, one person each
  | 'sofa-bed' // Unfolds into a 140
  | 'cot';     // Baby cot, one child

/**
 * Every bed kind, as values. A bed arriving from a peer, a template or a QR
 * import is a string until it is checked against this list.
 */
export const BED_KINDS: readonly BedKind[] = [
  'single',
  'double',
  'queen',
  'king',
  'bunk',
  'sofa-bed',
  'cot',
] as const;

/** How many people one bed of each kind sleeps. */
export const BED_KIND_SLEEPS: Readonly<Record<BedKind, number>> = {
  single: 1,
  double: 2,
  queen: 2,
  king: 2,
  bunk: 2,
  'sofa-bed': 2,
  cot: 1,
};

/** The usual size of each kind, in centimetres, shown when none is typed. */
export const BED_KIND_DEFAULT_SIZE: Readonly<Record<BedKind, { readonly widthCm: number; readonly lengthCm: number }>> = {
  single: { widthCm: 90, lengthCm: 190 },
  double: { widthCm: 140, lengthCm: 190 },
  queen: { widthCm: 160, lengthCm: 200 },
  king: { widthCm: 180, lengthCm: 200 },
  bunk: { widthCm: 90, lengthCm: 190 },
  'sofa-bed': { widthCm: 140, lengthCm: 190 },
  cot: { widthCm: 60, lengthCm: 120 },
};

/** Bounds of a bed's width, in centimetres. */
export const MIN_BED_WIDTH_CM = 40;
export const MAX_BED_WIDTH_CM = 250;
/** Bounds of a bed's length, in centimetres. */
export const MIN_BED_LENGTH_CM = 80;
export const MAX_BED_LENGTH_CM = 250;
/** Most beds of one kind and size in one line of a layout. */
export const MAX_BED_COUNT = 20;
/** Most lines in one layout. */
export const MAX_BEDS_PER_LAYOUT = 10;
/**
 * Most layouts a room may have. Two covers twin or together; three covers a
 * room with a sofa bed as well.
 */
export const MAX_ROOM_BED_LAYOUTS = 3;
/** Longest layout name ("Twin", "Together"). */
export const MAX_BED_LAYOUT_NAME_LENGTH = 40;
/** Most extra sleeping spots on top of the beds. */
export const MAX_ROOM_EXTRA_SPOTS = 20;

/**
 * One line of a layout: `count` beds of one kind and size.
 *
 * The size is optional. Absent, the room shows the usual size of the kind
 * ({@link BED_KIND_DEFAULT_SIZE}).
 */
export interface RoomBed {
  /** Kind of bed */
  kind: BedKind;
  /** How many beds of this kind and size (1 to {@link MAX_BED_COUNT}) */
  count: number;
  /** Width in centimetres, when the organiser knows it */
  widthCm?: number;
  /** Length in centimetres, when the organiser knows it */
  lengthCm?: number;
}

/**
 * One way the room's beds can be set up.
 *
 * @example
 * Two singles that can be pushed into one queen are two layouts:
 * ```typescript
 * [
 *   { name: 'Twin', beds: [{ kind: 'single', count: 2, widthCm: 80, lengthCm: 200 }] },
 *   { name: 'Together', beds: [{ kind: 'queen', count: 1 }] },
 * ]
 * ```
 */
export interface RoomBedLayout {
  /** Optional name, so guests can say which one they want */
  name?: string;
  /** The beds of this layout, at least one line */
  beds: RoomBed[];
}

/** How many people one layout sleeps, extra spots not included. */
export function getBedLayoutSleeps(layout: Pick<RoomBedLayout, 'beds'>): number {
  return layout.beds.reduce((sum, bed) => sum + BED_KIND_SLEEPS[bed.kind] * bed.count, 0);
}

/**
 * How many people a room with these beds sleeps: its largest layout, plus
 * the extra spots. Returns null when the room describes no beds, and the
 * stored capacity is then the organiser's own number.
 *
 * The largest layout, because the layouts are alternatives: the room can be
 * set up to sleep that many. Which layout a night uses is the planning's
 * question, not the room's.
 */
export function computeRoomCapacityFromBeds(
  bedLayouts: readonly Pick<RoomBedLayout, 'beds'>[] | undefined,
  extraSpots: number | undefined,
): number | null {
  if (!bedLayouts || bedLayouts.length === 0) {
    return null;
  }
  const largest = Math.max(...bedLayouts.map(getBedLayoutSleeps));
  return largest + (extraSpots ?? 0);
}

/**
 * Supported application languages.
 */
export type Language = 'en' | 'fr';

// ============================================================================
// Base Interfaces
// ============================================================================

/**
 * Base interface for all entities with an identifier.
 */
export interface Identifiable {
  /** Unique identifier generated by nanoid */
  readonly id: string;
}

/**
 * Base interface for entities that belong to a specific trip.
 *
 * @indexing Dexie.js schema should include compound indexes:
 * - For Room: `[tripId+order]`
 * - For RoomAssignment: `[tripId+startDate]`, `[tripId+personId]`, `[tripId+roomId]`
 * - For Transport: `[tripId+datetime]`, `[tripId+personId]`, `[tripId+type]`
 * - For Ride: `[tripId+meetDatetime]`
 * - For Vehicle: `tripId`
 * - For Activity: `[tripId+startDatetime]`, `[tripId+category]`, `*participantIds`
 * - For Meal: `[tripId+date]`
 * - For ShoppingItem: `tripId`, `buyerId`
 */
export interface TripScoped {
  /** Foreign key reference to the parent Trip */
  readonly tripId: TripId;
}

/**
 * Represents a date range with start and end dates.
 * Used for trips and room assignments.
 *
 * @constraint startDate must be on or before endDate (validated at runtime)
 */
export interface DateRange {
  /**
   * Start date in ISO format (YYYY-MM-DD).
   * @example "2024-07-15"
   */
  startDate: ISODateString;

  /**
   * End date in ISO format (YYYY-MM-DD).
   * @example "2024-07-22"
   */
  endDate: ISODateString;
}

/**
 * Mixin for entities with creation and update timestamps.
 */
export interface WithTimestamps {
  /** Unix timestamp (ms) when the entity was created */
  readonly createdAt: UnixTimestamp;
  /** Unix timestamp (ms) when the entity was last updated */
  updatedAt: UnixTimestamp;
}

// ============================================================================
// Core Entity Interfaces
// ============================================================================

/**
 * A vacation or holiday event that groups rooms, persons, and logistics.
 *
 * @description The Trip is the root entity in Kikouchou. All other entities
 * (rooms, persons, assignments, transports) belong to a specific trip.
 *
 * @example
 * ```typescript
 * const trip: Trip = {
 *   id: 'abc123' as TripId,
 *   name: 'Summer vacation 2024',
 *   location: 'Beach house, Brittany',
 *   startDate: '2024-07-15',
 *   endDate: '2024-07-22',
 *   shareId: 'xyz789' as ShareId,
 *   createdAt: 1720000000000,
 *   updatedAt: 1720000000000,
 * };
 * ```
 */
export interface Trip extends Identifiable, WithTimestamps {
  /** Unique trip identifier */
  readonly id: TripId;

  /**
   * Display name for the trip.
   * @example "Summer vacation 2024"
   */
  name: string;

  /**
   * Optional location description.
   * @example "Beach house, Brittany"
   */
  location?: string;

  /**
   * Start date of the trip in ISO format (YYYY-MM-DD).
   * Optional: a trip is created without dates and the organiser sets them
   * later. Set together with endDate, or both are absent.
   * Must be on or before endDate.
   * @example "2024-07-15"
   */
  startDate?: ISODateString;

  /**
   * End date of the trip in ISO format (YYYY-MM-DD).
   * Optional, like startDate. Must be on or after startDate.
   * @example "2024-07-22"
   */
  endDate?: ISODateString;

  /**
   * Unique identifier for sharing the trip via URL or QR code.
   * Shorter than regular IDs for convenience (10 characters).
   */
  readonly shareId: ShareId;

  /**
   * Optional description or notes for the trip.
   * Can include instructions, links (e.g., tricount), or other useful information.
   * @example "Instructions: Check-in after 3pm. Tricount: https://tricount.com/..."
   */
  description?: string;

  /**
   * Optional GPS coordinates for the trip location.
   * Used for displaying map previews on trip cards.
   * @example { lat: 48.8566, lon: 2.3522 }
   */
  coordinates?: {
    readonly lat: number;
    readonly lon: number;
  };

  /**
   * Currency the trip's accounts are kept in, as an ISO 4217 code.
   *
   * Absent on every trip written before the money page had one, which reads as
   * {@link DEFAULT_CURRENCY} rather than as "no currency": the amounts were
   * already typed in whatever the group was spending, and the field names it
   * rather than changing it.
   *
   * @example "EUR"
   */
  currency?: CurrencyCode;

  /**
   * Server-side `trips.id` once this trip has been uploaded.
   *
   * Absent means local-only, which is the normal state for a trip nobody has
   * shared — not a pending action. Its presence is what makes the sync provider
   * mount at all.
   *
   * Set once and never changed: the server row is keyed on
   * `(owner_id, local_id)`, so re-uploading the same trip resolves to the same
   * row rather than creating a second one.
   */
  remoteTripId?: string;

  /**
   * The invite token this device reads the trip through, when it reads it as
   * a **viewer** rather than as a member.
   *
   * Set by `lib/sync/viewer` when somebody opens an invite link with no
   * account: the trip is fetched through `read_shared_trip`, projected into
   * Dexie, and refreshed from the same token whenever the trip is open. While
   * this is set the trip is read-only on this device — nothing here can be
   * written to the server, because every write policy needs an account.
   *
   * Cleared by the account sweep the moment the same device signs in and the
   * token is redeemed: the trip then becomes an ordinary member trip and
   * `remoteTripId` (already set) is what mounts the sync provider.
   *
   * Device-local, like `remoteTripId`: it never travels in the document.
   */
  viewerToken?: string;

  /**
   * Whether the trip has been put away.
   *
   * An archived trip keeps all of its data and stays reachable — it moves to
   * its own section of the trip list instead of sitting among the trips the
   * group is still planning. Archiving is reversible and deletes nothing.
   *
   * Absent means "not archived": every trip written before the flag existed
   * reads as an ordinary one, so `archived === true` is the only state the
   * list treats as put away.
   *
   * Personal, not shared: it belongs to the account, not to the trip. A trip
   * archived on the phone is archived on the laptop of the same account, and
   * stays in the active list of every other member. It travels in
   * `public.trip_archives` (`lib/sync/trip-archives`), never in the trip
   * document. Older builds wrote it into the document's `meta` map, and the
   * projection no longer reads that key.
   */
  archived?: boolean;

  /**
   * When this device last set {@link archived}, or adopted it from the account.
   *
   * The last-write-wins input of `lib/sync/trip-archives`. Absent on a trip that
   * nobody archived, and on one archived before the flag synced per account.
   * Device-local, like `remoteTripId`: it never travels in the document.
   */
  archivedUpdatedAt?: UnixTimestamp;

  /**
   * The cover photo, by id.
   *
   * Only the id is shared: it rides in the document, and the bytes live in
   * the `trip-photos` Storage bucket and in this device's `photos` table
   * (`lib/photos`). Absent means no photo.
   */
  photoId?: PhotoId;
}

/**
 * A room or sleeping area in the vacation house.
 *
 * @description Rooms belong to a trip and can have persons assigned to them
 * for specific date ranges. The order field controls display sorting.
 *
 * @see {@link Trip} - Parent entity
 * @see {@link RoomAssignment} - Links persons to rooms
 *
 * @example
 * ```typescript
 * const room: Room = {
 *   id: 'room123' as RoomId,
 *   tripId: 'trip456' as TripId,
 *   name: 'Master bedroom',
 *   capacity: 2,
 *   description: 'King bed with ensuite bathroom',
 *   order: 0,
 * };
 * ```
 */
export interface Room extends Identifiable, TripScoped {
  /** Unique room identifier */
  readonly id: RoomId;

  /**
   * Display name for the room.
   * @example "Master bedroom"
   */
  name: string;

  /**
   * How many people the room sleeps. Must be a positive integer (minimum: 1).
   *
   * When the room describes its beds ({@link bedLayouts}), this is computed
   * from them by {@link computeRoomCapacityFromBeds} and stored, so a build
   * that does not know about beds still reads the right number. Without beds
   * it is the organiser's own number.
   */
  capacity: number;

  /**
   * The ways the room's beds can be set up, at most
   * {@link MAX_ROOM_BED_LAYOUTS}. Absent means the room describes no beds.
   */
  bedLayouts?: RoomBedLayout[];

  /**
   * Sleeping spots that are not beds: a floor mattress, a child in the
   * parents' bed. Only meaningful beside {@link bedLayouts}. Absent means 0.
   */
  extraSpots?: number;

  /**
   * Optional description or notes about the room.
   * @example "King bed with ensuite bathroom"
   */
  description?: string;

  /**
   * Display order for sorting rooms.
   * Lower numbers appear first. Must be a non-negative integer.
   */
  order: number;

  /**
   * Optional icon for visual identification.
   * Defaults to 'bed-double' when not specified.
   * @see {@link RoomIcon}
   * @example "bed-double"
   */
  icon?: RoomIcon;

  /**
   * A photo of the room, by id, so a guest can tell "the red room" at a
   * glance. Same storage as {@link Trip.photoId}. Absent means no photo.
   */
  photoId?: PhotoId;
}

/**
 * A participant in a trip.
 *
 * @description Persons are people participating in a trip. Each person has
 * a unique color for visual identification on the calendar view.
 *
 * @see {@link Trip} - Parent entity
 * @see {@link RoomAssignment} - Assigns persons to rooms
 * @see {@link Transport} - Person's arrival/departure logistics
 *
 * @example
 * ```typescript
 * const person: Person = {
 *   id: 'person123' as PersonId,
 *   tripId: 'trip456' as TripId,
 *   name: 'Marie',
 *   color: '#ef4444',
 * };
 * ```
 */
/**
 * One stay of a guest: a check-in day and a check-out day.
 *
 * `endDate` is the check-out day, as for a room assignment, so the nights
 * covered stop before it. A period with `startDate === endDate` is a day visit.
 */
export interface GuestStayPeriod {
  /** Check-in day (YYYY-MM-DD). */
  readonly startDate: ISODateString;
  /** Check-out day (YYYY-MM-DD), on or after `startDate`. */
  readonly endDate: ISODateString;
}

export interface Person extends Identifiable, TripScoped {
  /** Unique person identifier */
  readonly id: PersonId;

  /**
   * Display name of the person.
   * @example "Marie"
   */
  name: string;

  /**
   * Hex color code for calendar display.
   * Used to visually distinguish this person's assignments.
   * @example "#ef4444"
   */
  color: HexColor;

  /**
   * Optional stay start date (ISO format, YYYY-MM-DD).
   * When the person is expected to arrive at the trip.
   * @example "2024-07-15"
   */
  stayStartDate?: ISODateString;

  /**
   * Optional stay end date (ISO format, YYYY-MM-DD).
   * When the person is expected to leave the trip.
   * @example "2024-07-22"
   */
  stayEndDate?: ISODateString;

  /**
   * Further stays of the same guest, after the first one
   * (`stayStartDate` → `stayEndDate`).
   *
   * A guest can come for the first three weeks of July, again in August, and
   * for the last week of September: three periods, one guest. Each period has
   * both dates, `endDate` the check-out day as everywhere else. Kept beside
   * the first stay rather than replacing it, so a device on an older build
   * still reads the first stay, and carries this field through sync untouched
   * (the bridge spreads fields it does not know).
   *
   * Read the periods with `listStatedStayPeriods` / `resolveGuestStayPeriods`
   * (`features/persons/utils/guest-presence`), never this field alone.
   */
  extraStays?: GuestStayPeriod[];

  /**
   * Optional free-text notes (allergies, diet, accessibility, etc.).
   */
  notes?: string;

  /**
   * Optional phone number, so the others on the trip can reach this guest —
   * the one picking them up at the station most of all.
   *
   * Stored exactly as it was typed or as the address book held it, never
   * reformatted: numbers arrive in a dozen national conventions and rewriting
   * them is how a working number stops working. It is a contact string, not a
   * key — nothing matches or dials on it automatically.
   *
   * It syncs with the rest of the trip, so every member of the trip can read
   * it. Only enter a number the person is happy to share with the group.
   *
   * @example "+33 6 12 34 56 78"
   */
  phone?: string;

  /**
   * Number of real people this participant stands for.
   *
   * A guest entry is often a couple or a family tracked under one name
   * ("Alice+Auré"). Headcounts (meals, groceries) must count 2, while rooms,
   * transports and the calendar still show a single row.
   *
   * Defaults to 1 when unset (all records created before this field existed).
   * Read it through {@link getPersonHeadcount} instead of accessing directly.
   *
   * @example 2
   */
  headcount?: number;

  /**
   * The child restraint this guest needs in a car, when they need one.
   *
   * Absent means no seat is required — which is the answer for every adult, so
   * the field stays empty for most of a trip's roster. It is a property of the
   * child rather than of a journey, so it is entered once here and every ride
   * that carries them tallies it automatically.
   *
   * A child who needs a seat should be their own guest row rather than part of
   * a parent's {@link headcount}: a headcount of 2 says how many bodies to
   * count, never which of them is small.
   *
   * @see {@link ChildSeatKind}
   * @example "booster"
   */
  childSeat?: ChildSeatKind;

  /**
   * The diets this guest follows, counted on every meal they eat.
   *
   * Absent or empty means no restriction. A guest row that stands for several
   * people ({@link headcount}) carries the tags of the row: the planner counts
   * them once per person, which is the safe side for the cook.
   *
   * @see {@link DietaryTag}
   * @example ["vegetarian"]
   */
  dietaryTags?: DietaryTag[];

  /**
   * Allergies and anything else about food the tags cannot say.
   * Shown on each meal the guest eats.
   * @example "Peanuts"
   */
  dietaryNote?: string;
  /**
   * The guest whose device last saved this row, when it knew who it was. The
   * push server leaves them out of the notification the change sends.
   */
  updatedBy?: PersonId;
}

/**
 * Links a person to a room for a specific date range.
 *
 * @description Room assignments represent when a person sleeps in a specific
 * room. A person cannot be assigned to multiple rooms for overlapping dates.
 *
 * @see {@link Trip} - Parent entity
 * @see {@link Room} - The assigned room
 * @see {@link Person} - The assigned person
 *
 * @example
 * ```typescript
 * const assignment: RoomAssignment = {
 *   id: 'assign123' as RoomAssignmentId,
 *   tripId: 'trip456' as TripId,
 *   roomId: 'room789' as RoomId,
 *   personId: 'person012' as PersonId,
 *   startDate: '2024-07-15',
 *   endDate: '2024-07-19',
 * };
 * ```
 */
export interface RoomAssignment extends Identifiable, TripScoped {
  /** Unique assignment identifier */
  readonly id: RoomAssignmentId;

  /**
   * Reference to the room being assigned.
   * @see {@link Room}
   */
  roomId: RoomId;

  /**
   * Reference to the person being assigned.
   * @see {@link Person}
   */
  personId: PersonId;

  /**
   * Check-in day in ISO format (YYYY-MM-DD): the first night slept.
   * Must be before endDate; it may fall outside the trip's (indicative) dates.
   * @example "2024-07-15"
   */
  startDate: ISODateString;

  /**
   * Check-out day in ISO format (YYYY-MM-DD), **exclusive**: the guest leaves
   * that morning and does not sleep that night.
   *
   * The half-open reading is the app's, not a convention of this file: every
   * occupancy figure comes from `listStayNights` / `isDateInStayRange` in
   * `features/rooms/utils/capacity-utils`, both of which stop before it, and
   * the room timeline draws it that way. It is documented here because the
   * doc-comment used to say "last night", and the repository's conflict check
   * was written against that reading — which refused the ordinary room move,
   * where a guest checks out of one room and into another on the same day.
   *
   * @example "2024-07-19" — four nights from the 15th, leaving on the 19th
   */
  endDate: ISODateString;
  /**
   * The guest whose device last saved this row, when it knew who it was. The
   * push server leaves them out of the notification the change sends.
   */
  updatedBy?: PersonId;
}

/**
 * An arrival or departure event for a trip participant.
 *
 * @description Transports track when and how persons arrive at or depart from
 * the trip location. They can include pickup/dropoff logistics.
 *
 * @see {@link Trip} - Parent entity
 * @see {@link Person} - The traveling person
 * @see {@link Person} - Optional driver for pickup/dropoff (driverId)
 *
 * @example
 * ```typescript
 * const transport: Transport = {
 *   id: 'trans123' as TransportId,
 *   tripId: 'trip456' as TripId,
 *   personId: 'person789' as PersonId,
 *   type: 'arrival',
 *   datetime: '2024-07-15T14:30:00.000Z',
 *   location: 'Gare Montparnasse',
 *   transportMode: 'train',
 *   transportNumber: 'TGV 8541',
 *   driverId: 'person012' as PersonId,
 *   needsPickup: true,
 *   notes: 'Platform 12',
 * };
 * ```
 */
export interface Transport extends Identifiable, TripScoped {
  /** Unique transport identifier */
  readonly id: TransportId;

  /**
   * Reference to the traveling person.
   * @see {@link Person}
   */
  personId: PersonId;

  /**
   * Whether this is an arrival or departure event.
   */
  type: TransportType;

  /**
   * Date and time of arrival/departure in ISO 8601 format with timezone.
   * @example "2024-07-15T14:30:00.000Z"
   */
  datetime: ISODateTimeString;

  /**
   * Location name (station, airport, address, etc.).
   * @example "Gare Montparnasse"
   */
  location: string;

  /**
   * Optional GPS coordinates for the transport location.
   * Used for displaying transport locations on maps.
   * @example { lat: 48.8566, lon: 2.3522 }
   */
  coordinates?: {
    readonly lat: number;
    readonly lon: number;
  };

  /**
   * Optional starting point for this leg (e.g. origin station, home).
   * When set with {@link coordinates}, maps can draw a route between start and end.
   */
  startLocation?: string;

  /**
   * Optional GPS coordinates for the starting point.
   */
  startCoordinates?: {
    readonly lat: number;
    readonly lon: number;
  };

  /**
   * Mode of transportation.
   * @example "train"
   */
  transportMode?: TransportMode;

  /**
   * Train number, flight number, or other identifier.
   * @example "TGV 8541" or "AF1234"
   */
  transportNumber?: string;

  /**
   * The car journey carrying this leg, when one has been arranged.
   *
   * Membership is a scalar on the leg rather than a passenger array on
   * {@link Ride}, and that is load-bearing rather than stylistic. The shared
   * document merges an array field atomically (see `lib/yjs/doc-model`), so two
   * guests joining the same car while both offline would keep only one of the
   * two joins — the bug that shape already produced for activity participants.
   * Each guest writing one field on their own record cannot collide.
   *
   * @see {@link Ride}
   */
  rideId?: RideId;

  /**
   * The train, flight or coach this leg shares with other guests' legs.
   *
   * A leg still belongs to one guest: three guests on one TGV are three rows,
   * and they are one train because they carry the same key. The key is
   * `sharedLegId ?? id` (`getSharedLegKey`), so the first leg of a group
   * carries nothing and every leg that joins it carries the first leg's id.
   * A guest who joins a train therefore writes only their own row, for the
   * same reason as {@link rideId}: two guests joining one train while both
   * offline cannot overwrite each other's join.
   *
   * The fields that describe the vehicle itself (type, datetime, places,
   * mode, number, notes) are kept equal across the group by the writes that
   * edit them (`SHARED_LEG_FIELDS`). The pickup fields stay per guest.
   */
  sharedLegId?: SharedLegId;

  /**
   * Reference to the person responsible for pickup/dropoff.
   *
   * @deprecated Legacy single-passenger form, kept because records created
   * before {@link Ride} existed still carry it and no upgrade invents rides for
   * them — an upgrade running on one device would launder that device's guess
   * into the shared document. A transport with a `driverId` and no
   * {@link rideId} is *read* as a one-passenger ride by `resolveRides()`; new
   * arrangements always create a `Ride`.
   *
   * @see {@link Person}
   */
  driverId?: PersonId;

  /**
   * Whether this transport needs someone to provide a ride.
   * When true, displays in the "upcoming pickups" section.
   */
  needsPickup: boolean;

  /**
   * Additional notes about the transport.
   * @example "Platform 12" or "Terminal 2E"
   */
  notes?: string;
  /**
   * The guest whose device last saved this row, when it knew who it was. The
   * push server leaves them out of the notification the change sends.
   */
  updatedBy?: PersonId;
}

/**
 * A car available to the trip.
 *
 * @description Somebody's own car or the one hired for the week. A vehicle is
 * entered once and picked per {@link Ride}, so "the rented Espace" does not get
 * retyped for every airport run and "which car has the boosters in it" has an
 * answer.
 *
 * Every capacity field is optional. A vehicle nobody has measured is still
 * useful — it names the car on a ride card — and a missing `seatCount` means
 * "not known", never "zero seats": no warning is raised against an absent limit.
 *
 * @see {@link Trip} - Parent entity
 * @see {@link Ride} - The journeys that use it
 * @see {@link Person} - The owner (ownerId)
 *
 * @example
 * ```typescript
 * const vehicle: Vehicle = {
 *   id: 'veh123' as VehicleId,
 *   tripId: 'trip456' as TripId,
 *   name: 'Espace de location',
 *   seatCount: 7,
 *   childSeats: ['booster', 'booster'],
 *   luggageNotes: 'Coffre pris par la poussette',
 * };
 * ```
 */
export interface Vehicle extends Identifiable, TripScoped {
  /** Unique vehicle identifier */
  readonly id: VehicleId;

  /**
   * Display name, however the group refers to the car.
   * @example "Espace de location" or "la Clio de Guillaume"
   */
  name: string;

  /**
   * Reference to the guest whose car this is.
   *
   * Absent for a hire car, or for one nobody on the trip owns. It does not
   * imply anything about who drives — a ride names its own driver.
   *
   * @see {@link Person}
   */
  ownerId?: PersonId;

  /**
   * How many people the car carries, **driver included**.
   *
   * Compared against the sum of the passengers' `headcount`, never against the
   * number of guest rows: one row can stand for a couple.
   *
   * @see {@link MAX_VEHICLE_SEAT_COUNT}
   * @example 7
   */
  seatCount?: number;

  /**
   * The child restraints physically installed in, or travelling with, this car.
   *
   * One entry per seat, so two boosters are `['booster', 'booster']`. A ride
   * warns when the children it carries need a seat this list does not hold.
   */
  childSeats?: ChildSeatKind[];

  /**
   * Free text about what the car will take in the way of luggage.
   *
   * Deliberately not a number. Nothing is counted against it: the app has no
   * per-guest bag count and inventing one would make every guest fill in a
   * field to silence a warning nobody asked for.
   *
   * @example "Grand coffre, mais la galerie n'est pas montée"
   */
  luggageNotes?: string;

  /**
   * Additional notes about the vehicle.
   * @example "Boîte automatique — Aurélia ne peut pas la conduire"
   */
  notes?: string;
  /**
   * The guest whose device last saved this row, when it knew who it was. The
   * push server leaves them out of the notification the change sends.
   */
  updatedBy?: PersonId;
}

/**
 * A car journey serving one or more guests' arrival or departure legs.
 *
 * @description A {@link Transport} is a guest's own leg — Alice's TGV lands at
 * 17:02. A ride is the car that meets it: who drives, in what, from when. They
 * are separate because they are separate facts about different people at
 * different times, and because one car serves several legs at once.
 *
 * Passengers are **not** listed here. A leg points at its ride through
 * {@link Transport.rideId}; see that field for why the arrow runs that way.
 *
 * The driver may be one of the passengers. Three guests taking the hire car to
 * the airport and leaving it there is a ride whose `driverId` owns one of the
 * legs pointing at it — no chauffeur, no separate return. Nothing stores that
 * fact; `resolveRides()` derives it, so it cannot go stale.
 *
 * @see {@link Trip} - Parent entity
 * @see {@link Transport} - The legs it serves
 * @see {@link Vehicle} - The car
 * @see {@link Person} - The driver (driverId)
 *
 * @example
 * ```typescript
 * const ride: Ride = {
 *   id: 'ride123' as RideId,
 *   tripId: 'trip456' as TripId,
 *   direction: 'pickup',
 *   meetDatetime: '2024-07-15T15:02:00.000Z',
 *   location: 'Lyon Part-Dieu',
 *   leadTimeMinutes: 30,
 *   driverId: 'person789' as PersonId,
 *   vehicleId: 'veh123' as VehicleId,
 * };
 * ```
 */
export interface Ride extends Identifiable, TripScoped {
  /** Unique ride identifier */
  readonly id: RideId;

  /**
   * Whether the car is fetching guests or taking them away.
   */
  direction: RideDirection;

  /**
   * Whether this is a shuttle from the house or a carpool along a route.
   *
   * For a `carpool`, {@link meetDatetime} is when the car sets off from its
   * first point, {@link location} is the far end of the route (where the driver
   * starts for a `pickup`, where they end for a `dropoff`), and each passenger's
   * stop is the `location` of their own leg. The stops therefore stay on the
   * passengers' own records, for the same reason membership does.
   *
   * Absent means `shuttle`.
   */
  kind?: RideKind;

  /**
   * When the car must be at the meeting point, ISO 8601 with timezone.
   *
   * This is the *rendez-vous*, not the departure from the house — subtract
   * {@link leadTimeMinutes} for that. Keeping the meeting time as the stored
   * value means a change to the lead time never moves the appointment.
   *
   * @example "2024-07-15T15:02:00.000Z"
   */
  meetDatetime: ISODateTimeString;

  /**
   * Where the car meets its passengers.
   * @example "Lyon Part-Dieu"
   */
  location: string;

  /**
   * Optional GPS coordinates for the meeting point, for maps and directions.
   */
  coordinates?: {
    readonly lat: number;
    readonly lon: number;
  };

  /**
   * Minutes before {@link meetDatetime} that the driver has to set off.
   *
   * Typed by whoever knows the road, not computed from coordinates: the
   * estimate would need a routing service and a network connection at exactly
   * the moment the app is most likely to be offline, and it would still be
   * worse than the driver's own answer.
   *
   * Absent means {@link DEFAULT_LEAD_TIME_MINUTES}.
   *
   * @see {@link MAX_LEAD_TIME_MINUTES}
   * @example 30
   */
  leadTimeMinutes?: number;

  /**
   * Reference to the guest driving.
   *
   * May be one of the passengers — see the note on self-driven rides above.
   * Absent means the ride still needs somebody to volunteer, which is what puts
   * it in the "needs a driver" list.
   *
   * @see {@link Person}
   */
  driverId?: PersonId;

  /**
   * Reference to the car being used.
   *
   * Absent until one is chosen; capacity and child-seat checks simply have
   * nothing to compare against until then.
   *
   * @see {@link Vehicle}
   */
  vehicleId?: VehicleId;

  /**
   * Additional notes about the journey.
   * @example "Passer prendre le pain en redescendant"
   */
  notes?: string;
  /**
   * The guest whose device last saved this row, when it knew who it was. The
   * push server leaves them out of the notification the change sends.
   */
  updatedBy?: PersonId;
}

/**
 * A shared activity planned during a trip.
 *
 * @description Activities are the trip agenda: a garden fair, a hike, a market
 * run, a shared meal. Any guest can be listed as a participant, so the group
 * knows who is joining what and when.
 *
 * @see {@link Trip} - Parent entity
 * @see {@link Person} - Organizer and participants
 *
 * @example
 * ```typescript
 * const activity: Activity = {
 *   id: 'act123' as ActivityId,
 *   tripId: 'trip456' as TripId,
 *   title: 'Fête des plantes de Saint-Jean',
 *   category: 'horticulture',
 *   startDatetime: '2024-07-16T09:00:00.000Z',
 *   endDatetime: '2024-07-16T12:00:00.000Z',
 *   allDay: false,
 *   location: 'Château de Saint-Jean',
 *   organizerId: 'person789' as PersonId,
 *   participantIds: ['person789' as PersonId],
 * };
 * ```
 */
export interface Activity extends Identifiable, TripScoped {
  /** Unique activity identifier */
  readonly id: ActivityId;

  /**
   * Short title shown on the agenda, timeline and calendar.
   * @example "Fête des plantes de Saint-Jean"
   */
  title: string;

  /**
   * Kind of activity, driving the icon and colour used across views.
   * @see {@link ActivityCategory}
   */
  category: ActivityCategory;

  /**
   * Start of the activity in ISO 8601 format with timezone.
   * For all-day activities this is midnight local time on the first day.
   * @example "2024-07-16T09:00:00.000Z"
   */
  startDatetime: ISODateTimeString;

  /**
   * Optional end of the activity in ISO 8601 format with timezone.
   * Must be on or after {@link startDatetime}. Multi-day activities are
   * rendered as a span on the timeline and the calendar.
   * @example "2024-07-16T12:00:00.000Z"
   */
  endDatetime?: ISODateTimeString;

  /**
   * Whether the activity covers whole days rather than a time slot.
   * All-day activities hide their times in every view.
   */
  allDay: boolean;

  /**
   * Optional place name (garden, market, trailhead, restaurant…).
   * @example "Château de Saint-Jean"
   */
  location?: string;

  /**
   * Optional GPS coordinates for the activity location.
   * Enables the "get directions" action.
   */
  coordinates?: {
    readonly lat: number;
    readonly lon: number;
  };

  /**
   * Guests who signed up for this activity.
   * Empty means the activity is open and nobody has joined yet.
   * @see {@link Person}
   */
  participantIds: PersonId[];

  /**
   * Guests asked to join who have not answered yet. Joining moves a guest to
   * {@link participantIds}; declining moves them to {@link declinedIds}. Each
   * guest's devices are notified, and the guest is asked when they next open
   * the trip.
   */
  invitedIds?: PersonId[];

  /**
   * Guests who were invited and said no, kept so everyone can see the answer.
   */
  declinedIds?: PersonId[];

  /**
   * The guest who sent the latest invitation, as their device identified
   * itself: the invitee is told who asks, and the sender is not notified.
   */
  invitedBy?: PersonId;

  /**
   * Optional guest who proposed and leads the activity.
   * @see {@link Person}
   */
  organizerId?: PersonId;

  /**
   * Optional cap on the number of participants (e.g. seats in a car,
   * tickets booked). Undefined means unlimited.
   */
  maxParticipants?: number;

  /**
   * Free-text notes: booking links, price, what to bring…
   * @example "10 € l'entrée. Prévoir des bottes."
   */
  notes?: string;
  /**
   * The guest whose device last saved this row, when it knew who it was. The
   * push server leaves them out of the notification the change sends.
   */
  updatedBy?: PersonId;
}

/**
 * One share of a money line, as the person who typed it wrote it down.
 *
 * `value` is read through the line's {@link ExpenseSplitMode} and means nothing
 * on its own: parts under `shares`, an amount of money under `amounts`, and
 * ignored under `equal` and `nights`, where the rule supplies the weights.
 */
export interface ExpenseSplit {
  /** The guest this share belongs to. */
  readonly personId: PersonId;
  /**
   * Parts or money, depending on the line's split mode. Never negative.
   * @example 3
   */
  readonly value: number;
}

/**
 * One line of the trip's accounts: an expense, an income or a transfer.
 *
 * @description The group used to keep this in Tricount and the trip description
 * held the link. A line says who put the money in, how much, and who it was
 * for; the money page turns every line into one balance per guest and then into
 * the shortest list of payments that clears them.
 *
 * The three kinds share one arithmetic. An `expense` credits the payer and debits
 * the beneficiaries. An `income` is the same line with the signs swapped: the
 * guest who received the money holds it for the people it belongs to. A
 * `transfer` is an expense with exactly one beneficiary — the guest being paid —
 * and it is what a settling payment is recorded as.
 *
 * @see {@link Trip} - Parent entity
 * @see {@link Person} - Payer and beneficiaries
 *
 * @example
 * ```typescript
 * const expense: Expense = {
 *   id: 'exp123' as ExpenseId,
 *   tripId: 'trip456' as TripId,
 *   kind: 'expense',
 *   category: 'groceries',
 *   title: 'Courses du samedi',
 *   date: '2024-07-16' as ISODateString,
 *   amount: 84.2,
 *   payerId: 'person789' as PersonId,
 *   splitMode: 'equal',
 *   splits: [{ personId: 'person789' as PersonId, value: 1 }],
 * };
 * ```
 */
export interface Expense extends Identifiable, TripScoped {
  /** Unique expense identifier */
  readonly id: ExpenseId;

  /**
   * What this line does to the accounts.
   * @see {@link ExpenseKind}
   */
  kind: ExpenseKind;

  /**
   * Kind of spending, driving the icon on the money page.
   *
   * A transfer keeps a category like any other line, and the form offers
   * `other`: a settling payment is not spending, and nothing reads the value.
   */
  category: ExpenseCategory;

  /**
   * Short title shown in the list.
   * @example "Courses du samedi"
   */
  title: string;

  /**
   * The day the money moved, as a local calendar day.
   *
   * A day rather than an instant: a receipt is dated, not timed, and the list
   * groups on the day the person who paid remembers.
   */
  date: ISODateString;

  /**
   * How much money moved, always positive.
   *
   * The sign belongs to {@link kind}, not to this field: an income of 30 is
   * `kind: 'income'` with `amount: 30`, never an expense of -30. One sign
   * convention means a total can be read without knowing which rule wrote it.
   */
  amount: number;

  /**
   * Who put the money in — or, for an `income`, who received it.
   * @see {@link Person}
   */
  payerId: PersonId;

  /**
   * How {@link amount} is divided between {@link splits}.
   * @see {@link ExpenseSplitMode}
   */
  splitMode: ExpenseSplitMode;

  /**
   * The guests this line is for, and their shares.
   *
   * Empty means nobody benefited, which the money page reads as a line that
   * only moves the payer's own money and leaves every balance alone.
   *
   * The whole array is one document field, so two guests editing the shares of
   * one line while both offline keep only the later edit — the same limitation
   * activity participants carry, and for the same reason (`lib/yjs/doc-model`).
   */
  splits: ExpenseSplit[];

  /**
   * Free-text description: what was in the basket, which receipt this is.
   * @example "Deux caddies, le vin compris"
   */
  description?: string;

  /**
   * The guest who last added or changed this line, as their device identified
   * itself. Everybody else on the line is notified of the change; this guest
   * is not.
   */
  updatedBy?: PersonId;
}

/**
 * One lunch or dinner of the trip: who is in charge and what is on the menu.
 *
 * @description The meal planner shows a lunch and a dinner row for every day of
 * the trip. A row is only stored once somebody fills it in, so an untouched
 * trip has no meals at all. How many people eat is not stored: it is read from
 * the guests on site at that time (`features/meals/utils/meal-headcount`), and
 * the meal only stores the correction the group typed on top of it.
 *
 * Two members can fill the same slot while both offline, which leaves two rows
 * for one slot. The planner shows both rather than choosing, so nothing a member
 * typed disappears.
 *
 * @see {@link Trip} - Parent entity
 * @see {@link Person} - The guests in charge
 *
 * @example
 * ```typescript
 * const meal: Meal = {
 *   id: 'meal123' as MealId,
 *   tripId: 'trip456' as TripId,
 *   date: '2024-07-16' as ISODateString,
 *   slot: 'dinner',
 *   kind: 'home',
 *   organizerIds: ['person789' as PersonId],
 *   menu: 'Lasagne, salade',
 * };
 * ```
 */
export interface Meal extends Identifiable, TripScoped {
  /** Unique meal identifier */
  readonly id: MealId;

  /** The day of the meal, as a local calendar day. */
  date: ISODateString;

  /**
   * Lunch or dinner.
   * @see {@link MealSlot}
   */
  slot: MealSlot;

  /**
   * Cooked in the house, eaten out or carried out.
   * @see {@link MealKind}
   */
  kind: MealKind;

  /**
   * The guests in charge: the cooks, the one who books, the one who packs.
   * Empty means nobody has taken the meal yet.
   *
   * The whole array is one document field, so two members editing it while
   * both offline keep only the later edit, as activity participants do.
   */
  organizerIds: PersonId[];

  /**
   * What is on the menu, or the restaurant's name.
   * @example "Lasagne, salade verte"
   */
  menu?: string;

  /**
   * People to add to, or take from, the count of guests on site.
   *
   * Signed: `+2` for neighbours invited to dinner, `-3` for guests who eat
   * out that night. Absent means the count stands as computed.
   *
   * @example 2
   */
  headcountAdjustment?: number;
  /**
   * The guest whose device last saved this row, when it knew who it was. The
   * push server leaves them out of the notification the change sends.
   */
  updatedBy?: PersonId;
}

/**
 * One line of the trip's shopping list.
 *
 * @description One shared list for the whole trip, independent of the meals.
 * Each line is its own row rather than an entry in an array, so two guests
 * ticking items off in two aisles of the same supermarket never undo each
 * other.
 *
 * @see {@link Trip} - Parent entity
 * @see {@link Person} - The guest who buys it
 */
export interface ShoppingItem extends Identifiable, TripScoped {
  /** Unique shopping item identifier */
  readonly id: ShoppingItemId;

  /**
   * What to buy.
   * @example "Baguettes"
   */
  name: string;

  /**
   * How much, as the person typed it.
   * @example "4"
   */
  quantity?: string;

  /**
   * Optional guest who said they would buy it.
   * @see {@link Person}
   */
  buyerId?: PersonId;

  /** Whether it is bought. */
  checked: boolean;

  /**
   * When the line was added, in milliseconds since the epoch.
   * The list shows lines in the order they were added.
   */
  createdAt: number;
  /**
   * The guest whose device last saved this row, when it knew who it was. The
   * push server leaves them out of the notification the change sends.
   */
  updatedBy?: PersonId;
}

/**
 * One person inside a {@link GuestGroup}.
 *
 * @description A member is a *template* for a guest, not a guest. Importing a
 * group copies the member's fields onto a brand-new {@link Person} scoped to the
 * trip; nothing links the two afterwards, so editing either one leaves the other
 * alone.
 *
 * Members are embedded in their group rather than given a table of their own:
 * nothing references a member id, and a member is only ever read as part of its
 * group.
 *
 * @see {@link GuestGroup} - Parent entity
 * @see {@link Person} - What a member becomes once imported
 *
 * @example
 * ```typescript
 * const member: GuestGroupMember = {
 *   id: 'member123' as GuestGroupMemberId,
 *   name: 'Tom + Léa',
 *   color: '#ef4444' as HexColor,
 *   headcount: 2,
 * };
 * ```
 */
export interface GuestGroupMember extends Identifiable {
  /** Unique member identifier */
  readonly id: GuestGroupMemberId;

  /**
   * Display name, copied onto the guest on import.
   * @example "Tom + Léa"
   */
  name: string;

  /**
   * Hex colour the imported guest starts with.
   * @example "#ef4444"
   */
  color: HexColor;

  /**
   * Number of real people this member stands for — a couple tracked under one
   * name is `2`. Carried onto the imported guest's own `headcount`.
   *
   * Defaults to 1 when unset. Read it through {@link getPersonHeadcount}, which
   * takes anything carrying an optional headcount.
   *
   * @example 2
   */
  headcount?: number;

  /**
   * Free-text notes that travel with the person between trips: allergies,
   * diet, accessibility. Copied onto the imported guest.
   */
  notes?: string;

  /**
   * Optional phone number, copied onto the imported guest.
   *
   * A phone number is the most trip-independent thing about a person and the
   * most tedious to retype, so it is exactly what a saved roster is for. Stored
   * as typed, never reformatted — see {@link Person.phone}.
   *
   * @example "+33 6 12 34 56 78"
   */
  phone?: string;

  /**
   * The child restraint this member needs in a car, copied onto the imported
   * guest.
   *
   * A saved roster is exactly where this belongs: which seat a child needs
   * changes about once every two years, not once per holiday, so leaving it off
   * the member would make the parent re-declare it every summer — and a field
   * that has to be retyped is a field that ends up empty.
   *
   * @see {@link ChildSeatKind}
   * @example "booster"
   */
  childSeat?: ChildSeatKind;

  /**
   * The diets this member follows, copied onto the imported guest.
   *
   * Same reason as {@link childSeat}: a vegetarian is a vegetarian every
   * summer, so the roster is where it is typed once.
   *
   * @see {@link Person.dietaryTags}
   * @example ["vegetarian"]
   */
  dietaryTags?: DietaryTag[];

  /**
   * Allergies and other food notes, copied onto the imported guest.
   * @see {@link Person.dietaryNote}
   * @example "Peanuts"
   */
  dietaryNote?: string;
}

/**
 * A reusable roster of people that lives beside trips rather than inside one.
 *
 * @description Groups answer the "same family, every summer" case: build
 * "Family" once, then import whoever is coming into each new trip instead of
 * retyping them. A group is **global** — it belongs to the device (and, once
 * signed in, to the account) rather than to a trip, which is why it is the only
 * entity here that is neither {@link TripScoped} nor part of the trip document.
 *
 * Importing is a one-off copy: see {@link GuestGroupMember}.
 *
 * @see {@link GuestGroupMember} - The people in the group
 *
 * @example
 * ```typescript
 * const group: GuestGroup = {
 *   id: 'group123' as GuestGroupId,
 *   name: 'Family',
 *   members: [tomAndLea, alice, camille],
 *   createdAt: 1720000000000,
 *   updatedAt: 1720000000000,
 * };
 * ```
 */
export interface GuestGroup extends Identifiable, WithTimestamps {
  /** Unique group identifier */
  readonly id: GuestGroupId;

  /**
   * Display name for the group.
   * @example "Family"
   */
  name: string;

  /**
   * The people in the group, in the order the user arranged them.
   * Bounded by {@link MAX_GUEST_GROUP_MEMBERS}.
   */
  members: GuestGroupMember[];

  /**
   * Server `guest_groups.id`, present once this device has uploaded the group.
   *
   * Load-bearing for deletion: a pull prunes a local group **only** when it
   * carries this and the server no longer lists it. A group that has never been
   * pushed is not evidence that anything was deleted, so it is never pruned.
   */
  remoteGroupId?: string;

  /**
   * The account `remoteGroupId` was issued by.
   *
   * Recorded alongside it because the prune is scoped to one account: the pull
   * asks the server for `owner_id = <the signed-in account>`, so a group this
   * device uploaded under a *different* account is missing from that answer for
   * a reason that has nothing to do with deletion. Without this field, signing
   * in as a second person on a shared browser deleted the first person's guest
   * groups off the device — and guest groups are deliberately outside the trip
   * cascade precisely because they are meant to outlive things.
   */
  remoteOwnerId?: string;
}

/**
 * The trip pages a phone's bottom bar can hold, in the default order.
 *
 * Each value is the page's path under `/trips/:tripId/`.
 */
export const MOBILE_NAV_PAGES = [
  'calendar',
  'rooms',
  'persons',
  'money',
  'activities',
  'meals',
  'transports',
  'transports/vehicles',
  'analytics',
  'edit',
] as const;

/** One of {@link MOBILE_NAV_PAGES}. */
export type MobileNavPage = (typeof MOBILE_NAV_PAGES)[number];

/** How many trip pages the bottom bar holds beside its "More" button. */
export const MOBILE_NAV_BAR_SLOTS = 4;

/**
 * How a phone reaches the pages.
 *
 * - `auto`: the bottom bar, except on a very narrow or short screen, where a
 *   menu button in the header takes its place.
 * - `bar`: always the bottom bar.
 * - `menu`: always the menu button.
 */
export const MOBILE_NAV_MODES = ['auto', 'bar', 'menu'] as const;

/** One of {@link MOBILE_NAV_MODES}. */
export type MobileNavMode = (typeof MOBILE_NAV_MODES)[number];

/**
 * Application settings stored as a singleton record.
 *
 * @description Stores user preferences and application state.
 * There is exactly one AppSettings record with id='settings'.
 *
 * @example
 * ```typescript
 * const settings: AppSettings = {
 *   id: 'settings',
 *   language: 'fr',
 *   currentTripId: 'trip456' as TripId,
 * };
 * ```
 */
export interface AppSettings extends Identifiable {
  /**
   * Singleton identifier - always 'settings'.
   * @readonly
   */
  readonly id: 'settings';

  /**
   * User's preferred language.
   * @default 'fr'
   */
  language: Language;

  /**
   * ID of the last viewed trip for session restoration.
   * Undefined if no trip has been viewed yet.
   */
  currentTripId?: TripId;

  /**
   * Which guest this device's owner *is*, per trip: `{ [tripId]: personId }`.
   *
   * Device-local and never synced — it says who is holding this phone, which is
   * not a fact about the trip and must not travel to anybody else's copy of it.
   * Two people sharing a tablet are one device with one answer, and that is the
   * correct behaviour: the tablet shows one person's rides at a time.
   *
   * A plain record rather than a table because it is read on every render of
   * the transport views and holds one short string per trip. It is the explicit
   * answer only; `lib/identity/trip-identity` falls back to the share-link
   * identity and then to the claimed trip membership when this is empty.
   */
  myPersonIdByTripId?: Record<string, string>;

  /**
   * Whether this device has already decided about the sample trip.
   *
   * True once the first open wrote it, or once a boot found the app had run
   * here before and declined. Never cleared, so the sample is seeded once.
   * @see features/trips/utils/seed-sample-trip
   */
  sampleTripSeeded?: boolean;

  /**
   * The sample trip written on this device's first open, if it was.
   *
   * Device-local, like the rest of this row: it is what keeps the sample off
   * the server and out of the first-run redirect's trip count. Stale once the
   * user deletes the trip, which is harmless: it matches nothing.
   */
  sampleTripId?: TripId;

  /**
   * The trip pages in the order this device wants them on a phone.
   *
   * The first {@link MOBILE_NAV_BAR_SLOTS} go in the bottom bar, the rest in
   * its "More" sheet. Undefined means the default order. Read it through
   * `resolveMobileNavOrder`, which drops unknown pages and appends missing
   * ones, so a page added in a later release still reaches the user.
   */
  mobileNavOrder?: readonly MobileNavPage[];

  /**
   * Whether a phone shows the bottom bar or a menu button in the header.
   * Undefined means `auto`.
   */
  mobileNavMode?: MobileNavMode;
}

// ============================================================================
// Form Data Types (for create/edit operations)
// ============================================================================

/**
 * Data required to create or update a Trip.
 * Excludes auto-generated fields (id, shareId, timestamps).
 *
 * @see {@link Trip}
 */
export interface TripFormData {
  /** Display name for the trip */
  name: string;
  /** Optional location description */
  location?: string;
  /** Start date in ISO format (YYYY-MM-DD); absent while the trip has no dates */
  startDate?: ISODateString;
  /** End date in ISO format (YYYY-MM-DD); absent while the trip has no dates */
  endDate?: ISODateString;
  /** Optional description or notes for the trip */
  description?: string;
  /** Currency the accounts are kept in (ISO 4217); defaults to EUR */
  currency?: CurrencyCode;
  /** Optional GPS coordinates for the trip location */
  coordinates?: {
    readonly lat: number;
    readonly lon: number;
  };
}

/**
 * Data required to create or update a Room.
 * Excludes auto-generated fields (id, tripId, order).
 *
 * @see {@link Room}
 */
export interface RoomFormData {
  /** Display name for the room */
  name: string;
  /** How many people the room sleeps (minimum: 1); computed when beds are set */
  capacity: number;
  /** Optional description or notes */
  description?: string;
  /** Optional icon for visual identification */
  icon?: RoomIcon;
  /** The ways the beds can be set up; absent or empty means no beds described */
  bedLayouts?: RoomBedLayout[];
  /** Sleeping spots that are not beds */
  extraSpots?: number;
}

/**
 * Data required to create or update a Person.
 * Excludes auto-generated fields (id, tripId).
 *
 * @see {@link Person}
 */
export interface PersonFormData {
  /** Display name of the person */
  name: string;
  /** Hex color code for calendar display */
  color: HexColor;
  /** Optional stay start date (ISO format, YYYY-MM-DD) */
  stayStartDate?: ISODateString;
  /** Optional stay end date (ISO format, YYYY-MM-DD) */
  stayEndDate?: ISODateString;
  /** Further stays after the first one, each with both dates */
  extraStays?: GuestStayPeriod[];
  /** Optional notes (allergies, diet, etc.) */
  notes?: string;
  /** Optional phone number, shared with everyone on the trip */
  phone?: string;
  /** Number of real people this guest stands for (defaults to 1) */
  headcount?: number;
  /** The child restraint this guest needs in a car, when they need one */
  childSeat?: ChildSeatKind;
  /** The diets this guest follows */
  dietaryTags?: DietaryTag[];
  /** Allergies and other food notes */
  dietaryNote?: string;
}

/**
 * Data required to create or update a {@link GuestGroupMember}.
 * Excludes the auto-generated id.
 *
 * @see {@link GuestGroupMember}
 */
export interface GuestGroupMemberFormData {
  /** Display name of the member */
  name: string;
  /** Hex colour the imported guest starts with */
  color: HexColor;
  /** Number of real people this member stands for (defaults to 1) */
  headcount?: number;
  /** Optional notes (allergies, diet, etc.) */
  notes?: string;
  /** Optional phone number, copied onto the imported guest */
  phone?: string;
  /** The child restraint this member needs in a car, when they need one */
  childSeat?: ChildSeatKind;
  /** The diets this member follows */
  dietaryTags?: DietaryTag[];
  /** Allergies and other food notes */
  dietaryNote?: string;
}

/**
 * Data required to create or update a {@link GuestGroup}.
 * Excludes auto-generated fields (id, timestamps, remoteGroupId).
 *
 * @see {@link GuestGroup}
 */
export interface GuestGroupFormData {
  /** Display name of the group */
  name: string;
  /** The people in the group, in display order */
  members: GuestGroupMemberFormData[];
}

/**
 * Data required to create or update a RoomAssignment.
 * Excludes auto-generated fields (id, tripId).
 *
 * @see {@link RoomAssignment}
 */
export interface RoomAssignmentFormData {
  /** Reference to the room being assigned */
  roomId: RoomId;
  /** Reference to the person being assigned */
  personId: PersonId;
  /** First night of the assignment (YYYY-MM-DD) */
  startDate: ISODateString;
  /** Last night of the assignment (YYYY-MM-DD) */
  endDate: ISODateString;
}

/**
 * Data required to create or update a Transport.
 * Excludes auto-generated fields (id, tripId).
 *
 * @see {@link Transport}
 */
export interface TransportFormData {
  /** Reference to the traveling person */
  personId: PersonId;
  /** Whether this is an arrival or departure */
  type: TransportType;
  /** Date and time in ISO 8601 format */
  datetime: ISODateTimeString;
  /** Location name (station, airport, etc.) */
  location: string;
  /** Optional GPS coordinates for the transport location */
  coordinates?: {
    readonly lat: number;
    readonly lon: number;
  };
  /** Optional starting place name for this leg */
  startLocation?: string;
  /** Optional GPS coordinates for the starting place */
  startCoordinates?: {
    readonly lat: number;
    readonly lon: number;
  };
  /** Mode of transportation */
  transportMode?: TransportMode;
  /** Train/flight number or other identifier */
  transportNumber?: string;
  /** The car journey carrying this leg, when one has been arranged */
  rideId?: RideId;
  /** The train or flight this leg shares with other guests, see {@link Transport.sharedLegId} */
  sharedLegId?: SharedLegId;
  /** @deprecated Legacy single-passenger driver — see {@link Transport.driverId} */
  driverId?: PersonId;
  /** Whether pickup/dropoff is needed */
  needsPickup: boolean;
  /** Additional notes */
  notes?: string;
}

/**
 * Data required to create or update a Vehicle.
 * Excludes auto-generated fields (id, tripId).
 *
 * @see {@link Vehicle}
 */
export interface VehicleFormData {
  /** Display name of the car */
  name: string;
  /** Optional reference to the guest whose car it is */
  ownerId?: PersonId;
  /** How many people it carries, driver included */
  seatCount?: number;
  /** The child restraints it carries, one entry per seat */
  childSeats?: ChildSeatKind[];
  /** Free text about luggage room */
  luggageNotes?: string;
  /** Additional notes */
  notes?: string;
}

/**
 * Data required to create or update a Ride.
 * Excludes auto-generated fields (id, tripId).
 *
 * @see {@link Ride}
 */
export interface RideFormData {
  /** Whether the car is fetching guests or taking them away */
  direction: RideDirection;
  /** A shuttle from the house, or a carpool along a route. Absent means shuttle */
  kind?: RideKind;
  /** When the car must be at the meeting point, ISO 8601 with timezone */
  meetDatetime: ISODateTimeString;
  /** Where the car meets its passengers */
  location: string;
  /** Optional GPS coordinates for the meeting point */
  coordinates?: {
    readonly lat: number;
    readonly lon: number;
  };
  /** Minutes before the meeting time that the driver sets off */
  leadTimeMinutes?: number;
  /** Optional reference to the guest driving */
  driverId?: PersonId;
  /** Optional reference to the car being used */
  vehicleId?: VehicleId;
  /** Additional notes */
  notes?: string;
}

/**
 * Data required to create or update an Activity.
 * Excludes auto-generated fields (id, tripId).
 *
 * @see {@link Activity}
 */
export interface ActivityFormData {
  /** Short title shown on the agenda */
  title: string;
  /** Kind of activity */
  category: ActivityCategory;
  /** Start in ISO 8601 format with timezone */
  startDatetime: ISODateTimeString;
  /** Optional end in ISO 8601 format with timezone */
  endDatetime?: ISODateTimeString;
  /** Whether the activity covers whole days */
  allDay: boolean;
  /** Optional place name */
  location?: string;
  /** Optional GPS coordinates for the activity location */
  coordinates?: {
    readonly lat: number;
    readonly lon: number;
  };
  /** Guests who signed up */
  participantIds: PersonId[];
  /** Optional guest leading the activity */
  organizerId?: PersonId;
  /** Optional cap on participants */
  maxParticipants?: number;
  /** Free-text notes */
  notes?: string;
}

// ============================================================================
// Utility Types for Common Operations
// ============================================================================

/**
 * Data required to create or update an {@link Expense}.
 * Excludes auto-generated fields (id, tripId).
 *
 * @see {@link Expense}
 */
export interface ExpenseFormData {
  /** What this line does to the accounts */
  kind: ExpenseKind;
  /** Kind of spending */
  category: ExpenseCategory;
  /** Short title shown in the list */
  title: string;
  /** The day the money moved (YYYY-MM-DD) */
  date: ISODateString;
  /** How much money moved, always positive */
  amount: number;
  /** Who put the money in */
  payerId: PersonId;
  /** How the amount is divided */
  splitMode: ExpenseSplitMode;
  /** The guests this line is for, and their shares */
  splits: ExpenseSplit[];
  /** Free-text description */
  description?: string;
}

/**
 * Data required to create or update a {@link Meal}.
 * Excludes auto-generated fields (id, tripId).
 *
 * @see {@link Meal}
 */
export interface MealFormData {
  /** The day of the meal (YYYY-MM-DD) */
  date: ISODateString;
  /** Lunch or dinner */
  slot: MealSlot;
  /** Cooked in the house, eaten out or carried out */
  kind: MealKind;
  /** The guests in charge */
  organizerIds: PersonId[];
  /** What is on the menu */
  menu?: string;
  /** People to add to, or take from, the computed count */
  headcountAdjustment?: number;
}

/**
 * Data required to create or update a {@link ShoppingItem}.
 * Excludes auto-generated fields (id, tripId, createdAt).
 *
 * @see {@link ShoppingItem}
 */
export interface ShoppingItemFormData {
  /** What to buy */
  name: string;
  /** How much */
  quantity?: string;
  /** The guest who buys it */
  buyerId?: PersonId;
  /** Whether it is bought */
  checked: boolean;
}

/**
 * Union of all trip-scoped entity types.
 */
export type TripEntity =
  | Room
  | Person
  | RoomAssignment
  | Transport
  | Ride
  | Vehicle
  | Activity
  | Expense
  | Meal
  | ShoppingItem;

/**
 * Union of all entity types in the application.
 */
export type AnyEntity = Trip | TripEntity | GuestGroup | AppSettings;

/**
 * Extracts the ID type from an entity type.
 * @template T - The entity type
 */
export type EntityId<T extends Identifiable> = T['id'];

/**
 * Makes specified properties of T optional.
 * @template T - The base type
 * @template K - Keys to make optional
 */
export type PartialBy<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

/**
 * Makes specified properties of T required.
 * @template T - The base type
 * @template K - Keys to make required
 */
export type RequiredBy<T, K extends keyof T> = Omit<T, K> &
  Required<Pick<T, K>>;

/**
 * Creates a type for partial updates to an entity.
 * Preserves id and tripId as readonly, makes other fields optional.
 * @template T - The entity type extending TripScoped
 */
/**
 * Creates a type for partial updates to a trip-scoped entity.
 * Preserves id and tripId as readonly, makes other fields optional.
 * @template T - The entity type extending TripScoped
 */
export type EntityUpdate<T extends TripScoped & Identifiable> = Readonly<
  Pick<T, 'id' | 'tripId'>
> &
  Partial<Omit<T, 'id' | 'tripId'>>;

/**
 * Creates a type for partial updates to a Trip entity.
 * Preserves id as readonly, excludes shareId and createdAt from updates.
 */
export type TripUpdate = Readonly<Pick<Trip, 'id'>> &
  Partial<Omit<Trip, 'id' | 'shareId' | 'createdAt'>>;

/**
 * Default color palette for person assignment.
 * Used when automatically assigning colors to new persons.
 * These are pre-validated hex colors cast to the branded type. No red: it is
 * the error and destructive colour, so a guest drawn in it reads as a warning.
 */
export const DEFAULT_PERSON_COLORS: readonly HexColor[] = [
  '#6366f1' as HexColor, // Indigo
  '#f97316' as HexColor, // Orange
  '#eab308' as HexColor, // Yellow
  '#22c55e' as HexColor, // Green
  '#14b8a6' as HexColor, // Teal
  '#3b82f6' as HexColor, // Blue
  '#8b5cf6' as HexColor, // Violet
  '#ec4899' as HexColor, // Pink
];

/**
 * Gets a default person color by index, cycling through the palette.
 * Use this helper to avoid undefined checks with `noUncheckedIndexedAccess`.
 * @param index - The index (will be wrapped using modulo)
 * @returns A hex color from the default palette
 */
export function getDefaultPersonColor(index: number): HexColor {
  const safeIndex = Math.abs(index) % DEFAULT_PERSON_COLORS.length;

  return DEFAULT_PERSON_COLORS[safeIndex]!;
}

/**
 * Headcount used for guests that have no explicit `headcount` (one person).
 */
export const DEFAULT_PERSON_HEADCOUNT = 1;

/**
 * Smallest headcount a guest entry may represent.
 */
export const MIN_PERSON_HEADCOUNT = 1;

/**
 * Largest headcount a single guest entry may represent.
 * Beyond this, guests should be split into several entries.
 */
export const MAX_PERSON_HEADCOUNT = 99;

/**
 * Clamps a raw headcount input to a whole number within the allowed range.
 * Returns the default headcount for undefined, non-finite, or invalid values.
 *
 * @param value - Raw headcount (form input, imported changeset, legacy record)
 * @returns A whole number between {@link MIN_PERSON_HEADCOUNT} and {@link MAX_PERSON_HEADCOUNT}
 */
export function normalizePersonHeadcount(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return DEFAULT_PERSON_HEADCOUNT;
  }

  const rounded = Math.round(value);
  if (rounded < MIN_PERSON_HEADCOUNT) {
    return MIN_PERSON_HEADCOUNT;
  }

  return rounded > MAX_PERSON_HEADCOUNT ? MAX_PERSON_HEADCOUNT : rounded;
}

/**
 * Number of real people a guest entry stands for.
 * Legacy records without the field count as one person.
 *
 * @param person - The guest (or any object carrying an optional headcount)
 * @returns The guest's headcount, at least 1
 */
export function getPersonHeadcount(person: { readonly headcount?: number }): number {
  return normalizePersonHeadcount(person.headcount);
}

/**
 * Largest number of participants a single activity may cap itself at.
 * Beyond that the cap is meaningless and treated as "unlimited".
 */
export const MAX_ACTIVITY_PARTICIPANTS = 999;

/**
 * Largest amount a single money line may carry, in any currency.
 *
 * The bound is a guard rather than a product limit: the amount is multiplied
 * by a share and summed, and a line arriving from a peer with `1e308` on it
 * turns every balance on the page into `Infinity`, which no arithmetic below
 * recovers from.
 *
 * One bound for every currency, so it has to fit the smallest units: it was
 * 1 000 000, which is a holiday house in euros but six thousand euros in yen
 * and a week's groceries in rupiah. 10^12 covers a house in Iranian rials,
 * and a trip's totals stay below 2^53 / 100, where a double still counts
 * every cent exactly.
 */
export const MAX_EXPENSE_AMOUNT = 1_000_000_000_000;

/**
 * Largest value one {@link ExpenseSplit} may carry — parts, or money. The
 * same as a line's amount, since a share in money is at most the line.
 *
 * Bounded for the same reason as {@link MAX_EXPENSE_AMOUNT}: a weight is a
 * divisor, and an unbounded one from a peer makes every other share round to
 * zero.
 */
export const MAX_EXPENSE_SPLIT_VALUE = MAX_EXPENSE_AMOUNT;

/**
 * Largest number of shares a single money line may carry.
 *
 * One per guest is the shape the form produces, and the trip roster is a house
 * full of people rather than a mailing list. The bound stops a remote line from
 * becoming a row nothing can render.
 */
export const MAX_EXPENSE_SPLITS = 200;

/**
 * Largest correction a meal's headcount may carry, either way.
 *
 * A house of guests plus the neighbours, not a wedding. A remote value beyond
 * it is clamped, so a peer cannot put a meal for a billion on the page.
 */
export const MAX_MEAL_HEADCOUNT_ADJUSTMENT = 99;

/**
 * Largest number of guests one meal may name as in charge.
 */
export const MAX_MEAL_ORGANIZERS = 20;

/**
 * Largest number of lines a trip's shopping list may hold.
 *
 * Checked by the repository on create. The list renders in one column, and a
 * thousand lines is already far past any supermarket run.
 */
export const MAX_SHOPPING_ITEMS = 1_000;

/**
 * Largest number of members a single {@link GuestGroup} may hold.
 *
 * A group is a family or a circle of friends, not a mailing list, and the whole
 * record travels as one row — local, and as one `jsonb` column on the server.
 * Bounding it here is what stops a group grown by a remote write from becoming
 * a row nothing can render.
 */
export const MAX_GUEST_GROUP_MEMBERS = 50;

/**
 * Default application settings.
 */
export const DEFAULT_SETTINGS: AppSettings = {
  id: 'settings',
  language: 'fr',
  currentTripId: undefined,
} as const;
