/**
 * FMS Deep Squat Scoring Module
 *
 * Extracts key angles from session frame data (sagittal + frontal) stored in InfluxDB,
 * compares them against FMS scoring thresholds, and calculates per-parameter
 * and total scores.
 *
 * Scoring Reference:
 *   Table 1 — Sagittalebene (Hauptkriterien)
 *   Table 2 — Frontalebene (Asymmetry & Alignment)
 */

// ─── Scoring Thresholds ──────────────────────────────────────────────────────
//
// Each criterion defines:
//   field      — the InfluxDB field name to read from frame data
//   extract    — "max" or "min" — which extreme to pull from all frames
//   scoreFn    — function(extractedValue) → 3, 2, or 1
//
// IMPORTANT — unit conventions in the stored data:
//   • knee_angle, hip_angle        → degrees  (joint angle; smaller = deeper squat)
//   • ankle_angle                  → degrees  (0° = straight; positive = dorsiflexion)
//   • trunk_lean_angle             → degrees  (0° = upright; positive = forward lean)
//   • heel_lift_percent            → % of shin length (0% = heel on ground)
//   • left/right_alignment         → 0-100%  (100% = perfectly aligned, no valgus)
//   • knee_symmetry                → 0-100%  (100% = perfectly symmetric)
//   • trunk_centering              → 0-100%  (100% = perfectly centered)
const SAGITTAL_CRITERIA = [
    {
        id: "knee_flexion",
        label: "Knie-Flexion",
        field: "knee_angle",
        scoreFn: (flexion) => {
            if (flexion > 120) return 3;
            if (flexion >= 90) return 2;
            return 1;
        },
        thresholds: { 3: "Flexion > 120°", 2: "90°–120°", 1: "< 90°" },
    },
    {
        id: "hip_flexion",
        label: "Hüft-Flexion",
        field: "hip_angle",
        scoreFn: (flexion) => {
            if (flexion > 110) return 3;
            if (flexion >= 80) return 2;
            return 1;
        },
        thresholds: { 3: "Flexion > 110°", 2: "80°–110°", 1: "< 80°" },
    },
    {
        id: "ankle_dorsiflexion",
        label: "Sprunggelenk Dorsalflexion",
        field: "ankle_angle",
        scoreFn: (angle) => {
            if (angle > 30) return 3;
            if (angle >= 20) return 2;
            return 1;
        },
        thresholds: { 3: "> 30°", 2: "20°–30°", 1: "< 20°" },
    },
    {
        id: "trunk_forward_lean",
        label: "Trunk-Vorneigung",
        field: "trunk_lean_angle",
        scoreFn: (angle) => {
            const absAngle = Math.abs(angle);
            if (absAngle < 15) return 3;
            if (absAngle <= 35) return 2;
            return 1;
        },
        thresholds: { 3: "< 15°", 2: "15°–35°", 1: "> 35°" },
    },
];

const FRONTAL_CRITERIA = [
    {
        id: "knee_valgus",
        label: "Knie-Valgus",
        fields: ["left_alignment", "right_alignment"],
        scoreFn: (alignmentPercent) => {
            const valgusDeviation = 100 - alignmentPercent;
            if (valgusDeviation < 5) return 3;
            if (valgusDeviation <= 12) return 2;
            return 1;
        },
        thresholds: { 3: "< 5°", 2: "5°–12°", 1: "> 12°" },
    },
    {
        id: "lr_knee_asymmetry",
        label: "L/R Asymmetrie Knie",
        field: "knee_symmetry",
        scoreFn: (symmetryPercent) => {
            const angleDiff = ((100 - symmetryPercent) * 30) / 100;
            if (angleDiff < 5) return 3;
            if (angleDiff <= 10) return 2;
            return 1;
        },
        thresholds: { 3: "< 5°", 2: "5°–10°", 1: "> 10°" },
    },
    {
        id: "trunk_lateral_lean",
        label: "Trunk-Seitneigung",
        field: "trunk_centering",
        scoreFn: (centeringPercent) => {
            const deviation = 100 - centeringPercent;
            if (deviation < 3) return 3;
            if (deviation <= 8) return 2;
            return 1;
        },
        thresholds: { 3: "< 3°", 2: "3°–8°", 1: "> 8°" },
    },
    {
        id: "heel_lift",
        label: "Fersenheben",
        field: "heel_lift_percent",
        scoreFn: (heelLiftPercent) => {
            const approxMm = heelLiftPercent * 4;
            if (approxMm === 0) return 3;
            if (approxMm <= 15) return 2;
            return 1;
        },
        thresholds: { 3: "0 mm", 2: "1–15 mm", 1: "> 15 mm" },
    },
];


// ─── Extraction Helpers ──────────────────────────────────────────────────────

/**
 * Extract a single numeric value from an array of frame objects.
 *
 * @param {Object[]} frames  - Array of InfluxDB row objects
 * @param {string}   field   - The field name to extract
 * @param {string}   mode    - "max" or "min"
 * @returns {number|null}    - Extracted value or null if no data
 */
