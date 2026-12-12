import "dotenv/config";
import { defineConfig } from "drizzle-kit";

const dbUrl = process.env.DIRECT_URL || process.env.DATABASE_URL || process.env.DBURI || "";

export default defineConfig({
  schema: "./src/lib/db/schema.ts",
  out: "./supabase/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: dbUrl,
  },
});
