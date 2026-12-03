/**
 * @fileoverview The trip's travel boards: the Transport page and the rides
 * half of the Cars page.
 *
 * Routes: /trips/:tripId/transports (`TransportListPage`), and
 * /trips/:tripId/transports/vehicles, where the Cars page draws `RideBoard`.
 *
 * Each board has one kind of row:
 *
 * - **The Transport page** draws the guests' own arrivals and departures
 *   (`TransportCard`). The guests on one train share a card. A leg that rides
 *   in a car links to the Cars page, where the car is drawn.
 * - **The rides board** draws one card per car journey (`RideCard`), with the
 *   legs riding in it nested inside, and the news and requests about the cars
 *   above them.
 *
 * Which leg is in which car is decided by `resolveRides`, never here: the
 * card, the calendar, the map and the "time to leave" notification all read
 * that one function so they cannot disagree about the same car. A legacy
 * `driverId`-only transport therefore arrives as a one-passenger journey.
 *
 * Features:
 * - Single chronological list (no tabs)
 * - Date grouping with date headers
 * - Clear visual distinction between arrivals (green) and departures (orange)
 * - Transport cards with person badge, datetime, location, mode, and pickup indicator
 * - Edit/delete actions via dropdown menu
 * - Add transport action (FAB on mobile, header button on desktop)
 * - Empty state when no transports
 * - "Only mine" / "Everyone" scope filter, persisted in `?scope=`
 * - Responsive design
 *
 * @module features/transports/pages/TransportListPage
 */

import {
  type KeyboardEvent,
  type ReactElement,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useOfflineAwareNotify } from '@/hooks';
import { useTripAccess } from '@/hooks/useTripAccess';
import { type Locale, format, parseISO } from 'date-fns';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CarFront,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit,
  History,
  Map as MapIcon,
  MapPin,
  MoreVertical,
  Plane,
  Plus,
  Trash2,
  Unlink,
  User,
} from 'lucide-react';

import { TripNotOnDeviceState } from '@/features/trips/components/TripNotOnDeviceState';
import { useTripFromUrl } from '@/hooks/useTripFromUrl';
import { useTripContext } from '@/contexts/TripContext';
import { usePersonContext } from '@/contexts/PersonContext';
import { useRideContext } from '@/contexts/RideContext';
import { useTransportContext } from '@/contexts/TransportContext';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorDisplay } from '@/components/shared/ErrorDisplay';
import { LoadingState } from '@/components/shared/LoadingState';
import { PersonBadge } from '@/components/shared/PersonBadge';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { statusVariants } from '@/components/ui/status.variants';
import {
  Card,
  CardContent,
  CardHeader,
} from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { getDateLocale } from '@/lib/i18n/date-locale';
import { cn } from '@/lib/utils';
import { formatFullDate } from '@/lib/utils/date-format';
import { formatTransportDatetimeParts } from '@/lib/utils/datetime-format';
import { getTransportModeIcon } from '@/lib/utils/transport-icons';
import { AddRunsToCalendarButton } from '@/features/transports/components/AddRunsToCalendarButton';
import {
  DriverAlert,
  type RideDepartureAnnouncement,
} from '@/features/transports/components/DriverAlert';
import {
  createHeadcountResolver,
  type HeadcountResolver,
} from '@/features/rooms/utils/capacity-utils';
import { RideCard } from '@/features/transports/components/RideCard';
import { RideDialog } from '@/features/transports/components/RideDialog';
import { ProposedRuns } from '@/features/transports/components/ProposedRuns';
import { RideChangeFeed } from '@/features/transports/components/RideChangeFeed';
import { TransportDialog } from '@/features/transports/components/TransportDialog';
import { TransportScopeFilter } from '@/features/transports/components/TransportScopeFilter';
import { UpcomingPickups } from '@/features/transports/components/UpcomingPickups';
import { useTransportScope } from '@/features/transports/hooks/useTransportScope';
import { captureDeletion } from '@/lib/posthog';
import { getSharedLegKey, listSharedLegMates } from '@/lib/db/shared-legs';
import {
  collectDrivenRideIds,
  isLegCovered,
  isTransportUpcoming,
  selectPickupsNeedingDriver,
  toTransportInstant,
} from '@/features/transports/utils/pickup-utils';
import {
  type ResolvedRide,
  resolveRides,
  rideConcernsPerson,
} from '@/features/transports/utils/ride-model';
import type {
  Person,
  PersonId,
  RideId,
  Transport,
  TransportId,
  TransportType,
} from '@/types';
import { reportFailure } from '@/lib/errors/report-failure';
import { notifyRide } from '@/lib/notifications';

// ============================================================================
// Type Definitions
// ============================================================================

/**
 * Props for the TransportCard component.
 */
interface TransportCardProps {
  /** The transport to display */
  readonly transport: Transport;
  /** The person associated with this transport */
  readonly person: Person | undefined;
  /**
   * The other guests on the same train who share this card.
   */
  readonly companions?: readonly {
    readonly transportId: TransportId;
    readonly person: Person | undefined;
  }[];
  /** The driver for pickup (if applicable) */
  readonly driver: Person | undefined;
  /** Callback when edit is clicked */
  readonly onEdit: (transportId: TransportId) => void;
  /** Callback when delete is clicked */
  readonly onDelete: (transportId: TransportId) => void;
  /** Date locale for formatting */
  readonly dateLocale: Locale;
  /** Whether actions are disabled */
  readonly isActionsDisabled?: boolean;
  /** Whether this transport is in the past */
  readonly isPast?: boolean;
  /** A read-only trip: no menu on the card. */
  readonly readOnly?: boolean;
  /**
   * The rides somebody has volunteered to drive, from `collectDrivenRideIds`.
   *
   * Passed in rather than read here so the badge and the page's amber alert
   * gate answer "is anybody driving this leg" from one index and one
   * definition. They briefly did not, and the page contradicted itself: the
   * panel vanished once Guillaume volunteered on the ride while Alice's own
   * card went on saying nobody was collecting her.
   */
  readonly drivenRideIds: ReadonlySet<string>;
  /**
   * Where the car carrying this leg is drawn: the Cars page. Absent when the
   * leg is in no car, so the card offers no link to nothing.
   */
  readonly rideHref?: string;
}

/**
 * One row of the list.
 *
 * A journey and a lone leg are different shapes with different cards, so the
 * list carries the discriminated union rather than two parallel arrays — the
 * two have to interleave chronologically inside a day.
 */
type TransportListEntry =
  | {
      readonly kind: 'ride';
      /** React key: the journey's id, which a legacy journey borrows from its leg. */
      readonly key: string;
      /** The instant this row is filed and sorted under — the meeting time. */
      readonly datetime: string;
      readonly journey: ResolvedRide;
    }
  | {
      readonly kind: 'leg';
      readonly key: string;
      readonly datetime: string;
      /** The first leg of the card, whose train the card describes. */
      readonly transport: Transport;
      /** Every guest's leg on the card, `transport` first. */
      readonly transports: readonly Transport[];
      /** The car these legs ride in, when they are in one. */
      readonly journey?: ResolvedRide;
    };

/**
 * Which half of the trip's travel a board shows.
 *
 * - `journeys`: the guests' own arrivals and departures, one card per train.
 *   The Transport page.
 * - `rides`: the cars that carry them, carpools and pick-ups. The Cars page.
 */
