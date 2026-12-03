import { OAuth2Client } from "google-auth-library";
import { z } from "zod";
import { ApiError, unauthorized } from "../../http.js";

const claims = z.object({
  sub: z.string().min(1).max(255),
  email: z.email().max(254),
  email_verified: z.literal(true),
  name: z.string().trim().min(1).max(100).optional(),
});

export function makeGoogleVerifier(clientId, client = new OAuth2Client()) {
  return async (credential) => {
    if (!clientId) throw new ApiError(503, "GOOGLE_NOT_CONFIGURED", "Google sign-in is not configured");
    try {
      // Google checks the signature, audience, issuer and expiration using rotated public keys.
      const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
      const payload = claims.parse(ticket.getPayload());
      return { subject: payload.sub, email: payload.email.toLowerCase(), name: payload.name ?? "Google user" };
    } catch {
      throw unauthorized();
    }
  };
}
