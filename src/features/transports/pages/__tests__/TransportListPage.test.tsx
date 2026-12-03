/**
 * @fileoverview Tests for TransportListPage.
 *
 * Every fixture date here is **derived from the moment the test runs**, never
 * written out. The page splits transports into an upcoming list and a
 * collapsed "past" accordion, so a hardcoded date is a fuse: this file used to
 * pin its transports at 2027 and its trip at 2026-07, and on the day the wall
 * clock passed them the upcoming assertions would start hunting for rows that
 * render but are hidden inside the accordion. `daysFromNow` keeps the
 * upcoming/past split meaningful forever, and in every timezone.
 *
 * @module features/transports/pages/__tests__/TransportListPage.test
 */

import { format } from 'date-fns';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, userEvent, within } from '@/test/utils';
import type { Person, Ride, Transport, Trip } from '@/types';

// ============================================================================
// Fixture dates
// ============================================================================

/** Milliseconds in a day. */
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A transport datetime `days` from now, at a fixed local wall clock.
 *
 * Offset-less, matching what `TransportForm`'s `datetime-local` input produces
 * and what the page's `parseISO` reads back as local time.
 *
 * @param days - Days ahead (negative for the past)
 * @param hours - Local hour of day
 * @param minutes - Local minute
 * @returns An offset-less ISO datetime string
 */
function daysFromNow(days: number, hours: number, minutes = 0): string {
  const date = new Date(Date.now() + days * DAY_MS);
  date.setHours(hours, minutes, 0, 0);
  return format(date, "yyyy-MM-dd'T'HH:mm:ss");
}

/**
 * A trip day `days` from now.
 *
 * @param days - Days ahead (negative for the past)
 * @returns A `yyyy-MM-dd` local day
 */
function dayFromNow(days: number): string {
  return format(new Date(Date.now() + days * DAY_MS), 'yyyy-MM-dd');
}

// ============================================================================
// Mocks
// ============================================================================

const mockNavigate = vi.fn();
const mockSetCurrentTrip = vi.fn().mockResolvedValue(undefined);

const mockTrip: Trip = {
  id: 'trip-1' as Trip['id'],
  shareId: 'share-1' as Trip['shareId'],
  name: 'Test Trip',
  location: 'Paris',
  startDate: dayFromNow(7) as Trip['startDate'],
  endDate: dayFromNow(17) as Trip['endDate'],
  description: '',
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

const mockPerson: Person = {
  id: 'person-1' as Person['id'],
  tripId: 'trip-1' as Person['tripId'],
  name: 'Alice',
  color: '#3b82f6' as Person['color'],
};

/** The guest at the wheel, for the journeys that have one. */
const mockDriver: Person = {
  id: 'person-2' as Person['id'],
  tripId: 'trip-1' as Person['tripId'],
  name: 'Bob',
  color: '#ef4444' as Person['color'],
};

/** Two more passengers, so a shared car holds three people rather than one. */
const mockCarol: Person = {
  id: 'person-3' as Person['id'],
  tripId: 'trip-1' as Person['tripId'],
  name: 'Carol',
  color: '#22c55e' as Person['color'],
};

const mockDave: Person = {
  id: 'person-4' as Person['id'],
  tripId: 'trip-1' as Person['tripId'],
  name: 'Dave',
  color: '#a855f7' as Person['color'],
};

const mockArrival: Transport = {
  id: 'transport-1' as Transport['id'],
  tripId: 'trip-1' as Transport['tripId'],
  personId: 'person-1' as Transport['personId'],
  type: 'arrival',
  datetime: daysFromNow(7, 14, 30) as Transport['datetime'],
  location: 'Paris CDG',
  needsPickup: false,
  transportMode: 'plane',
};

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useParams: () => ({ tripId: 'trip-1' }),
  };
});

vi.mock('@/contexts/TripContext', () => ({
  useTripContext: vi.fn(() => ({
    currentTrip: mockTrip,
    isLoading: false,
    error: null,
    setCurrentTrip: mockSetCurrentTrip,
    trips: [mockTrip],
    checkConnection: vi.fn(),
  })),
}));

