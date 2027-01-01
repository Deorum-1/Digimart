import "dotenv/config";
import { Pool } from "pg";

// Share one pool between the ORM and raw SQL routes instead of opening pools per module.
export const databasePool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
});
