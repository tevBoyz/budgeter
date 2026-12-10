/** @type {import('next').NextConfig} */
const nextConfig = {
  // Sequelize loads its database drivers dynamically; let Node load these at runtime instead of bundling them.
  serverExternalPackages: ["sequelize", "pg", "pg-hstore"],
};

export default nextConfig;