// Same reason as the panel: a driven ride covers its legs, so the page's alert
// gate reads the rides as well as the legs. The list draws those rides too, so
// it takes the cars along with them.
vi.mock('@/contexts/RideContext', () => ({
  // `vehicles` is read too now: the scope filter resolves the trip's cars to
  // decide which legs concern the guest holding the device. `isLoading` counts
  // towards the page's own loading state, because a paint taken with no rides
  // yet contradicts itself about who needs a driver.
  useRideContext: vi.fn(() => ({ rides: [], vehicles: [], isLoading: false })),
}));

vi.mock('@/contexts/PersonContext', () => ({
  usePersonContext: vi.fn(() => ({
    persons: [mockPerson],
    isLoading: false,
    error: null,
    getPersonById: vi.fn((id: string) => (id === 'person-1' ? mockPerson : undefined)),
  })),
}));

vi.mock('@/contexts/TransportContext', () => ({
  useTransportContext: vi.fn(() => ({
    arrivals: [mockArrival],
    departures: [],
    upcomingPickups: [],
    nowMs: Date.now(),
    isLoading: false,
    error: null,
    deleteTransport: vi.fn().mockResolvedValue(undefined),
  })),
}));

vi.mock('@/hooks', () => ({
  useOfflineAwareNotify: () => ({
    notifySuccess: vi.fn(),
    errorToast: vi.fn(),
  }),
  // Defaulted to "nobody has said who they are" in `resetMocks`, which is the
  // state every other assertion in this file was written against: the scope
  // filter shows everything and offers the hint instead of the switch. The
  // filter's own behaviour is covered in
  // features/transports/components/__tests__/TransportScopeFilter.test.tsx.
  useTripIdentity: vi.fn(),
}));

// Mock child components
vi.mock('@/features/transports/components/TransportDialog', () => ({
  TransportDialog: () => <div data-testid="transport-dialog" />,
}));

vi.mock('@/features/transports/components/UpcomingPickups', () => ({
  UpcomingPickups: () => <div data-testid="upcoming-pickups" />,
}));

// The ride dialog reports whether the page opened it, and in which mode: a
// create action must not arrive carrying the id of whatever was edited last.
vi.mock('@/features/transports/components/RideDialog', () => ({
  RideDialog: ({ open, rideId }: { open: boolean; rideId?: string }) =>
    open ? <div data-testid="ride-dialog" data-ride-id={rideId ?? ''} /> : null,
}));

// The change feed resolves who is holding the device, which reaches
// `AuthContext` and Dexie — neither of which this page's own tests provide.
// It has its own tests; here it only has to exist.
vi.mock('@/features/transports/components/RideChangeFeed', () => ({
  RideChangeFeed: () => <div data-testid="ride-change-feed" />,
}));

// The driver's departure banner is stubbed for the same reason. It reads the
// identity hook and the whole transport list, neither of which this file's
// mocks supply.
vi.mock('@/features/transports/components/DriverAlert', () => ({
  DriverAlert: () => <div data-testid="driver-alert" />,
}));

// And the calendar export beside it, which reads the same two. Its own file
// covers what the file it writes contains.
vi.mock('@/features/transports/components/AddRunsToCalendarButton', () => ({
  AddRunsToCalendarButton: () => <div data-testid="add-runs-to-calendar" />,
}));

import { RideBoard, TransportListPage } from '../TransportListPage';
import { useTripIdentity } from '@/hooks';
import { useTripContext } from '@/contexts/TripContext';
import { useTransportContext } from '@/contexts/TransportContext';
import { usePersonContext } from '@/contexts/PersonContext';
import { useRideContext } from '@/contexts/RideContext';

// ============================================================================
// Helpers
// ============================================================================

/**
 * Sets which guest this device is.
 *
 * @param myPersonId - The identified guest, or undefined for an unidentified device
 */
function mockIdentity(myPersonId: Person['id'] | undefined): void {
  vi.mocked(useTripIdentity).mockReturnValue({
    myPersonId,
    source: myPersonId === undefined ? undefined : 'explicit',
    isResolved: true,
    setMyPersonId: vi.fn(),
  });
}

