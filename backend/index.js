const express = require("express");
const cors = require("cors");
const { InfluxDB } = require("@influxdata/influxdb-client");
const { calculateFmsScore } = require("./fmsScoring");

const app = express();
app.use(cors()); // Allow React frontend to call this API
app.use(express.json());

// InfluxDB client — reads from env vars set in docker-compose.yml
const client = new InfluxDB({
    url: process.env.INFLUX_URL,
    token: process.env.INFLUX_TOKEN,
});

const queryApi = client.getQueryApi(process.env.INFLUX_ORG);

// GET /api/data — query the last 1 hour of data from your bucket
// GET /api/history/:patientName — query unique squat sessions for a specific patient
app.get("/api/history/:patientName", async (req, res) => {
    const { patientName } = req.params;
    const bucket = process.env.INFLUX_BUCKET;

    // Flux query:
    // 1. Filter by patient_name tag
    // 2. Group by session_id to isolate unique sessions
    // 3. Take the 'last' point of each session (contains final stats and video filename)
    // 4. Pivot fields into columns for easier consumption
    const fluxQuery = `
    from(bucket: "${bucket}")
      |> range(start: -30d) 
      |> filter(fn: (r) => r["_measurement"] == "squat_session")
      |> filter(fn: (r) => r["patient_name"] == "${patientName}")
      |> filter(fn: (r) => r["_field"] == "squat_count" or r["_field"] == "max_angle" or r["_field"] == "video_url")
      |> group(columns: ["session_id", "_field"])
      |> last()
      |> map(fn: (r) => ({ r with _value: string(v: r["_value"]) }))
      |> group(columns: ["session_id"])
      |> pivot(rowKey:["session_id", "_time"], columnKey: ["_field"], valueColumn: "_value")
      |> group()
      |> sort(columns: ["_time"], desc: true)
    `;

    const sessions = [];

    try {
        await new Promise((resolve, reject) => {
            queryApi.queryRows(fluxQuery, {
                next(row, tableMeta) {
                    sessions.push(tableMeta.toObject(row));
                },
                error: reject,
                complete: resolve,
            });
        });

        // Helper to run a flux query and collect rows
        const runQuery = (query) => {
            const rows = [];
            return new Promise((resolve, reject) => {
                queryApi.queryRows(query, {
                    next(row, tableMeta) { rows.push(tableMeta.toObject(row)); },
                    error: reject,
                    complete: () => resolve(rows),
                });
            });
        };

        // For each session, compute real FMS score from frame data
        const enrichedSessions = await Promise.all(sessions.map(async (session) => {
            try {
                const sid = session.session_id;
                const sagittalQ = `
                from(bucket: "${bucket}")
                  |> range(start: -30d)
                  |> filter(fn: (r) => r["_measurement"] == "squat_sagittal")
                  |> filter(fn: (r) => r["patient_name"] == "${patientName}")
                  |> filter(fn: (r) => r["session_id"] == "${sid}")
                  |> group(columns: ["rep_number", "_field"])
                  |> pivot(rowKey:["_time"], columnKey: ["_field"], valueColumn: "_value")
                  |> group()
                  |> sort(columns: ["_time"])
                `;
                const frontalQ = `
                from(bucket: "${bucket}")
                  |> range(start: -30d)
                  |> filter(fn: (r) => r["_measurement"] == "squat_frontal")
                  |> filter(fn: (r) => r["patient_name"] == "${patientName}")
                  |> filter(fn: (r) => r["session_id"] == "${sid}")
                  |> group(columns: ["rep_number", "_field"])
                  |> pivot(rowKey:["_time"], columnKey: ["_field"], valueColumn: "_value")
                  |> group()
                  |> sort(columns: ["_time"])
                `;
                const [sagFrames, froFrames] = await Promise.all([
                    runQuery(sagittalQ),
                    runQuery(frontalQ),
                ]);
                const scoring = calculateFmsScore(sagFrames, froFrames);
                return {
                    ...session,
                    fms_score: scoring.totalScore,
                    fms_max: scoring.maxPossible,
                    squat_count: session.squat_count,
                    details: {
                        sagittal: scoring.sagittal,
                        frontal: scoring.frontal
                    },
                    sagittalFrames: sagFrames,
                    frontalFrames: froFrames
                };
            } catch (e) {
                console.error(`FMS scoring failed for session ${session.session_id}:`, e);
                return { ...session, fms_score: null, fms_max: null, details: null };
            }
        }));

        // Debug: print session data to console
        console.log(`\n========== HISTORY: ${patientName} — ${enrichedSessions.length} session(s) ==========`);
        enrichedSessions.forEach((s, i) => {
            console.log(`\n--- Session ${i + 1}: ${s.session_id} ---`);
            console.log(`  Time:        ${s._time}`);
            console.log(`  View Mode:   ${s.view_mode || 'N/A'}`);
            console.log(`  Squat Count: ${s.squat_count}`);
            console.log(`  Max Angle:   ${s.max_angle}`);
            console.log(`  Video URL:   ${s.video_url || 'none'}`);
            console.log(`  FMS Score:   ${s.fms_score} / ${s.fms_max}`);
        });
        console.log(`====================================================\n`);

        res.json(enrichedSessions);
    } catch (err) {
        console.error("History query failed:", err);
        res.status(500).json({ error: "Failed to fetch patient history" });
    }
});

