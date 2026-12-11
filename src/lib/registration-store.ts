import {
  EventItem,
  Participant,
  Team,
  Round,
  RegistrationSubmission,
  TeamMemberSubmission,
  CertificateRecord,
  CommunicationJob,
  AuditLogEntry,
  TicketTemplate,
  TicketTemplateVersion,
} from "@/types";
import {
  MOCK_EVENTS,
  MOCK_PARTICIPANTS,
  MOCK_TEAMS,
  MOCK_ROUNDS,
  MOCK_CERTIFICATES,
  MOCK_COMMUNICATIONS,
  MOCK_RECENT_ACTIVITY,
} from "@/lib/mock-data";

const STORAGE_KEY_EVENTS = "sketch_preview_events_v1";
const STORAGE_KEY_SUBMISSIONS = "sketch_preview_submissions_v1";
const STORAGE_KEY_ATTENDANCE_OVERRIDE = "sketch_preview_attendance_v1";

/**
 * Checks if browser localStorage is available
 */
function isStorageAvailable(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const testKey = "__sketch_storage_test__";
    window.localStorage.setItem(testKey, testKey);
    window.localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

// In-memory runtime cache for seamless operation across renders
let memoryEvents: EventItem[] = [...MOCK_EVENTS];
let memorySubmissions: RegistrationSubmission[] = [];
let memoryAttendanceOverrides: Record<string, { status: "checked_in" | "not_checked_in"; timestamp?: string }> = {};

/**
 * Notify all subscribed React components that store data has changed
 */
function notifySubscribers() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("sketch_store_updated"));
  }
}

/**
 * Initialize storage with default mock records if uninitialized
 */
