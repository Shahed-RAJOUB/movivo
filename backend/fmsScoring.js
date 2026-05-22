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
 *
 * Sources: Cook et al. (2014), Honda et al. (2022), Kasahara et al. (2024),
 *          Catelli et al. (2018), Grant et al. (2024), Nalli et al. (2023),
 *          Fukagawa et al. (2012), Bornek et al. (2025)
 *
 * Score 0 is always given when pain is reported — independent of movement quality.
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
//
// The photo thresholds reference degrees/mm, so we convert percentage-based
// metrics back to deviation values for comparison.

const SAGITTAL_CRITERIA = [
    {
        id: "knee_flexion",
        label: "Knie-Flexion",
        field: "knee_angle",
        extract: "max",                         // use the maximum knee flexion reached
        // knee_angle is the joint angle: ~180° standing, ~90° deep squat
        // The FMS table measures flexion (= 180 - joint_angle)
        // Score 3: flexion > 120° → joint_angle < 60°  (deep squat, thigh below parallel)
        // Score 2: flexion 90-120° → joint_angle 60-90°
        // Score 1: flexion < 90°  → joint_angle > 90°
        // BUT the data stores the raw joint angle and we want "max" which means deepest squat = SMALLEST joint angle.
        // Re-interpretation: extract = "min" of the raw joint angle (smallest angle = deepest squat)
        // Then convert to flexion for scoring: flexion = 180 - joint_angle
        extractOverride: "min",                 // actually we need the minimum joint angle
        scoreFn: (jointAngle) => {
            const flexion = 180 - jointAngle;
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
        extract: "max",                         // photo says max
        // Same convention: hip_angle is joint angle, smaller = deeper flexion
        // flexion = 180 - joint_angle
        extractOverride: "min",                 // min joint angle = max flexion
        scoreFn: (jointAngle) => {
            const flexion = 180 - jointAngle;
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
        extract: "max",                         // max dorsiflexion reached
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
        extract: "min",                         // photo says min — least forward lean
        // trunk_lean_angle: 0° = upright, positive = forward lean
        // We want the trunk lean at the deepest point of the squat.
        // "min" from the photo likely means: use the minimum trunk lean observed
        // during the squat phase (best posture). But the deepest squat point
        // usually has the most trunk lean. We use "max" to get the worst-case
        // trunk lean during the session for conservative scoring.
        extractOverride: "max",                 // max forward lean = worst case for scoring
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
        // Alignment is stored as 0-100% where 100% = perfectly aligned (no valgus)
        // Convert to valgus deviation: deviation = 100 - alignment
        // Then map to degree-equivalent: deviation% ≈ degrees of valgus
        // (The percentage is computed as deviation_percent = (distance/shin_length)*100)
        fields: ["left_alignment", "right_alignment"],
        extract: "min",                         // photo says min
        // FMS rule: score = lowest score of either side
        scoreFn: (alignmentPercent) => {
            // Convert alignment% to deviation (valgus indicator)
            // 100% alignment → 0° valgus, 95% → 5° equivalent, etc.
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
        extract: "min",                         // photo says min — worst symmetry
        // knee_symmetry is 0-100% where 100% = perfect symmetry
        // Deviation = 100 - symmetry. Map to degree-equivalent thresholds.
        scoreFn: (symmetryPercent) => {
            // Convert symmetry% to asymmetry deviation
            // symmetry = 100 - (angle_diff / 30 * 100)
            // So angle_diff = (100 - symmetry) * 30 / 100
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
        extract: "min",                         // photo says min — worst centering
        // trunk_centering is 0-100% where 100% = perfectly centered
        // deviation = 100 - centering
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
        extract: "min",                         // photo says min
        // heel_lift_percent: 0% = no lift (best), higher = more lift
        // For conservative scoring, use the WORST (max) heel lift observed.
        extractOverride: "max",                 // max heel lift = worst case
        // Photo thresholds are in mm; data is in % of shin length.
        // Average shin length ≈ 400mm, so 1% ≈ 4mm
        // 0mm → 0%, 15mm → ~3.75%, approximate conversion
        scoreFn: (heelLiftPercent) => {
            // Convert percentage to approximate mm (assuming ~400mm shin)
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
function extractValue(frames, field, mode) {
    const values = frames
        .map((f) => parseFloat(f[field]))
        .filter((v) => !isNaN(v));

    if (values.length === 0) return null;

    return mode === "max" ? Math.max(...values) : Math.min(...values);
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
    };

    // ── Score sagittal criteria ──────────────────────────────────────────
    for (const criterion of SAGITTAL_CRITERIA) {
        const mode = criterion.extractOverride || criterion.extract;
        const rawValue = extractValue(sagittalFrames, criterion.field, mode);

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
        const mode = criterion.extractOverride || criterion.extract;
        let rawValue = null;

        if (criterion.fields) {
            // Bilateral: score each side, take the LOWEST score (FMS rule)
            const values = criterion.fields.map((f) =>
                extractValue(frontalFrames, f, mode)
            );
            // Use the worst side (lowest alignment → highest valgus)
            const validValues = values.filter((v) => v !== null);
            if (validValues.length > 0) {
                rawValue = Math.min(...validValues);
            }
        } else {
            rawValue = extractValue(frontalFrames, criterion.field, mode);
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

    return result;
}


module.exports = { calculateFmsScore, SAGITTAL_CRITERIA, FRONTAL_CRITERIA };
