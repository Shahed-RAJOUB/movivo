import React from "react";
import Card from "../shared/Card";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Cell
} from "recharts";

// Optimal values based on FMS criteria (Score 3 thresholds)
const OPTIMAL_THRESHOLDS = {
  knee_flexion: { target: 60, label: "Knie-Flexion (°)", unit: "°", direction: "lower_is_better" },
  hip_flexion: { target: 70, label: "Hüft-Flexion (°)", unit: "°", direction: "lower_is_better" },
  ankle_dorsiflexion: { target: 30, label: "Dorsalflexion (°)", unit: "°", direction: "lower_is_better" },
  trunk_forward_lean: { target: 15, label: "Trunk-Vorneigung (°)", unit: "°", direction: "lower_is_better" },
  knee_valgus: { target: 5, label: "Knie-Valgus (°)", unit: "°", direction: "lower_is_better" },
};

function getAverageOfProminentPeaks(data, key, mode) {
  const values = data.map(d => d[key]).filter(v => v !== null && v !== undefined);
  if (values.length === 0) return 0;
  
  const maxVal = Math.max(...values);
  const minVal = Math.min(...values);
  if (maxVal === minVal) return maxVal;
  
  const range = maxVal - minVal;
  const threshold = mode === 'max' ? maxVal - range * 0.4 : minVal + range * 0.4;
  const windowSize = 15;
  const peaks = [];
  
  for (let i = 0; i < values.length; i++) {
    const val = values[i];
    if ((mode === 'max' && val < threshold) || (mode === 'min' && val > threshold)) continue;
    
    const start = Math.max(0, i - windowSize);
    const end = Math.min(values.length - 1, i + windowSize);
    let isExtremum = true;
    for (let j = start; j <= end; j++) {
      if (i === j) continue;
      if ((mode === 'max' && values[j] > val) || (mode === 'min' && values[j] < val)) {
        isExtremum = false; break;
      }
    }
    if (isExtremum) {
      peaks.push(val);
      i += windowSize;
    }
  }
  
  if (peaks.length === 0) return mode === 'max' ? Math.round(maxVal) : Math.round(minVal);
  return Math.round(peaks.reduce((a,b)=>a+b,0)/peaks.length);
}

