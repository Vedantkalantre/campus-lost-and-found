import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createApiHandler } from "./server/rbac";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "demo-rbac-api",
      configureServer(server) {
        const handleApi = createApiHandler({ demoAuthEnabled: true });
        server.middlewares.use(async (req, res, next) => {
          if (!req.url?.startsWith("/api/")) {
            next();
            return;
          }
          const host = req.headers.host || "localhost";
          const protocol = req.headers["x-forwarded-proto"] || "http";
          const requestUrl = new URL(req.url, `${protocol}://${host}`);
          const method = req.method || "GET";
          const bodyChunks: Uint8Array[] = [];
          if (!["GET", "HEAD"].includes(method)) {
            for await (const chunk of req) {
              bodyChunks.push(typeof chunk === "string" ? new TextEncoder().encode(chunk) : chunk);
            }
          }
          const bodyLength = bodyChunks.reduce((length, chunk) => length + chunk.length, 0);
          const body = bodyLength ? new Uint8Array(bodyLength) : undefined;
          if (body) {
            let offset = 0;
            for (const chunk of bodyChunks) {
              body.set(chunk, offset);
              offset += chunk.length;
            }
          }
          const requestHeaders = new Headers();
          for (const [name, value] of Object.entries(req.headers)) {
            if (value) requestHeaders.set(name, Array.isArray(value) ? value.join(", ") : value);
          }
          const request = new Request(requestUrl, { method, headers: requestHeaders, body: body as BodyInit | undefined });
          const response = await handleApi(request);
          res.statusCode = response.status;
          response.headers.forEach((value, name) => res.setHeader(name, value));
          res.end(await response.text());
        });
      },
    },
  ],
});
