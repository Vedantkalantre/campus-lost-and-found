export type CampusRole = "Student" | "Teacher" | "Staff" | "Admin";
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

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: {
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const payload = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status}).`);
  return payload;
}

export function apiPost<T>(path: string, body?: unknown, method = "POST") {
  return apiRequest<T>(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
