import { MongoMemoryServer } from 'mongodb-memory-server';

/** Starts a throwaway MongoDB in memory, so tests never touch your real database. */
export default async function globalSetup() {
  const mongo = await MongoMemoryServer.create();
  process.env.TEST_MONGO_URI = mongo.getUri();
  return async () => {
    await mongo.stop();
  };
}
