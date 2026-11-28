import { MongoMemoryServer } from "mongodb-memory-server";

// Starts one throwaway MongoDB for the whole test run. Tests never touch a real database.
let mongod;

export async function setup({ provide }) {
    mongod = await MongoMemoryServer.create();
    provide("mongoUri", mongod.getUri("paisapilot-test"));
}

export async function teardown() {
    await mongod?.stop();
}
