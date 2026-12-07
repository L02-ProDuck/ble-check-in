export type MemberRole = 'owner' | 'member';

export interface Club {
  id: string;
  name: string;
  joinCode: string;
  ownerId: string;
  ownerName: string;
  createdAt: number;
}

export interface MyClub {
  clubId: string;
  name: string;
  role: MemberRole;
  joinedAt: number;
}

export type SessionStatus = 'open' | 'closed';

export interface CheckInSession {
  id: string;
  clubId: string;
  title: string;
  status: SessionStatus;
  bleCode: string;
  openedBy: string;
  openedAt: number;
  closedAt: number | null;
  room: string | null;
  /** Planned length in minutes; null = no fixed end. */
  durationMin: number | null;
  /** Linked session UUID on NestJS + Neon PostgreSQL backend (null if opened offline). */
  backendSessionId?: string | null;
  /** Minimum BLE RSSI (dBm) required to accept proximity check-in (e.g. -80). */
  minRssiThreshold?: number | null;
}

export type CheckInMethod = 'ble' | 'qr' | 'manual';

export interface CheckInRecord {
  uid: string;
  displayName: string;
  method: CheckInMethod;
  checkedInAt: number;
  studentId: string | null;
  /** Measured BLE RSSI (dBm) when checked in via Bluetooth. */
  rssi?: number | null;
  /** Estimated proximity distance in meters verified by backend. */
  distanceMeters?: number | null;
}

export interface ClubMember {
  uid: string;
  displayName: string;
  studentId: string | null;
  role: MemberRole;
}

export interface MyCheckInHistoryEntry {
  id: string; // `${clubId}_${sessionId}`
  clubId: string;
  clubName: string;
  sessionId: string;
  sessionTitle: string;
  method: CheckInMethod;
  checkedInAt: number;
}