type TransportBoardMode = 'journeys' | 'rides';

/**
 * A group of list entries for a single date.
 */
interface DateGroup {
  /** Date key (YYYY-MM-DD format) */
  readonly dateKey: string;
  /** Formatted date for display */
  readonly displayDate: string;
  /** Entries for this date, sorted by time */
  readonly entries: readonly TransportListEntry[];
}

/**
 * Props for the TransportList component.
 */
interface TransportListProps {
  /** Array of date groups for upcoming entries */
  readonly upcomingDateGroups: readonly DateGroup[];
  /** Array of date groups for past entries */
  readonly pastDateGroups: readonly DateGroup[];
  /** Total count of past entries — cards, not legs */
  readonly pastCount: number;
  /** Map of person ID to Person object */
  readonly personsMap: Map<PersonId, Person>;
  /** Callback when edit is clicked */
  readonly onEdit: (transportId: TransportId) => void;
  /** Callback when delete is clicked */
  readonly onDelete: (transportId: TransportId) => void;
  /** Date locale for formatting */
  readonly dateLocale: Locale;
  /** Accessible label for the list */
  readonly listLabel: string;
  /** Empty state message */
  readonly emptyTitle: string;
  /** Empty state description */
  readonly emptyDescription: string;
  /** The empty state's button: add the first arrival. Absent when read-only. */
  readonly onAddTransport?: () => void;
  /** Whether actions are disabled */
  readonly isActionsDisabled?: boolean;
  /** A read-only trip: every card and car is shown without its controls. */
  readonly readOnly?: boolean;
  /** The rides somebody is driving, from `collectDrivenRideIds`. */
  readonly drivenRideIds: ReadonlySet<string>;
  /** How many people a guest row stands for — never assume one. */
  readonly resolveHeadcount: HeadcountResolver;
  /** The guest holding this device, so a car knows whose call it is. */
  readonly myPersonId: PersonId | undefined;
  /** Opens one car journey for editing. */
  readonly onEditRide: (rideId: RideId) => void;
  /** Asks to cancel one car journey. */
  readonly onDeleteRide: (rideId: RideId) => void;
  /**
   * Takes the driver's seat in one car, for the guest this browser is.
   *
   * Absent when this browser is nobody in particular: there is no name to put
   * in the car, so the offer is not rendered at all.
   */
  readonly onClaimRide?: (rideId: RideId) => void;
  /** The Cars page, where a leg's car is drawn. */
  readonly ridesHref: string;
  /** The empty state's icon. */
  readonly emptyIcon: typeof Plane;
  /** The empty state's button label. */
  readonly addLabel: string;
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Extracts the date key (YYYY-MM-DD) from a datetime string.
 *
 * @param datetime - ISO datetime string
 * @returns Date key string or empty string on error
 */
function getDateKey(datetime: string): string {
  try {
    const parsedDate = parseISO(datetime);
    if (isNaN(parsedDate.getTime())) {return '';}
    return format(parsedDate, 'yyyy-MM-dd');
  } catch {
    return '';
  }
}

/**
 * Orders list entries chronologically by instant.
 *
 * Sorting by the raw string mis-orders mixed-offset values — see
 * `toTransportInstant`. An entry whose datetime cannot be parsed sorts last,
 * and ties break on the key so the order does not wobble between renders.
 *
 * @param entries - Entries to order (not mutated)
 * @returns A new array sorted earliest first
 */
function sortEntriesByInstant(
  entries: readonly TransportListEntry[],
): TransportListEntry[] {
  return [...entries].sort((a, b) => {
    const left = toTransportInstant(a.datetime),
      right = toTransportInstant(b.datetime);

    if (left === null) {
      return right === null ? a.key.localeCompare(b.key) : 1;
    }
    if (right === null) {
      return -1;
    }
    return left === right ? a.key.localeCompare(b.key) : left - right;
  });
}

/**
 * Groups list entries by date, sorted chronologically.
 *
 * @param entries - Entries to group
 * @param locale - date-fns locale for date formatting
 * @returns Array of date groups, each containing the entries for that date
 */
function groupEntriesByDate(
  entries: readonly TransportListEntry[],
  locale: Locale,
): DateGroup[] {
  // Create a map of date key to entries
  const groupsMap = new Map<string, TransportListEntry[]>();

  for (const entry of entries) {
    const dateKey = getDateKey(entry.datetime);
    if (!dateKey) {continue;}

    const existing = groupsMap.get(dateKey);
    if (existing) {
      existing.push(entry);
    } else {
      groupsMap.set(dateKey, [entry]);
    }
  }

  // Convert to array and sort by date key (chronological). Date keys are all
  // `yyyy-MM-dd`, so comparing them as strings is sound; the entries inside a
  // day are ordered by instant, because their datetimes may carry different UTC
  // offsets and would then sort by wall clock rather than by when they happen.
  const groups: DateGroup[] = Array.from(groupsMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, dayEntries]) => ({
      dateKey,
      displayDate: formatFullDate(dateKey, locale),
      entries: sortEntriesByInstant(dayEntries),
    }));

  return groups;
}

/**
 * Splits a trip's transports into the rows one board draws.
 *
 * The rides board draws one card per journey. The journeys board draws every
 * leg, whether or not it is in a car, and the legs of one train share a card.
 * Which car a leg rides in is `resolveRides`' answer, never re-derived here: a
 * `rideId` naming a ride this device does not yet hold is not membership.
 *
 * @param journeys - The resolved journeys, already ordered by meeting time
 * @param transports - Every transport of the trip
 * @param mode - Which board the rows are for
 * @returns One entry per card, in no particular order (the grouping sorts them)
 */
function buildListEntries(
  journeys: readonly ResolvedRide[],
  transports: readonly Transport[],
  mode: TransportBoardMode,
): TransportListEntry[] {
  if (mode === 'rides') {
    return journeys.map((journey) => ({
      kind: 'ride',
      key: journey.id,
      // A journey is filed under its meeting time, except when that time
      // cannot be placed at all, in which case the earliest leg's own datetime
      // stands in. Without the fallback a single unreadable `meetDatetime`
      // would drop the card out of every date group.
      datetime:
        journey.meetAtMs === null
          ? (journey.legs[0]?.transport.datetime ?? journey.meetDatetime)
          : journey.meetDatetime,
      journey,
    }));
  }

  const journeyByLeg = new Map<TransportId, ResolvedRide>();
  for (const journey of journeys) {
    for (const leg of journey.legs) {
      journeyByLeg.set(leg.transport.id, journey);
    }
  }

  // The legs of one train share a card, unless one guest asked for a pickup
  // and another did not, or they ride in different cars: the card's badges
  // speak for every guest on it.
  const cards = new Map<string, Transport[]>();
  for (const transport of transports) {
    const cardKey = [
      getSharedLegKey(transport),
      String(transport.needsPickup),
      journeyByLeg.get(transport.id)?.id ?? '',
    ].join('|');
    const card = cards.get(cardKey);
    if (card) {
      card.push(transport);
    } else {
      cards.set(cardKey, [transport]);
    }
  }

  const entries: TransportListEntry[] = [];
  for (const legs of cards.values()) {
    const [transport] = legs;
    if (transport) {
      const journey = journeyByLeg.get(transport.id);
      entries.push({
        kind: 'leg',
        key: transport.id,
        datetime: transport.datetime,
        transport,
        transports: legs,
        ...(journey === undefined ? {} : { journey }),
      });
    }
  }

  return entries;
}