function readStorage<T>(key: string, fallback: T): T {
  if (!isStorageAvailable()) return fallback;
  try {
    const item = window.localStorage.getItem(key);
    if (!item) return fallback;
    return JSON.parse(item) as T;
  } catch (err) {
    console.warn(`[SKETCH Storage] Error reading key "${key}":`, err);
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  if (!isStorageAvailable()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn(`[SKETCH Storage] Error writing key "${key}":`, err);
  }
}

// ==========================================
// EVENTS REPOSITORY
// ==========================================

export function getStoredEvents(): EventItem[] {
  if (typeof window === "undefined") return memoryEvents;
  const storedCustom = readStorage<EventItem[]>(STORAGE_KEY_EVENTS, []);
  
  // Merge stored custom events with base mock events (custom events at top)
  const baseMap = new Map<string, EventItem>();
  MOCK_EVENTS.forEach((e) => baseMap.set(e.id, e));
  storedCustom.forEach((e) => baseMap.set(e.id, e));

  const all = Array.from(baseMap.values());
  memoryEvents = all;
  return all;
}

export function saveEvent(eventItem: EventItem): void {
  const currentEvents = getStoredEvents();
  const existingIdx = currentEvents.findIndex((e) => e.id === eventItem.id);
  
  let nextEvents: EventItem[];
  if (existingIdx >= 0) {
    nextEvents = [...currentEvents];
    nextEvents[existingIdx] = eventItem;
  } else {
    nextEvents = [eventItem, ...currentEvents];
  }

  // Also push to runtime MOCK_EVENTS for server components / fallbacks
  const mockIdx = MOCK_EVENTS.findIndex((e) => e.id === eventItem.id);
  if (mockIdx >= 0) {
    MOCK_EVENTS[mockIdx] = eventItem;
  } else {
    MOCK_EVENTS.unshift(eventItem);
  }

  memoryEvents = nextEvents;
  writeStorage(STORAGE_KEY_EVENTS, nextEvents);
  notifySubscribers();
}

export function getEventBySlugOrId(slugOrId: string): EventItem | undefined {
  const events = getStoredEvents();
  const normalized = slugOrId.trim();
  if (!normalized) {
    return undefined;
  }
  const stripped = normalized.startsWith("sketch-") ? normalized.slice("sketch-".length) : normalized;
  return events.find(
    (e) => e.slug === normalized || e.slug === stripped || e.id === normalized
  );
}

// ==========================================
// REGISTRATION SUBMISSIONS REPOSITORY
// ==========================================

export function getStoredSubmissions(eventId?: string): RegistrationSubmission[] {
  if (typeof window === "undefined") {
    if (eventId && eventId !== "all") {
      return memorySubmissions.filter((s) => s.eventId === eventId);
    }
    return memorySubmissions;
  }
  const submissions = readStorage<RegistrationSubmission[]>(STORAGE_KEY_SUBMISSIONS, memorySubmissions);
  memorySubmissions = submissions;

  if (eventId && eventId !== "all") {
    return submissions.filter((s) => s.eventId === eventId);
  }
  return submissions;
}

export function saveSubmission(submission: RegistrationSubmission): void {
  const current = getStoredSubmissions();
  const next = [submission, ...current];
  memorySubmissions = next;
  writeStorage(STORAGE_KEY_SUBMISSIONS, next);

  // Update Event Registered Count in store
  const allEvents = getStoredEvents();
  const targetEvent = allEvents.find((e) => e.id === submission.eventId);
  if (targetEvent) {
    const updatedEvent: EventItem = {
      ...targetEvent,
      registeredCount: (targetEvent.registeredCount || 0) + (submission.teamMembers ? submission.teamMembers.length + 1 : 1),
    };
    saveEvent(updatedEvent);
  }

  notifySubscribers();
}

export function removeStoredEvent(eventId: string): void {
  const currentEvents = getStoredEvents();
  const nextEvents = currentEvents.filter((e) => e.id !== eventId);
  const mockIdx = MOCK_EVENTS.findIndex((e) => e.id === eventId);
  if (mockIdx >= 0) {
    MOCK_EVENTS.splice(mockIdx, 1);
  }
  memoryEvents = nextEvents;
  writeStorage(STORAGE_KEY_EVENTS, nextEvents);
  notifySubscribers();
}

export function cancelStoredRegistration(registrationId: string, eventId?: string): boolean {
  const cleanId = registrationId.trim();
  const cleanEventId = eventId?.trim();
  if (!cleanId) return false;

  const current = getStoredSubmissions();
  const subIdx = current.findIndex(
    (s) => s.registrationId === cleanId && (!cleanEventId || s.eventId === cleanEventId)
  );
  if (subIdx >= 0) {
    const sub = current[subIdx];
    if (sub.status === "cancelled") {
      return false;
    }

    sub.status = "cancelled";
    writeStorage(STORAGE_KEY_SUBMISSIONS, current);

    // Decrement event registeredCount atomically in store
    const allEvents = getStoredEvents();
    const targetEvent = allEvents.find((e) => e.id === sub.eventId);
    if (targetEvent) {
      const decrementBy = sub.teamMembers ? sub.teamMembers.length + 1 : 1;
      const updatedEvent: EventItem = {
        ...targetEvent,
        registeredCount: Math.max(0, (targetEvent.registeredCount || 0) - decrementBy),
      };
      saveEvent(updatedEvent);
    }
    notifySubscribers();
    return true;
  }

  // Also check MOCK_PARTICIPANTS
  const mockPart = MOCK_PARTICIPANTS.find(
    (p) =>
      (p.registrationId === cleanId || p.id === cleanId) &&
      (!cleanEventId || p.eventId === cleanEventId)
  );
  if (mockPart) {
    if (mockPart.status === "cancelled") {
      return false;
    }
    mockPart.status = "cancelled";

    const allEvents = getStoredEvents();
    const targetEvent = allEvents.find((e) => e.id === mockPart.eventId);
    if (targetEvent) {
      saveEvent({
        ...targetEvent,
        registeredCount: Math.max(0, (targetEvent.registeredCount || 0) - 1),
      });
    }

    notifySubscribers();
    return true;
  }

  return false;
}

// ==========================================
// PARTICIPANTS REPOSITORY (MOCK + DYNAMIC)
// ==========================================

export function getAllParticipants(eventId?: string): Participant[] {
  const submissions = getStoredSubmissions();
  const attendanceOverrides = readStorage<Record<string, { status: "checked_in" | "not_checked_in"; timestamp?: string }>>(
    STORAGE_KEY_ATTENDANCE_OVERRIDE,
    memoryAttendanceOverrides
  );

  // Convert submissions into Participant records
  const dynamicParticipants: Participant[] = [];

  submissions.forEach((sub) => {
    // Primary / Captain participant
    const primaryId = `part-${sub.registrationId}`;
    const primaryOverride = attendanceOverrides[primaryId] || attendanceOverrides[sub.registrationId];
    
    dynamicParticipants.push({
      id: primaryId,
      registrationId: sub.registrationId,
      eventId: sub.eventId,
      eventTitle: sub.eventTitle,
      name: sub.attendeeName,
      email: sub.email,
      phone: sub.phone || (sub.answers["phone"] as string) || undefined,
      department: sub.department || (sub.answers["department"] as string) || "General / Interdisciplinary",
      year: sub.year || (sub.answers["year"] as string) || "Undergraduate",
      teamId: sub.teamName ? `team-${sub.registrationId}` : undefined,
      teamName: sub.teamName || undefined,
      registeredAt: sub.submittedAt,
      status: sub.status,
      attendanceStatus: primaryOverride ? primaryOverride.status : sub.attendanceStatus,
      checkedInAt: primaryOverride ? primaryOverride.timestamp : sub.checkedInAt,
      qrCredentialId: sub.qrCredentialId,
      customAnswers: sub.answers,
    });

    // Team members if present
    if (sub.teamMembers && sub.teamMembers.length > 0) {
      sub.teamMembers.forEach((member, mIdx) => {
        const memberId = `part-${sub.registrationId}-m${mIdx + 1}`;
        const memberOverride = attendanceOverrides[memberId];

        dynamicParticipants.push({
          id: memberId,
          registrationId: `${sub.registrationId}-M${mIdx + 1}`,
          eventId: sub.eventId,
          eventTitle: sub.eventTitle,
          name: member.name,
          email: member.email,
          phone: member.phone || undefined,
          department: member.department || sub.department || "General",
          year: sub.year || "Undergraduate",
          teamId: `team-${sub.registrationId}`,
          teamName: sub.teamName,
          registeredAt: sub.submittedAt,
          status: sub.status,
          attendanceStatus: memberOverride ? memberOverride.status : "not_checked_in",
          checkedInAt: memberOverride ? memberOverride.timestamp : undefined,
          qrCredentialId: `${sub.qrCredentialId}_m${mIdx + 1}`,
          customAnswers: member.customAnswers || sub.answers,
        });
      });
    }
  });

  // Combine dynamic participants with base mock participants, applying attendance overrides
  const combined = [...dynamicParticipants, ...MOCK_PARTICIPANTS.map((p) => {
    const override = attendanceOverrides[p.id];
    if (override) {
      return {
        ...p,
        attendanceStatus: override.status,
        checkedInAt: override.timestamp,
      };
    }
    return p;
  })];

  if (eventId && eventId !== "all") {
    return combined.filter((p) => p.eventId === eventId);
  }
  return combined;
}

// ==========================================
// TEAMS REPOSITORY (MOCK + DYNAMIC)
// ==========================================

export function getAllTeams(eventId?: string): Team[] {
  const submissions = getStoredSubmissions().filter((s) => s.mode === "team" || Boolean(s.teamName));

  const dynamicTeams: Team[] = submissions.map((sub) => {
    const memberCount = (sub.teamMembers?.length || 0) + 1;
    const maxMembers = Math.max(memberCount, 3);

    return {
      id: `team-${sub.registrationId}`,
      eventId: sub.eventId,
      eventTitle: sub.eventTitle,
      name: sub.teamName || `${sub.attendeeName}'s Team`,
      captainName: sub.attendeeName,
      captainEmail: sub.email,
      memberCount,
      maxMembers,
      status: memberCount >= 2 ? "complete" : "incomplete",
      registeredAt: sub.submittedAt,
      customAnswers: sub.answers,
      members: [
        {
          name: sub.attendeeName,
          email: sub.email,
          role: "Team Captain / Leader",
          department: sub.department,
          phone: sub.phone,
          customAnswers: sub.answers,
        },
        ...(sub.teamMembers || []),
      ],
    };
  });

  const mappedMockTeams = MOCK_TEAMS.map((t) => {
    const teamMembers = MOCK_PARTICIPANTS.filter((p) => p.teamId === t.id);
    return {
      ...t,
      members: teamMembers.map((m) => ({
        name: m.name,
        email: m.email,
        role: m.email === t.captainEmail ? "Captain" : "Member",
        department: m.department,
        phone: m.phone,
        registrationId: m.registrationId,
        attendanceStatus: m.attendanceStatus,
      })),
    };
  });

  const combined = [...dynamicTeams, ...mappedMockTeams];

  if (eventId && eventId !== "all") {
    return combined.filter((t) => t.eventId === eventId);
  }
  return combined;
}

// ==========================================
// ATTENDANCE UPDATE HELPER
// ==========================================

export function updateParticipantAttendance(
  participantId: string,
  newStatus: "checked_in" | "not_checked_in"
): void {
  const overrides = readStorage<Record<string, { status: "checked_in" | "not_checked_in"; timestamp?: string }>>(
    STORAGE_KEY_ATTENDANCE_OVERRIDE,
    memoryAttendanceOverrides
  );

  overrides[participantId] = {
    status: newStatus,
    timestamp: newStatus === "checked_in" ? new Date().toISOString() : undefined,
  };

  memoryAttendanceOverrides = overrides;
  writeStorage(STORAGE_KEY_ATTENDANCE_OVERRIDE, overrides);
  notifySubscribers();
}

// ==========================================
// CHECK-IN AUDIT LOG REPOSITORY
// ==========================================

export interface CheckInLogEntry {
  id: string;
  participantId: string;
  participantName: string;
  registrationId: string;
  eventId: string;
  timestamp: string;
  method: "camera" | "manual" | "simulation";
}

export const INITIAL_CHECKIN_LOG: CheckInLogEntry[] = [
  {
    id: "log-init-1",
    participantId: "part-07",
    participantName: "Vikram Malhotra",
    registrationId: "REG-2026-8814",
    eventId: "evt-01",
    timestamp: "10 mins ago",
    method: "camera",
  },
];

const STORAGE_KEY_CHECKIN_LOG = "sketch_preview_checkin_log_v1";
let memoryCheckInLog: CheckInLogEntry[] = [...INITIAL_CHECKIN_LOG];

export function getStoredCheckInLog(): CheckInLogEntry[] {
  if (typeof window === "undefined") return INITIAL_CHECKIN_LOG;
  const stored = readStorage<CheckInLogEntry[]>(STORAGE_KEY_CHECKIN_LOG, memoryCheckInLog);
  memoryCheckInLog = stored;
  return stored;
}

export function saveCheckInLog(log: CheckInLogEntry[]): void {
  memoryCheckInLog = log;
  writeStorage(STORAGE_KEY_CHECKIN_LOG, log);
  notifySubscribers();
}

// ==========================================
// COMPETITION ROUNDS REPOSITORY
// ==========================================

const STORAGE_KEY_ROUNDS = "sketch_preview_rounds_v1";
let memoryRounds: Round[] = [...MOCK_ROUNDS];

export function getStoredRounds(eventId?: string): Round[] {
  if (typeof window === "undefined") {
    if (eventId && eventId !== "all") {
      return memoryRounds.filter((r) => r.eventId === eventId);
    }
    return memoryRounds;
  }
  const stored = readStorage<Round[]>(STORAGE_KEY_ROUNDS, memoryRounds);
  memoryRounds = stored;
  if (eventId && eventId !== "all") {
    return stored.filter((r) => r.eventId === eventId);
  }
  return stored;
}

export function saveRound(round: Round): void {
  const current = getStoredRounds();
  const existingIdx = current.findIndex((r) => r.id === round.id);
  let next: Round[];
  if (existingIdx >= 0) {
    next = [...current];
    next[existingIdx] = round;
  } else {
    next = [...current, round];
  }
  memoryRounds = next;
  writeStorage(STORAGE_KEY_ROUNDS, next);
  notifySubscribers();
}

export function deleteStoredRound(roundId: string): void {
  const current = getStoredRounds();
  const next = current.filter((r) => r.id !== roundId);
  memoryRounds = next;
  writeStorage(STORAGE_KEY_ROUNDS, next);
  notifySubscribers();
}

// ==========================================
// CERTIFICATES REPOSITORY (PREVIEW)
// ==========================================

const STORAGE_KEY_CERTIFICATES = "sketch_preview_certificates_v1";
let memoryCertificates: CertificateRecord[] = [...MOCK_CERTIFICATES];

export function getStoredCertificates(eventId?: string): CertificateRecord[] {
  if (typeof window === "undefined") {
    if (eventId && eventId !== "all") {
      return memoryCertificates.filter((c) => c.eventId === eventId);
    }
    return memoryCertificates;
  }
  const stored = readStorage<CertificateRecord[]>(STORAGE_KEY_CERTIFICATES, memoryCertificates);
  memoryCertificates = stored;
  if (eventId && eventId !== "all") {
    return stored.filter((c) => c.eventId === eventId);
  }
  return stored;
}

export function saveCertificates(newCerts: CertificateRecord[]): void {
  const current = getStoredCertificates();
  const updated = [...newCerts, ...current];
  memoryCertificates = updated;
  writeStorage(STORAGE_KEY_CERTIFICATES, updated);
  notifySubscribers();
}

// ==========================================
// COMMUNICATIONS REPOSITORY (PREVIEW)
// ==========================================

const STORAGE_KEY_COMMUNICATIONS = "sketch_preview_communications_v1";
let memoryCommunications: CommunicationJob[] = [...MOCK_COMMUNICATIONS];

export function getStoredCommunications(eventId?: string): CommunicationJob[] {
  if (typeof window === "undefined") {
    if (eventId && eventId !== "all") {
      return memoryCommunications.filter((c) => c.eventId === eventId);
    }
    return memoryCommunications;
  }
  const stored = readStorage<CommunicationJob[]>(STORAGE_KEY_COMMUNICATIONS, memoryCommunications);
  memoryCommunications = stored;
  if (eventId && eventId !== "all") {
    return stored.filter((c) => c.eventId === eventId);
  }
  return stored;
}

export function saveCommunication(job: CommunicationJob): void {
  const current = getStoredCommunications();
  const updated = [job, ...current];
  memoryCommunications = updated;
  writeStorage(STORAGE_KEY_COMMUNICATIONS, updated);
  notifySubscribers();
}

export function updateStoredCommunication(job: CommunicationJob): void {
  const current = getStoredCommunications();
  const idx = current.findIndex((j) => j.id === job.id);
  if (idx >= 0) {
    current[idx] = job;
  } else {
    current.unshift(job);
  }
  memoryCommunications = [...current];
  writeStorage(STORAGE_KEY_COMMUNICATIONS, memoryCommunications);
  notifySubscribers();
}

export function deleteStoredCommunications(jobIds: string[]): void {
  const idSet = new Set(jobIds);
  const current = getStoredCommunications();
  const next = current.filter((j) => !idSet.has(j.id));
  memoryCommunications = next;
  writeStorage(STORAGE_KEY_COMMUNICATIONS, next);
  notifySubscribers();
}

// ==========================================
// AUDIT LOGS REPOSITORY (PREVIEW)
// ==========================================

const STORAGE_KEY_AUDIT_LOGS = "sketch_preview_audit_logs_v1";
let memoryAuditLogs: AuditLogEntry[] = [...MOCK_RECENT_ACTIVITY];

export function getStoredAuditLogs(): AuditLogEntry[] {
  if (typeof window === "undefined") return memoryAuditLogs;
  const stored = readStorage<AuditLogEntry[]>(STORAGE_KEY_AUDIT_LOGS, memoryAuditLogs);
  memoryAuditLogs = stored;
  return stored;
}

export function saveAuditLog(entry: AuditLogEntry): void {
  const current = getStoredAuditLogs();
  const updated = [entry, ...current];
  memoryAuditLogs = updated;
  writeStorage(STORAGE_KEY_AUDIT_LOGS, updated);
  notifySubscribers();
}

// ==========================================
// TICKET TEMPLATES REPOSITORY (PREVIEW)
// ==========================================

const STORAGE_KEY_TICKET_TEMPLATES = "sketch_preview_ticket_templates_v1";
const STORAGE_KEY_TICKET_VERSIONS = "sketch_preview_ticket_versions_v1";

const DEFAULT_PREVIEW_TEMPLATE_ID = "77777777-7777-7777-7777-777777770001";
const DEFAULT_PREVIEW_VERSION_ID = "88888888-8888-8888-8888-888888880001";

const DEFAULT_PREVIEW_TEMPLATES: TicketTemplate[] = [
  {
    id: DEFAULT_PREVIEW_TEMPLATE_ID,
    name: "Memphis Editorial Pass",
    slug: "memphis-editorial-pass",
    category: "cinematic",
    description: "Bright Memphis ivory pass with sunburst admission stub and scannable QR badge.",
    isActive: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
];

const DEFAULT_PREVIEW_VERSIONS: TicketTemplateVersion[] = [
  {
    id: DEFAULT_PREVIEW_VERSION_ID,
    templateId: DEFAULT_PREVIEW_TEMPLATE_ID,
    versionNumber: 1,
    designData: {
      layout: "cinematic-horizontal",
      canvas: { width: 800, height: 380, unit: "px" },
      theme: {
        background: "#FAF8F3",
        surface: "#FFFEF6",
        accent: "#E63946",
        textColor: "#1C1917",
        secondaryTextColor: "#5C6475",
        borderColor: "#E7E0D3",
        fontFamily: "cinematic",
      },
      stub: {
        perforationPosition: "right",
        stubWidth: 240,
        badgeText: "SUBMIT PASS",
        showPerforationDots: true,
      },
      qr: {
        size: 180,
        label: "SCAN TO VERIFY",
        rotating: true,
        refreshIntervalSec: 30,
      },
      elements: [],
    },
    isPublished: true,
    publishedAt: "2026-01-01T00:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
];

let memoryTicketTemplates: TicketTemplate[] = [...DEFAULT_PREVIEW_TEMPLATES];
let memoryTicketVersions: TicketTemplateVersion[] = [...DEFAULT_PREVIEW_VERSIONS];

export function getStoredTicketTemplates(): TicketTemplate[] {
  if (typeof window === "undefined") return memoryTicketTemplates;
  const stored = readStorage<TicketTemplate[]>(STORAGE_KEY_TICKET_TEMPLATES, memoryTicketTemplates);
  memoryTicketTemplates = stored;
  return stored;
}

export function saveStoredTicketTemplate(template: TicketTemplate): void {
  const current = getStoredTicketTemplates();
  const idx = current.findIndex((t) => t.id === template.id);
  const next = idx >= 0 ? current.map((t) => (t.id === template.id ? template : t)) : [template, ...current];
  memoryTicketTemplates = next;
  writeStorage(STORAGE_KEY_TICKET_TEMPLATES, next);
  notifySubscribers();
}

export function getStoredTicketVersions(templateId?: string): TicketTemplateVersion[] {
  const all =
    typeof window === "undefined"
      ? memoryTicketVersions
      : readStorage<TicketTemplateVersion[]>(STORAGE_KEY_TICKET_VERSIONS, memoryTicketVersions);
  memoryTicketVersions = all;
  const filtered = templateId ? all.filter((v) => v.templateId === templateId) : all;
  return [...filtered].sort((a, b) => (b.versionNumber || 0) - (a.versionNumber || 0));
}

export function saveStoredTicketVersion(version: TicketTemplateVersion): void {
  const all = getStoredTicketVersions();
  const idx = all.findIndex((v) => v.id === version.id);
  const next = idx >= 0 ? all.map((v) => (v.id === version.id ? version : v)) : [version, ...all];
  memoryTicketVersions = next;
  writeStorage(STORAGE_KEY_TICKET_VERSIONS, next);
  notifySubscribers();
}

// ==========================================
// PREVIEW TICKETS REPOSITORY
// ==========================================

export interface StoredPreviewTicket {
  ticketId: string;
  ticketNumber: string;
  bearerTokenHash: string;
  registrationId: string;
  qrCredentialId?: string;
  eventId: string;
  eventTitle: string;
  eventSlug: string;
  venue: string;
  venueMode?: "in-person" | "online" | "hybrid";
  startDate: string;
  endDate: string;
  attendeeName: string;
  teamName?: string | null;
  ticketStatus: "active" | "revoked" | "cancelled";
  attendanceStatus: "not_checked_in" | "checked_in";
  liveTicketUrl?: string;
  createdAt: string;
}

const STORAGE_KEY_PREVIEW_TICKETS = "sketch_preview_tickets_v1";
let memoryPreviewTickets: StoredPreviewTicket[] = [];

export function getStoredPreviewTickets(): StoredPreviewTicket[] {
  if (typeof window === "undefined") return memoryPreviewTickets;
  const stored = readStorage<StoredPreviewTicket[]>(STORAGE_KEY_PREVIEW_TICKETS, memoryPreviewTickets);
  memoryPreviewTickets = stored;
  return stored;
}

export function saveStoredPreviewTicket(ticket: StoredPreviewTicket): void {
  const current = getStoredPreviewTickets();
  const idx = current.findIndex(
    (t) =>
      t.bearerTokenHash === ticket.bearerTokenHash ||
      t.registrationId === ticket.registrationId
  );
  const next =
    idx >= 0
      ? current.map((t, i) => (i === idx ? ticket : t))
      : [ticket, ...current];
  memoryPreviewTickets = next;
  writeStorage(STORAGE_KEY_PREVIEW_TICKETS, next);
  notifySubscribers();
}

export function getStoredPreviewTicketByHash(tokenHash: string): StoredPreviewTicket | undefined {
  const current = getStoredPreviewTickets();
  return current.find((t) => t.bearerTokenHash === tokenHash);
}

export function getStoredPreviewTicketByRegistration(registrationId: string): StoredPreviewTicket | undefined {
  const current = getStoredPreviewTickets();
  return current.find((t) => t.registrationId === registrationId);
}
