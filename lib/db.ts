// Postgres schema, defined with Sequelize. Used when DATABASE_URL is set (e.g. a Neon database).
import { DataTypes, Sequelize, type ModelStatic, type Model } from "sequelize";
import pg from "pg";

export type DbModels = {
  sequelize: Sequelize;
  Transaction: ModelStatic<Model>;
  Setting: ModelStatic<Model>;
};

function build(url: string): DbModels {
  // Neon and other hosted databases need TLS; a local Postgres usually doesn't.
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url) || /sslmode=disable/.test(url);
  const sequelize = new Sequelize(url, {
    dialect: "postgres",
    dialectModule: pg, // import pg directly so the Next.js bundler includes it
    logging: false,
    pool: { max: 3, min: 0, idle: 10_000 },
    dialectOptions: local ? {} : { ssl: { require: true, rejectUnauthorized: true } },
  });

  // One row per money-in or money-out entry.
  const Transaction = sequelize.define(
    "Transaction",
    {
      id: { type: DataTypes.STRING(40), primaryKey: true },
      type: { type: DataTypes.ENUM("in", "out"), allowNull: false },
      amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
      category: { type: DataTypes.STRING(40), allowNull: false, defaultValue: "Other" },
      note: { type: DataTypes.STRING(120), allowNull: false, defaultValue: "" },
      date: { type: DataTypes.DATEONLY, allowNull: false },
      enteredAt: { type: DataTypes.BIGINT, allowNull: false }, // ms; keeps same-day order stable, survives undo
    },
    { tableName: "transactions", underscored: true, indexes: [{ fields: ["date"] }] },
  );

  // A single row (id = 1) holding the app's settings.
  const Setting = sequelize.define(
    "Setting",
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, defaultValue: 1 },
      currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: "USD" },
      monthlyLimit: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
      openingBalance: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
      openingDate: { type: DataTypes.DATEONLY, allowNull: true },
    },
    { tableName: "settings", underscored: true },
  );

  return { sequelize, Transaction, Setting };
}

// One connection pool per server process, kept across hot reloads in development.
const g = globalThis as unknown as { __budgetDb?: { url: string; models: DbModels } };
export function getDb(url: string): DbModels {
  if (g.__budgetDb?.url !== url) g.__budgetDb = { url, models: build(url) };
  return g.__budgetDb.models;
}
