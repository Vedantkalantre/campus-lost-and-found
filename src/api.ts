import { campusRoles, type CampusRole } from "../shared/permissions";

export type { CampusRole } from "../shared/permissions";
export type ListingType = "Lost" | "Found";
export type DemoUser = {
  id: string;
  displayName: string;
  role: CampusRole;
  department?: string;
};
export type Listing = {
  id: number;
  name: string;
  category: string;
  type: ListingType;
  date: string;
  location: string;
  description: string;
  emoji: string;
  color: string;
  status: string;
  demo?: boolean;
  hidden?: boolean;
  listingId?: number;
};
export type UserActivity = {
  reports: Listing[];
  claims: Array<{
    id: number;
    listingId: number;
    claimantId: string;
    distinguishingDetail: string;
    status: string;
    createdAt: string;
    mine: boolean;
    listingName?: string;
    messages: Array<{ id: number; senderId: string; body: string; createdAt: string }>;
  }>;
};

export class ApiRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ApiRequestError";
  }
}

const demoRoleStorageKey = "campus-lost-and-found-demo-role";
let currentDemoRole: CampusRole = "Student";

export function getDemoRole(): CampusRole {
  if (typeof window === "undefined") return currentDemoRole;
  try {
    const savedRole = window.localStorage.getItem(demoRoleStorageKey);
    if (campusRoles.includes(savedRole as CampusRole)) currentDemoRole = savedRole as CampusRole;
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "SecurityError")) throw error;
  }
  return currentDemoRole;
}

export function saveDemoRole(role: CampusRole): boolean {
  currentDemoRole = role;
  if (typeof window === "undefined") return true;
  try {
    window.localStorage.setItem(demoRoleStorageKey, role);
    return true;
  } catch (error) {
    if (error instanceof DOMException && ["QuotaExceededError", "SecurityError"].includes(error.name)) return false;
    throw error;
  }
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("x-demo-role", getDemoRole());
  if (init?.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers,
  });
  const payload = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new ApiRequestError(payload.error || `Request failed (${response.status}).`, response.status);
  return payload;
}

export function apiPost<T>(path: string, body?: unknown, method = "POST") {
  return apiRequest<T>(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
