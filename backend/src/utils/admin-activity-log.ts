
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env["DATABASE_URL"],
});

interface AdminActivityLogInput {
  adminId: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  description?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export const logAdminActivity = async (
  input: AdminActivityLogInput
): Promise<void> => {
  try {
    await pool.query(
      `
        INSERT INTO "AdminActivityLog" (
          id,
          "adminId",
          action,
          "resourceType",
          "resourceId",
          description,
          "ipAddress",
          "userAgent",
          "createdAt"
        )
        VALUES (
          gen_random_uuid(),
          $1,
          $2,
          $3,
          $4,
          $5,
          $6,
          $7,
          NOW()
        )
      `,
      [
        input.adminId,
        input.action,
        input.resourceType,
        input.resourceId ?? null,
        input.description ?? null,
        input.ipAddress ?? null,
        input.userAgent ?? null,
      ]
    );
  } catch (error) {
    console.error("Admin activity logging error:", error);
  }
};