// GET /api/session-details/:patientName/:sessionId — return ALL data for a specific session
// Queries all measurements (squat_session, squat_sagittal, squat_frontal) and returns
// summary info plus every frame-by-frame data point.
app.get("/api/session-details/:patientName/:sessionId", async (req, res) => {
    const { patientName, sessionId } = req.params;
    const bucket = process.env.INFLUX_BUCKET;

    // Query 1: Session summary (squat_session)
    const summaryQuery = `
    from(bucket: "${bucket}")
      |> range(start: -30d)
      |> filter(fn: (r) => r["_measurement"] == "squat_session")
      |> filter(fn: (r) => r["patient_name"] == "${patientName}")
      |> filter(fn: (r) => r["session_id"] == "${sessionId}")
      |> group(columns: ["session_id", "_field"])
      |> last()
      |> map(fn: (r) => ({ r with _value: string(v: r["_value"]) }))
      |> group(columns: ["session_id"])
      |> pivot(rowKey:["session_id", "_time"], columnKey: ["_field"], valueColumn: "_value")
      |> group()
    `;

    // Query 2: Sagittal frame data (squat_sagittal)
    const sagittalQuery = `
    from(bucket: "${bucket}")
      |> range(start: -30d)
      |> filter(fn: (r) => r["_measurement"] == "squat_sagittal")
      |> filter(fn: (r) => r["patient_name"] == "${patientName}")
      |> filter(fn: (r) => r["session_id"] == "${sessionId}")
      |> group(columns: ["rep_number", "_field"])
      |> pivot(rowKey:["_time"], columnKey: ["_field"], valueColumn: "_value")
      |> group()
      |> sort(columns: ["_time"])
    `;

    // Query 3: Frontal frame data (squat_frontal)
    const frontalQuery = `
    from(bucket: "${bucket}")
      |> range(start: -30d)
      |> filter(fn: (r) => r["_measurement"] == "squat_frontal")
      |> filter(fn: (r) => r["patient_name"] == "${patientName}")
      |> filter(fn: (r) => r["session_id"] == "${sessionId}")
      |> group(columns: ["rep_number", "_field"])
      |> pivot(rowKey:["_time"], columnKey: ["_field"], valueColumn: "_value")
      |> group()
      |> sort(columns: ["_time"])
    `;

    // Helper to run a flux query and collect rows
    const runQuery = (query) => {
        const rows = [];
        return new Promise((resolve, reject) => {
            queryApi.queryRows(query, {
                next(row, tableMeta) {
                    rows.push(tableMeta.toObject(row));
                },
                error: reject,
                complete: () => resolve(rows),
            });
        });
    };

    try {
        const [summary, sagittalFrames, frontalFrames] = await Promise.all([
            runQuery(summaryQuery),
            runQuery(sagittalQuery),
            runQuery(frontalQuery),
        ]);

        res.json({
            summary: summary[0] || null,
            sagittal: sagittalFrames,
            frontal: frontalFrames,
        });
    } catch (err) {
        console.error("Session detail query failed:", err);
        res.status(500).json({ error: "Failed to fetch session details" });
    }
});

