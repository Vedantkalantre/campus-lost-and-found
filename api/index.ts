import { createApiHandler } from "../server/rbac.ts";

const sessionSecret = process.env.DEMO_SESSION_SECRET;
const handler = createApiHandler({
  demoAuthEnabled: process.env.DEMO_AUTH_ENABLED === "true" && Boolean(sessionSecret && sessionSecret.length >= 32),
  sessionSecret,
});

type FunctionRequest = {
  method?: string;
  url?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
};
type FunctionResponse = {
  status(code: number): FunctionResponse;
  setHeader(name: string, value: string): void;
  send(body: string): void;
};

export default async function api(req: FunctionRequest, res: FunctionResponse) {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
  }
  const method = req.method || "GET";
  const protocol = headers.get("x-forwarded-proto") || "https";
  const host = headers.get("host") || "localhost";
  const body = req.body === undefined || ["GET", "HEAD"].includes(method)
    ? undefined
    : typeof req.body === "string" ? req.body : JSON.stringify(req.body);
  const requestUrl = new URL(req.url || "/api", `${protocol}://${host}`);
  const apiPath = requestUrl.searchParams.get("__api_path");
  if (apiPath !== null) {
    requestUrl.pathname = apiPath ? `/api/${apiPath}` : "/api";
    requestUrl.searchParams.delete("__api_path");
  }
  const request = new Request(requestUrl, {
    method,
    headers,
    ...(body === undefined ? {} : { body }),
  });
  const response = await handler(request);
  res.status(response.status);
  response.headers.forEach((value, name) => res.setHeader(name, value));
  res.send(await response.text());
}