function resetMocks() {
  mockIdentity(undefined);
  vi.mocked(useTripContext).mockReturnValue({
    currentTrip: mockTrip,
    isLoading: false,
    error: null,
    setCurrentTrip: mockSetCurrentTrip,
    trips: [mockTrip],
    checkConnection: vi.fn(),
  });
  vi.mocked(usePersonContext).mockReturnValue({
    persons: [mockPerson],
    isLoading: false,
    error: null,
    getPersonById: vi.fn((id: string) => (id === 'person-1' ? mockPerson : undefined)),
  } as unknown as ReturnType<typeof usePersonContext>);
  vi.mocked(useTransportContext).mockReturnValue({
    arrivals: [mockArrival],
    departures: [],
    upcomingPickups: [],
    nowMs: Date.now(),
    isLoading: false,
    error: null,
    deleteTransport: vi.fn().mockResolvedValue(undefined),
  } as unknown as ReturnType<typeof useTransportContext>);
  // `clearAllMocks` clears calls, not implementations, so a test that hands the
  // page a ride would otherwise hand it to every test after it too.
  vi.mocked(useRideContext).mockReturnValue({
    rides: [],
    vehicles: [],
  } as unknown as ReturnType<typeof useRideContext>);
}

// ============================================================================
// Tests
// ============================================================================

