/**
 * @fileoverview Main application layout with responsive navigation.
 * Provides a consistent shell with header and navigation for all pages.
 *
 * @module components/shared/Layout
 */

import {
  type ReactNode,
  Suspense,
  lazy,
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ChevronLeft,
  ChevronRight,
  Luggage,
  MapPin,
  Menu,
  MoreHorizontal,
  Settings,
  Sparkles,
  UsersRound,
} from 'lucide-react';

import { BrandMark } from '@/components/shared/BrandMark';
import {
  SeasonalBackdrop,
  SeasonalHeaderDecor,
} from '@/components/shared/SeasonalDecor';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { listGuestsOnSiteOnDate } from '@/features/persons/utils/guest-presence';
import { useAssignmentContext } from '@/contexts/AssignmentContext';
import { NavigationVisibilityContext } from '@/contexts/NavigationVisibilityContext';
import { usePersonContext } from '@/contexts/PersonContext';
import { useTransportContext } from '@/contexts/TransportContext';
import { useTripContext } from '@/contexts/TripContext';
import { useActivePalette } from '@/hooks/useActivePalette';
import { useToday } from '@/hooks/useToday';
import { useMealPlannerEnabled } from '@/hooks/useMealPlannerEnabled';
import { useMobileNavPreferences } from '@/hooks/useMobileNavPreferences';
import { usePendingArrival } from '@/hooks/usePendingArrival';
import { useRememberTripPage } from '@/hooks/useRememberTripPage';
import { OPENED_FROM_NAV, useSampleTripViewReport } from '@/hooks/useSampleTripViewReport';
import {
  useCompactNavViewport,
  useShortLandscapeViewport,
  useWideViewport,
} from '@/hooks/usePhoneViewport';
import { getDateLocale } from '@/lib/i18n/date-locale';
import { toLocalISODateString } from '@/lib/db/utils';
import { cn } from '@/lib/utils';
import {
  type NavItem,
  TRIP_NAV_ITEMS,
  hiddenNavPages,
  tripNavItemsInOrder,
} from '@/components/shared/nav-items';
import { formatTripDateRange } from '@/lib/utils/date-format';
import { MOBILE_NAV_BAR_SLOTS, type Trip } from '@/types';

import { DirectionsButton } from '@/features/transports/components/DirectionsButton';

import { SyncStatusBadge } from './SyncStatusBadge';
import { ViewerUnlockCard } from './ViewerUnlockCard';
import { ReminderCard } from './ReminderCard';
import { InstallNudgeCard } from '@/components/pwa/InstallNudgeCard';
import { OfflineIndicator } from '@/components/pwa/OfflineIndicator';
import { ActivityInvitationPrompt } from '@/features/activities/components/ActivityInvitationPrompt';
import { ChangeAuthorBinding } from '@/lib/notifications/ChangeAuthorBinding';
import { isPushSupported } from '@/lib/notifications/push';

// ============================================================================
// Type Definitions
// ============================================================================

/**
 * Props for the navigation components.
 */
interface NavProps {
  /** Current trip ID for building trip-scoped paths */
  readonly tripId: string | null;
}

/**
 * Props for {@link MobileNav}.
 */
interface MobileNavProps extends NavProps {
  /** The trip pages in this device's order; the first four go in the bar */
  readonly tripItems: readonly NavItem[];
  /**
   * Whether the bottom bar is drawn. Off, the header's menu button opens the
   * same sheet, listing every page instead of only the ones the bar left out.
   */
  readonly showBar: boolean;
  /** Whether the sheet is open; owned by `Layout` so the header can open it */
  readonly isSheetOpen: boolean;
  /** Opens or closes the sheet */
  readonly onSheetOpenChange: (open: boolean) => void;
}

/**
 * Props for the Layout component.
 */
interface LayoutProps {
  /** Page content to render in the main area */
  readonly children: ReactNode;
}

// ============================================================================
// Constants
// ============================================================================

/**
 * Loaded once a trip page is on screen: the trip list, the sign-in and the
 * invite pages never show the panel, and it brings the money and room maths
 * with it.
 */
const TripGlancePanel = lazy(() =>
  import('@/features/summary/components/TripGlancePanel').then((module) => ({
    default: module.TripGlancePanel,
  })),
);

/**
 * "My trips". Current on the list and the new-trip form only: a trip's own
 * pages live under `/trips/:tripId/…`, below the list in the URL but not part
 * of it.
 */
const TRIPS_NAV_ITEM: NavItem = {
  labelKey: 'trips.title',
  pathSuffix: '',
  icon: Luggage,
  requiresTrip: false,
  currentOn: ['/trips', '/trips/new'],
};

/**
 * Navigation items that don't require a trip (always visible).
 */
const GLOBAL_NAV_ITEMS: readonly NavItem[] = [
  TRIPS_NAV_ITEM,
  // Guest groups sit here rather than beside "Guests": they belong to the
  // account, are edited with no trip selected, and outlive every trip they were
  // imported into.
  { labelKey: 'guestGroups.title', pathSuffix: 'groups', icon: UsersRound, requiresTrip: false },
] as const;

/**
 * Settings navigation item (always at bottom).
 */
const SETTINGS_NAV_ITEM: NavItem = {
  labelKey: 'nav.settings',
  pathSuffix: 'settings',
  icon: Settings,
  requiresTrip: false,
};

/**
 * The trip pages that get the organiser's column beside them.
 *
 * An allowlist rather than "every trip page", because three of them already
 * spend the whole width on purpose: the transport map, the run sheet and the
 * analytics charts. Nothing here is wider than a reading column, so the free
 * two thirds of a laptop are the panel's to take.
 */
const GLANCE_PATH_SUFFIXES: readonly string[] = [
  'calendar',
  'rooms',
  'persons',
  'activities',
  'money',
  'edit',
] as const;

/**
 * Whether this path is one of {@link GLANCE_PATH_SUFFIXES} for this trip.
 *
 * Matched on the whole remainder of the path, so `/transports` gets the panel
 * while `/transports/map` and `/transports/vehicles` do not.
 */
function hasGlancePanel(pathname: string, tripId: string | null): boolean {
  if (tripId === null) {
    return false;
  }
  const prefix = `/trips/${tripId}/`;
  if (!pathname.startsWith(prefix)) {
    return false;
  }
  const suffix = pathname.slice(prefix.length).replace(/\/$/, '');
  return GLANCE_PATH_SUFFIXES.includes(suffix);
}

