export function assertTestDatabase(env = process.env) {
  const url = new URL(env.DATABASE_URL);
  if (
    env.NODE_ENV !== "test" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.pathname !== "/tech4society_test" ||
    url.search
  )
    throw Error(
      "Use a dedicated local tech4society_test database without URL parameters",
    );
}
