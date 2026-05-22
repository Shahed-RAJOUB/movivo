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
  knee_flexion: { target: 120, label: "Knie-Flexion (°)", unit: "°", direction: "higher_is_better" },
  hip_flexion: { target: 110, label: "Hüft-Flexion (°)", unit: "°", direction: "higher_is_better" },
  ankle_dorsiflexion: { target: 30, label: "Dorsalflexion (°)", unit: "°", direction: "higher_is_better" },
  trunk_forward_lean: { target: 0, label: "Trunk-Vorneigung (°)", unit: "°", direction: "lower_is_better" },
  knee_valgus: { target: 0, label: "Knie-Valgus (°)", unit: "°", direction: "lower_is_better" },
};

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
    
    if (session.details) {
      // Sagittal
      const kfRaw = session.details.sagittal?.find(c => c.id === "knee_flexion")?.extractedValue;
      if (kfRaw !== null && kfRaw !== undefined) kf = Math.round(180 - kfRaw);

      const hfRaw = session.details.sagittal?.find(c => c.id === "hip_flexion")?.extractedValue;
      if (hfRaw !== null && hfRaw !== undefined) hf = Math.round(180 - hfRaw);

      const adRaw = session.details.sagittal?.find(c => c.id === "ankle_dorsiflexion")?.extractedValue;
      if (adRaw !== null && adRaw !== undefined) ad = Math.round(adRaw);

      const tlRaw = session.details.sagittal?.find(c => c.id === "trunk_forward_lean")?.extractedValue;
      if (tlRaw !== null && tlRaw !== undefined) tl = Math.round(Math.abs(tlRaw));

      // Frontal
      const kvRaw = session.details.frontal?.find(c => c.id === "knee_valgus")?.extractedValue;
      if (kvRaw !== null && kvRaw !== undefined) kv = Math.round(100 - kvRaw);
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
    
    // Difference from optimal. 
    // If higher is better (flexion): difference = value - target. (e.g. 100 - 120 = -20)
    // If lower is better (lean/valgus): difference = target - value. (e.g. 0 - 15 = -15)
    // Negative difference means it falls short of optimal.
    const diff = config.direction === "higher_is_better" 
      ? value - config.target 
      : config.target - value;

    return {
      name: config.label,
      value,
      target: config.target,
      diff,
      isGood: diff >= 0
    };
  });

  return (
    <div className="flex flex-col gap-10">
      
      {/* ─── BUTTERFLY CHART (LATEST SESSION) ─── */}
      <Card title={`ROM Abweichung vom Optimum (Letzte Session: ${latestSession.date})`}>
        <div className="text-sm text-[#b0a49a] mb-6">
          Dieser Graph zeigt die Differenz zwischen den gemessenen Winkeln und den optimalen FMS Score 3 Schwellenwerten. Balken nach links (rot) deuten auf ein Defizit hin.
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
                cursor={{fill: '#faf5f0'}}
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    return (
                      <div className="bg-white border border-[#f0e8e0] p-3 rounded-xl shadow-lg">
                        <p className="text-sm font-bold text-[#3d3129] mb-1">{data.name}</p>
                        <p className="text-xs text-[#b0a49a]">Gemessen: <span className="text-[#3d3129] font-semibold">{data.value}°</span></p>
                        <p className="text-xs text-[#b0a49a]">Optimum: <span className="text-[#3d3129] font-semibold">{data.target}°</span></p>
                        <p className={`text-xs font-semibold mt-1 ${data.isGood ? 'text-green-600' : 'text-red-500'}`}>
                          Abweichung: {data.diff > 0 ? '+' : ''}{data.diff}°
                        </p>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <ReferenceLine x={0} stroke="#b0a49a" strokeWidth={2} />
              <Bar dataKey="diff" radius={[0, 4, 4, 0]} barSize={24}>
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
