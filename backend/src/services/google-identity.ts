import { OAuth2Client } from "google-auth-library";

export interface GoogleTokenClaims {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  given_name?: string;
  family_name?: string;
  name?: string;
}

export interface GoogleIdentity {
  subject: string;
  email: string;
  firstName: string;
  lastName: string;
}

export type GoogleTokenVerifier = (
  idToken: string,
  audience: string,
) => Promise<GoogleTokenClaims | undefined>;

const oauthClient = new OAuth2Client();

const verifyWithGoogle: GoogleTokenVerifier = async (idToken, audience) => {
  const ticket = await oauthClient.verifyIdToken({ idToken, audience });
  return ticket.getPayload();
};

export const verifyGoogleIdentityToken = async (
  idToken: string,
  clientId: string,
  verifyToken: GoogleTokenVerifier = verifyWithGoogle,
): Promise<GoogleIdentity> => {
  if (!idToken || !clientId) throw new Error("Google sign-in is not configured");

  const claims = await verifyToken(idToken, clientId);
  if (
    !claims?.sub ||
    !claims.email ||
    claims.email_verified !== true
  ) {
    throw new Error("Google identity is missing required verified claims");
  }

  const email = claims.email.trim().toLowerCase();
  const nameParts = (claims.name ?? "").trim().split(/\s+/).filter(Boolean);
  return {
    subject: claims.sub,
    email,
    firstName:
      claims.given_name?.trim() ||
      nameParts[0] ||
      email.split("@")[0] ||
      "Google",
    lastName: claims.family_name?.trim() || nameParts.slice(1).join(" "),
  };
};