// GET /api/fms-score/:patientName/:sessionId — compute FMS score from session frame data
// Fetches sagittal + frontal frame data, runs it through the scoring module,
// and returns a detailed score breakdown.
app.get("/api/fms-score/:patientName/:sessionId", async (req, res) => {
    const { patientName, sessionId } = req.params;
    const bucket = process.env.INFLUX_BUCKET;

    // Sagittal frame data
    const sagittalQuery = `
    from(bucket: "${bucket}")
      |> range(start: -30d)
      |> filter(fn: (r) => r["_measurement"] == "squat_sagittal")
      |> filter(fn: (r) => r["patient_name"] == "${patientName}")
      |> filter(fn: (r) => r["session_id"] == "${sessionId}")
      |> group(columns: ["rep_number", "_field"])
      |> pivot(rowKey:["_time"], columnKey: ["_field"], valueColumn: "_value")
      |> group()
      |> sort(columns: ["_time"])
    `;

    // Frontal frame data
    const frontalQuery = `
    from(bucket: "${bucket}")
      |> range(start: -30d)
      |> filter(fn: (r) => r["_measurement"] == "squat_frontal")
      |> filter(fn: (r) => r["patient_name"] == "${patientName}")
      |> filter(fn: (r) => r["session_id"] == "${sessionId}")
      |> group(columns: ["rep_number", "_field"])
      |> pivot(rowKey:["_time"], columnKey: ["_field"], valueColumn: "_value")
      |> group()
      |> sort(columns: ["_time"])
    `;

    const runQuery = (query) => {
        const rows = [];
        return new Promise((resolve, reject) => {
            queryApi.queryRows(query, {
                next(row, tableMeta) {
                    rows.push(tableMeta.toObject(row));
                },
                error: reject,
                complete: () => resolve(rows),
            });
        });
    };

    try {
        const [sagittalFrames, frontalFrames] = await Promise.all([
            runQuery(sagittalQuery),
            runQuery(frontalQuery),
        ]);

        const scoring = calculateFmsScore(sagittalFrames, frontalFrames);

        res.json({
            patientName,
            sessionId,
            sagittalFrameCount: sagittalFrames.length,
            frontalFrameCount: frontalFrames.length,
            ...scoring,
        });
    } catch (err) {
        console.error("FMS score calculation failed:", err);
        res.status(500).json({ error: "Failed to calculate FMS score" });
    }
});

app.get("/api/data", async (req, res) => {
    const bucket = process.env.INFLUX_BUCKET;

    // Flux query — adjust measurement/field to match your data
    const fluxQuery = `
    from(bucket: "${bucket}")
      |> range(start: -1h)
      |> filter(fn: (r) => r._measurement == "your_measurement")
      |> filter(fn: (r) => r._field == "your_field")
  `;

    const rows = [];

    try {
        await new Promise((resolve, reject) => {
            queryApi.queryRows(fluxQuery, {
                next(row, tableMeta) {
                    const obj = tableMeta.toObject(row);
                    rows.push({ time: obj._time, value: obj._value });
                },
                error: reject,
                complete: resolve,
            });
        });

        res.json(rows);
    } catch (err) {
        console.error("InfluxDB query failed:", err);
        res.status(500).json({ error: "Query failed" });
    }
});

app.listen(4000, () => console.log("Backend running on port 4000"));