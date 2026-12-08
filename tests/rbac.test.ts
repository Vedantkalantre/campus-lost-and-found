import assert from "node:assert/strict";
import test from "node:test";
import vercelApi from "../api/index.ts";
import { campusRoles, hasPermission } from "../shared/permissions.ts";
import { createApiHandler } from "../server/rbac.ts";

const api = createApiHandler({ demoAuthEnabled: true, sessionSecret: "test-secret-with-at-least-thirty-two-characters" });
const baseUrl = "http://localhost";

class TestResponse {
  statusCode = 0;
  headers: Record<string, string> = {};
  body = "";

  status(code: number) {
    this.statusCode = code;
    return this;
  }

  setHeader(name: string, value: string) {
    this.headers[name] = value;
  }

  send(body: string) {
    this.body = body;
  }
}

async function call(path: string, method = "GET", cookie?: string, body?: unknown) {
  const headers = new Headers();
  if (cookie) headers.set("cookie", cookie);
  if (!["GET", "HEAD"].includes(method)) headers.set("origin", baseUrl);
  if (body !== undefined) {
    headers.set("content-type", "application/json");
  }
  const request = new Request(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return api(request);
}

test("Vercel adapter routes nested API paths through the shared handler", async () => {
  const response = new TestResponse();
  await vercelApi({
    method: "GET",
    url: "/api?__api_path=auth/session",
    headers: { host: "localhost" },
  }, response);
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers["content-type"], "application/json; charset=utf-8");
  assert.deepEqual(JSON.parse(response.body), { user: null, demoOnly: true });
});

test("the shared role matrix grants only the role-specific capabilities", () => {
  assert.deepEqual(campusRoles, ["Student", "Teacher", "Staff", "Admin"]);
  assert.equal(hasPermission({ role: "Student" }, "submitClaims"), true);
  assert.equal(hasPermission({ role: "Student" }, "submitOnBehalf"), false);
  assert.equal(hasPermission({ role: "Teacher" }, "submitOnBehalf"), true);
  assert.equal(hasPermission({ role: "Teacher" }, "manageAssignedCustody"), false);
  assert.equal(hasPermission({ role: "Staff" }, "manageAssignedCustody"), true);
  assert.equal(hasPermission({ role: "Staff" }, "manageUsers"), false);
  assert.equal(hasPermission({ role: "Admin" }, "viewAuditLog"), true);
  assert.equal(hasPermission(null, "browseListings"), false);
});