/** The default for a card with one guest, stable across renders. */
const NO_COMPANIONS: NonNullable<TransportCardProps['companions']> = [];

// ============================================================================
// TransportCard Component
// ============================================================================

/**
 * Individual transport card displaying transport details with actions.
 */
const TransportCard = memo(function TransportCard({
  transport,
  person,
  companions = NO_COMPANIONS,
  driver,
  onEdit,
  onDelete,
  dateLocale,
  isActionsDisabled = false,
  isPast = false,
  drivenRideIds,
  readOnly = false,
  rideHref,
}: TransportCardProps): ReactElement {
  const { t } = useTranslation(),

  // Format datetime for display
   { date, time } = useMemo(
    () => formatTransportDatetimeParts(transport.datetime, dateLocale, 'dayAndTime'),
    [transport.datetime, dateLocale],
  ),

  // Get transport mode icon
   ModeIcon = useMemo(
    () => getTransportModeIcon(transport.transportMode),
    [transport.transportMode],
  ),

  // Get transport type icon
   TypeIcon = transport.type === 'arrival' ? ArrowDownToLine : ArrowUpFromLine,

  // Handle edit click
   handleEdit = useCallback(() => {
    onEdit(transport.id);
  }, [transport.id, onEdit]),

  // Handle delete click
   handleDelete = useCallback(() => {
    onDelete(transport.id);
  }, [transport.id, onDelete]),

  // Handle keyboard activation for card
   handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        handleEdit();
      }
    },
    [handleEdit],
  ),

  // "Needs pickup" only while nobody is driving it — which since rides exist
  // means no legacy driver *and* no driven ride. `isLegCovered` is the single
  // definition, shared with the page's alert gate and the map popup.
   showNeedsPickupBadge =
    transport.needsPickup && !isLegCovered(transport, drivenRideIds),

  // The traveller driving their own leg. `resolveRides()` derives the same
  // thing for a real ride and calls it `isSelfDriven`; this is the legacy
  // shape of it, and the share wizard writes exactly that when a guest says
  // they will have a car of their own. Named as a driver, Alice would appear
  // on her own card as the person collecting Alice.
   isSelfDriven = driver !== undefined && driver.id === transport.personId,

  // Build aria-label for accessibility
   ariaLabel = useMemo(() => {
    const parts = [
      transport.type === 'arrival' ? t('transports.arrival') : t('transports.departure'),
      [person, ...companions.map((companion) => companion.person)]
        .map((traveller) => traveller?.name ?? t('common.unknown'))
        .join(', '),
      date,
      time,
      transport.location,
    ];
    if (showNeedsPickupBadge) {
      parts.push(t('transports.needsPickup'));
    }
    if (isSelfDriven) {
      parts.push(t('rides.selfDriven'));
    } else if (driver) {
      parts.push(`${t('transports.driver')}: ${driver.name}`);
    }
    return parts.filter(Boolean).join(', ');
  }, [
    transport,
    person,
    companions,
    driver,
    date,
    time,
    t,
    showNeedsPickupBadge,
    isSelfDriven,
  ]);

  return (
    <Card
      role="article"
      tabIndex={0}
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
      className={cn(
        'transition-all duration-200',
        'hover:shadow-md hover:border-primary/20',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        // A guest's own leg, drawn flat and bordered. The car journeys it can
        // join are the tinted, accented cards — see `RideCard`. Two rows that
        // mean different things must not look the same.
        'border-dashed',
        // Past transport styling - dimmed appearance
        isPast && 'opacity-60',
      )}
    >
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          {/* Person badge and type indicator */}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <TypeIcon
              className={cn(
                'size-5 shrink-0',
                statusVariants({ tone: transport.type, emphasis: 'text' }),
              )}
              aria-hidden="true"
            />
            {/* Every guest on this train, wrapping when there are many. */}
            <div
              className="flex flex-wrap items-center gap-1 min-w-0"
              data-testid="transport-card-travellers"
            >
              {[{ transportId: transport.id, person }, ...companions].map((traveller) =>
                traveller.person ? (
                  <PersonBadge
                    key={traveller.transportId}
                    person={traveller.person}
                    size="default"
                  />
                ) : (
                  <Badge
                    key={traveller.transportId}
                    variant="secondary"
                    className="text-muted-foreground"
                  >
                    {t('common.unknown')}
                  </Badge>
                ),
              )}
            </div>
            {/* Smart pickup indicator: show "needs pickup" only when no driver assigned */}
            {showNeedsPickupBadge && (
              <Badge
                variant="outline"
                className={cn('shrink-0 gap-1', statusVariants({ tone: 'warning' }))}
              >
                <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                {t('transports.needsPickup')}
              </Badge>
            )}
            {/* Show driver badge when driver is assigned (pickup resolved) —
                unless the driver is the traveller, which is not a pickup being
                resolved but somebody getting themselves there. */}
            {driver && !isSelfDriven && transport.needsPickup && (
              <Badge
                variant="outline"
                className={cn('shrink-0', statusVariants({ tone: 'success' }))}
              >
                {t('transports.driver')}: {driver.name}
              </Badge>
            )}
          </div>

          {/*
            No car. Distinct from "needs pickup", which is a request the guest
            made: this says only that the leg is in no car, which is equally
            true of somebody who never asked for one. Both can be on the card at
            once, and they answer different questions.

            An icon with a real accessible name, not a bare glyph — the whole
            statement is "nobody is carrying this" and a decorative pictogram
            would put it out of reach of a screen reader.
          */}
          {!isLegCovered(transport, drivenRideIds) && transport.rideId === undefined && (
            <span
              className="shrink-0 text-muted-foreground"
              title={t('transports.noRideYet')}
            >
              <Unlink className="size-4" aria-hidden="true" />
              <span className="sr-only">{t('transports.noRideYet')}</span>
            </span>
          )}

          {/* Actions dropdown */}
          {!readOnly && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="md:size-8 shrink-0"
                  disabled={isActionsDisabled}
                  aria-label={t('common.actions', 'Actions')}
                >
                  <MoreVertical className="size-5 md:size-4" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={handleEdit}>
                  <Edit className="size-4" aria-hidden="true" />
                  {t('common.edit')}
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={handleDelete}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  {t('common.delete')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </CardHeader>

      <CardContent className="pt-0 space-y-2">
        {/* Date and time */}
        <div className="flex items-center gap-2 text-sm">
          <Clock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="font-medium">{date}</span>
          <span className="text-muted-foreground">{time}</span>
        </div>

        {/* Location */}
        <div className="flex items-center gap-2 text-sm">
          <MapPin className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="truncate" title={transport.location}>
            {transport.location}
          </span>
        </div>

        {/* Transport mode and number */}
        {(transport.transportMode ?? transport.transportNumber) && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <ModeIcon className="size-4 shrink-0" aria-hidden="true" />
            {transport.transportMode && (
              <span>{t(`transports.modes.${transport.transportMode}`)}</span>
            )}
            {transport.transportNumber && (
              <span className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">
                {transport.transportNumber}
              </span>
            )}
          </div>
        )}

        {/* Somebody is driving this leg, and it is the traveller themselves. */}
        {isSelfDriven && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <User className="size-4 shrink-0" aria-hidden="true" />
            <span>{t('rides.selfDriven')}</span>
          </div>
        )}

        {/* Driver - only show in content if not already shown in badge (badge shown when needsPickup is true) */}
        {driver && !isSelfDriven && !transport.needsPickup && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <User className="size-4 shrink-0" aria-hidden="true" />
            <span>{t('transports.driver')}:</span>
            <PersonBadge person={driver} size="sm" />
          </div>
        )}

        {/* Notes */}
        {transport.notes && (
          <p className="text-sm text-muted-foreground italic line-clamp-2">
            {transport.notes}
          </p>
        )}

        {/* The car this leg rides in lives on the Cars page. */}
        {rideHref !== undefined && (
          <Link
            to={rideHref}
            className={cn(
              'inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline',
              'rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            )}
          >
            <CarFront className="size-4 shrink-0" aria-hidden="true" />
            {t('transports.seeRide')}
          </Link>
        )}
      </CardContent>
    </Card>
  );
});

