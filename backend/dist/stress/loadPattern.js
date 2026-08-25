/**
 * Pure functions over a stress pattern's shape — no I/O, easy to unit test in
 * isolation from the runner's scheduling/dispatch loop.
 */
export function patternDurationSec(pattern) {
    switch (pattern.type) {
        case "constant":
            return pattern.durationSec;
        case "ramp":
            return pattern.rampSec + pattern.holdSec;
        case "spike":
            return pattern.totalDurationSec;
    }
}
/** How many virtual users should be active at a given elapsed time. */
export function targetConcurrencyAt(pattern, elapsedSec) {
    switch (pattern.type) {
        case "constant":
            return elapsedSec >= pattern.durationSec ? 0 : pattern.concurrency;
        case "ramp": {
            const total = pattern.rampSec + pattern.holdSec;
            if (elapsedSec >= total) {
                return 0;
            }
            if (elapsedSec >= pattern.rampSec) {
                return pattern.endConcurrency;
            }
            const progress = pattern.rampSec === 0 ? 1 : elapsedSec / pattern.rampSec;
            const delta = pattern.endConcurrency - pattern.startConcurrency;
            return Math.round(pattern.startConcurrency + delta * progress);
        }
        case "spike": {
            if (elapsedSec >= pattern.totalDurationSec) {
                return 0;
            }
            const spikeEnd = pattern.spikeAtSec + pattern.spikeDurationSec;
            if (elapsedSec >= pattern.spikeAtSec && elapsedSec < spikeEnd) {
                return pattern.spikeConcurrency;
            }
            return pattern.baseConcurrency;
        }
    }
}
//# sourceMappingURL=loadPattern.js.map