test("demo sessions and server-side role checks enforce least privilege", async () => {
  const anonymousActivity = await call("/api/activity");
  assert.equal(anonymousActivity.status, 401);

  const login = await call("/api/auth/demo", "POST", undefined, { accountId: "demo-student", role: "Admin" });
  assert.equal(login.status, 200);
  const loginBody = await login.json() as { user: { role: string } };
  assert.equal(loginBody.user.role, "Student");
  const cookie = login.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie);

  assert.equal((await call("/api/admin/overview", "GET", cookie)).status, 403);
  assert.equal((await call("/api/staff/items/2/status", "POST", cookie, { status: "Transferred" })).status, 403);
  assert.equal((await call("/api/admin/users/demo-student", "PATCH", cookie, { role: "Admin" })).status, 403);
  assert.equal((await call("/api/listings", "POST", undefined, { name: "Anonymous", role: "Admin" })).status, 401);
  assert.equal((await call("/api/listings", "POST", cookie, {
    name: "Student department report",
    category: "Study materials",
    location: "Library",
    date: "2026-01-01",
    description: "A student attempts a report on behalf of their class.",
    type: "Lost",
    onBehalfOf: "Computer Science class",
  })).status, 403);

  const created = await call("/api/listings", "POST", cookie, {
    name: "Demo test notebook",
    category: "Study materials",
    location: "Library",
    date: "2026-01-01",
    description: "A test report with a private mark on the back cover.",
    type: "Lost",
  });
  assert.equal(created.status, 201);
  const createdBody = await created.json() as { listing: { id: number } };
  const publicListingsResponse = await call("/api/listings");
  const publicListingsBody = await publicListingsResponse.json() as { listings: Array<Record<string, unknown>> };
  const publicCreatedListing = publicListingsBody.listings.find((listing) => listing.id === createdBody.listing.id);
  assert.ok(publicCreatedListing);
  assert.equal("ownerId" in publicCreatedListing, false);
  assert.equal("assignedOffice" in publicCreatedListing, false);
  assert.equal("onBehalfOf" in publicCreatedListing, false);
  assert.equal((await call(`/api/listings/${createdBody.listing.id}`, "PATCH", cookie, { status: "Returned" })).status, 200);
  assert.equal((await call("/api/listings/2", "PATCH", cookie, { status: "Returned" })).status, 403);

  const claimResponse = await call("/api/listings/2/claims", "POST", cookie, { distinguishingDetail: "A small scratch on the inside of the case." });
  assert.equal(claimResponse.status, 201);
  const duplicateClaim = await call("/api/listings/2/claims", "POST", cookie, { distinguishingDetail: "Another distinguishing feature on the case." });
  assert.equal(duplicateClaim.status, 409);
  const claimBody = await claimResponse.json() as { claim: { id: number } };

  const teacherLogin = await call("/api/auth/demo", "POST", undefined, { accountId: "demo-teacher" });
  const teacherCookie = teacherLogin.headers.get("set-cookie")?.split(";")[0];
  assert.ok(teacherCookie);
  assert.equal((await call("/api/admin/overview", "GET", teacherCookie)).status, 403);
  assert.equal((await call("/api/listings", "POST", teacherCookie, {
    name: "Class notebook",
    category: "Study materials",
    location: "Library",
    date: "2026-01-01",
    description: "Notebook reported on behalf of a class.",
    type: "Lost",
    onBehalfOf: "Computer Science division",
  })).status, 201);
  assert.equal((await call("/api/listings", "POST", cookie, {
    name: "Student class notebook",
    category: "Study materials",
    location: "Library",
    date: "2026-01-01",
    description: "Student should not submit for a class.",
    type: "Lost",
    onBehalfOf: "Computer Science division",
  })).status, 403);

  const staffLogin = await call("/api/auth/demo", "POST", undefined, { accountId: "demo-staff" });
  const staffCookie = staffLogin.headers.get("set-cookie")?.split(";")[0];
  assert.ok(staffCookie);
  const assignedResponse = await call("/api/staff/assigned", "GET", staffCookie);
  assert.equal(assignedResponse.status, 200);
  const assigned = await assignedResponse.json() as { items: Array<{ id: number }> };
  assert.deepEqual(assigned.items.map((item) => item.id).sort(), [2, 4]);
  assert.equal((await call("/api/staff/items/2/status", "POST", staffCookie, { status: "Transferred" })).status, 200);
  assert.equal((await call("/api/listings/2", "PATCH", staffCookie, { status: "Returned" })).status, 403);
  assert.equal((await call(`/api/claims/${claimBody.claim.id}/messages`, "POST", staffCookie, { message: "I have the item at the student services desk." })).status, 201);
  assert.equal((await call(`/api/claims/${claimBody.claim.id}/messages`, "POST", cookie, { message: "I can meet at the student services desk." })).status, 201);
  const privateActivity = await call("/api/activity", "GET", cookie);
  const privateActivityBody = await privateActivity.json() as { claims: Array<{ messages: Array<{ body: string }> }> };
  assert.equal(privateActivityBody.claims[0].messages.length, 3);
  assert.equal(privateActivityBody.claims[0].messages[1].body, "I have the item at the student services desk.");
  assert.equal((await call("/api/admin/overview", "GET", staffCookie)).status, 403);

  const adminLogin = await call("/api/auth/demo", "POST", undefined, { accountId: "demo-admin" });
  const adminCookie = adminLogin.headers.get("set-cookie")?.split(";")[0];
  assert.ok(adminCookie);
  assert.equal((await call("/api/listings/2", "PATCH", adminCookie, { status: "Returned" })).status, 200);
  assert.equal((await call("/api/listings/2", "PATCH", adminCookie, {
    name: "Admin-reviewed earbuds case",
    category: "Electronics",
    location: "Library",
    date: "2026-01-01",
    description: "Admin-reviewed description with no public personal contact details.",
  })).status, 200);
  const overview = await call("/api/admin/overview", "GET", adminCookie);
  assert.equal(overview.status, 200);
  const overviewBody = await overview.json() as { audit: Array<{ action: string }> };
  assert.ok(overviewBody.audit.some((entry) => entry.action.startsWith("status_")));
  assert.ok(overviewBody.audit.some((entry) => entry.action === "edited_listing"));
  assert.equal((await call("/api/admin/listings/2", "PATCH", adminCookie, { action: "hide" })).status, 200);
  const hiddenListingResponse = await call("/api/listings");
  const hiddenListingBody = await hiddenListingResponse.json() as { listings: Array<{ id: number }> };
  assert.equal(hiddenListingBody.listings.some((item) => item.id === 2), false);
  assert.equal((await call("/api/admin/listings/2", "PATCH", adminCookie, { action: "restore" })).status, 200);
  assert.equal((await call("/api/admin/listings/2", "PATCH", adminCookie, {
    name: "Reviewed earbuds case",
    category: "Electronics",
    location: "Library",
    description: "Admin-reviewed description with no public personal contact details.",
  })).status, 200);
  assert.equal((await call(`/api/admin/claims/${claimBody.claim.id}`, "PATCH", adminCookie, { status: "Accepted" })).status, 200);
  const config = await call("/api/admin/config", "PATCH", adminCookie, {
    categories: ["Bags", "Electronics", "Keys", "Personal items", "Study materials", "Clothing", "Other", "Instruments"],
    locations: ["Library", "Student cafeteria", "Sports complex", "Academic Block A", "Engineering labs", "Main entrance", "Other"],
    requireApproval: true,
  });
  assert.equal(config.status, 200);
  assert.equal((await call("/api/admin/users/demo-admin", "PATCH", adminCookie, { role: "Student" })).status, 409);
  const roleChange = await call("/api/admin/users/demo-student", "PATCH", adminCookie, { role: "Teacher" });
  assert.equal(roleChange.status, 200);
  const refreshedSession = await call("/api/auth/session", "GET", cookie);
  const refreshedBody = await refreshedSession.json() as { user: { role: string } | null };
  assert.ok(refreshedBody.user);
  assert.equal(refreshedBody.user.role, "Teacher");
  const pendingReviewReport = await call("/api/listings", "POST", cookie, {
    name: "Instrument found",
    category: "Instruments",
    location: "Library",
    date: "2026-01-01",
    description: "An instrument case reported on behalf of a class.",
    type: "Found",
    onBehalfOf: "Music class",
  });
  assert.equal(pendingReviewReport.status, 201);
  const pendingReviewBody = await pendingReviewReport.json() as { listing: { hidden: boolean } };
  assert.equal(pendingReviewBody.listing.hidden, true);
  const pendingOverview = await call("/api/admin/overview", "GET", adminCookie);
  const pendingOverviewBody = await pendingOverview.json() as { listings: Array<{ name: string; hidden: boolean }> };
  assert.equal(pendingOverviewBody.listings.find((item) => item.name === "Instrument found")?.hidden, true);

  assert.equal((await call("/api/auth/logout", "POST", cookie)).status, 200);
  assert.equal((await call("/api/activity", "GET", cookie)).status, 401);
});

test("mutating requests require a same-origin header", async () => {
  const response = await api(new Request(`${baseUrl}/api/auth/logout`, { method: "POST" }));
  assert.equal(response.status, 403);
});

test("demo account sign-in is disabled when the handler is configured for production", async () => {
  const productionApi = createApiHandler({ demoAuthEnabled: false, sessionSecret: "test-secret-with-at-least-thirty-two-characters" });
  const accountsResponse = await productionApi(new Request(`${baseUrl}/api/auth/demo-accounts`));
  assert.equal(accountsResponse.status, 200);
  assert.deepEqual(await accountsResponse.json(), { accounts: [], enabled: false, demoOnly: true });
  const response = await productionApi(new Request(`${baseUrl}/api/auth/demo`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: baseUrl },
    body: JSON.stringify({ accountId: "demo-admin" }),
  }));
  assert.equal(response.status, 503);
});
