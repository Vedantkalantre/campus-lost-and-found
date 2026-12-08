import { campusRoles, hasPermission, type CampusRole } from "../shared/permissions.ts";

export type DemoUser = {
  id: string;
  displayName: string;
  role: CampusRole;
  department?: string;
};
type ListingType = "Lost" | "Found";
type ItemStatus = "Still looking" | "With finder" | "Received" | "Stored" | "Returned" | "Transferred";
type DemoListing = {
  id: number;
  name: string;
  category: string;
  type: ListingType;
  date: string;
  location: string;
  description: string;
  emoji: string;
  color: string;
  status: ItemStatus;
  ownerId: string;
  assignedOffice?: string;
  onBehalfOf?: string;
  hidden?: boolean;
};
type DemoClaim = {
  id: number;
  listingId: number;
  claimantId: string;
  distinguishingDetail: string;
  status: "Open" | "Accepted" | "Declined";
  createdAt: string;
  messages: Array<{ id: number; senderId: string; body: string; createdAt: string }>;
};
type AuditEntry = {
  id: number;
  actorId: string;
  actorRole: CampusRole;
  action: string;
  targetType: string;
  targetId: string;
  createdAt: string;
};

const demoAccounts: DemoUser[] = [
  { id: "demo-student", displayName: "Demo Student", role: "Student" },
  { id: "demo-teacher", displayName: "Demo Teacher", role: "Teacher", department: "Computer Science" },
  { id: "demo-staff", displayName: "Demo Staff", role: "Staff", department: "student-services" },
  { id: "demo-admin", displayName: "Demo Admin", role: "Admin" },
];

function daysAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
}

type DemoState = {
  users: Map<string, DemoUser>;
  listings: DemoListing[];
  claims: DemoClaim[];
  audit: AuditEntry[];
  sequence: number;
  categories: string[];
  locations: string[];
  moderationSettings: { requireApproval: boolean };
};

const initialCategories = ["Bags", "Electronics", "Keys", "Personal items", "Study materials", "Clothing", "Other"];
const initialLocations = ["Library", "Student cafeteria", "Sports complex", "Academic Block A", "Engineering labs", "Main entrance", "Other"];

function createState(): DemoState {
  return {
    users: new Map(demoAccounts.map((user) => [user.id, { ...user }])),
    listings: [
      { id: 1, name: "Navy blue backpack", category: "Bags", type: "Lost", date: daysAgo(1), location: "Library, second floor", description: "A navy backpack with a small keychain. Last seen near the study tables on the second floor.", emoji: "🎒", color: "lavender", status: "Still looking", ownerId: "demo-student" },
      { id: 2, name: "Wireless earbuds case", category: "Electronics", type: "Found", date: daysAgo(1), location: "Student cafeteria", description: "A white wireless-earbuds case was found on a table near the cafeteria entrance.", emoji: "🎧", color: "mint", status: "With finder", ownerId: "demo-staff", assignedOffice: "student-services" },
      { id: 3, name: "Stainless steel bottle", category: "Personal items", type: "Lost", date: daysAgo(2), location: "Sports complex", description: "Silver insulated bottle, likely left by the courts after an afternoon practice.", emoji: "🧴", color: "peach", status: "Still looking", ownerId: "demo-teacher" },
      { id: 4, name: "Set of two keys", category: "Keys", type: "Found", date: daysAgo(3), location: "Academic Block A", description: "Two keys on a simple metal ring. No identifying tags are visible.", emoji: "🔑", color: "butter", status: "Stored", ownerId: "demo-staff", assignedOffice: "student-services" },
      { id: 5, name: "Black scientific calculator", category: "Study materials", type: "Lost", date: daysAgo(4), location: "Engineering labs", description: "A black scientific calculator, possibly left in one of the engineering lab rooms.", emoji: "🧮", color: "sky", status: "Still looking", ownerId: "demo-student" },
      { id: 6, name: "Brown card holder", category: "Personal items", type: "Found", date: daysAgo(5), location: "Main entrance", description: "A small brown card holder was found near the main entrance. No personal details shown here.", emoji: "👛", color: "rose", status: "With finder", ownerId: "demo-teacher" },
    ],
    claims: [],
    audit: [],
    sequence: 100,
    categories: [...initialCategories],
    locations: [...initialLocations],
    moderationSettings: { requireApproval: false },
  };
}