function extractAveragePeak(frames, field) {
    const values = frames
        .map((f) => parseFloat(f[field]))
        .filter((v) => !isNaN(v));

    if (values.length === 0) return null;

    // Use the first 10 frames to establish the "standing" baseline
    const baselineCount = Math.min(values.length, 10);
    const baseline = values.slice(0, baselineCount).reduce((a, b) => a + b, 0) / baselineCount;

    const maxVal = Math.max(...values);
    const minVal = Math.min(...values);

    if (maxVal === minVal) return { value: maxVal, count: 1 };

    // Determine the direction of the movement (up or down from baseline)
    const distToMax = Math.abs(maxVal - baseline);
    const distToMin = Math.abs(minVal - baseline);

    const mode = distToMax > distToMin ? "max" : "min";

    const range = maxVal - minVal;

    // Threshold: A peak must be within the top 40% (for max) or bottom 40% (for min) of the signal's range
    const threshold = mode === "max" ? maxVal - (range * 0.4) : minVal + (range * 0.4);

    // Window size for local peak detection (approx 0.5 seconds of frames at 30fps)
    const windowSize = 15;
    const peaks = [];

    for (let i = 0; i < values.length; i++) {
        const val = values[i];

        // Skip values that aren't prominent enough
        if ((mode === "max" && val < threshold) || (mode === "min" && val > threshold)) {
            continue;
        }

        // Check if it's the absolute max/min within the local window
        const start = Math.max(0, i - windowSize);
        const end = Math.min(values.length - 1, i + windowSize);
        let isExtremum = true;

        for (let j = start; j <= end; j++) {
            if (i === j) continue;
            if ((mode === "max" && values[j] > val) || (mode === "min" && values[j] < val)) {
                isExtremum = false;
                break;
            }
        }

        if (isExtremum) {
            peaks.push(val);
            // Skip ahead to avoid double-counting the same plateau
            i += windowSize;
        }
    }

    // If no prominent peaks found, fallback to absolute max/min
    if (peaks.length === 0) {
        return { value: mode === "max" ? maxVal : minVal, count: 1 };
    }

    // Average the peaks of the cycles (squats)
    const averagePeak = peaks.reduce((sum, p) => sum + p, 0) / peaks.length;

    return { value: averagePeak, count: peaks.length };
}


// ─── Main Scoring Function ───────────────────────────────────────────────────

/**
 * Calculate FMS Deep Squat scores for a session.
 *
 * @param {Object[]} sagittalFrames - Frame data from squat_sagittal measurement
 * @param {Object[]} frontalFrames  - Frame data from squat_frontal measurement
 * @returns {Object} Scoring breakdown and total
 *
 * Return shape:
 * {
 *   sagittal: [
 *     { id, label, extractedValue, score, thresholds },
 *     ...
 *   ],
 *   frontal: [
 *     { id, label, extractedValue, score, thresholds },
 *     ...
 *   ],
 *   sagittalTotal: <number>,
 *   frontalTotal: <number>,
 *   totalScore: <number>,
 *   maxPossible: <number>,
 *   hasSagittalData: <boolean>,
 *   hasFrontalData: <boolean>,
 * }
 */
function calculateFmsScore(sagittalFrames = [], frontalFrames = []) {
    const result = {
        sagittal: [],
        frontal: [],
        sagittalTotal: 0,
        frontalTotal: 0,
        totalScore: 0,
        maxPossible: 0,
        hasSagittalData: sagittalFrames.length > 0,
        hasFrontalData: frontalFrames.length > 0,
        squatCount: 0,
    };

    let maxCycles = 0;

    // ── Score sagittal criteria ──────────────────────────────────────────
    for (const criterion of SAGITTAL_CRITERIA) {
        const extracted = extractAveragePeak(sagittalFrames, criterion.field);
        let rawValue = null;

        if (extracted !== null) {
            rawValue = extracted.value;
            if (extracted.count > maxCycles) maxCycles = extracted.count;
        }

        let score = null;
        if (rawValue !== null) {
            score = criterion.scoreFn(rawValue);
        }

        const entry = {
            id: criterion.id,
            label: criterion.label,
            field: criterion.field,
            extractedValue: rawValue,
            score,
            thresholds: criterion.thresholds,
        };

        result.sagittal.push(entry);
        if (score !== null) {
            result.sagittalTotal += score;
            result.maxPossible += 3;
        }
    }

    // ── Score frontal criteria ───────────────────────────────────────────
    for (const criterion of FRONTAL_CRITERIA) {
        let rawValue = null;

        if (criterion.fields) {
            // Bilateral: score each side, take the LOWEST score (FMS rule)
            const values = criterion.fields.map((f) =>
                extractAveragePeak(frontalFrames, f)
            );

            const validValues = values.filter((v) => v !== null);
            if (validValues.length > 0) {
                // Use the worst side (lowest alignment → highest valgus)
                rawValue = Math.min(...validValues.map(v => v.value));

                const localMaxCycles = Math.max(...validValues.map(v => v.count));
                if (localMaxCycles > maxCycles) maxCycles = localMaxCycles;
            }
        } else {
            const extracted = extractAveragePeak(frontalFrames, criterion.field);
            if (extracted !== null) {
                rawValue = extracted.value;
                if (extracted.count > maxCycles) maxCycles = extracted.count;
            }
        }

        let score = null;
        if (rawValue !== null) {
            score = criterion.scoreFn(rawValue);
        }

        const entry = {
            id: criterion.id,
            label: criterion.label,
            field: criterion.fields ? criterion.fields.join(", ") : criterion.field,
            extractedValue: rawValue,
            score,
            thresholds: criterion.thresholds,
        };

        result.frontal.push(entry);
        if (score !== null) {
            result.frontalTotal += score;
            result.maxPossible += 3;
        }
    }

    result.totalScore = result.sagittalTotal + result.frontalTotal;
    result.squatCount = maxCycles;

    return result;
}


module.exports = { calculateFmsScore, SAGITTAL_CRITERIA, FRONTAL_CRITERIA };
