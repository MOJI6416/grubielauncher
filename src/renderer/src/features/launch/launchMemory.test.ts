import { describe, expect, it } from "vitest";
import { launchMemoryShortfall } from "./launchMemory";

const MB = 1024 * 1024;

describe("launchMemoryShortfall", () => {
  it("stays quiet while enough memory is free", () => {
    expect(
      launchMemoryShortfall({
        allocatedMb: 2048,
        availableBytes: 4096 * MB,
        totalMb: 8192,
      }),
    ).toBeNull();
  });

  it("offers the machine ceiling on a 2.5 GB PC with 0.46 GB free", () => {
    expect(
      launchMemoryShortfall({
        allocatedMb: 2048,
        availableBytes: 470 * MB,
        totalMb: 2560,
      }),
    ).toEqual({
      allocatedMb: 2048,
      availableMb: 470,
      totalMb: 2560,
      lowFree: true,
      fitMb: 1024,
    });
  });

  it("does not suggest less memory when even the minimum does not fit", () => {
    expect(
      launchMemoryShortfall({
        allocatedMb: 1024,
        availableBytes: 470 * MB,
        totalMb: 2560,
      }),
    ).toMatchObject({ lowFree: true, fitMb: null });
  });

  it("keeps the plain warning when the allocation fits the machine", () => {
    expect(
      launchMemoryShortfall({
        allocatedMb: 8192,
        availableBytes: 6144 * MB,
        totalMb: 16384,
      }),
    ).toMatchObject({ lowFree: false, fitMb: null });
  });

  it("offers the ceiling without a low-memory note when 1 GB is free", () => {
    expect(
      launchMemoryShortfall({
        allocatedMb: 2048,
        availableBytes: 1536 * MB,
        totalMb: 3072,
      }),
    ).toMatchObject({ lowFree: false, fitMb: 1024 });
  });

  it("does not guess a ceiling when the machine size is unknown", () => {
    expect(
      launchMemoryShortfall({
        allocatedMb: 2048,
        availableBytes: 470 * MB,
        totalMb: 0,
      }),
    ).toMatchObject({ lowFree: true, fitMb: null });
  });
});