const globalState = globalThis as typeof globalThis & { __sandipLostFoundDemoStateV2?: DemoState };
const state = globalState.__sandipLostFoundDemoStateV2 ?? (globalState.__sandipLostFoundDemoStateV2 = createState());

function json(body: unknown, status = 200, headers?: HeadersInit) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("content-type", "application/json; charset=utf-8");
  responseHeaders.set("cache-control", "no-store");
  return new Response(JSON.stringify(body), { status, headers: responseHeaders });
}

function publicListing(listing: DemoListing) {
  const { ownerId: _ownerId, assignedOffice: _assignedOffice, onBehalfOf: _onBehalfOf, hidden: _hidden, ...safeListing } = listing;
  return { ...safeListing, demo: true };
}

function safeUser(user: DemoUser) {
  return { id: user.id, displayName: user.displayName, role: user.role, department: user.department };
}

function recordAudit(actor: DemoUser, action: string, targetType: string, targetId: string) {
  state.audit.unshift({
    id: ++state.sequence,
    actorId: actor.id,
    actorRole: actor.role,
    action,
    targetType,
    targetId,
    createdAt: new Date().toISOString(),
  });
  state.audit.length = Math.min(state.audit.length, 200);
}

function forbidden() {
  return json({ error: "The selected demo role doesn't have permission to perform this action." }, 403);
}

function validString(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= maxLength;
}

function invalidBody() {
  return json({ error: "Check the required fields and try again." }, 400);
}

function parseBody(request: Request): Promise<Record<string, unknown> | undefined> {
  return request.json().then((value: unknown) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
    return value as Record<string, unknown>;
  }).catch(() => undefined);
}

function cleanText(value: string) {
  return value.trim().replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value && value <= daysAgo(0);
}

