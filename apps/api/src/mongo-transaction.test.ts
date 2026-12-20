import mongoose from "mongoose";
import { afterEach, describe, expect, it, vi } from "vitest";
import { withMongoTransaction } from "./mongo-transaction.js";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("withMongoTransaction", () => {
  it("runs work in a snapshot transaction and closes the session", async () => {
    const session = {
      withTransaction: vi.fn(async <T>(callback: () => Promise<T>) => callback()),
      endSession: vi.fn(async () => undefined)
    };
    vi.spyOn(mongoose, "startSession").mockResolvedValue(session as unknown as mongoose.ClientSession);
    const work = vi.fn(async () => "committed");

    await expect(withMongoTransaction(work)).resolves.toBe("committed");
    expect(session.withTransaction).toHaveBeenCalledWith(
      expect.any(Function),
      {
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
        readPreference: "primary"
      }
    );
    expect(work).toHaveBeenCalledTimes(1);
    expect(session.endSession).toHaveBeenCalledTimes(1);
  });

  it("propagates transaction failures and still closes the session", async () => {
    const session = {
      withTransaction: vi.fn(async <T>(callback: () => Promise<T>) => callback()),
      endSession: vi.fn(async () => undefined)
    };
    vi.spyOn(mongoose, "startSession").mockResolvedValue(session as unknown as mongoose.ClientSession);
    const failure = new Error("audit insert failed");

    await expect(withMongoTransaction(async () => { throw failure; })).rejects.toBe(failure);
    expect(session.endSession).toHaveBeenCalledTimes(1);
  });

  it("closes the session even when the transaction itself rejects", async () => {
    const failure = new Error("transaction unavailable");
    const session = {
      withTransaction: vi.fn(async () => { throw failure; }),
      endSession: vi.fn(async () => undefined)
    };
    vi.spyOn(mongoose, "startSession").mockResolvedValue(session as unknown as mongoose.ClientSession);

    await expect(withMongoTransaction(async () => "unused")).rejects.toBe(failure);
    expect(session.endSession).toHaveBeenCalledTimes(1);
  });
});
