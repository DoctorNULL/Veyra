import { describe, expect, it } from "vitest";
import { patternDurationSec, targetConcurrencyAt } from "../src/stress/loadPattern.js";
import type { StressPattern } from "../src/models/stressTest.model.js";

describe("patternDurationSec", () => {
  it("returns durationSec for a constant pattern", () => {
    expect(patternDurationSec({ type: "constant", concurrency: 5, durationSec: 30 })).toBe(30);
  });

  it("returns rampSec + holdSec for a ramp pattern", () => {
    expect(
      patternDurationSec({ type: "ramp", startConcurrency: 0, endConcurrency: 10, rampSec: 20, holdSec: 10 })
    ).toBe(30);
  });

  it("returns totalDurationSec for a spike pattern", () => {
    expect(
      patternDurationSec({
        type: "spike",
        baseConcurrency: 2,
        spikeConcurrency: 20,
        spikeAtSec: 10,
        spikeDurationSec: 5,
        totalDurationSec: 30
      })
    ).toBe(30);
  });
});

describe("targetConcurrencyAt — constant", () => {
  const pattern: StressPattern = { type: "constant", concurrency: 8, durationSec: 10 };

  it("holds concurrency for the whole duration", () => {
    expect(targetConcurrencyAt(pattern, 0)).toBe(8);
    expect(targetConcurrencyAt(pattern, 5)).toBe(8);
    expect(targetConcurrencyAt(pattern, 9.9)).toBe(8);
  });

  it("drops to 0 once the duration has elapsed", () => {
    expect(targetConcurrencyAt(pattern, 10)).toBe(0);
    expect(targetConcurrencyAt(pattern, 15)).toBe(0);
  });
});

describe("targetConcurrencyAt — ramp", () => {
  const pattern: StressPattern = { type: "ramp", startConcurrency: 0, endConcurrency: 100, rampSec: 10, holdSec: 5 };

  it("starts at startConcurrency", () => {
    expect(targetConcurrencyAt(pattern, 0)).toBe(0);
  });

  it("interpolates linearly mid-ramp", () => {
    expect(targetConcurrencyAt(pattern, 5)).toBe(50);
  });

  it("reaches endConcurrency at the end of the ramp and holds", () => {
    expect(targetConcurrencyAt(pattern, 10)).toBe(100);
    expect(targetConcurrencyAt(pattern, 14)).toBe(100);
  });

  it("drops to 0 after ramp + hold elapses", () => {
    expect(targetConcurrencyAt(pattern, 15)).toBe(0);
  });
});

describe("targetConcurrencyAt — spike", () => {
  const pattern: StressPattern = {
    type: "spike",
    baseConcurrency: 2,
    spikeConcurrency: 50,
    spikeAtSec: 10,
    spikeDurationSec: 5,
    totalDurationSec: 30
  };

  it("holds baseConcurrency before the spike", () => {
    expect(targetConcurrencyAt(pattern, 0)).toBe(2);
    expect(targetConcurrencyAt(pattern, 9)).toBe(2);
  });

  it("jumps to spikeConcurrency during the spike window", () => {
    expect(targetConcurrencyAt(pattern, 10)).toBe(50);
    expect(targetConcurrencyAt(pattern, 14)).toBe(50);
  });

  it("returns to baseConcurrency after the spike window", () => {
    expect(targetConcurrencyAt(pattern, 15)).toBe(2);
    expect(targetConcurrencyAt(pattern, 29)).toBe(2);
  });

  it("drops to 0 once totalDurationSec elapses", () => {
    expect(targetConcurrencyAt(pattern, 30)).toBe(0);
  });
});