// ============================================================================
// DateGroupSection Component
// ============================================================================

/**
 * Props for the DateGroupSection component.
 */
interface DateGroupSectionProps {
  /** The date group to render */
  readonly group: DateGroup;
  /** Map of person ID to Person object */
  readonly personsMap: Map<PersonId, Person>;
  /** Callback when edit is clicked */
  readonly onEdit: (transportId: TransportId) => void;
  /** Callback when delete is clicked */
  readonly onDelete: (transportId: TransportId) => void;
  /** Date locale for formatting */
  readonly dateLocale: Locale;
  /** Whether actions are disabled */
  readonly isActionsDisabled?: boolean;
  /** Whether the entries in this group are past */
  readonly isPast?: boolean;
  /** A read-only trip: cards and cars without menus or claims. */
  readonly readOnly?: boolean;
  /** The rides somebody is driving, from `collectDrivenRideIds`. */
  readonly drivenRideIds: ReadonlySet<string>;
  /** How many people a guest row stands for — never assume one. */
  readonly resolveHeadcount: HeadcountResolver;
  /** The guest holding this device, so a car knows whose call it is. */
  readonly myPersonId: PersonId | undefined;
  /** Opens one car journey for editing. */
  readonly onEditRide: (rideId: RideId) => void;
  /** Asks to cancel one car journey. */
  readonly onDeleteRide: (rideId: RideId) => void;
  /**
   * Takes the driver's seat in one car, for the guest this browser is.
   *
   * Absent when this browser is nobody in particular: there is no name to put
   * in the car, so the offer is not rendered at all.
   */
  readonly onClaimRide?: (rideId: RideId) => void;
  /** The Cars page, where a leg's car is drawn. */
  readonly ridesHref: string;
}

/**
 * Renders a single date group with its transports.
 */
const DateGroupSection = memo(function DateGroupSection({
  group,
  personsMap,
  onEdit,
  onDelete,
  dateLocale,
  isActionsDisabled = false,
  isPast = false,
  readOnly = false,
  drivenRideIds,
  resolveHeadcount,
  myPersonId,
  onEditRide,
  onDeleteRide,
  onClaimRide,
  ridesHref,
}: DateGroupSectionProps): ReactElement {
  return (
    <section key={group.dateKey} aria-labelledby={`date-header-${group.dateKey}`}>
    {/* Date header */}
    <h2
      id={`date-header-${group.dateKey}`}
      className={cn(
        'text-sm font-semibold uppercase tracking-wide mb-3 px-1',
        isPast ? 'text-muted-foreground/60' : 'text-muted-foreground',
      )}
    >
      {group.displayDate}
    </h2>
    
    {/* Transports grid for this date */}
    <div
      className={cn(
        'grid gap-4',
        'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4',
      )}
    >
      {group.entries.map((entry) => {
        if (entry.kind === 'ride') {
          const card = (
            <RideCard
                journey={entry.journey}
                dateLocale={dateLocale}
                drivenRideIds={drivenRideIds}
                resolveHeadcount={resolveHeadcount}
                canResolveMismatch={
                  myPersonId !== undefined && entry.journey.driverId === myPersonId
                }
                onEditRide={onEditRide}
                onDeleteRide={onDeleteRide}
                onClaimRide={onClaimRide}
              onEditLeg={onEdit}
              onDeleteLeg={onDelete}
              isActionsDisabled={isActionsDisabled}
              isPast={isPast}
              readOnly={readOnly}
            />
          );

          return (
            <div key={entry.key} role="listitem">
              {card}
            </div>
          );
        }

        // The driver is the car's when the leg rides in one, and otherwise the
        // legacy `driverId` the leg may still carry.
        const { transport, journey } = entry,
         person = personsMap.get(transport.personId),
         companions = entry.transports.slice(1).map((leg) => ({
           transportId: leg.id,
           person: personsMap.get(leg.personId),
         })),
         driver =
          journey?.driver ??
          (transport.driverId ? personsMap.get(transport.driverId) : undefined);

        return (
          <div key={entry.key} role="listitem">
            <TransportCard
              transport={transport}
              person={person}
              companions={companions}
              driver={driver}
              onEdit={onEdit}
              onDelete={onDelete}
              dateLocale={dateLocale}
              isActionsDisabled={isActionsDisabled}
              isPast={isPast}
              drivenRideIds={drivenRideIds}
              readOnly={readOnly}
              {...(journey === undefined ? {} : { rideHref: ridesHref })}
            />
          </div>
        );
      })}
    </div>
  </section>
  );
});

// ============================================================================
// TransportList Component
// ============================================================================

/**
 * List of transport cards grouped by date with date headers.
 * Includes collapsible section for past transports.
 */