/**
 * The routes that drop the shell when the viewport has no height to spare.
 *
 * One entry, and it is the whole of the first visit: `/trips/new` is a form
 * from its first pixel to its last, and a phone held sideways gives it 402px
 * to live in. The sticky header, the top padding and the bottom bar take a
 * quarter of that before a single field is drawn, which put the first question
 * below the fold and left people swiping at a page that does not scroll — a
 * `$dead_swipe` and two `$dead_click`s on the recording that prompted this.
 *
 * Nothing is lost by hiding them here. The page carries its own back link, the
 * form its own cancel, and neither the nav bar nor the sidebar can go anywhere
 * useful from a trip that does not exist yet.
 */
const FOCUSED_FORM_PATHS: readonly string[] = ['/trips/new'] as const;

/**
 * Whether this path is one of {@link FOCUSED_FORM_PATHS}.
 *
 * A trailing slash is the same route, so it is trimmed before the comparison.
 */
function isFocusedFormPath(pathname: string): boolean {
  return FOCUSED_FORM_PATHS.includes(normalizePathname(pathname));
}

/**
 * Pages that fill the window and scroll inside themselves: the assistant's
 * chat, whose input has to sit right above the bottom bar.
 *
 * Every other page pads its bottom by `--bottom-stack`, which keeps 5.5rem for
 * the floating add button under phone widths. The chat has no such button,
 * and that band was empty space under its input: about 90px on a small phone,
 * more with the bottom bar switched off. These pages pad by `--nav-stack`
 * instead, the bar alone.
 */
const FILL_SCREEN_PATHS: readonly string[] = ['/assistant'] as const;

/** Whether this path is one of {@link FILL_SCREEN_PATHS}. */
function isFillScreenPath(pathname: string): boolean {
  return FILL_SCREEN_PATHS.includes(normalizePathname(pathname));
}

/**
 * A path as the navigation compares it: no trailing slash, lower case.
 *
 * The router matches case-insensitively and treats a trailing slash as the
 * same route, so every comparison here does too.
 */
function normalizePathname(pathname: string): string {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
  return path.toLowerCase();
}

/**
 * AI Assistant navigation item.
 */
const ASSISTANT_NAV_ITEM: NavItem = {
  labelKey: 'nav.assistant',
  pathSuffix: 'assistant',
  icon: Sparkles,
  requiresTrip: false,
};

/** The app's own pages, in the order the "More" sheet lists them. */
const APP_NAV_ITEMS: readonly NavItem[] = [
  ...GLOBAL_NAV_ITEMS,
  ASSISTANT_NAV_ITEM,
  SETTINGS_NAV_ITEM,
];

/**
 * Builds the navigation path for a nav item.
 *
 * @param item - The navigation item
 * @param tripId - Current trip ID or null
 * @returns The full path for the navigation item
 */
function buildNavPath(item: NavItem, tripId: string | null): string {
  if (item.requiresTrip) {
    // Trip-scoped routes require a tripId
    if (!tripId) {
      // If no trip is selected, link to trips list
      return '/trips';
    }
    return `/trips/${tripId}/${item.pathSuffix}`;
  }

  // Non-trip-scoped routes
  if (item.pathSuffix === '') {
    return '/trips';
  }
  return `/${item.pathSuffix}`;
}

/**
 * Whether the page at `pathname` is the one a navigation entry leads to.
 *
 * The one answer the bottom bar, the "More" sheet and the desktop rail all
 * use. A trip-gated entry with no trip is never current: its path falls back
 * to `/trips`, which every page under the trip list would otherwise match. An
 * entry with {@link NavItem.currentOn} is current on exactly those paths;
 * every other entry on its own path and the pages below it. A prefix match on
 * `/trips` used to claim every trip page for "My trips", so the bottom bar
 * drew two current tabs on the calendar.
 *
 * @param item - The navigation item
 * @param tripId - Current trip ID or null
 * @param pathname - The current location's path
 * @returns Whether the entry is the current page
 */
function isNavItemCurrent(item: NavItem, tripId: string | null, pathname: string): boolean {
  if (item.requiresTrip && !tripId) {
    return false;
  }
  const path = normalizePathname(pathname);
  if (item.currentOn !== undefined) {
    return item.currentOn.includes(path);
  }
  const target = normalizePathname(buildNavPath(item, tripId));
  const isOwnedElsewhere = (item.notCurrentOn ?? []).some((suffix) => {
    const other = normalizePathname(buildNavPath({ ...item, pathSuffix: suffix }, tripId));
    return path === other || path.startsWith(`${other}/`);
  });
  if (isOwnedElsewhere) {
    return false;
  }
  return path === target || path.startsWith(`${target}/`);
}

// ============================================================================
// Sub-Components
// ============================================================================

/**
 * Header component displaying the app name and current trip.
 * Memoized to prevent unnecessary re-renders on route changes.
 */
const Header = memo(function Header({
  tripName,
  onMenuClick,
  isMenuOpen = false,
}: {
  readonly tripName: string | null;
  readonly onMenuClick?: () => void;
  readonly isMenuOpen?: boolean;
}): React.ReactElement {
  const { t } = useTranslation(),
    palette = useActivePalette();

  return (
    // `--app-inset-top` is the status bar in a store app that draws under it
    // (`src/index.css`, `MainActivity`); it is 0 on the website.
    <header className="sticky top-0 z-40 flex h-[calc(3.5rem+var(--app-inset-top))] items-center gap-4 border-b bg-background px-4 pt-[var(--app-inset-top)] md:px-6 print:hidden">
      <SeasonalHeaderDecor />
      {/*
        Mobile menu button: only when the bottom bar is off (see the
        navigation mode in Settings), and only below `md`, where the sidebar
        is gone too. Without it a phone in that mode would have no way to
        leave the page it is on.
      */}
      {onMenuClick && (
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          onClick={onMenuClick}
          aria-label={t('common.menu', 'Menu')}
          aria-haspopup="dialog"
          aria-expanded={isMenuOpen}
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </Button>
      )}

      {/* Logo and app name - links to trips list */}
      <Link
        to="/trips"
        className="inline-flex items-center gap-2 text-lg font-semibold hover:text-primary transition-colors"
      >
        <BrandMark palette={palette} />
        {t('app.name')}
      </Link>

      <div className="ml-auto flex min-w-0 max-w-full items-center gap-3">
        {/* An icon, not a banner: offline is most of a stay at a rural
            house, and the banner covered the top of every page meanwhile. */}
        <OfflineIndicator />
        <div className="shrink-0 md:hidden">
          <SyncStatusBadge />
        </div>
        {/* The open trip's name, or nothing. It said "No trips yet" whenever
            no trip was selected, also right after one was created. */}
        {tripName !== null && (
          <span className="text-sm text-muted-foreground truncate max-w-[120px] sm:max-w-[200px]">
            {tripName}
          </span>
        )}
      </div>
    </header>
  );
});