export function createApiHandler() {
  return async function handleApiRequest(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return json({ error: "Not found." }, 404);
    if (["POST", "PATCH", "DELETE"].includes(request.method)) {
      const origin = request.headers.get("origin");
      if (!origin) return json({ error: "Cross-origin request rejected." }, 403);
      try {
        if (new URL(origin).origin !== url.origin) return json({ error: "Cross-origin request rejected." }, 403);
      } catch {
        return json({ error: "Cross-origin request rejected." }, 403);
      }
    }

    const parts = url.pathname.slice("/api/".length).split("/").filter(Boolean);
    const roleHeader = request.headers.get("x-demo-role");
    if (roleHeader !== null && !campusRoles.includes(roleHeader as CampusRole)) {
      return json({ error: "Choose one of the available demo roles." }, 400);
    }
    const role = (roleHeader || "Student") as CampusRole;
    const user = Array.from(state.users.values()).find((account) => account.role === role);
    if (!user) return json({ error: "This demo role is not currently assigned." }, 409);
    const method = request.method.toUpperCase();

    if (parts[0] === "listings" && parts.length === 1 && method === "GET") {
      return json({ listings: state.listings.filter((item) => !item.hidden).map(publicListing), categories: state.categories, locations: state.locations, demoOnly: true });
    }

    if (parts[0] === "listings" && parts.length === 1 && method === "POST") {
      if (!hasPermission(user, "createReports")) return forbidden();
      const body = await parseBody(request);
      if (body?.onBehalfOf !== undefined && !hasPermission(user, "submitOnBehalf")) return forbidden();
      if (!body || !validString(body.name, 70) || !validString(body.description, 280) || String(body.description).trim().length < 10 ||
          !state.categories.includes(String(body.category)) || !state.locations.includes(String(body.location)) || !["Lost", "Found"].includes(String(body.type)) ||
          !validDate(body.date) ||
          (body.onBehalfOf !== undefined && !validString(body.onBehalfOf, 80))) return invalidBody();
      const categoryEmoji: Record<string, string> = { Bags: "🎒", Electronics: "🎧", Keys: "🔑", "Personal items": "🧴", "Study materials": "📚", Clothing: "🧥", Other: "📦" };
      const listing: DemoListing = {
        id: ++state.sequence,
        name: cleanText(body.name as string),
        category: body.category as string,
        type: body.type as ListingType,
        date: body.date,
        location: body.location as string,
        description: cleanText(body.description as string),
        emoji: categoryEmoji[String(body.category)] || "📦",
        color: "mint",
        status: body.type === "Lost" ? "Still looking" : "With finder",
        ownerId: user.id,
        hidden: state.moderationSettings.requireApproval,
        ...(hasPermission(user, "submitOnBehalf") && validString(body.onBehalfOf, 80) ? { onBehalfOf: cleanText(body.onBehalfOf) } : {}),
      };
      state.listings.unshift(listing);
      return json({ listing: { ...publicListing(listing), hidden: listing.hidden || false } }, 201);
    }

    if (parts[0] === "activity" && parts.length === 1 && method === "GET") {
      if (!hasPermission(user, "viewOwnActivity")) return forbidden();
      const reports = state.listings.filter((item) => item.ownerId === user.id).map((item) => ({ ...publicListing(item), hidden: item.hidden || false }));
      const claims = state.claims.filter((claim) => claim.claimantId === user.id || state.listings.some((item) => item.id === claim.listingId && item.ownerId === user.id))
        .map((claim) => ({ ...claim, mine: claim.claimantId === user.id, listingName: state.listings.find((item) => item.id === claim.listingId)?.name }));
      return json({ reports, claims });
    }

    if (parts[0] === "listings" && parts[1] && parts[2] === "claims" && parts.length === 3 && method === "POST") {
      if (!hasPermission(user, "submitClaims")) return forbidden();
      const listing = state.listings.find((item) => item.id === Number(parts[1]) && !item.hidden);
      if (!listing) return json({ error: "This listing is no longer available." }, 404);
      if (listing.ownerId === user.id) return json({ error: "You can't claim your own listing." }, 400);
      const body = await parseBody(request);
      if (!body || !validString(body.distinguishingDetail, 500) || String(body.distinguishingDetail).trim().length < 5) return invalidBody();
      if (state.claims.some((claim) => claim.listingId === listing.id && claim.claimantId === user.id)) {
        return json({ error: "You’ve already submitted a claim for this listing." }, 409);
      }
      const createdAt = new Date().toISOString();
      const distinguishingDetail = cleanText(body.distinguishingDetail);
      const claim: DemoClaim = {
        id: ++state.sequence,
        listingId: listing.id,
        claimantId: user.id,
        distinguishingDetail,
        status: "Open",
        createdAt,
        messages: [{ id: ++state.sequence, senderId: user.id, body: distinguishingDetail, createdAt }],
      };
      state.claims.unshift(claim);
      return json({ claim: { id: claim.id, status: claim.status, listingName: listing.name }, demoOnly: true }, 201);
    }

    if (parts[0] === "listings" && parts[1] && parts[2] === "claims" && parts.length === 3 && method === "GET") {
      const listing = state.listings.find((item) => item.id === Number(parts[1]));
      if (!listing) return json({ error: "Listing not found." }, 404);
      if (listing.ownerId !== user.id && !hasPermission(user, "moderateClaims")) return forbidden();
      const claims = state.claims.filter((claim) => claim.listingId === listing.id)
        .map((claim) => ({ id: claim.id, distinguishingDetail: claim.distinguishingDetail, status: claim.status, createdAt: claim.createdAt }));
      return json({ claims });
    }

    if (parts[0] === "claims" && parts[1] && parts[2] === "messages" && parts.length === 3 && method === "POST") {
      const claim = state.claims.find((item) => item.id === Number(parts[1]));
      if (!claim) return json({ error: "Claim not found." }, 404);
      const listing = state.listings.find((item) => item.id === claim.listingId);
      if (!listing || (claim.claimantId !== user.id && listing.ownerId !== user.id)) return forbidden();
      const body = await parseBody(request);
      if (!body || !validString(body.message, 1000) || String(body.message).trim().length < 2) return invalidBody();
      const message = { id: ++state.sequence, senderId: user.id, body: cleanText(body.message), createdAt: new Date().toISOString() };
      claim.messages.push(message);
      return json({ message }, 201);
    }

    if (parts[0] === "listings" && parts[1] && parts.length === 2 && ["PATCH", "DELETE"].includes(method)) {
      const listing = state.listings.find((item) => item.id === Number(parts[1]));
      if (!listing) return json({ error: "Listing not found." }, 404);
      const canManage = listing.ownerId === user.id
        ? hasPermission(user, "manageOwnReports")
        : hasPermission(user, "moderateListings");
      if (!canManage) return forbidden();
      if (method === "DELETE") {
        if (hasPermission(user, "moderateListings")) recordAudit(user, "removed_listing", "listing", String(listing.id));
        state.listings = state.listings.filter((item) => item.id !== listing.id);
        state.claims = state.claims.filter((claim) => claim.listingId !== listing.id);
        return json({ deleted: true });
      }
      const body = await parseBody(request);
      if (!body) return invalidBody();
      if (Object.keys(body).length === 1 && typeof body.status === "string") {
        const allowedStatuses = listing.type === "Lost" ? ["Still looking", "Returned"] : ["With finder", "Returned"];
        if (!allowedStatuses.includes(body.status)) return invalidBody();
        if (hasPermission(user, "manageAssignedCustody") && listing.type === "Found" && listing.assignedOffice === user.department) {
          return json({ error: "Use the assigned-office custody workflow for this item." }, 403);
        }
        const previousStatus = listing.status;
        listing.status = body.status as ItemStatus;
        if (hasPermission(user, "moderateListings")) {
          recordAudit(user, `status_${previousStatus.toLowerCase().replace(/ /g, "_")}_to_${listing.status.toLowerCase()}`, "item", String(listing.id));
        }
      } else {
        if (!validString(body.name, 70) || !validString(body.description, 280) || body.description.trim().length < 10 ||
            !state.categories.includes(String(body.category)) || !state.locations.includes(String(body.location)) || !validDate(body.date)) return invalidBody();
        listing.name = cleanText(body.name);
        listing.description = cleanText(body.description);
        listing.category = body.category as string;
        listing.location = body.location as string;
        listing.date = body.date as string;
        if (hasPermission(user, "moderateListings")) recordAudit(user, "edited_listing", "listing", String(listing.id));
      }
      return json({ listing: publicListing(listing) });
    }

    if (parts[0] === "staff" && parts[1] === "assigned" && parts.length === 2 && method === "GET") {
      if (!hasPermission(user, "viewAssignedItems") || !user.department) return forbidden();
      const assigned = state.listings.filter((item) => item.assignedOffice === user.department && !item.hidden).map((item) => ({ ...publicListing(item), listingId: item.id }));
      return json({ items: assigned });
    }

    if (parts[0] === "staff" && parts[1] === "items" && parts[2] && parts[3] === "status" && method === "POST") {
      const listing = state.listings.find((item) => item.id === Number(parts[2]));
      if (!listing) return json({ error: "Item not found." }, 404);
      const canManageAssignment = hasPermission(user, "manageAssignedCustody") &&
        Boolean(user.department) && listing.assignedOffice === user.department;
      if (!canManageAssignment && !hasPermission(user, "moderateListings")) return forbidden();
      const body = await parseBody(request);
      const allowedStatuses = ["Received", "Stored", "Returned", "Transferred"];
      if (!body || !allowedStatuses.includes(String(body.status))) return invalidBody();
      const previousStatus = listing.status;
      listing.status = body.status as ItemStatus;
      recordAudit(user, `status_${previousStatus.toLowerCase().replaceAll(" ", "_")}_to_${listing.status.toLowerCase()}`, "item", String(listing.id));
      return json({ listing: publicListing(listing) });
    }

    if (parts[0] === "admin" && parts[1] === "overview" && method === "GET") {
      if (!hasPermission(user, "viewAdminOverview")) return forbidden();
      return json({
        users: Array.from(state.users.values()).map(safeUser),
        listings: state.listings.map((item) => ({ ...publicListing(item), ownerId: item.ownerId, hidden: item.hidden || false })),
        claims: state.claims.map((claim) => ({ id: claim.id, listingId: claim.listingId, listingName: state.listings.find((item) => item.id === claim.listingId)?.name, claimantId: claim.claimantId, distinguishingDetail: claim.distinguishingDetail, status: claim.status, createdAt: claim.createdAt, messages: claim.messages.map((message) => ({ ...message })) })),
        audit: state.audit.map((entry) => ({ ...entry })),
        categories: [...state.categories],
        locations: [...state.locations],
        moderationSettings: { ...state.moderationSettings },
      });
    }

    if (parts[0] === "admin" && parts[1] === "users" && parts[2] && method === "PATCH") {
      if (!hasPermission(user, "manageUsers")) return forbidden();
      const target = state.users.get(parts[2]);
      const body = await parseBody(request);
      if (!target || !body || !campusRoles.includes(body.role as CampusRole)) return invalidBody();
      if (target.id === user.id && body.role !== "Admin" && Array.from(state.users.values()).filter((item) => item.role === "Admin").length <= 1) {
        return json({ error: "Keep at least one administrator account active." }, 409);
      }
      const previousRole = target.role;
      const nextRole = body.role as CampusRole;
      if (previousRole === nextRole) return json({ user: safeUser(target) });
      const roleExchange = Array.from(state.users.values()).find((account) => account.id !== target.id && account.role === nextRole);
      if (!roleExchange) return json({ error: "The demo role assignment could not be completed." }, 409);
      recordAudit(user, `role_${previousRole.toLowerCase()}_to_${nextRole.toLowerCase()}`, "user", target.id);
      target.role = nextRole;
      roleExchange.role = previousRole;
      recordAudit(user, `role_${nextRole.toLowerCase()}_to_${previousRole.toLowerCase()}`, "user", roleExchange.id);
      return json({ user: safeUser(target) });
    }

    if (parts[0] === "admin" && parts[1] === "listings" && parts[2] && method === "PATCH") {
      if (!hasPermission(user, "moderateListings")) return forbidden();
      const listing = state.listings.find((item) => item.id === Number(parts[2]));
      const body = await parseBody(request);
      if (!listing || !body) return invalidBody();
      if (body.action === "hide" || body.action === "restore") {
        listing.hidden = body.action === "hide";
        recordAudit(user, `${body.action}_listing`, "listing", String(listing.id));
      } else {
        if (!validString(body.name, 70) || !validString(body.description, 280) || body.description.trim().length < 10 ||
            !state.categories.includes(String(body.category)) || !state.locations.includes(String(body.location))) return invalidBody();
        listing.name = cleanText(body.name);
        listing.description = cleanText(body.description);
        listing.category = body.category as string;
        listing.location = body.location as string;
        recordAudit(user, "edited_listing", "listing", String(listing.id));
      }
      return json({ listing: publicListing(listing) });
    }

    if (parts[0] === "admin" && parts[1] === "config" && method === "PATCH") {
      if (!hasPermission(user, "managePortalSettings")) return forbidden();
      const body = await parseBody(request);
      const validList = (value: unknown) => Array.isArray(value) && value.length > 0 && value.length <= 30 &&
        value.every((item) => validString(item, 50)) && new Set(value.map((item) => String(item).trim().toLowerCase())).size === value.length;
      if (!body || !validList(body.categories) || !validList(body.locations) || typeof body.requireApproval !== "boolean") return invalidBody();
      state.categories = (body.categories as string[]).map(cleanText);
      state.locations = (body.locations as string[]).map(cleanText);
      state.moderationSettings.requireApproval = body.requireApproval;
      recordAudit(user, "updated_moderation_settings", "configuration", "portal");
      return json({ categories: state.categories, locations: state.locations, moderationSettings: state.moderationSettings });
    }

    if (parts[0] === "admin" && parts[1] === "claims" && parts[2] && method === "PATCH") {
      if (!hasPermission(user, "moderateClaims")) return forbidden();
      const claim = state.claims.find((item) => item.id === Number(parts[2]));
      const body = await parseBody(request);
      if (!claim || !body || !["Open", "Accepted", "Declined"].includes(String(body.status))) return invalidBody();
      claim.status = body.status as DemoClaim["status"];
      recordAudit(user, `claim_${claim.status.toLowerCase()}`, "claim", String(claim.id));
      return json({ id: claim.id, status: claim.status });
    }

    return json({ error: "Not found." }, 404);
  };
}
