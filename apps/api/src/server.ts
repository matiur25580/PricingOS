import mongoose from "mongoose";
import { app } from "./app.js";
import { env } from "./config/env.js";
await mongoose.connect(env.MONGODB_URI);
const server = app.listen(env.API_PORT, () => console.info(`PricingOS API listening on port ${env.API_PORT}`));
async function shutdown(signal: string): Promise<void> {
  console.info(`Received ${signal}; shutting down`);
  server.close();
  await mongoose.disconnect();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
