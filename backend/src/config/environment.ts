import "dotenv/config";

export interface Environment {
  databaseUrl: string;
  jwtSecret: string;
  jwtIssuer: string;
  jwtAudience: string;
  googleClientId?: string;
  redisUrl?: string;
  port: number;
  corsOrigins: string[];
  nodeEnv: "development" | "test" | "production";
}

const required = (name: string): string => {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

export const environment: Environment = (() => {
  const nodeEnvValue = process.env.NODE_ENV ?? "development";
  if (!["development", "test", "production"].includes(nodeEnvValue)) {
    throw new Error("NODE_ENV must be development, test or production");
  }

  const port = Number(process.env.PORT ?? "5000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be a valid TCP port");
  }

  const jwtSecret = required("JWT_SECRET");
  if (jwtSecret.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters");
  }

  const corsOrigins = (
    process.env.CORS_ORIGINS ??
    "http://localhost:3000,http://localhost:3001"
  )
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  // Dedicated origins for the storefront and admin dashboard; both are
  // appended to the CORS allow-list alongside CORS_ORIGINS.
  const frontendUrl = process.env.FRONTEND_URL?.trim();
  const adminUrl = process.env.ADMIN_URL?.trim();

  return {
    databaseUrl: required("DATABASE_URL"),
    jwtSecret,
    jwtIssuer: process.env.JWT_ISSUER ?? "digimart-api",
    jwtAudience: process.env.JWT_AUDIENCE ?? "digimart-client",
    googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || undefined,
    port,
    corsOrigins: [
      ...corsOrigins,
      ...(frontendUrl ? [frontendUrl] : []),
      ...(adminUrl ? [adminUrl] : []),
    ],
    nodeEnv: nodeEnvValue as Environment["nodeEnv"],
  };
})();
