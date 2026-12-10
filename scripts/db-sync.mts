// Creates the tables defined in lib/db.ts (Sequelize models) in the Neon database.
//   npm run db:sync           create missing tables only (safe to re-run)
//   npm run db:sync -- --alter  also adjust existing tables to match the models
// Uses the direct (unpooled) connection, as schema changes should.
import { getDb } from "../lib/db.ts";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("No DATABASE_URL_UNPOOLED or DATABASE_URL found. Run `neon env pull` or add one to .env.local.");
  process.exit(1);
}
const alter = process.argv.includes("--alter");
const { sequelize } = getDb(url);
try {
  await sequelize.authenticate();
  await sequelize.sync({ alter, logging: (sql: string) => console.log(sql.replace(/^Executing \(default\): /, "")) });
  const [tables] = await sequelize.query(
    "select table_name from information_schema.tables where table_schema = 'public' order by 1",
  );
  console.log("\nTables:", (tables as { table_name: string }[]).map((t) => t.table_name).join(", "));
} finally {
  await sequelize.close();
}
