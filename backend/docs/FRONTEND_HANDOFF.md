# Frontend integration

Local API base is `http://localhost:5000/api/v1`. Copy the backend's .env.frontend.example to the frontend project's .env.local and restart Vite. Keep JWT_SECRET and DATABASE_URL on the backend. The backend CORS_ORIGINS must include the frontend's exact scheme, host and port, e.g. http://localhost:5173.

| Method and path (absolute)      | JSON request                          | Success data                                   |
| ------------------------------- | ------------------------------------- | ---------------------------------------------- |
| GET /health or /api/v1/health   | —                                     | {status:"up"}                                  |
| GET /ready                      | —                                     | {status:"ready"} after a database query        |
| POST /api/v1/auth/register      | {name,email,password}                 | 201, {user,accessToken,expiresIn}, sets cookie |
| POST /api/v1/auth/login         | {email,password}                      | {user,accessToken,expiresIn}, sets cookie      |
| POST /api/v1/auth/refresh       | No body, current cookie               | {accessToken,expiresIn}, replaces cookie       |
| POST /api/v1/auth/logout        | No body, current cookie               | null, clears cookie                            |
| GET /api/v1/users/me            | Bearer                                | user                                           |
| PATCH /api/v1/users/me          | Bearer, {name}                        | updated user                                   |
| PATCH /api/v1/users/me/password | Bearer, {currentPassword,newPassword} | null, sign in again                            |
| GET /docs/ and /openapi.json    | Development only                      | Swagger UI and OpenAPI document                |

Other successes use 200. JSON responses wrap data as `{"success":true,"message":"OK","data":...}`. A user contains id (UUID), name, email, role, isActive and ISO-8601 createdAt/updatedAt. Registration and password changes require 12–128 characters. Name is trimmed to 1–100 characters. Email is trimmed, lowercased, validated and limited to 254 characters. Profile editing accepts name only. Each response includes X-Request-Id.

## Browser requests

Use Content-Type: application/json for JSON bodies and X-Requested-With: tech4society on **all four auth POSTs**. Keep the access token in memory. Send credentials so the browser can store and rotate the HttpOnly cookie. Use one refresh request at a time, including when several requests fail together. On refresh failure, return to sign-in. Coordinate tabs if the app allows concurrent sessions in several tabs.

```js
const base = import.meta.env.VITE_API_BASE_URL;
let accessToken;
let refreshing;
async function call(path, { method = "GET", body, auth = false } = {}) {
  const headers = {};
  if (path.startsWith("/auth/")) headers["X-Requested-With"] = "tech4society";
  if (auth) headers.Authorization = "Bearer " + accessToken;
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetch(base + path, {
    method,
    headers,
    credentials: "include",
    body: JSON.stringify(body),
  });
  const result = await res.json();
  if (!res.ok)
    throw Object.assign(new Error(result.message), {
      status: res.status,
      ...result,
    });
  return result.data;
}
export async function login(email, password) {
  const data = await call("/auth/login", {
    method: "POST",
    body: { email, password },
  });
  accessToken = data.accessToken;
  return data.user;
}
export function refresh() {
  return (refreshing ??= call("/auth/refresh", { method: "POST" })
    .then((data) => {
      accessToken = data.accessToken;
    })
    .finally(() => {
      refreshing = undefined;
    }));
}
export async function me() {
  if (!accessToken) await refresh();
  try {
    return await call("/users/me", { auth: true });
  } catch (err) {
    if (err.status !== 401) throw err;
    await refresh();
    return call("/users/me", { auth: true });
  }
}
export async function logout() {
  await call("/auth/logout", { method: "POST" });
  accessToken = undefined;
}
```

## Connect a second laptop

On the backend laptop use ipconfig to find the private Wi-Fi IPv4 address. Set HOST=0.0.0.0, allow TCP 5000 on the private network, and restart. Visit http://BACKEND_IP:5000/ready from the other laptop. If both frontend and backend are served from the backend laptop, access both using BACKEND_IP, set VITE_API_BASE_URL=http://BACKEND_IP:5000/api/v1, and allow the frontend origin http://BACKEND_IP:5173.

If Vite runs on the teammate's laptop, use its development proxy so SameSite=Strict cookies work across the two physical hosts. Set VITE_API_BASE_URL=/api/v1 and include this in vite.config.js, replacing BACKEND_IP. Set backend CORS_ORIGINS to the browser's actual frontend origin (e.g. http://localhost:5173). Restart both servers.

```js
export default {
  server: {
    proxy: { "/api": { target: "http://BACKEND_IP:5000", changeOrigin: true } },
  },
};
```

Use same-site HTTPS for deployed frontend/API or a same-origin reverse proxy. Development HTTP exposes credentials to the local network. The app trusts the direct socket IP for rate limits.

## Error handling

```json
{
  "success": false,
  "message": "Validation failed",
  "code": "VALIDATION_ERROR",
  "errors": [{ "field": "name", "message": "Invalid input" }],
  "requestId": "5ab68b04-34a4-418f-aa49-fbd612032e84"
}
```

400 means invalid inputs or malformed JSON, 401 means invalid credentials/session, 403 means origin, CSRF or permissions failure, 404 means unknown route, 409 means duplicate email, 413 means body above 16 KiB, 415 means unsupported request encoding, 429 means attempt limit reached, 500 means internal error and 503 means database unavailable at readiness. Use code and requestId for troubleshooting. The reusable list contract wraps {items,meta:{page,limit,total,totalPages}} in data. Page numbering starts at 1, default limit 20 and maximum 100. No list routes ship in this foundation.

Import postman.json, set password and newPassword locally, and enable the Postman cookie jar. Registration and login capture the access token. Interactive docs are at /docs/ and the specification at /openapi.json in development.
