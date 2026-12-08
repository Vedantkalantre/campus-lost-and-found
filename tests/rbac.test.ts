import assert from "node:assert/strict";
import test from "node:test";
import vercelApi from "../api/index.ts";
import { campusRoles, hasPermission, type CampusRole } from "../shared/permissions.ts";
import { createApiHandler } from "../server/rbac.ts";

const api = createApiHandler();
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

async function call(path: string, method = "GET", role?: CampusRole, body?: unknown) {
  const headers = new Headers();
  if (role) headers.set("x-demo-role", role);
  if (!["GET", "HEAD"].includes(method)) headers.set("origin", baseUrl);
  if (body !== undefined) headers.set("content-type", "application/json");
  return api(new Request(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }));
}

test("Vercel adapter routes public listing requests through the shared handler", async () => {
  const response = new TestResponse();
  await vercelApi({
    method: "GET",
    url: "/api?__api_path=listings",
    headers: { host: "localhost" },
  }, response);
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers["content-type"], "application/json; charset=utf-8");
  assert.ok(JSON.parse(response.body).listings.length > 0);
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

test("browser-selected demo roles drive workflows without sign-in", async () => {
  assert.equal((await call("/api/activity")).status, 200);
  assert.equal((await call("/api/admin/overview", "GET", "Student")).status, 403);
  assert.equal((await call("/api/admin/overview", "GET", "Teacher")).status, 403);
  assert.equal((await call("/api/admin/overview", "GET", "Staff")).status, 403);
  assert.equal((await call("/api/staff/assigned", "GET", "Student")).status, 403);
  assert.equal((await call("/api/staff/items/2/status", "POST", "Student", { status: "Transferred" })).status, 403);
  assert.equal((await call("/api/admin/users/demo-student", "PATCH", "Student", { role: "Admin" })).status, 403);
  assert.equal((await call("/api/listings", "POST", "Student", {
    name: "Student class notebook",
    category: "Study materials",
    location: "Library",
    date: "2026-01-01",
    description: "Student should not submit for a class.",
    type: "Lost",
    onBehalfOf: "Computer Science division",
  })).status, 403);

  const created = await call("/api/listings", "POST", "Student", {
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
  assert.equal((await call(`/api/listings/${createdBody.listing.id}`, "PATCH", "Student", { status: "Returned" })).status, 200);
  assert.equal((await call("/api/listings/2", "PATCH", "Student", { status: "Returned" })).status, 403);

  const claimResponse = await call("/api/listings/2/claims", "POST", "Student", { distinguishingDetail: "A small scratch on the inside of the case." });
  assert.equal(claimResponse.status, 201);
  const duplicateClaim = await call("/api/listings/2/claims", "POST", "Student", { distinguishingDetail: "Another distinguishing feature on the case." });
  assert.equal(duplicateClaim.status, 409);
  const claimBody = await claimResponse.json() as { claim: { id: number } };

  assert.equal((await call("/api/admin/overview", "GET", "Teacher")).status, 403);
  const teacherReport = await call("/api/listings", "POST", "Teacher", {
    name: "Class notebook",
    category: "Study materials",
    location: "Library",
    date: "2026-01-01",
    description: "Notebook reported on behalf of a class.",
    type: "Lost",
    onBehalfOf: "Computer Science division",
  });
  assert.equal(teacherReport.status, 201);

  const assignedResponse = await call("/api/staff/assigned", "GET", "Staff");
  assert.equal(assignedResponse.status, 200);
  const assigned = await assignedResponse.json() as { items: Array<{ id: number }> };
  assert.deepEqual(assigned.items.map((item) => item.id).sort(), [2, 4]);
  assert.equal((await call("/api/staff/items/2/status", "POST", "Staff", { status: "Transferred" })).status, 200);
  assert.equal((await call("/api/listings/2", "PATCH", "Staff", { status: "Returned" })).status, 403);
  assert.equal((await call(`/api/claims/${claimBody.claim.id}/messages`, "POST", "Staff", { message: "I have the item at the student services desk." })).status, 201);
  assert.equal((await call(`/api/claims/${claimBody.claim.id}/messages`, "POST", "Student", { message: "I can meet at the student services desk." })).status, 201);
  const privateActivity = await call("/api/activity", "GET", "Student");
  const privateActivityBody = await privateActivity.json() as { claims: Array<{ messages: Array<{ body: string }> }> };
  assert.equal(privateActivityBody.claims[0].messages.length, 3);
  assert.equal(privateActivityBody.claims[0].messages[1].body, "I have the item at the student services desk.");
  assert.equal((await call("/api/admin/overview", "GET", "Staff")).status, 403);

  assert.equal((await call("/api/listings/2", "PATCH", "Admin", { status: "Returned" })).status, 200);
  assert.equal((await call("/api/listings/2", "PATCH", "Admin", {
    name: "Admin-reviewed earbuds case",
    category: "Electronics",
    location: "Library",
    date: "2026-01-01",
    description: "Admin-reviewed description with no public personal contact details.",
  })).status, 200);
  const overview = await call("/api/admin/overview", "GET", "Admin");
  assert.equal(overview.status, 200);
  const overviewBody = await overview.json() as { audit: Array<{ action: string }> };
  assert.ok(overviewBody.audit.some((entry) => entry.action.startsWith("status_")));
  assert.ok(overviewBody.audit.some((entry) => entry.action === "edited_listing"));
  assert.equal((await call("/api/admin/listings/2", "PATCH", "Admin", { action: "hide" })).status, 200);
  const hiddenListingResponse = await call("/api/listings");
  const hiddenListingBody = await hiddenListingResponse.json() as { listings: Array<{ id: number }> };
  assert.equal(hiddenListingBody.listings.some((item) => item.id === 2), false);
  assert.equal((await call("/api/admin/listings/2", "PATCH", "Admin", { action: "restore" })).status, 200);
  assert.equal((await call(`/api/admin/claims/${claimBody.claim.id}`, "PATCH", "Admin", { status: "Accepted" })).status, 200);
  assert.equal((await call("/api/admin/users/demo-admin", "PATCH", "Admin", { role: "Student" })).status, 409);

  const config = await call("/api/admin/config", "PATCH", "Admin", {
    categories: ["Bags", "Electronics", "Keys", "Personal items", "Study materials", "Clothing", "Other", "Instruments"],
    locations: ["Library", "Student cafeteria", "Sports complex", "Academic Block A", "Engineering labs", "Main entrance", "Other"],
    requireApproval: true,
  });
  assert.equal(config.status, 200);
  assert.equal((await call("/api/admin/users/demo-student", "PATCH", "Admin", { role: "Teacher" })).status, 200);
  const roleAssignments = await call("/api/admin/overview", "GET", "Admin");
  const assignmentsBody = await roleAssignments.json() as { users: Array<{ id: string; role: CampusRole }> };
  assert.equal(assignmentsBody.users.find((account) => account.id === "demo-student")?.role, "Teacher");
  assert.equal(assignmentsBody.users.find((account) => account.id === "demo-teacher")?.role, "Student");
  const roleActivity = await call("/api/activity", "GET", "Teacher");
  const teacherActivity = await roleActivity.json() as { reports: Array<{ id: number }> };
  assert.ok(teacherActivity.reports.some((report) => report.id === createdBody.listing.id));
  const studentActivity = await call("/api/activity", "GET", "Student");
  const currentStudentActivity = await studentActivity.json() as { reports: Array<{ id: number }> };
  assert.equal(currentStudentActivity.reports.some((report) => report.id === createdBody.listing.id), false);

  const pendingReviewReport = await call("/api/listings", "POST", "Teacher", {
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
  const pendingOverview = await call("/api/admin/overview", "GET", "Admin");
  const pendingOverviewBody = await pendingOverview.json() as { listings: Array<{ name: string; hidden: boolean }> };
  assert.equal(pendingOverviewBody.listings.find((item) => item.name === "Instrument found")?.hidden, true);
});

test("mutating requests remain same-origin and no sign-in/session routes remain", async () => {
  const crossOrigin = await api(new Request(`${baseUrl}/api/listings`, { method: "POST" }));
  assert.equal(crossOrigin.status, 403);

  const invalidRole = await api(new Request(`${baseUrl}/api/activity`, {
    headers: { "x-demo-role": "Root" },
  }));
  assert.equal(invalidRole.status, 400);

  for (const path of ["/api/auth/session", "/api/auth/demo-accounts"]) {
    assert.equal((await api(new Request(`${baseUrl}${path}`))).status, 404);
  }
  const oldSignInRoute = await api(new Request(`${baseUrl}/api/auth/demo`, {
    method: "POST",
    headers: { origin: baseUrl },
  }));
  assert.equal(oldSignInRoute.status, 404);
});
