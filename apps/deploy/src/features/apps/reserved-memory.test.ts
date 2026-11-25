import { describe, expect, it } from "vitest";
import { reservedMemory } from "~/features/apps/reserved-memory";

describe("reservedMemory", () => {
  it("counts only reserved apps next to the system and Postgres", () => {
    expect(
      reservedMemory({
        serverMemoryMb: 8192,
        apps: [
          { resourceMode: "reserved", memoryMb: 1024 },
          { resourceMode: "auto", memoryMb: 4096 },
          { resourceMode: "reserved", memoryMb: 2048 },
        ],
        postgresMb: 1024,
      }),
    ).toEqual({
      totalMb: 8192,
      systemMb: 512,
      postgresMb: 1024,
      appsMb: 3072,
      freeMb: 3584,
      fits: true,
    });
  });

  it("does not fit when reservations pass the server's memory", () => {
    const result = reservedMemory({
      serverMemoryMb: 4096,
      apps: [{ resourceMode: "reserved", memoryMb: 4096 }],
      postgresMb: 0,
    });
    expect(result.fits).toBe(false);
    expect(result.freeMb).toBe(-512);
  });
});