describe('TransportListPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetMocks();
  });

  it('renders the page title', () => {
    render(<TransportListPage />, { withProviders: false });
    expect(screen.getByText('transports.title')).toBeInTheDocument();
  });

  it('renders transport count summary when transports exist', () => {
    render(<TransportListPage />, { withProviders: false });
    // Should show arrivals and departures summary
    expect(screen.getByText(/transports.arrivals/i)).toBeInTheDocument();
  });

  it('renders loading state', () => {
    vi.mocked(useTripContext).mockReturnValue({
      currentTrip: mockTrip,
      isLoading: true,
      error: null,
      setCurrentTrip: mockSetCurrentTrip,
      trips: [mockTrip],
      checkConnection: vi.fn(),
    });
    render(<TransportListPage />, { withProviders: false });
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('renders trip-not-found state when no current trip', () => {
    vi.mocked(useTripContext).mockReturnValue({
      currentTrip: null,
      isLoading: false,
      error: null,
      setCurrentTrip: mockSetCurrentTrip,
      trips: [],
      checkConnection: vi.fn(),
    });
    render(<TransportListPage />, { withProviders: false });
    expect(screen.getByText('errors.tripNotFound')).toBeInTheDocument();
  });

  it('renders error state when transport context has error', () => {
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [],
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: new Error('DB Error'),
      deleteTransport: vi.fn(),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<TransportListPage />, { withProviders: false });

    // The error state replaces the list; asserting only the page title left
    // the failure itself unobserved, and the list unobserved too
    expect(screen.getByText('DB Error')).toBeInTheDocument();
    expect(screen.queryByText('transports.empty')).not.toBeInTheDocument();
    expect(screen.queryByTestId('transport-dialog')).not.toBeInTheDocument();
  });

  it('renders empty state when no transports', () => {
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [],
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn(),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<TransportListPage />, { withProviders: false });
    expect(screen.getByText('transports.empty')).toBeInTheDocument();
  });

  it('opens on everyone when nothing on the trip concerns the guest', () => {
    // "Only mine" would be an empty page for a guest with no leg and no car.
    mockIdentity('person-2' as Person['id']);

    render(<TransportListPage />, { withProviders: false });

    expect(screen.queryByText('transports.scope.empty')).not.toBeInTheDocument();
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0);
  });

  it('says the filter is empty, not the trip, when "mine" hides everything', () => {
    // A guest with no leg of their own on a trip that is fully planned, who
    // asked for "only mine". "No travel plans yet" would be false here, and
    // false in the direction that reads as data loss.
    mockIdentity('person-2' as Person['id']);

    render(<TransportListPage />, {
      withProviders: false,
      initialRoute: '/trips/trip-1/transports?scope=mine',
    });

    expect(screen.getByText('transports.scope.empty')).toBeInTheDocument();
    expect(screen.queryByText('transports.empty')).not.toBeInTheDocument();
    // And the way back is on screen rather than in the URL bar.
    expect(
      screen.getByRole('button', { name: 'transports.scope.showAll' }),
    ).toBeInTheDocument();
  });

  it('renders no back link: the sidebar and the bottom bar both reach the calendar', () => {
    render(<TransportListPage />, { withProviders: false });
    expect(screen.queryByRole('link', { name: /common\.back/i })).not.toBeInTheDocument();
  });

  it('renders add transport button', () => {
    render(<TransportListPage />, { withProviders: false });
    // The FAB and the desktop button both say what they add: an arrival. On a
    // phone the only labelled button was "New ride", so the page about
    // arrivals seemed to create a shuttle.
    const addBtns = screen.getAllByRole('button', { name: /transports\.addArrival/i });
    expect(addBtns).toHaveLength(2);
  });

  it('renders departures tab', async () => {
    const mockDeparture: Transport = {
      id: 'transport-2' as Transport['id'],
      tripId: 'trip-1' as Transport['tripId'],
      personId: 'person-1' as Transport['personId'],
      type: 'departure',
      datetime: daysFromNow(12, 10, 0) as Transport['datetime'],
      location: 'Paris Orly',
      needsPickup: false,
      transportMode: 'plane',
    };
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [mockArrival],
      departures: [mockDeparture],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<TransportListPage />, { withProviders: false });
    // Both tabs should show
    expect(screen.getByText(/transports\.arrivals/i)).toBeInTheDocument();
    expect(screen.getByText(/transports\.departures/i)).toBeInTheDocument();
  });

  it('renders map button', () => {
    render(<TransportListPage />, { withProviders: false });
    const mapBtn = screen.getByRole('button', { name: /transports\.mapView/i });
    expect(mapBtn).toBeInTheDocument();
  });

  it('renders transport card with needsPickup indicator', () => {
    const pickupTransport: Transport = {
      ...mockArrival,
      needsPickup: true,
    };
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [pickupTransport],
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<TransportListPage />, { withProviders: false });

    // The indicator this test is named for. `getByText('Alice')` was true of
    // every card on this page, pickup or not.
    expect(screen.getByText('transports.needsPickup')).toBeInTheDocument();
    expect(screen.queryByText(/transports\.driver/)).not.toBeInTheDocument();
  });

  it('renders a legacy driver-only transport as a one-passenger ride card', () => {
    const pickupTransport: Transport = {
      ...mockArrival,
      needsPickup: true,
      driverId: 'person-2' as Transport['driverId'],
    };
    vi.mocked(usePersonContext).mockReturnValue({
      persons: [mockPerson, mockDriver],
      isLoading: false,
      error: null,
      getPersonById: vi.fn((id: string) => {
        if (id === 'person-1') return mockPerson;
        if (id === 'person-2') return mockDriver;
        return undefined;
      }),
    } as unknown as ReturnType<typeof usePersonContext>);
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [pickupTransport],
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<RideBoard />, { withProviders: false });

    // Nothing migrates the old shape, so `resolveRides` reads it as a journey
    // of one and the rides board draws it as a ride — which is what makes the driver
    // and the passenger appear together instead of on unrelated rows.
    const card = screen.getByRole('article');
    expect(within(card).getByText('rides.driver:')).toBeInTheDocument();
    expect(within(card).getByText('Bob')).toBeInTheDocument();
    expect(within(card).getByText('Alice')).toBeInTheDocument();
    // The old pickup plea belongs to the leg card, which this row is not.
    expect(screen.queryByText('transports.needsPickup')).not.toBeInTheDocument();
  });

  it('shows a legacy driver-only leg on the Transport page with its driver and a link to the ride', () => {
    const pickupTransport: Transport = {
      ...mockArrival,
      needsPickup: true,
      driverId: 'person-2' as Transport['driverId'],
    };
    vi.mocked(usePersonContext).mockReturnValue({
      persons: [mockPerson, mockDriver],
      isLoading: false,
      error: null,
      getPersonById: vi.fn(),
    } as unknown as ReturnType<typeof usePersonContext>);
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [pickupTransport],
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<TransportListPage />, { withProviders: false });

    const card = screen.getByRole('article');
    expect(within(card).getByText(/transports\.driver/)).toBeInTheDocument();
    expect(within(card).getByText(/Bob/)).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'transports.seeRide' })).toHaveAttribute(
      'href',
      '/trips/trip-1/transports/vehicles',
    );
  });

  it('folds three legs sharing a car into a single ride card', () => {
    const meetDatetime = daysFromNow(7, 14, 30);
    const ride = {
      id: 'ride-1',
      tripId: 'trip-1',
      direction: 'pickup',
      meetDatetime,
      location: 'Paris CDG',
      leadTimeMinutes: 30,
      driverId: 'person-2',
      vehicleId: 'vehicle-1',
    };
    const legs: Transport[] = [
      { ...mockArrival, id: 't-a' as Transport['id'], rideId: 'ride-1' as Transport['rideId'] },
      {
        ...mockArrival,
        id: 't-b' as Transport['id'],
        personId: 'person-3' as Transport['personId'],
        datetime: daysFromNow(7, 14, 45) as Transport['datetime'],
        rideId: 'ride-1' as Transport['rideId'],
      },
      {
        ...mockArrival,
        id: 't-c' as Transport['id'],
        personId: 'person-4' as Transport['personId'],
        datetime: daysFromNow(7, 15, 0) as Transport['datetime'],
        rideId: 'ride-1' as Transport['rideId'],
      },
    ];
    vi.mocked(usePersonContext).mockReturnValue({
      persons: [mockPerson, mockDriver, mockCarol, mockDave],
      isLoading: false,
      error: null,
      getPersonById: vi.fn(),
    } as unknown as ReturnType<typeof usePersonContext>);
    vi.mocked(useRideContext).mockReturnValue({
      rides: [ride],
      vehicles: [{ id: 'vehicle-1', tripId: 'trip-1', name: 'Rented Espace', seatCount: 7 }],
    } as unknown as ReturnType<typeof useRideContext>);
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: legs,
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    const { unmount } = render(<RideBoard />, { withProviders: false });

    // One card for the car, not three unrelated rows for the three people in it
    const cards = screen.getAllByRole('article');
    expect(cards).toHaveLength(1);

    const card = cards[0] as HTMLElement;
    expect(within(card).getByText('Alice')).toBeInTheDocument();
    expect(within(card).getByText('Carol')).toBeInTheDocument();
    expect(within(card).getByText('Dave')).toBeInTheDocument();
    expect(within(card).getByText('Bob')).toBeInTheDocument();
    expect(within(card).getByText('Rented Espace')).toBeInTheDocument();
    unmount();

    // The Transport page draws the three guests' own legs, each pointing at the
    // car, and no car card.
    render(<TransportListPage />, { withProviders: false });
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(screen.getAllByRole('link', { name: 'transports.seeRide' })).toHaveLength(3);
    expect(screen.queryByText('Rented Espace')).not.toBeInTheDocument();
  });

  it('renders transport with transport number', () => {
    const transportWithNumber: Transport = {
      ...mockArrival,
      transportNumber: 'AF123',
    };
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [transportWithNumber],
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<TransportListPage />, { withProviders: false });
    expect(screen.getByText('AF123')).toBeInTheDocument();
  });

  it('renders different transport modes (train, car, bus)', () => {
    const trainTransport: Transport = {
      ...mockArrival,
      id: 't-train' as Transport['id'],
      transportMode: 'train',
      location: 'Gare du Nord',
    };
    const carTransport: Transport = {
      ...mockArrival,
      id: 't-car' as Transport['id'],
      transportMode: 'car',
      location: 'Highway A1',
    };
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [trainTransport, carTransport],
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<TransportListPage />, { withProviders: false });
    expect(screen.getByText('Gare du Nord')).toBeInTheDocument();
    expect(screen.getByText('Highway A1')).toBeInTheDocument();
  });

  it('renders transport without a matching person', () => {
    const orphanTransport: Transport = {
      ...mockArrival,
      personId: 'nonexistent' as Transport['personId'],
    };
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [orphanTransport],
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<TransportListPage />, { withProviders: false });

    // A transport whose person has been deleted still has to appear — it is a
    // real journey — labelled as unknown rather than blank
    expect(screen.getByText('Paris CDG')).toBeInTheDocument();
    expect(screen.getByText('common.unknown')).toBeInTheDocument();
    expect(screen.queryByText('Alice')).not.toBeInTheDocument();
  });

  it('opens dropdown menu on transport card', async () => {
    const { userEvent } = await import('@testing-library/user-event');
    const user = userEvent.setup();
    render(<TransportListPage />, { withProviders: false });
    const menuButtons = screen.getAllByRole('button', { name: /common\.actions/i });
    await user.click(menuButtons[0]!);
    // Should show edit and delete menu items
    expect(screen.getByText('common.edit')).toBeInTheDocument();
    expect(screen.getByText('common.delete')).toBeInTheDocument();
  });

  it('opens delete confirmation dialog from dropdown', async () => {
    const { userEvent } = await import('@testing-library/user-event');
    const user = userEvent.setup();
    render(<TransportListPage />, { withProviders: false });
    const menuButtons = screen.getAllByRole('button', { name: /common\.actions/i });
    await user.click(menuButtons[0]!);
    await user.click(screen.getByText('common.delete'));
    // Confirmation dialog should appear
    expect(screen.getByText('confirm.deleteTransport')).toBeInTheDocument();
  });

  it('renders both arrivals and departures on different dates', () => {
    const departure: Transport = {
      id: 'transport-2' as Transport['id'],
      tripId: 'trip-1' as Transport['tripId'],
      personId: 'person-1' as Transport['personId'],
      type: 'departure',
      datetime: daysFromNow(12, 10, 0) as Transport['datetime'],
      location: 'Paris Orly',
      needsPickup: false,
      transportMode: 'plane',
    };
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [mockArrival],
      departures: [departure],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<TransportListPage />, { withProviders: false });
    expect(screen.getByText('Paris CDG')).toBeInTheDocument();
    expect(screen.getByText('Paris Orly')).toBeInTheDocument();
  });

  it('renders upcoming pickups section when pickups exist', () => {
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [mockArrival],
      departures: [],
      upcomingPickups: [{
        ...mockArrival,
        needsPickup: true,
      }],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    const { unmount } = render(<RideBoard />, { withProviders: false });
    expect(screen.getByTestId('upcoming-pickups')).toBeInTheDocument();
    unmount();

    // The requests for drivers are about cars: the Transport page has none.
    render(<TransportListPage />, { withProviders: false });
    expect(screen.queryByTestId('upcoming-pickups')).not.toBeInTheDocument();
  });

  it('does not render upcoming pickups section when every pickup has a driver', () => {
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [mockArrival],
      departures: [],
      upcomingPickups: [{
        ...mockArrival,
        needsPickup: true,
        driverId: 'person-1' as Transport['driverId'],
      }],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<TransportListPage />, { withProviders: false });
    expect(screen.queryByTestId('upcoming-pickups')).not.toBeInTheDocument();
  });

  // ============================================================================
  // Additional branch coverage tests
  // ============================================================================

  it('renders transport with notes', () => {
    const transportWithNotes: Transport = {
      ...mockArrival,
      notes: 'Meet at gate 12',
    };
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [transportWithNotes],
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<TransportListPage />, { withProviders: false });
    expect(screen.getByText('Meet at gate 12')).toBeInTheDocument();
  });

  it('renders a driven departure as a ride card', () => {
    const transportWithDriver: Transport = {
      ...mockArrival,
      needsPickup: false,
      driverId: 'person-2' as Transport['driverId'],
    };
    vi.mocked(usePersonContext).mockReturnValue({
      persons: [mockPerson, mockDriver],
      isLoading: false,
      error: null,
      getPersonById: vi.fn((id: string) => {
        if (id === 'person-1') return mockPerson;
        if (id === 'person-2') return mockDriver;
        return undefined;
      }),
    } as unknown as ReturnType<typeof usePersonContext>);
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [transportWithDriver],
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<RideBoard />, { withProviders: false });

    // Somebody driving is a journey whether or not the leg asked for a pickup
    expect(screen.getByText('rides.driver:')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.queryByText(/transports\.driver/)).not.toBeInTheDocument();
  });

  it('renders transport with mode only (no number)', () => {
    const modeOnlyTransport: Transport = {
      ...mockArrival,
      transportMode: 'train',
      transportNumber: undefined,
    };
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [modeOnlyTransport],
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<TransportListPage />, { withProviders: false });
    expect(screen.getByText('transports.modes.train')).toBeInTheDocument();
  });

  it('renders transport with number only (no mode)', () => {
    const numberOnlyTransport: Transport = {
      ...mockArrival,
      transportMode: undefined,
      transportNumber: 'TGV789',
    };
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [numberOnlyTransport],
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<TransportListPage />, { withProviders: false });
    expect(screen.getByText('TGV789')).toBeInTheDocument();
  });

  it('renders past transports section with toggle', () => {
    const pastTransport: Transport = {
      ...mockArrival,
      id: 'transport-past' as Transport['id'],
      datetime: daysFromNow(-30, 10, 0) as Transport['datetime'],
      location: 'Old Airport',
    };
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [mockArrival, pastTransport],
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<TransportListPage />, { withProviders: false });

    // The upcoming one is listed; the past one is behind the collapsed section
    expect(screen.getByText('Paris CDG')).toBeInTheDocument();
    expect(screen.queryByText('Old Airport')).not.toBeInTheDocument();
    // The toggle states how many are hidden, and reports itself as collapsed
    expect(screen.getByText(/transports\.pastTransports \(1\)/)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /transports\.pastTransports/ }),
    ).toHaveAttribute('aria-expanded', 'false');
  });

  it('expands past transports section when toggled', async () => {
    const { userEvent } = await import('@testing-library/user-event');
    const user = userEvent.setup();
    const pastTransport: Transport = {
      ...mockArrival,
      id: 'transport-past' as Transport['id'],
      datetime: daysFromNow(-30, 10, 0) as Transport['datetime'],
      location: 'Old Airport',
    };
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [mockArrival, pastTransport],
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<TransportListPage />, { withProviders: false });
    expect(screen.queryByText('Old Airport')).not.toBeInTheDocument();

    const pastToggle = screen.getByRole('button', {
      name: /transports\.pastTransports/,
    });
    await user.click(pastToggle);

    expect(screen.getByText('Old Airport')).toBeInTheDocument();
    expect(pastToggle).toHaveAttribute('aria-expanded', 'true');
    expect(pastToggle).toHaveAttribute('aria-controls', 'past-transports-section');
    expect(document.getElementById('past-transports-section')).toBeInTheDocument();
  });

  it('renders transport with bus mode', () => {
    const busTransport: Transport = {
      ...mockArrival,
      transportMode: 'bus',
      location: 'Bus Station',
    };
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [busTransport],
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<TransportListPage />, { withProviders: false });
    expect(screen.getByText('Bus Station')).toBeInTheDocument();
    expect(screen.getByText('transports.modes.bus')).toBeInTheDocument();
  });

  it('handles loading state for persons', () => {
    vi.mocked(usePersonContext).mockReturnValue({
      persons: [],
      isLoading: true,
      error: null,
      getPersonById: vi.fn(),
    } as unknown as ReturnType<typeof usePersonContext>);
    render(<TransportListPage />, { withProviders: false });
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('renders needsPickup badge on transport without driver', () => {
    const pickupNeedsTransport: Transport = {
      ...mockArrival,
      needsPickup: true,
      driverId: undefined,
    };
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [pickupNeedsTransport],
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<TransportListPage />, { withProviders: false });
    expect(screen.getByText('transports.needsPickup')).toBeInTheDocument();
  });

  // ==========================================================================
  // Cars and Rides
  // ==========================================================================

  describe('the cars and rides actions', () => {
    it('offers no ride or car control on the Transport page', () => {
      render(<TransportListPage />, { withProviders: false });

      // The cars have their own entry in the navigation now.
      expect(screen.queryByRole('button', { name: 'vehicles.title' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'rides.new' })).not.toBeInTheDocument();
    });

    it('opens the ride dialog in create mode', async () => {
      const user = userEvent.setup();

      render(<RideBoard />, { withProviders: false });

      expect(screen.queryByTestId('ride-dialog')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'rides.new' }));

      // Create mode carries no id. A dialog handed a stale one would open the
      // last ride somebody edited and save over it.
      const dialog = screen.getByTestId('ride-dialog');
      expect(dialog).toHaveAttribute('data-ride-id', '');
    });
  });

  // ==========================================================================
  // Legs Without a Car
  // ==========================================================================

  describe('a leg that is in no car', () => {
    it('says so with a pictogram that has a name', () => {
      render(<TransportListPage />, { withProviders: false });

      // A name, not a bare glyph: the whole statement is "nobody is carrying
      // this", and a decorative icon would keep that from a screen reader.
      expect(screen.getByText('transports.noRideYet')).toBeInTheDocument();
    });

    it('drops the pictogram once the leg is in a driven car', () => {
      const ride = {
        id: 'ride-1' as Ride['id'],
        tripId: 'trip-1' as Ride['tripId'],
        direction: 'pickup' as const,
        meetDatetime: mockArrival.datetime,
        location: 'Gare de Vannes',
        driverId: 'person-2' as Ride['driverId'],
      };
      vi.mocked(useRideContext).mockReturnValue({
        rides: [ride],
        vehicles: [],
        isLoading: false,
      } as unknown as ReturnType<typeof useRideContext>);
      vi.mocked(useTransportContext).mockReturnValue({
        arrivals: [{ ...mockArrival, rideId: ride.id }],
        departures: [],
        upcomingPickups: [],
        nowMs: Date.now(),
        isLoading: false,
        error: null,
        deleteTransport: vi.fn(),
      } as unknown as ReturnType<typeof useTransportContext>);

      render(<TransportListPage />, { withProviders: false });

      expect(screen.queryByText('transports.noRideYet')).not.toBeInTheDocument();
    });

    it('offers no drag handle while the trip has no ride to drop it on', () => {
      render(<TransportListPage />, { withProviders: false });

      // Absent, not disabled. A handle whose only possible destination does not
      // exist is an invitation to a dead end.
      expect(
        screen.queryByRole('button', { name: 'transports.dragToRide' }),
      ).not.toBeInTheDocument();
    });

    it('offers no drag handle even once there is a ride, since no car is drawn here', () => {
      vi.mocked(useRideContext).mockReturnValue({
        rides: [
          {
            id: 'ride-1' as Ride['id'],
            tripId: 'trip-1' as Ride['tripId'],
            direction: 'pickup' as const,
            meetDatetime: mockArrival.datetime,
            location: 'Gare de Vannes',
          },
        ],
        vehicles: [],
        isLoading: false,
      } as unknown as ReturnType<typeof useRideContext>);

      render(<TransportListPage />, { withProviders: false });

      expect(
        screen.queryByRole('button', { name: 'transports.dragToRide' }),
      ).not.toBeInTheDocument();
    });
  });
});
describe('TransportListPage with several guests on one train', () => {
  const bobOnTheTrain: Transport = {
    ...mockArrival,
    id: 'transport-bob' as Transport['id'],
    personId: mockDriver.id,
    sharedLegId: mockArrival.id as string as Transport['sharedLegId'],
  };

  function mockTrain(deleteSharedLeg = vi.fn().mockResolvedValue(2)): void {
    vi.mocked(usePersonContext).mockReturnValue({
      persons: [mockPerson, mockDriver],
      isLoading: false,
      error: null,
      getPersonById: vi.fn(),
    } as unknown as ReturnType<typeof usePersonContext>);
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [mockArrival, bobOnTheTrain],
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn().mockResolvedValue(undefined),
      deleteSharedLeg,
    } as unknown as ReturnType<typeof useTransportContext>);
  }

  beforeEach(() => {
    vi.clearAllMocks();
    resetMocks();
  });

  it('draws the train once, with every guest on it', () => {
    mockTrain();
    render(<TransportListPage />, { withProviders: false });

    const cards = screen.getAllByRole('article');
    expect(cards).toHaveLength(1);
    const travellers = within(cards[0]!).getByTestId('transport-card-travellers');
    expect(within(travellers).getByText('Alice')).toBeInTheDocument();
    expect(within(travellers).getByText('Bob')).toBeInTheDocument();
  });

  it('keeps apart a guest whose pickup differs', () => {
    mockTrain();
    vi.mocked(useTransportContext).mockReturnValue({
      arrivals: [mockArrival, { ...bobOnTheTrain, needsPickup: true }],
      departures: [],
      upcomingPickups: [],
      nowMs: Date.now(),
      isLoading: false,
      error: null,
      deleteTransport: vi.fn(),
    } as unknown as ReturnType<typeof useTransportContext>);
    render(<TransportListPage />, { withProviders: false });

    expect(screen.getAllByRole('article')).toHaveLength(2);
  });

  it('names every guest before deleting the train, and deletes it for all of them', async () => {
    const user = userEvent.setup();
    const deleteSharedLeg = vi.fn().mockResolvedValue(2);
    mockTrain(deleteSharedLeg);
    render(<TransportListPage />, { withProviders: false });

    await user.click(screen.getByRole('button', { name: /common\.actions/i }));
    await user.click(screen.getByText('common.delete'));

    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText('confirm.deleteSharedLeg')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'common.delete' }));

    expect(deleteSharedLeg).toHaveBeenCalledWith(mockArrival.id);
  });
});
