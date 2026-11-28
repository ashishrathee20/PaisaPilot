// Starts the API against a throwaway in-memory MongoDB (no Atlas needed).
// Useful for demos, UI testing and CI smoke tests. Data disappears on exit.
//   node scripts/dev-memory-server.js
import { MongoMemoryServer } from "mongodb-memory-server";

const mongod = await MongoMemoryServer.create();
process.env.MONGO_URI = mongod.getUri("paisapilot-dev");
process.env.JWT_SECRET ??= "dev-only-secret-not-for-production-use-0000";
process.env.NODE_ENV ??= "development";

const mongoose = (await import("mongoose")).default;
const { createApp } = await import("../app.js");
const { env } = await import("../config/env.js");

await mongoose.connect(env.MONGO_URI);
const server = createApp().listen(env.PORT, () => {
    console.log(`In-memory API on http://localhost:${env.PORT} (data is temporary)`);
});

const stop = async () => {
    server.close();
    await mongoose.disconnect();
    await mongod.stop();
    process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