export default function PatientRom({ history }) {
  if (!history || history.length === 0) {
    return (
      <Card className="flex flex-col items-center justify-center py-20 text-center">
        <div className="text-lg font-semibold text-[#3d3129] mb-1">Keine ROM Daten verfügbar</div>
        <div className="text-sm text-[#b0a49a] max-w-xs">Es gibt keine aufgezeichneten Assessments für diesen Patienten.</div>
      </Card>
    );
  }

  // Extract tabular data for all sessions
  const tableData = history.map(session => {
    const d = new Date(session._time);
    const dateStr = d.toLocaleDateString("de-DE", { day: '2-digit', month: '2-digit', year: 'numeric' });

    let kf = "-", hf = "-", ad = "-", tl = "-", kv = "-";

    if (session.sagittalFrames && session.sagittalFrames.length > 0) {
      const sagData = session.sagittalFrames.map(f => ({
        kneeFlexion: f.knee_angle ? parseFloat(f.knee_angle) : null,
        hipFlexion: f.hip_angle ? parseFloat(f.hip_angle) : null,
        ankleAngle: f.ankle_angle ? parseFloat(f.ankle_angle) : null,
        trunkLean: f.trunk_lean_angle ? Math.abs(parseFloat(f.trunk_lean_angle)) : null,
      }));
      kf = getAverageOfProminentPeaks(sagData, 'kneeFlexion', 'min');
      hf = getAverageOfProminentPeaks(sagData, 'hipFlexion', 'min');
      ad = getAverageOfProminentPeaks(sagData, 'ankleAngle', 'min');
      tl = getAverageOfProminentPeaks(sagData, 'trunkLean', 'max');
    }

    if (session.frontalFrames && session.frontalFrames.length > 0) {
      const froData = session.frontalFrames.map(f => {
        const lAlign = f.left_alignment ? 100 - parseFloat(f.left_alignment) : null;
        const rAlign = f.right_alignment ? 100 - parseFloat(f.right_alignment) : null;
        const maxValgus = (lAlign !== null && rAlign !== null) ? Math.max(lAlign, rAlign) : null;
        return { valgus: maxValgus };
      });
      kv = getAverageOfProminentPeaks(froData, 'valgus', 'max');
    }

    return {
      date: dateStr,
      kf, hf, ad, tl, kv
    };
  });

  // Prepare Butterfly Chart Data for the LATEST session
  const latestSession = tableData[0];
  const chartData = Object.entries(OPTIMAL_THRESHOLDS).map(([key, config]) => {
    let rawValue = 0;
    if (key === 'knee_flexion') rawValue = latestSession.kf;
    if (key === 'hip_flexion') rawValue = latestSession.hf;
    if (key === 'ankle_dorsiflexion') rawValue = latestSession.ad;
    if (key === 'trunk_forward_lean') rawValue = latestSession.tl;
    if (key === 'knee_valgus') rawValue = latestSession.kv;

    const value = rawValue !== "-" ? rawValue : 0;

    const isGood = config.direction === "lower_is_better"
      ? value <= config.target
      : value >= config.target;

    return {
      name: config.label,
      value,
      target: config.target,
      isGood
    };
  });

  return (
    <div className="flex flex-col gap-10">

      {/* ─── AVERAGE PEAKS CHART (LATEST SESSION) ─── */}
      <Card title={`ROM Peak-Durchschnittswerte (Letzte Session: ${latestSession.date})`}>
        <div className="text-sm text-[#b0a49a] mb-6">
          Dieser Graph zeigt die durchschnittlichen Peak-Winkel (z.B. der tiefste Punkt im Squat) der letzten Session im Vergleich zu den FMS-Schwellenwerten.
        </div>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              layout="vertical"
              data={chartData}
              margin={{ top: 5, right: 30, left: 40, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={true} stroke="#f5f0ea" />
              <XAxis type="number" tick={{ fill: '#b0a49a', fontSize: 12 }} />
              <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fill: '#3d3129', fontSize: 12, fontWeight: 500 }} width={180} />
              <Tooltip
                cursor={{ fill: '#faf5f0' }}
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    return (
                      <div className="bg-white border border-[#f0e8e0] p-3 rounded-xl shadow-lg">
                        <p className="text-sm font-bold text-[#3d3129] mb-1">{data.name}</p>
                        <p className="text-xs text-[#b0a49a]">Gemessen (Ø Peak): <span className="text-[#3d3129] font-semibold">{data.value}°</span></p>
                        <p className="text-xs text-[#b0a49a]">Zielwert: <span className="text-[#3d3129] font-semibold">{data.direction === "lower_is_better" ? "≤ " : "≥ "}{data.target}°</span></p>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={24}>
                {chartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.isGood ? "#8cb369" : "#E8594F"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* ─── ROM TABLE ─── */}
      <Card title="Range of Motion (ROM) Verlauf">
        <div className="overflow-x-auto mt-4">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b-2 border-[#f0e8e0] text-[#b0a49a]">
                <th className="pb-3 font-semibold uppercase tracking-wider text-xs">Datum</th>
                <th className="pb-3 font-semibold uppercase tracking-wider text-xs text-right">Knie-Flexion</th>
                <th className="pb-3 font-semibold uppercase tracking-wider text-xs text-right">Hüft-Flexion</th>
                <th className="pb-3 font-semibold uppercase tracking-wider text-xs text-right">Dorsalflexion</th>
                <th className="pb-3 font-semibold uppercase tracking-wider text-xs text-right">Trunk-Vorneigung</th>
                <th className="pb-3 font-semibold uppercase tracking-wider text-xs text-right">Knie-Valgus</th>
              </tr>
            </thead>
            <tbody className="text-[#3d3129]">
              {tableData.map((row, i) => (
                <tr key={i} className="border-b border-[#f5f0ea] hover:bg-[#fafaf9] transition-colors">
                  <td className="py-3 font-medium">{row.date}</td>
                  <td className="py-3 text-right">{row.kf}°</td>
                  <td className="py-3 text-right">{row.hf}°</td>
                  <td className="py-3 text-right">{row.ad}°</td>
                  <td className="py-3 text-right">{row.tl}°</td>
                  <td className="py-3 text-right">{row.kv}°</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

    </div>
  );
}
