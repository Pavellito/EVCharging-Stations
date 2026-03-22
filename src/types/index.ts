// ─── Core domain types ──────────────────────────────────────────────────────

export type StationStatus = 'Free' | 'Occupied' | 'Booking' | 'Maintenance';

export interface WaitlistEntry {
  name: string;
  joinedAt: number;
  notifiedAt?: number;
  confirmed?: boolean;
}

export interface BookingInfo {
  user: string;
  time: string; // ISO string
}

export interface Station {
  id: string;
  name: string;
  status: StationStatus;
  // When occupied
  user?: string;
  timestamp?: number;
  duration?: number; // expected minutes
  // Booking
  booking?: BookingInfo | null;
  bookedBy?: string;
  bookingStart?: number;
  bookingEnd?: number;
  // Queue
  waitingList: WaitlistEntry[];
  // Notification flags
  comingSoonNotified?: boolean;
  lastNotifiedAt?: number;
  // Meta
  imageUrl?: string;
  description?: string;
}

export interface AppUser {
  name: string;
  joinedAt?: number;
}

// ─── Sessions (for analytics) ───────────────────────────────────────────────

export interface ChargingSession {
  id?: string;
  userName: string;
  stationId: string;
  stationName: string;
  startedAt: number;
  endedAt: number;
  durationMinutes: number;
}

// ─── In-app notifications ───────────────────────────────────────────────────

export type NotificationType =
  | 'station-occupied'
  | 'station-free'
  | 'your-turn'
  | 'coming-soon'
  | 'time-up'
  | 'booking-confirmed'
  | 'booking-cancelled'
  | 'booking-expired';

export interface AppNotification {
  id?: string;
  type: NotificationType;
  title: string;
  body: string;
  stationId?: string;
  stationName?: string;
  createdAt: number;
  readAt?: number;
}

// ─── Push payload ───────────────────────────────────────────────────────────

export interface PushPayload {
  token?: string;
  topic?: string;
  title: string;
  body: string;
  clickUrl?: string;
  data?: Record<string, string>;
  userName?: string; // for stale-token cleanup
}

// ─── Teams payload ──────────────────────────────────────────────────────────

export interface TeamsPayload {
  stationId: string;
  status: string;
  user: string;
  duration?: number;
  message?: string;
}
