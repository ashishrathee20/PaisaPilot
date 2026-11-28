import mongoose from "mongoose";

// The connection URI comes from the MONGO_URI environment variable (set in backend/.env).
// Never paste the URI directly into this file. See backend/README.md for setup steps.

mongoose.connection.on("connected", () => console.log("DB connected"));
mongoose.connection.on("disconnected", () => console.warn("DB disconnected"));
mongoose.connection.on("reconnected", () => console.log("DB reconnected"));
mongoose.connection.on("error", (err) => console.error("DB error:", err.message));

export const connectDB = async ({ retries = 5, delayMs = 3000 } = {}) => {
  const uri = process.env.MONGO_URI;
  if (!uri || uri.includes("<")) {
    throw new Error(
      "MONGO_URI is not set. Copy your Atlas connection string into backend/.env (see README.md)."
    );
  }

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
      return mongoose.connection;
    } catch (err) {
      console.error(`DB connection attempt ${attempt}/${retries} failed: ${err.message}`);
      if (attempt === retries) throw err;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
};