const TransportList = memo(function TransportList({
  upcomingDateGroups,
  pastDateGroups,
  pastCount,
  personsMap,
  onEdit,
  onDelete,
  dateLocale,
  listLabel,
  emptyTitle,
  emptyDescription,
  onAddTransport,
  isActionsDisabled = false,
  readOnly = false,
  drivenRideIds,
  resolveHeadcount,
  myPersonId,
  onEditRide,
  onDeleteRide,
  onClaimRide,
  ridesHref,
  emptyIcon,
  addLabel,
}: TransportListProps): ReactElement {
  const { t } = useTranslation();
  
  // State for past transports collapsible section
  const [isPastExpanded, setIsPastExpanded] = useState(false);
  
  // Toggle past section visibility
  const togglePastSection = useCallback(() => {
    setIsPastExpanded((prev) => !prev);
  }, []);

  // Render empty state if no transports at all
  if (upcomingDateGroups.length === 0 && pastDateGroups.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-[200px]">
        <EmptyState
          icon={emptyIcon}
          title={emptyTitle}
          description={emptyDescription}
          {...(onAddTransport === undefined
            ? {}
            : { action: { label: addLabel, onClick: onAddTransport } })}
        />
      </div>
    );
  }

  return (
    <div
      role="list"
      aria-label={listLabel}
      // Bottom clearance is `<main>`'s job (`pb-bottom-stack`), not this list's.
      className="space-y-6"
    >
      {/* Upcoming transports */}
      {upcomingDateGroups.map((group) => (
        <DateGroupSection
          key={group.dateKey}
          group={group}
          personsMap={personsMap}
          onEdit={onEdit}
          onDelete={onDelete}
          dateLocale={dateLocale}
          isActionsDisabled={isActionsDisabled}
          isPast={false}
          readOnly={readOnly}
          drivenRideIds={drivenRideIds}
          resolveHeadcount={resolveHeadcount}
          myPersonId={myPersonId}
          onEditRide={onEditRide}
          onDeleteRide={onDeleteRide}
          onClaimRide={onClaimRide}
          ridesHref={ridesHref}
        />
      ))}

      {/* Past transports - collapsible section */}
      {pastCount > 0 && (
        <div className="border-t pt-4 mt-6">
          {/* Past section toggle button */}
          <button
            type="button"
            onClick={togglePastSection}
            className={cn(
              'flex items-center gap-2 w-full text-left',
              'text-sm font-semibold text-muted-foreground',
              'hover:text-foreground transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-md',
              'py-2 px-1',
            )}
            aria-expanded={isPastExpanded}
            aria-controls="past-transports-section"
          >
            {isPastExpanded ? (
              <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
            )}
            <History className="size-4 shrink-0" aria-hidden="true" />
            <span>
              {t('transports.pastTransports', 'Past transports')} ({pastCount})
            </span>
          </button>

          {/* Past transports content - shown when expanded */}
          {isPastExpanded && (
            <div id="past-transports-section" className="mt-4 space-y-6">
              {pastDateGroups.map((group) => (
                <DateGroupSection
                  key={group.dateKey}
                  group={group}
                  personsMap={personsMap}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  dateLocale={dateLocale}
                  isActionsDisabled={isActionsDisabled}
                  isPast={true}
                  readOnly={readOnly}
                  drivenRideIds={drivenRideIds}
                  resolveHeadcount={resolveHeadcount}
                  myPersonId={myPersonId}
                  onEditRide={onEditRide}
                  onDeleteRide={onDeleteRide}
                  onClaimRide={onClaimRide}
                          ridesHref={ridesHref}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
});

// ============================================================================
// TransportListPage Component
// ============================================================================

interface TransportBoardProps {
  /** Which half of the travel this board shows. */
  readonly mode: TransportBoardMode;
}

/**
 * The trip's travel, as one chronological list grouped by date.
 *
 * In `journeys` mode it is the Transport page: the guests' arrivals and
 * departures, each linking to the car it rides in. In `rides` mode it is the
 * rides half of the Cars page: the cars, the news about them, and the
 * requests for drivers. One component, so the two halves read the same
 * journey model and the same scope filter.
 */
const TransportBoard = memo(function TransportBoard({ mode }: TransportBoardProps): ReactElement {
  const { t, i18n } = useTranslation(),
   navigate = useNavigate(),
   { tripId: tripIdFromUrl } = useParams<'tripId'>(),
   [searchParams, setSearchParams] = useSearchParams(),

  // Context hooks
   { notifySuccess } = useOfflineAwareNotify(),
   { canEdit } = useTripAccess(),

   { currentTrip, isLoading: isTripLoading } = useTripContext(),
   { persons, isLoading: isPersonsLoading } = usePersonContext(),
   {
    arrivals,
    departures,
    upcomingPickups,
    nowMs,
    isLoading: isTransportsLoading,
    error: transportsError,
    deleteTransport,
    deleteSharedLeg,
  } = useTransportContext(),
   // Same reason as the panel: a driven ride covers its legs. The list also
   // draws those rides, so it takes the cars along with them — and gates on the
   // ride load, because a paint before they arrive filters against no cars at
   // all and flags every ride-covered pickup as driverless.
   {
     rides,
     vehicles,
     deleteRide,
     updateRide,
     isLoading: isRidesLoading,
   } = useRideContext(),

  // Local state
   [transportToDelete, setTransportToDelete] = useState<TransportId | null>(null),

  // Dialog state for create/edit transport.
  //
  // `?new=1` opens it on the first render rather than through an effect — it is
  // how the calendar's setup checklist sends people here for a trip's first
  // arrival, and a mount-then-open would flash the empty list first. Same flag,
  // same shape as the guests and rooms pages.
  //
  // This was written once and lost in a merge, which is why it now has an e2e
  // test of its own: the page still rendered, so nothing failed except the
  // hand-off, which lands on the empty list this exists to skip.
   [isDialogOpen, setIsDialogOpen] = useState(() => searchParams.get('new') !== null),
   [editingTransportId, setEditingTransportId] = useState<TransportId | undefined>(undefined),
   [defaultTransportType, setDefaultTransportType] = useState<TransportType>('arrival'),

  // Dialog state for create/edit ride. Kept apart from the transport dialog
  // rather than folded into it: a car journey and a guest's own leg are
  // different rows with different fields, and one dialog switching shape on a
  // mode flag is how both halves end up half-tested.
   [isRideDialogOpen, setIsRideDialogOpen] = useState(false),
   [editingRideId, setEditingRideId] = useState<RideId | undefined>(undefined),
   [rideToDelete, setRideToDelete] = useState<RideId | null>(null),

  // Track if we're currently navigating to prevent double-clicks
   isNavigatingRef = useRef(false),

  // Combined loading state. The rides are part of it: until they land,
  // `drivenRideIds` is empty, so a paint taken before that flags every
  // ride-covered pickup as needing a driver — the contradiction the ids were
  // added to remove — and the scope filter resolves no cars, hiding the legs
  // sharing mine.
   isLoading =
    isTripLoading || isPersonsLoading || isTransportsLoading || isRidesLoading,

  // Get date locale based on current language
   dateLocale = useMemo(() => getDateLocale(i18n.language), [i18n.language]),

  // Build persons map for O(1) lookups
   personsMap = useMemo(() => {
    const map = new Map<PersonId, Person>();
    for (const person of persons) {
      map.set(person.id, person);
    }
    return map;
  }, [persons]),

  // Combine arrivals and departures into a single list
   allTransports = useMemo(() => [...arrivals, ...departures], [arrivals, departures]),

  // The other guests on the train about to be deleted, which the confirmation
  // names because deleting the card deletes the train for each of them.
   transportToDeleteMates = useMemo(() => {
    const target = allTransports.find((transport) => transport.id === transportToDelete);
    return target ? listSharedLegMates(target, allTransports) : [];
  }, [allTransports, transportToDelete]),

   transportToDeleteNames = useMemo(() => {
    const target = allTransports.find((transport) => transport.id === transportToDelete);
    return [target, ...transportToDeleteMates]
      .filter((leg): leg is Transport => leg !== undefined)
      .map((leg) => personsMap.get(leg.personId)?.name ?? t('common.unknown'))
      .join(', ');
  }, [allTransports, transportToDelete, transportToDeleteMates, personsMap, t]),

  // The one read of the journey model. Everything below — which rows exist,
  // when each is filed, what a card draws — comes from this, so the list, the
  // map and the notifications cannot disagree about the same car.
   journeys = useMemo(
    () => resolveRides({ transports: allTransports, rides, vehicles, persons }),
    [allTransports, rides, vehicles, persons],
  ),

  // "Only mine" versus the whole trip's logistics, persisted in `?scope=`.
  // Shared with the map so the two views can never disagree about which rows
  // concern the guest holding this device.
   {
    scope,
    canFilter: canFilterScope,
    myPersonId,
    visibleTransports,
    hiddenCount,
    setScope,
  } = useTransportScope(allTransports),

  // What the summary above the list counts. Filtered, because "3 arrivals"
  // over a list showing one is a lie the user has no way to resolve.
   visibleCounts = useMemo(() => {
    let arrivalCount = 0,
      departureCount = 0;

    for (const transport of visibleTransports) {
      if (transport.type === 'arrival') {
        arrivalCount += 1;
      } else {
        departureCount += 1;
      }
    }

    return { arrivalCount, departureCount };
  }, [visibleTransports]),

  // The trip has travel; none of it is mine. Saying "No travel plans yet" here
  // would be false, and false in the direction that reads as data loss — the
  // map says the same thing with the same words.
   isScopedToNothing =
    scope === 'mine' && visibleTransports.length === 0 && allTransports.length > 0,

   visibleTransportIds = useMemo(
    () => new Set(visibleTransports.map((transport) => transport.id)),
    [visibleTransports],
  ),

  // The scope filter is applied to the *journeys*, not to the flat leg list.
  // A car is shown when any leg it carries concerns me, or when I am driving
  // it — hiding one passenger's leg must not hide the car the other two are
  // still sitting in, and a ride I drive but have no leg on is still mine.
   listEntries = useMemo(() => {
    const entries = buildListEntries(journeys, allTransports, mode);

    if (scope === 'all' || myPersonId === undefined) {
      return entries;
    }

    return entries.filter((entry) =>
      entry.kind === 'ride'
        ? rideConcernsPerson(entry.journey, myPersonId) ||
          entry.journey.legs.some((leg) => visibleTransportIds.has(leg.transport.id))
        : entry.transports.some((leg) => visibleTransportIds.has(leg.id)),
    );
  }, [journeys, allTransports, mode, scope, visibleTransportIds, myPersonId]),

  // Separate upcoming and past entries against the context's single reference
  // instant, so this split and the pickup alerts agree — and so the list ages
  // on the same minute tick instead of only when something else happens to
  // re-render it. A journey is filed by its meeting time, not by its earliest
  // leg: the car is what the row is about.
   { upcomingEntries, pastEntries } = useMemo(() => {
    const upcoming: TransportListEntry[] = [];
    const past: TransportListEntry[] = [];

    for (const entry of listEntries) {
      if (isTransportUpcoming(entry.datetime, nowMs)) {
        upcoming.push(entry);
      } else {
        past.push(entry);
      }
    }

    return { upcomingEntries: upcoming, pastEntries: past };
  }, [listEntries, nowMs]),

  // Group upcoming entries by date (chronological)
   upcomingDateGroups = useMemo(
    () => groupEntriesByDate(upcomingEntries, dateLocale),
    [upcomingEntries, dateLocale],
  ),

  // Group past entries by date (reverse chronological - most recent first)
   pastDateGroups = useMemo(
    () => groupEntriesByDate(pastEntries, dateLocale).reverse(),
    [pastEntries, dateLocale],
  ),

  // Count what the accordion actually renders: `groupEntriesByDate` drops rows
  // whose datetime cannot be parsed, so counting `pastEntries` promised more
  // entries than the section could show.
   pastCount = useMemo(
    () => pastDateGroups.reduce((total, group) => total + group.entries.length, 0),
    [pastDateGroups],
  ),

  // Amber pickup alerts only when at least one upcoming pickup still needs a
  // driver — same selection the panel counts and the analytics badge reports.
   hasUnassignedUpcomingPickup = useMemo(
    () => selectPickupsNeedingDriver(upcomingPickups, rides).length > 0,
    [upcomingPickups, rides],
  ),

  // Built once for the whole page: every card asks whether somebody is driving
  // its leg, and the answer must be the same one the alert gate above used.
   drivenRideIds = useMemo(() => collectDrivenRideIds(rides), [rides]),

  // How many people a guest row stands for. One resolver for the page, so the
  // ride cards and the capacity chips on them cannot disagree about whether
  // "Alice+Auré" is one person or two.
   headcountOf = useMemo(() => createHeadcountResolver(persons), [persons]);

  // Drop `?new=1` once it has done its job, so closing the dialog and reloading
  // — or coming back through history — does not pop it open again.
  useEffect(() => {
    if (searchParams.get('new') === null) {
      return;
    }

    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('new');
        return next;
      },
      { replace: true },
    );
  }, [searchParams, setSearchParams]);

  const { isTripMissing } = useTripFromUrl(tripIdFromUrl);

  // Validate tripId matches current trip
  const tripMismatch = useMemo(() => {
    if (!tripIdFromUrl || !currentTrip) {return false;}
    return tripIdFromUrl !== currentTrip.id;
  }, [tripIdFromUrl, currentTrip]),

  // ============================================================================
  // Event Handlers
  // ============================================================================

  /**
   * Handles edit transport click - opens the transport edit dialog.
   */
   handleEdit = useCallback(
    (transportId: TransportId) => {
      if (isNavigatingRef.current) {return;}
      setEditingTransportId(transportId);
      setIsDialogOpen(true);
    },
    [],
  ),

  /**
   * Opens delete confirmation dialog.
   */
   handleDeleteClick = useCallback((transportId: TransportId) => {
    setTransportToDelete(transportId);
  }, []),

  /**
   * Confirms and executes transport deletion.
   * Note: Loading state is managed by ConfirmDialog internally.
   */
   handleConfirmDelete = useCallback(async () => {
    if (!transportToDelete) {return;}

    try {
      // A train several guests share is deleted for all of them: the
      // confirmation named each one.
      await (transportToDeleteMates.length > 0
        ? deleteSharedLeg(transportToDelete)
        : deleteTransport(transportToDelete));
      captureDeletion('transport_deleted', { source: 'list' });
      setTransportToDelete(null);
      notifySuccess(t('transports.deleteSuccess', 'Transport deleted successfully'));
    } catch (error) {
      // Log for debugging, show user-friendly error via toast
      reportFailure(
        'TransportListPage.deleteTransport',
        error,
        t('errors.deleteFailed', 'Failed to delete'),
      );
      throw error; // Re-throw to keep dialog open for retry
    }
  }, [
    transportToDelete,
    transportToDeleteMates,
    deleteTransport,
    deleteSharedLeg,
    t,
    notifySuccess,
  ]),

  /**
   * Hands a due departure to the operating system.
   *
   * The banner's seam. The Settings switch asks for the permission and
   * promises "when it is time to leave for a pick-up you are driving"; this is
   * where that promise is kept. `notifyRide` posts once per ride per device
   * and returns a status rather than throwing: no worker, no permission, or a
   * notice already shown are ordinary and not reported.
   */
   announceRideDeparture = useCallback(
    async (announcement: RideDepartureAnnouncement): Promise<void> => {
      const tripId = currentTrip?.id;
      if (tripId === undefined) {
        return;
      }
      await notifyRide({
        tripId,
        kind: 'leave',
        subjectId: announcement.rideId,
        title: announcement.title,
        body: announcement.body,
        leaveAtMs: announcement.leaveAtMs,
        // The car is drawn on the Cars page, so a tap lands there.
        path: `trips/${tripId}/transports/vehicles`,
      });
    },
    [currentTrip?.id],
  ),

  /**
   * Closes delete confirmation dialog.
   */
   handleCancelDelete = useCallback((open: boolean) => {
    if (!open) {
      setTransportToDelete(null);
    }
  }, []),

  /**
   * Handles add transport button click - opens the create transport dialog.
   */
   handleAddTransport = useCallback(() => {
    setEditingTransportId(undefined); // Clear editing transport ID for create mode
    setDefaultTransportType('arrival'); // Default to arrival for new transports
    setIsDialogOpen(true);
  }, []),

  /**
   * Opens the ride dialog in create mode.
   *
   * A pickup arranged from here starts empty and is filled by the legs that
   * join it — membership lives on the leg's `rideId`, never on a list held by
   * the ride, so there is nothing to pick here and nothing to keep in step.
   */
   handleAddRide = useCallback(() => {
    setEditingRideId(undefined);
    setIsRideDialogOpen(true);
  }, []),

  /**
   * Opens one car journey for editing.
   */
   handleEditRide = useCallback((rideId: RideId) => {
    if (isNavigatingRef.current) {return;}
    setEditingRideId(rideId);
    setIsRideDialogOpen(true);
  }, []),

  /**
   * Opens the confirmation for cancelling a car journey.
   */
   handleDeleteRideClick = useCallback((rideId: RideId) => {
    setRideToDelete(rideId);
  }, []),

  /**
   * Cancels the car journey, leaving its passengers' own legs alone.
   *
   * `deleteRide` clears the `rideId` of every leg pointing at it, so the guests
   * keep their arrivals and simply stop being in a car. Deleting their legs too
   * would throw away the fact that they are still turning up.
   */
   handleConfirmDeleteRide = useCallback(async () => {
    if (!rideToDelete) {return;}

    try {
      await deleteRide(rideToDelete);
      captureDeletion('ride_deleted', { source: 'list' });
      setRideToDelete(null);
      notifySuccess(t('rides.deleteSuccess'));
    } catch (error) {
      reportFailure(
        'TransportListPage.deleteRide',
        error,
        t('errors.deleteFailed', 'Failed to delete'),
      );
      throw error; // Re-thrown so the dialog stays open for a retry
    }
  }, [rideToDelete, deleteRide, t, notifySuccess]),

  /**
   * Takes the driver's seat in a car nobody has volunteered for.
   *
   * The whole offer is one tap because the app already knows who is tapping:
   * `useTransportScope` resolves the guest this browser is, and a driver
   * picking their own name out of a list of the entire trip was the step this
   * removes. Nothing else about the car changes — its time, its place and its
   * passengers were settled when it was arranged.
   */
   handleClaimRide = useCallback(
    async (rideId: RideId): Promise<void> => {
      if (myPersonId === undefined) {
        return;
      }

      try {
        await updateRide(rideId, { driverId: myPersonId });
        notifySuccess(t('proposedRuns.claimed'));
      } catch (error) {
        reportFailure(
          'TransportListPage.takeTheDriverSeat',
          error,
          t('errors.saveFailed'),
        );
      }
    },
    [myPersonId, updateRide, notifySuccess, t],
  ),

  /**
   * Closes the ride delete confirmation.
   */
   handleCancelDeleteRide = useCallback((open: boolean) => {
    if (!open) {
      setRideToDelete(null);
    }
  }, []),

  /**
   * Closes the ride dialog and forgets what was being edited.
   */
   handleRideDialogOpenChange = useCallback((open: boolean) => {
    setIsRideDialogOpen(open);
    if (!open) {
      setEditingRideId(undefined);
    }
  }, []),

  /**
   * Handles back navigation.
   */
   handleBack = useCallback(() => {
    navigate(`/trips/${tripIdFromUrl}/calendar`);
  }, [navigate, tripIdFromUrl]),

  /**
   * Handles navigation to map view.
   */
   handleOpenMap = useCallback(() => {
    navigate(`/trips/${tripIdFromUrl}/transports/map`);
  }, [navigate, tripIdFromUrl]),

  /**
   * Handles dialog close - resets editing state.
   */
   handleDialogOpenChange = useCallback((open: boolean) => {
    setIsDialogOpen(open);
    if (!open) {
      setEditingTransportId(undefined);
    }
  }, []);

  // ============================================================================
  // Header Action (desktop buttons)
  // ============================================================================

  const isRides = mode === 'rides',
   ridesHref = `/trips/${tripIdFromUrl}/transports/vehicles`,
   headerAction = isRides ? (
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="outline" onClick={handleOpenMap}>
          <MapIcon className="size-4 sm:mr-2" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">
            {t('transports.mapView', 'Map view')}
          </span>
        </Button>
        {/* Absent while the empty state below carries the same button. */}
        {canEdit && (listEntries.length > 0 || isScopedToNothing) && (
          <Button variant="outline" onClick={handleAddRide}>
            <Plus className="size-4 mr-2" aria-hidden="true" />
            {t('rides.new')}
          </Button>
        )}
      </div>
    ) : (
      /*
        "Add an arrival" stays desktop-only because the FAB below already is
        that button on a small screen. The map has no mobile equivalent, so it
        drops its label rather than itself.
      */
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="outline" onClick={handleOpenMap}>
          <MapIcon className="size-4 sm:mr-2" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">
            {t('transports.mapView', 'Map view')}
          </span>
        </Button>
        {canEdit && (
          <Button className="hidden sm:inline-flex" onClick={handleAddTransport}>
            <Plus className="size-4 mr-2" aria-hidden="true" />
            {t('transports.addArrival', 'Add an arrival')}
          </Button>
        )}
      </div>
    );

  // ============================================================================
  // Render: Loading, missing trip, error
  // ============================================================================

  // The Cars page draws its own frame and its own loading, missing-trip and
  // error states; the rides half only answers for the rides.
  if (isRides) {
    if (isLoading) {
      return <LoadingState variant="inline" size="lg" />;
    }
    if (!tripIdFromUrl || !currentTrip || tripMismatch) {
      return <></>;
    }
    if (transportsError) {
      return (
        <ErrorDisplay
          error={transportsError}
          onRetry={() => window.location.reload()}
          onBack={handleBack}
        />
      );
    }
  }

  if (isLoading) {
    return (
      <div className="w-full pb-6 md:pb-8">
        <PageHeader title={t('transports.title')} />
        <div className="flex-1 flex items-center justify-center min-h-[200px]">
          <LoadingState variant="inline" size="lg" />
        </div>
      </div>
    );
  }

  if (!tripIdFromUrl || !currentTrip || tripMismatch) {
    return (
      <div className="w-full pb-6 md:pb-8">
        <PageHeader title={t('transports.title')} />
        <div className="flex-1 flex items-center justify-center min-h-[200px]">
          {isTripMissing ? (
            <TripNotOnDeviceState />
          ) : (
            <EmptyState
              icon={Plane}
              title={t('errors.tripNotFound', 'Trip not found')}
              description={t(
                'errors.tripNotFoundDescription',
                'The trip you are looking for does not exist or you do not have access to it.',
              )}
              action={{
                label: t('common.back'),
                onClick: () => navigate('/trips'),
              }}
            />
          )}
        </div>
      </div>
    );
  }

  if (transportsError) {
    return (
      <div className="w-full pb-6 md:pb-8">
        <PageHeader title={t('transports.title')} />
        <ErrorDisplay
          error={transportsError}
          onRetry={() => window.location.reload()}
          onBack={handleBack}
        />
      </div>
    );
  }

  // ============================================================================
  // Render: Main Content - Single Chronological List
  // ============================================================================

  // A leg joins a car through its own dialog, the pick-up requests and the
  // proposed runs. Dragging a leg onto a car needed both on one page.
  const list = (
      <TransportList
        readOnly={!canEdit}
        upcomingDateGroups={upcomingDateGroups}
        pastDateGroups={pastDateGroups}
        pastCount={pastCount}
        personsMap={personsMap}
        onEdit={handleEdit}
        onDelete={handleDeleteClick}
        dateLocale={dateLocale}
        listLabel={isRides ? t('rides.title') : t('transports.title')}
        emptyIcon={isRides ? CarFront : Plane}
        addLabel={isRides ? t('rides.new') : t('transports.addArrival', 'Add an arrival')}
        emptyTitle={
          isScopedToNothing
            ? t('transports.scope.empty')
            : isRides
              ? t('rides.noRides')
              : t('transports.empty')
        }
        emptyDescription={
          isScopedToNothing
            ? t('transports.scope.emptyDescription')
            : isRides
              ? t('rides.emptyDescription')
              : t('transports.emptyDescription')
        }
        {...(canEdit && !isScopedToNothing
          ? { onAddTransport: isRides ? handleAddRide : handleAddTransport }
          : {})}
        drivenRideIds={drivenRideIds}
        resolveHeadcount={headcountOf}
        myPersonId={myPersonId}
        onEditRide={handleEditRide}
        onDeleteRide={handleDeleteRideClick}
        // Only where there is a name to put in the car: the offer is not
        // rendered at all for a browser that is nobody in particular.
        onClaimRide={myPersonId === undefined ? undefined : handleClaimRide}
        ridesHref={ridesHref}
      />
  );

  return (
    <div className={isRides ? 'w-full' : 'w-full pb-6 md:pb-8'}>
      {isRides ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-semibold">{t('rides.title')}</h2>
          {headerAction}
        </div>
      ) : (
        <PageHeader title={t('transports.title')} action={headerAction} />
      )}

      {/* Whose travel this board is showing, and what that is hiding */}
      <TransportScopeFilter
        scope={scope}
        canFilter={canFilterScope}
        tripId={tripIdFromUrl ?? null}
        hiddenCount={hiddenCount}
        onScopeChange={setScope}
      />

      {/* Transport count summary */}
      {!isRides && allTransports.length > 0 && (
        <div className="flex items-center gap-4 mb-6 text-sm text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <ArrowDownToLine
              className={cn('size-4', statusVariants({ tone: 'arrival', emphasis: 'text' }))}
              aria-hidden="true"
            />
            <span>
              {t('transports.arrivalsCount', {
                count: visibleCounts.arrivalCount,
                defaultValue_one: '{{count}} arrival',
                defaultValue_other: '{{count}} arrivals',
              })}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <ArrowUpFromLine
              className={cn('size-4', statusVariants({ tone: 'departure', emphasis: 'text' }))}
              aria-hidden="true"
            />
            <span>
              {t('transports.departuresCount', {
                count: visibleCounts.departureCount,
                defaultValue_one: '{{count}} departure',
                defaultValue_other: '{{count}} departures',
              })}
            </span>
          </div>
        </div>
      )}

      {/*
        The rides board leads with three bands of news, in the order a driver
        has to read them. What *moved* comes first: "Leave now" is computed
        from a meeting time, and a driver who reads the banner before the feed
        leaves for a pickup that has since moved. Then the driver's own
        departure banner. Then the requests for volunteers. Each renders
        nothing when it has nothing to say.

        In the page flow rather than fixed: a fixed overlay eats every tap
        underneath it, and the nav bar, the FAB and the toasts already share
        the bottom edge.
      */}
      {isRides && (
        <>
          <RideChangeFeed className="mb-6" />
          <DriverAlert className="mb-6" onAnnounce={announceRideDeparture} />
          {/* The same runs, handed to the phone's own calendar, which rings
              without the app open. */}
          <AddRunsToCalendarButton className="mb-6" />
          {/* The cars the app worked out for itself: the one section that
              asks something of the reader. */}
          {canEdit && <ProposedRuns className="mb-6" />}
          {/* Only when a driver is still needed, and only where somebody can
              answer it: the panel's whole job is to volunteer. */}
          {hasUnassignedUpcomingPickup && canEdit && (
            <div
              className={cn(
                statusVariants({ tone: 'warning', emphasis: 'surface' }),
                'mb-6 rounded-xl border-2 bg-warning-surface/40 p-4',
              )}
            >
              <UpcomingPickups />
            </div>
          )}
        </>
      )}

      {list}

      {/* Floating Action Button for mobile: the journeys board's own. */}
      {canEdit && !isRides && (
        <Button
          onClick={handleAddTransport}
          size="lg"
          className={cn(
            'fixed bottom-nav-safe right-4 z-40',
            'h-14 rounded-full px-6 shadow-lg',
            'sm:hidden',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
          )}
        >
          <Plus className="size-6 mr-2" aria-hidden="true" />
          {t('transports.addArrival', 'Add an arrival')}
        </Button>
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={transportToDelete !== null}
        onOpenChange={handleCancelDelete}
        title={
          transportToDeleteMates.length > 0
            ? t('confirm.deleteSharedLeg', { names: transportToDeleteNames })
            : t('confirm.deleteTransport')
        }
        description={
          transportToDeleteMates.length > 0
            ? t('confirm.deleteSharedLegDescription')
            : t('confirm.deleteTransportDescription')
        }
        confirmLabel={t('common.delete')}
        variant="destructive"
        onConfirm={handleConfirmDelete}
      />

      {/* Ride Cancel Confirmation Dialog */}
      <ConfirmDialog
        open={rideToDelete !== null}
        onOpenChange={handleCancelDeleteRide}
        title={t('confirm.deleteRide')}
        description={t('confirm.deleteRideDescription')}
        confirmLabel={t('common.delete')}
        variant="destructive"
        onConfirm={handleConfirmDeleteRide}
      />

      {/* Ride Create/Edit Dialog */}
      <RideDialog
        rideId={editingRideId}
        open={isRideDialogOpen}
        onOpenChange={handleRideDialogOpenChange}
      />

      {/* Transport Create/Edit Dialog */}
      <TransportDialog
        transportId={editingTransportId}
        open={isDialogOpen}
        onOpenChange={handleDialogOpenChange}
        defaultType={defaultTransportType}
      />
    </div>
  );
});

/**
 * The Transport page: the guests' own arrivals and departures.
 *
 * @example
 * ```tsx
 * { path: '/trips/:tripId/transports', element: <TransportListPage /> }
 * ```
 */
const TransportListPage = memo(function TransportListPage(): ReactElement {
  return <TransportBoard mode="journeys" />;
});

/**
 * The rides half of the Cars page: carpools and pick-ups, with the news about
 * them. Drawn inside the Cars page, which owns the page frame.
 */
const RideBoard = memo(function RideBoard(): ReactElement {
  return <TransportBoard mode="rides" />;
});

// ============================================================================
// Exports
// ============================================================================

export { RideBoard, TransportListPage };
export default TransportListPage;