/**
 * Mobile navigation: the bottom bar and the sheet behind it.
 *
 * With the bar on, it is fixed at the bottom of the screen below `md` and
 * shows the first {@link MOBILE_NAV_BAR_SLOTS} trip pages of this device's
 * order plus a "More" button; the sheet holds the rest. With the bar off, the
 * header's menu button opens the sheet and it holds every page.
 *
 * Memoized to prevent unnecessary re-renders on route changes.
 */
const MobileNav = memo(function MobileNav({
  tripId,
  tripItems,
  showBar,
  isSheetOpen: isMoreOpen,
  onSheetOpenChange: setIsMoreOpen,
}: MobileNavProps): React.ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  // With no trip on the device there are no trip tabs: the bar holds the
  // app's own pages instead, and "More" has nothing left to hold.
  const barSource = useMemo(
    () => (tripItems.length > 0 ? tripItems : APP_NAV_ITEMS),
    [tripItems],
  );
  const primaryItems = useMemo(
    () => (showBar ? barSource.slice(0, MOBILE_NAV_BAR_SLOTS) : []),
    [barSource, showBar],
  );
  const sheetItems = useMemo(
    () =>
      tripItems.length > 0
        ? [
            ...(showBar ? tripItems.slice(MOBILE_NAV_BAR_SLOTS) : tripItems),
            ...APP_NAV_ITEMS,
          ]
        : showBar
          ? APP_NAV_ITEMS.slice(MOBILE_NAV_BAR_SLOTS)
          : APP_NAV_ITEMS,
    [showBar, tripItems],
  );
  const sheetTitle = showBar ? t('nav.more', 'More') : t('common.menu', 'Menu');
  // One shared description for every trip-gated link in this nav. The sheet
  // needs its own copy: Radix marks the rest of the document `aria-hidden`
  // while it is open, and a description that lives in an aria-hidden subtree is
  // not reliably announced.
  const disabledHintId = useId();
  const sheetDisabledHintId = useId();
  // Every trip-gated item shares one reason, so one flag decides whether the
  // hint is worth putting in the accessibility tree at all.
  const hasDisabledItems = tripId === null;

  const sheetNavRef = useRef<HTMLElement>(null);
  /*
    Radix's focus scope skips natively `disabled` nodes but not `aria-disabled`
    ones, and this sheet has no close button to catch focus first. Swapping the
    attribute therefore moved the sheet's opening focus onto "Guests" — the
    first item in the list and, with no trip, disabled. Steer it to the first
    item that actually works; if none does, leave Radix to its default so the
    focus trap still has somewhere to put it.
  */
  const handleSheetOpenAutoFocus = useCallback((event: Event) => {
    const firstEnabled = sheetNavRef.current?.querySelector<HTMLElement>(
      'button:not([aria-disabled="true"])',
    );
    if (firstEnabled) {
      event.preventDefault();
      firstEnabled.focus();
    }
  }, []);

  const handleMoreItemClick = useCallback((path: string) => {
    setIsMoreOpen(false);
    // Defer navigation to let Sheet exit animation start before route change
    requestAnimationFrame(() => navigate(path, { state: OPENED_FROM_NAV }));
  }, [navigate, setIsMoreOpen]);

  // Whether a "More" item's route is the current page. "My trips" does not
  // count: the trip list is where the app lands, so "More" was lit on the
  // screen people see most, and the header's logo already leads there. The
  // row inside the sheet is still marked current.
  const isMoreItemActive = useMemo(() => {
    return sheetItems.some(
      (item) => item !== TRIPS_NAV_ITEM && isNavItemCurrent(item, tripId, location.pathname),
    );
  }, [sheetItems, tripId, location.pathname]);

  return (
    <>
      {showBar ? (
      <>
      {/*
        `pb-safe` rather than a taller bar: the background fills the home
        indicator's strip while the `h-16` row of links stays above it. Without
        it, `viewport-fit=cover` leaves the bottom of every icon under a bar the
        OS owns. See "The mobile bottom edge" in `src/index.css`.
      */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-50 border-t bg-background pb-safe md:hidden print:hidden"
        aria-label={t('nav.mobileMain', 'Mobile navigation')}
      >
        <ul className="flex h-16 items-center justify-around">
          {primaryItems.map((item) => {
            const path = buildNavPath(item, tripId),
             isDisabled = item.requiresTrip && !tripId,
             isCurrent = isNavItemCurrent(item, tripId, location.pathname),
             Icon = isCurrent ? (item.activeIcon ?? item.icon) : item.icon;

            return (
              <li key={item.pathSuffix} className="flex-1">
                {/*
                  Disabled, not removed: no `tabIndex={-1}` and no
                  `pointer-events-none`. A control taken out of the tab order is
                  a control a keyboard or screen-reader user never learns
                  exists, and the nav silently changes shape as trips come and
                  go. It stays focusable, announces itself as disabled through
                  `aria-disabled`, says why through `aria-describedby`, and is
                  stopped from navigating in the handler instead.
                */}
                <Link
                  to={path}
                  state={OPENED_FROM_NAV}
                  onClick={(e) => { if (isDisabled) e.preventDefault(); }}
                  className={cn(
                    'flex flex-col items-center justify-center gap-1 py-2 text-xs transition-colors',
                    'hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isCurrent ? 'text-primary font-medium' : 'text-muted-foreground',
                    // No hover affordance on something that cannot be used.
                    isDisabled && 'cursor-not-allowed opacity-50 hover:text-muted-foreground',
                  )}
                  aria-disabled={isDisabled || undefined}
                  /*
                    Decided by `isNavItemCurrent`, not by react-router's own
                    match: every trip-gated item falls back to '/trips' while no
                    trip is chosen, and a prefix match then marked all of them
                    current at once on the one screen where none of them works.
                  */
                  aria-current={isCurrent ? 'page' : undefined}
                  aria-describedby={isDisabled ? disabledHintId : undefined}
                >
                  {/*
                    The current tab is drawn filled, not merely tinted. One
                    coloured outline among four outlines is easy to miss on a
                    phone; a solid glyph is the difference people actually see,
                    and it does not depend on telling two colours apart.
                  */}
                  <Icon
                    className={cn('h-5 w-5', isCurrent && 'text-primary')}
                    aria-hidden="true"
                  />
                  <span>{t(item.labelKey)}</span>
                </Link>
              </li>
            );
          })}

          {/* "More" button - highlights when a More item's route is active */}
          {sheetItems.length > 0 && (
          <li className="flex-1">
            <button
              type="button"
              onClick={() => setIsMoreOpen(true)}
              className={cn(
                'flex flex-col items-center justify-center gap-1 py-2 text-xs transition-colors w-full',
                'hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isMoreOpen || isMoreItemActive ? 'text-primary font-medium' : 'text-muted-foreground',
              )}
              aria-label={t('nav.more', 'More')}
              aria-expanded={isMoreOpen}
            >
              <MoreHorizontal className={cn('h-5 w-5', (isMoreOpen || isMoreItemActive) && 'text-primary')} aria-hidden="true" />
              <span>{t('nav.more', 'More')}</span>
            </button>
          </li>
          )}
        </ul>
        {/*
          Outside the <ul>, which may only contain <li>. Referenced by every
          trip-gated link above so the reason a link is unusable is announced
          rather than left to a dimmed colour nobody can hear.

          Conditional, because an sr-only span is still in the accessibility
          tree: rendered unconditionally, a screen-reader user swiping the
          bottom bar hears "choose a trip first" on every screen of the app,
          including the ones where nothing is gated at all.
        */}
        {hasDisabledItems ? (
          <span id={disabledHintId} className="sr-only">
            {t('nav.requiresTrip', 'Choose a trip first to open this section')}
          </span>
        ) : null}
      </nav>
      </>
      ) : null}

      {/* "More" bottom sheet, or the whole menu when the bar is off */}
      <Sheet open={isMoreOpen} onOpenChange={setIsMoreOpen}>
        {/*
          The sheet covers the nav bar rather than sitting in front of it, but
          the bar is still visible behind the scrim — so its last row keeps clear
          of both the bar and the home indicator. `pb-nav-safe` is that sum;
          `pb-20` used to claim it and was a flat 80px with no inset in it.

          `onOpenAutoFocus` is load-bearing: swapping the native `disabled`
          attribute for `aria-disabled` stopped Radix's FocusScope skipping
          those rows, so without this the sheet lands focus on a disabled item.
        */}
        {/*
          From the left when the header's menu button opened it, the side that
          button sits on. Either way it scrolls: the full menu is a dozen rows,
          and a phone held sideways has about 400px to put them in.
        */}
        <SheetContent
          side={showBar ? 'bottom' : 'left'}
          showCloseButton={false}
          className="max-h-svh overflow-y-auto pb-nav-safe"
          onOpenAutoFocus={handleSheetOpenAutoFocus}
        >
          <SheetHeader>
            <SheetTitle>{sheetTitle}</SheetTitle>
            <SheetDescription className="sr-only">
              {t('nav.main', 'Main navigation')}
            </SheetDescription>
          </SheetHeader>
          <nav ref={sheetNavRef} aria-label={t('nav.moreNavigation', 'More navigation')}>
            <ul className="space-y-1">
              {sheetItems.map((item) => {
                const path = buildNavPath(item, tripId);
                const isDisabled = item.requiresTrip && !tripId;
                const isActive = isNavItemCurrent(item, tripId, location.pathname);

                return (
                  <li key={`${item.requiresTrip ? 'trip' : 'global'}-${item.pathSuffix || 'trips'}`}>
                    {/*
                      `aria-disabled` rather than the `disabled` attribute, for
                      the same reason the bars above dropped `tabIndex={-1}`: a
                      natively disabled button leaves the tab order, so someone
                      driving this sheet from the keyboard never hears that
                      Rooms and Guests exist and are waiting on a trip.
                    */}
                    <button
                      type="button"
                      onClick={() => { if (!isDisabled) handleMoreItemClick(path); }}
                      aria-disabled={isDisabled || undefined}
                      aria-describedby={isDisabled ? sheetDisabledHintId : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      className={cn(
                        'flex items-center gap-3 w-full rounded-lg px-3 py-3 text-sm min-h-[44px] transition-colors',
                        'hover:bg-accent hover:text-accent-foreground',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        isActive
                          ? 'bg-accent text-accent-foreground font-medium'
                          : 'text-foreground',
                        isDisabled &&
                          'opacity-50 cursor-not-allowed hover:bg-transparent hover:text-foreground',
                      )}
                    >
                      <item.icon className={cn('h-5 w-5 shrink-0', isActive && 'text-primary')} aria-hidden="true" />
                      <span>{t(item.labelKey)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {hasDisabledItems ? (
              <span id={sheetDisabledHintId} className="sr-only">
                {t('nav.requiresTrip', 'Choose a trip first to open this section')}
              </span>
            ) : null}
          </nav>
        </SheetContent>
      </Sheet>
    </>
  );
});

/**
 * Trip info section in the sidebar when a trip is selected (expanded rail only).
 */
const TripInfoSection = memo(function TripInfoSection({
  trip,
  isCollapsed,
}: {
  readonly trip: Trip;
  readonly isCollapsed: boolean;
}): React.ReactElement | null {
  const { t } = useTranslation();
  const { today } = useToday();
  const { persons, isLoading: isPersonsLoading } = usePersonContext();
  const { arrivals, departures, isLoading: isTransportsLoading } = useTransportContext();
  const { assignments, isLoading: isAssignmentsLoading } = useAssignmentContext();

  const { i18n } = useTranslation();
  const dateRange = useMemo(
    () =>
      formatTripDateRange(trip.startDate, trip.endDate, getDateLocale(i18n.language)) ??
      t('trips.datesNotSet', 'Dates not set'),
    [trip.startDate, trip.endDate, i18n.language, t],
  );

  const todayKey = useMemo(() => toLocalISODateString(today), [today]);

  const todayWithinTrip = useMemo(
    () =>
      trip.startDate !== undefined &&
      trip.endDate !== undefined &&
      trip.startDate <= todayKey &&
      todayKey <= trip.endDate,
    [todayKey, trip.endDate, trip.startDate],
  );

  // Same definition of presence as the calendar headcounts: a guest with a bed
  // and no stay dates is here tonight, and must not go missing from this list.
  const guestsTonight = useMemo(() => {
    if (!todayWithinTrip) {
      return [];
    }
    return listGuestsOnSiteOnDate({
      persons,
      arrivals,
      departures,
      assignments,
      tripWindow: { startDate: trip.startDate, endDate: trip.endDate },
      dateKey: todayKey,
    });
  }, [
    arrivals,
    assignments,
    departures,
    persons,
    todayKey,
    todayWithinTrip,
    trip.endDate,
    trip.startDate,
  ]);

  const isGuestsLoading = isPersonsLoading || isTransportsLoading || isAssignmentsLoading;

  if (isCollapsed) {
    // Icon-only sidebar already has trip nav; a duplicate luggage chip adds no usable info.
    return null;
  }

  return (
    <div className="px-3 py-3 border-b" data-testid="trip-info-section">
      <div className="space-y-1">
        <h2 className="font-semibold text-sm truncate" title={trip.name}>
          {trip.name}
        </h2>
        <p className="text-xs text-muted-foreground">
          {dateRange}
        </p>
        {trip.location && (
          <p className="text-xs text-muted-foreground flex items-center gap-1">
            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate" title={trip.location}>{trip.location}</span>
          </p>
        )}
        {/* Only with a pin: a name alone can resolve somewhere else entirely,
            and a route to the wrong town is worse than no button. */}
        {trip.coordinates && (
          <DirectionsButton
            coordinates={trip.coordinates}
            locationName={trip.location ?? trip.name}
            variant="outline"
            size="sm"
            className="mt-2 w-full"
          />
        )}
      </div>

      <div className="mt-3 pt-2 border-t border-border/60">
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          {t('nav.guestsOfTheDay')}
        </p>
        <p className="sr-only">{t('nav.guestsOfTheDayHint')}</p>
        {isGuestsLoading ? (
          <p className="text-xs text-muted-foreground mt-1.5">{t('nav.guestsOfTheDayLoading')}</p>
        ) : !todayWithinTrip ? (
          <p className="text-xs text-muted-foreground mt-1.5">{t('nav.guestsOfTheDayOutsideTrip')}</p>
        ) : guestsTonight.length === 0 ? (
          <p className="text-xs text-muted-foreground mt-1.5">{t('nav.guestsOfTheDayEmpty')}</p>
        ) : (
          <ul
            className="mt-1.5 space-y-1 max-h-36 overflow-y-auto"
            aria-label={t('nav.guestsOfTheDay')}
          >
            {guestsTonight.map((person) => (
              <li key={person.id}>
                <Link
                  to={`/trips/${trip.id}/persons`}
                  className={cn(
                    'flex items-center gap-2 rounded-md px-1 py-0.5 -mx-1',
                    'text-xs text-foreground hover:bg-accent/80 transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  )}
                >
                  <span
                    className="size-2 rounded-full shrink-0"
                    style={{ backgroundColor: person.color }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{person.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
});

/**
 * Renders a navigation link item.
 */
const NavLinkItem = memo(function NavLinkItem({
  item,
  tripId,
  isCollapsed,
}: {
  readonly item: NavItem;
  readonly tripId: string | null;
  readonly isCollapsed: boolean;
}): React.ReactElement {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const path = buildNavPath(item, tripId);
  const isDisabled = item.requiresTrip && !tripId;
  const isCurrent = isNavItemCurrent(item, tripId, pathname);
  const label = String(t(item.labelKey));

  const linkRef = useRef<HTMLAnchorElement>(null);
  const hideTooltipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [collapsedTooltipOpen, setCollapsedTooltipOpen] = useState(false);
  const [collapsedTooltipPos, setCollapsedTooltipPos] = useState({ top: 0, left: 0 });
  const tooltipId = useId();
  const disabledHintId = useId();

  const clearHideTooltipTimer = useCallback(() => {
    if (hideTooltipTimerRef.current !== null) {
      clearTimeout(hideTooltipTimerRef.current);
      hideTooltipTimerRef.current = null;
    }
  }, []);

  const openCollapsedTooltip = useCallback(() => {
    clearHideTooltipTimer();
    setCollapsedTooltipOpen(true);
  }, [clearHideTooltipTimer]);

  const scheduleCloseCollapsedTooltip = useCallback(() => {
    clearHideTooltipTimer();
    hideTooltipTimerRef.current = setTimeout(() => {
      setCollapsedTooltipOpen(false);
    }, 150);
  }, [clearHideTooltipTimer]);

  const closeCollapsedTooltipNow = useCallback(() => {
    clearHideTooltipTimer();
    setCollapsedTooltipOpen(false);
  }, [clearHideTooltipTimer]);

  useLayoutEffect(() => {
    if (!isCollapsed || !collapsedTooltipOpen || !linkRef.current) {
      return;
    }
    const r = linkRef.current.getBoundingClientRect();
    setCollapsedTooltipPos({ top: r.top + r.height / 2, left: r.right + 8 });
  }, [isCollapsed, collapsedTooltipOpen]);

  useEffect(() => {
    return () => {
      clearHideTooltipTimer();
    };
  }, [clearHideTooltipTimer]);

  const isTooltipVisible = isCollapsed && collapsedTooltipOpen;

  /*
    Expanding the sidebar hides the tooltip, so the "open" flag has to go with
    it. `onMouseLeave` and `onBlur` are only wired up while collapsed, so
    nothing else clears it — and a stale `true` would make the tooltip pop up
    unprompted the next time the sidebar collapsed.
  */
  useEffect(() => {
    if (!isCollapsed) {
      return;
    }
    // Cleared in the cleanup rather than in the effect body: the cleanup runs
    // on exactly the transition that matters — collapsed going false — and a
    // synchronous setState in an effect body is a cascading render.
    return closeCollapsedTooltipNow;
  }, [isCollapsed, closeCollapsedTooltipNow]);

  /*
    Escape dismisses the tooltip, per the ARIA tooltip pattern. On `document`
    rather than the link so it works for the pointer case too, where the tooltip
    is open but focus is somewhere else entirely. Deliberately not stopping
    propagation: the tooltip is not modal, and swallowing Escape here would stop
    it reaching anything that legitimately wants it.
  */
  useEffect(() => {
    if (!isTooltipVisible) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        closeCollapsedTooltipNow();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isTooltipVisible, closeCollapsedTooltipNow]);

  /*
    Both descriptions are optional and either can be absent, so build the list
    rather than nesting ternaries. An empty string would be a dangling
    `aria-describedby` pointing at nothing, hence the `undefined`.
  */
  const describedBy =
    [isTooltipVisible ? tooltipId : null, isDisabled ? disabledHintId : null]
      .filter((id): id is string => id !== null)
      .join(' ') || undefined;

  return (
    <li className={cn(isCollapsed && 'flex justify-center')}>
      {/*
        Disabled, not removed from the page: no `tabIndex={-1}`, no
        `pointer-events-none`. See the mobile bar for the reasoning — a disabled
        control has to stay focusable to be discoverable, and `aria-disabled`
        plus a described reason is what tells the user why it will not move.
      */}
      <Link
        ref={linkRef}
        to={path}
        state={OPENED_FROM_NAV}
        onClick={(e) => {
          if (isDisabled) e.preventDefault();
        }}
        aria-label={isCollapsed ? label : undefined}
        className={cn(
            'flex items-center rounded-lg transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
            isCollapsed
              ? 'size-9 shrink-0 justify-center'
              : 'min-h-9 gap-3 px-3 py-2',
            isCurrent
              ? 'bg-primary/14 text-primary font-medium shadow-sm ring-1 ring-primary/20'
              : 'text-muted-foreground hover:bg-accent/80 hover:text-accent-foreground',
            isCurrent && 'hover:bg-primary/20 hover:text-primary',
            isDisabled &&
              'cursor-not-allowed opacity-50 hover:bg-transparent hover:text-muted-foreground',
          )}
        aria-disabled={isDisabled || undefined}
        // The same answer as the mobile bar's, from `isNavItemCurrent`.
        aria-current={isCurrent ? 'page' : undefined}
        aria-describedby={describedBy}
        onMouseEnter={isCollapsed ? openCollapsedTooltip : undefined}
        onMouseLeave={isCollapsed ? scheduleCloseCollapsedTooltip : undefined}
        onFocus={isCollapsed ? openCollapsedTooltip : undefined}
        onBlur={isCollapsed ? closeCollapsedTooltipNow : undefined}
      >
        <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
        {!isCollapsed ? <span className="truncate">{label}</span> : null}
      </Link>
      {isDisabled ? (
        <span id={disabledHintId} className="sr-only">
          {t('nav.requiresTrip', 'Choose a trip first to open this section')}
        </span>
      ) : null}
      {isTooltipVisible
        ? createPortal(
            /*
              `id` + the link's `aria-describedby` is what makes this reachable:
              a bare `role="tooltip"` in a body portal is an orphan no screen
              reader ever visits, because nothing points at it.

              The `z-[100]` predates this component and is left alone. It does
              sit above the `z-50` dialog/sheet/toast layer, which the app has no
              documented scale for — the skip link uses the same number. Raising
              or renumbering is the wrong fix; a stacking context (`isolation:
              isolate`) is. Out of scope here, and harmless in practice: the
              sidebar is inert behind a modal, so this cannot open over one.

              Inline `style` for the position only — it is measured from the
              link's rect every time, so there is no utility class for it.
            */
            <div
              id={tooltipId}
              role="tooltip"
              className={cn(
                'pointer-events-auto fixed z-[100] -translate-y-1/2',
                'whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1.5',
                'text-xs font-medium text-popover-foreground shadow-md',
              )}
              style={{
                top: collapsedTooltipPos.top,
                left: collapsedTooltipPos.left,
              }}
              onMouseEnter={clearHideTooltipTimer}
              onMouseLeave={scheduleCloseCollapsedTooltip}
            >
              {label}
            </div>,
            document.body,
          )
        : null}
    </li>
  );
});

/**
 * Desktop sidebar navigation.
 * Shows conditional content based on whether a trip is selected:
 * - No trip: Only "My Trips" and "Settings"
 * - Trip selected: Trip info + Calendar/Rooms/Guests/Transport + "My Trips" + "Settings"
 * 
 * Memoized to prevent unnecessary re-renders on route changes.
 */
const DesktopSidebar = memo(function DesktopSidebar({
  isCollapsed,
  onToggle,
  tripId,
  trip,
  hasTrips,
}: {
  readonly isCollapsed: boolean;
  readonly onToggle: () => void;
  readonly tripId: string | null;
  readonly trip: Trip | null;
  /** False on a device with no trip at all: the trip sections are left out. */
  readonly hasTrips: boolean;
}): React.ReactElement {
  const { t } = useTranslation();
  const mealPlanner = useMealPlannerEnabled();
  const sidebarItems = useMemo(() => {
    if (!hasTrips) {
      return [];
    }
    const hidden = hiddenNavPages({ mealPlanner });
    return TRIP_NAV_ITEMS.filter((item) => !hidden.has(item.pathSuffix));
  }, [hasTrips, mealPlanner]);

  return (
    <aside
      className={cn(
        // `dvh`, not `vh`: `100vh` is the *largest* viewport height, so with
        // browser chrome showing the sidebar overflowed by exactly the chrome's
        // height and its bottom links scrolled out of reach.
        'fixed left-0 top-[calc(3.5rem+var(--app-inset-top))] z-30 hidden h-[calc(100dvh-3.5rem-var(--app-inset-top))] flex-col border-r bg-background transition-all duration-300 md:flex',
        // Paper gets the page, not the navigation.
        'print:hidden',
        isCollapsed ? 'w-16' : 'w-60',
      )}
      aria-label={t('nav.main', 'Main navigation')}
    >
      {/* My Trips link - always at top */}
      <nav className="py-2" aria-label={t('nav.tripsNavigation', 'Trips navigation')}>
        <ul className="space-y-1 px-2">
          {GLOBAL_NAV_ITEMS.map((item) => (
            <NavLinkItem
              key={item.pathSuffix || 'trips'}
              item={item}
              tripId={tripId}
              isCollapsed={isCollapsed}
            />
          ))}
        </ul>
      </nav>

      {/* Trip info section - only shown when trip is selected */}
      {trip && (
        <TripInfoSection trip={trip} isCollapsed={isCollapsed} />
      )}

      {/*
        Trip navigation, rendered whether or not a trip is selected.

        It used to be behind `{trip && …}`, which meant that on the app's
        landing state — no trip chosen — Calendar, Rooms, Guests, Transport,
        Activities and Analytics were absent from the DOM entirely. A sighted
        user sees the sidebar change shape and infers those sections appear once
        a trip exists; a screen-reader user just never learns they exist. The
        mobile bar had always shown them disabled, so the two navigations also
        disagreed about what the app contains.

        Now they render disabled, exactly as on mobile: focusable, announced as
        unavailable, and described with the reason. A device with no trip at
        all is the exception: there the list is left out, on both
        navigations, because a first visit met eight greyed tabs and the
        empty trip list already says what to do.
      */}
      <nav className="flex-1 overflow-y-auto py-2" aria-label={t('nav.tripSections', 'Trip navigation')}>
        <ul className="space-y-1 px-2">
          {sidebarItems.map((item) => (
            <NavLinkItem
              key={item.pathSuffix}
              item={item}
              tripId={tripId}
              isCollapsed={isCollapsed}
            />
          ))}
        </ul>
      </nav>

      {/* Yjs / P2P online count — desktop sidebar only when others are online (mobile: header above) */}
      <SyncStatusBadge collapsed={isCollapsed} layout="sidebar" />

      {/* AI Assistant & Settings - always at bottom */}
      <nav className="border-t py-2" aria-label={t('nav.settingsNavigation', 'Settings navigation')}>
        <ul className="space-y-1 px-2">
          <NavLinkItem
            item={ASSISTANT_NAV_ITEM}
            tripId={tripId}
            isCollapsed={isCollapsed}
          />
          <NavLinkItem
            item={SETTINGS_NAV_ITEM}
            tripId={tripId}
            isCollapsed={isCollapsed}
          />
        </ul>
      </nav>

      {/* Collapse toggle button */}
      <div className={cn('border-t p-2', isCollapsed && 'flex justify-center')}>
        <Button
          variant="ghost"
          size={isCollapsed ? 'icon' : 'sm'}
          className={cn(!isCollapsed && 'w-full')}
          onClick={onToggle}
          title={
            isCollapsed
              ? t('nav.expand', 'Expand sidebar')
              : t('nav.collapse', 'Collapse sidebar')
          }
          aria-label={
            isCollapsed
              ? t('nav.expand', 'Expand sidebar')
              : t('nav.collapse', 'Collapse sidebar')
          }
        >
          {isCollapsed ? (
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          ) : (
            <>
              <ChevronLeft className="h-4 w-4 mr-2" aria-hidden="true" />
              <span>{t('nav.collapse', 'Collapse')}</span>
            </>
          )}
        </Button>
      </div>
    </aside>
  );
});

// ============================================================================
// Main Component
// ============================================================================

/**
 * Main application layout component.
 *
 * Provides a responsive shell with:
 * - Header with app name and current trip
 * - Bottom navigation on mobile
 * - Collapsible sidebar on desktop
 * - Main content area for page content
 *
 * Navigation paths are dynamically built based on the current trip:
 * - Trip-scoped routes (calendar, rooms, persons, transports) use `/trips/:tripId/:path`
 * - Non-trip-scoped routes (trips list, settings) use `/:path`
 *
 * @param props - Layout props including children
 * @returns The layout wrapper with navigation and content area
 *
 * @example
 * ```tsx
 * import { Layout } from '@/components/shared/Layout';
 *
 * function App() {
 *   return (
 *     <Layout>
 *       <HomePage />
 *     </Layout>
 *   );
 * }
 * ```
 */
export function Layout({ children }: LayoutProps): React.ReactElement {
  const { t } = useTranslation(),
   { currentTrip, trips, isLoading: isTripListLoading } = useTripContext(),
   location = useLocation(),
   isWideViewport = useWideViewport(),
   isShortLandscape = useShortLandscapeViewport(),
   isCompactNav = useCompactNavViewport(),
   { order: navOrder, mode: navMode } = useMobileNavPreferences(),
   [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false),
   [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false),
  /**
   * Whether the device holds any trip. With none, the trip sections are left
   * out rather than drawn disabled: a first visit met eight greyed tabs. A
   * trip list still loading counts as some, so the bar does not flash.
   */
   hasTrips = isTripListLoading || trips.length > 0,
   tripNavItems = useMemo(
    () => (hasTrips ? tripNavItemsInOrder(navOrder) : []),
    [hasTrips, navOrder],
  ),

  /**
   * Whether a phone gets the bottom bar, or the header's menu button instead.
   *
   * `auto` keeps the bar except where it costs too much of the screen (see
   * `COMPACT_NAV_MEDIA_QUERY`); the other two modes are the user overruling
   * that from Settings. Above `md` neither is drawn, whatever this says.
   */
   showBottomBar = navMode === 'bar' || (navMode === 'auto' && !isCompactNav),
   openMobileMenu = useCallback(() => setIsMobileSheetOpen(true), [setIsMobileSheetOpen]),
  /**
   * Whether the page on screen asked for the navigation to go, through
   * `useHideNavigation`. The first-trip wizard does: on a first visit no
   * trip tab can open, and the bar only competes with the one question.
   */
   [isNavigationHiddenByPage, setNavigationHiddenByPage] = useState(false),

  // Memoize derived values to prevent unnecessary re-renders
   tripName = useMemo(() => currentTrip?.name ?? null, [currentTrip]),
   tripId = useMemo(() => currentTrip?.id ?? null, [currentTrip]),

  // Memoize callback to maintain stable reference for DesktopSidebar
   toggleSidebar = useCallback(() => {
    setIsSidebarCollapsed((prev) => !prev);
  }, [setIsSidebarCollapsed]),

  /**
   * Whether the page being shown is a read-only trip's.
   *
   * The card that explains read-only and offers the sign-in belongs on the
   * trip's own pages — calendar, rooms, guests — and not on the trip list,
   * where a viewer trip is one card among others, nor on Settings.
   */
   showViewerCard =
    currentTrip?.viewerToken !== undefined &&
    location.pathname.startsWith(`/trips/${currentTrip.id}`),

  /**
   * Whether this is the one page that may offer reminders.
   *
   * The calendar is where an invite lands and where the dates worth a reminder
   * are, so the offer sits there and nowhere else. Which card makes it depends
   * on the browser: one that can receive a push gets the reminder card; an
   * iPhone's Safari tab, which cannot, gets the install nudge, because the
   * Home Screen app is what makes reminders possible there. Each card decides
   * the rest — a trip that is actually shared, not dismissed, not already on.
   */
   showReminderOffer =
    currentTrip !== null && location.pathname === `/trips/${currentTrip.id}/calendar`,
   canReceivePush = isPushSupported(),

  /**
   * Whether the page beside the content gets the organiser's column.
   *
   * Two conditions, and the width is the one that used to be a class alone.
   * `hidden xl:block` painted nothing on a phone while still mounting the
   * panel, so a phone ran the panel's live query on every trip page and
   * carried a second, invisible copy of every guest and room name in its
   * document. The class stays for the frame between a resize and the
   * listener; this decides whether the column exists at all.
   *
   * See {@link GLANCE_PATH_SUFFIXES} for which pages it sits beside.
   */
   showGlancePanel = isWideViewport && hasGlancePanel(location.pathname, tripId),

  /**
   * Whether this render drops the shell and leaves the page alone on screen.
   *
   * Both halves are required. The route has to be one that is nothing but a
   * form ({@link FOCUSED_FORM_PATHS}), and the viewport has to be short enough
   * that the furniture costs more than it is worth. A phone turned upright
   * puts every piece of it straight back.
   */
   showFocusedForm = isShortLandscape && isFocusedFormPath(location.pathname),

  /**
   * Whether the sidebar and the bottom bar are off the screen. The header
   * stays unless the focused form drops it too: it carries no navigation.
   */
   hideNavigation = showFocusedForm || isNavigationHiddenByPage,

  /** Whether the bottom bar is actually on screen below `md`. */
   isBottomBarDrawn = showBottomBar && !hideNavigation;

  // Here because every page renders inside this layout, so one hook sees
  // every page of the sample a user opens.
  useSampleTripViewReport();

  // Same reason: a guest who answered "when do you arrive" signed out lands
  // on whichever page signing in returns to, and the answer is saved there.
  usePendingArrival();

  // Same reason again: an invite link opened a second time goes back to the
  // last page of the trip this device showed.
  useRememberTripPage();

  /*
    The bottom stack in `src/index.css` counts the bar's 4rem under every FAB,
    toast and page bottom. With the bar off that is a 64px hole, so the root
    says so and `--nav-bar-height` drops to 0. On the root rather than on this
    tree because the toasts are portalled outside it. A layout effect, so the
    FAB never paints a frame at the old height.
  */
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (isBottomBarDrawn) {
      delete root.dataset.navBar;
    } else {
      root.dataset.navBar = 'hidden';
    }
    return () => {
      delete root.dataset.navBar;
    };
  }, [isBottomBarDrawn]);

  return (
    // `min-h-svh`, not `min-h-screen` (`100vh`): on a phone `100vh` is the tall
    // viewport, the one you only get once the browser chrome has retracted, so
    // the shell was always a chrome's-height taller than the window. `svh` is
    // the small viewport and never overflows; the sharing pages already use it.
    //
    // No background here: `body` paints it. A background on this element would
    // cover `SeasonalBackdrop`, which sits at `-z-10` so that it paints over
    // the page background and under everything else.
    <NavigationVisibilityContext.Provider value={setNavigationHiddenByPage}>
      <div className="min-h-svh">
        {showFocusedForm ? null : <SeasonalBackdrop />}
        {/* Skip link for keyboard navigation - allows users to bypass navigation */}
        <a
          href="#main-content"
          className={cn(
            'sr-only focus:not-sr-only',
            'focus:absolute focus:top-2 focus:left-2 focus:z-[100]',
            'focus:px-4 focus:py-2 focus:rounded-md',
            'focus:bg-background focus:text-foreground',
            'focus:ring-2 focus:ring-ring focus:ring-offset-2',
            'focus:shadow-lg',
          )}
        >
          {t('nav.skipToMain', 'Skip to main content')}
        </a>

        {/* Header */}
        {/*
          The menu button stands in for the bar, so it goes wherever the bar
          goes: a page that hides the navigation hides it too.
        */}
        {showFocusedForm ? null : (
          <Header
            tripName={tripName}
            onMenuClick={showBottomBar || hideNavigation ? undefined : openMobileMenu}
            isMenuOpen={isMobileSheetOpen}
          />
        )}

        {/* Desktop sidebar */}
        {hideNavigation ? null : (
          <DesktopSidebar
            isCollapsed={isSidebarCollapsed}
            onToggle={toggleSidebar}
            tripId={tripId}
            trip={currentTrip}
            hasTrips={hasTrips}
          />
        )}

        {/* Main content area */}
        <main
          id="main-content"
          tabIndex={-1}
          className={cn(
            // `pb-bottom-stack` is the one place the bottom-edge arithmetic
            // lives. `pb-20` here cleared the `h-16` nav bar and nothing else, so
            // the last row of every list sat inside the FAB's 80-136px band and
            // four pages had each pasted their own compensation on top of it.
            // With the shell gone there is no nav bar and no FAB to clear, and
            // the padding that cleared them is the height the form needs back.
            showFocusedForm
              ? 'pt-2 pb-4'
              : hideNavigation
                ? 'pt-4 pb-6'
                : isFillScreenPath(location.pathname)
                  ? 'pb-nav-stack pt-4'
                  : 'pb-bottom-stack pt-4',
            'transition-all duration-300',
            // Adjust left margin based on sidebar state (desktop only)
            hideNavigation ? '' : isSidebarCollapsed ? 'md:ml-16' : 'md:ml-60',
            'px-4 md:px-6',
            // Remove focus outline when programmatically focused via skip link
            'focus:outline-none',
          )}
        >
          {showViewerCard ? <ViewerUnlockCard className="mb-4" /> : null}
          {/* Asks this device's guest about an activity they were invited to. */}
          {currentTrip ? <ActivityInvitationPrompt /> : null}
          {currentTrip ? <ChangeAuthorBinding /> : null}
          {showReminderOffer && canReceivePush ? (
            <ReminderCard trip={currentTrip} className="mb-4" />
          ) : null}
          {showReminderOffer && !canReceivePush ? (
            <InstallNudgeCard trip={currentTrip} className="mb-4" />
          ) : null}
          {/*
            Two columns from `xl` up on the trip pages, one everywhere else.

            The pages keep their own reading-width caps: they simply stop being
            the only thing on a 1720px screen. `min-w-0` on the content column is
            what lets a page's own horizontal scroller — the calendar timeline,
            the wide tables — still shrink instead of pushing the panel off the
            edge, and the panel sticks so it stays readable down a long list.
          */}
          {showGlancePanel && currentTrip !== null ? (
            <div className="xl:flex xl:items-start xl:gap-6">
              <div className="min-w-0 xl:flex-1">{children}</div>
              <Suspense fallback={null}>
                <TripGlancePanel
                  trip={currentTrip}
                  className="hidden xl:sticky xl:top-6 xl:block xl:w-80 xl:shrink-0"
                />
              </Suspense>
            </div>
          ) : (
            children
          )}
        </main>

        {/* Mobile bottom navigation */}
        {hideNavigation ? null : (
          <MobileNav
            tripId={tripId}
            tripItems={tripNavItems}
            showBar={showBottomBar}
            isSheetOpen={isMobileSheetOpen}
            onSheetOpenChange={setIsMobileSheetOpen}
          />
        )}
      </div>
    </NavigationVisibilityContext.Provider>
  );
}

// ============================================================================
// Exports
// ============================================================================

export type { LayoutProps };
