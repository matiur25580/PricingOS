import mongoose from "mongoose";

/**
 * Run related MongoDB writes in one transaction.
 *
 * The callback may be retried by the MongoDB driver after transient errors,
 * so it must keep external side effects (HTTP responses, email, queues) out
 * of the transaction. Persisted domain events belong in the same session.
 */
export async function withMongoTransaction<T>(
  work: (session: mongoose.ClientSession) => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(
      () => work(session),
      {
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
        readPreference: "primary"
      }
    );
  } finally {
    await session.endSession();
  }
}
