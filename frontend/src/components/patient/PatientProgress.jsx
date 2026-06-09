import React from "react";
import Card from "../shared/Card";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from "recharts";

export default function PatientProgress({ history }) {
  if (!history || history.length === 0) {
    return (
      <Card className="flex flex-col items-center justify-center py-20 text-center">
        <div className="text-lg font-semibold text-[#3d3129] mb-1">Keine Daten verfügbar</div>
        <div className="text-sm text-[#b0a49a] max-w-xs">Führen Sie zuerst Assessments durch, um den Fortschritt zu sehen.</div>
      </Card>
    );
  }

  const progressData = [...history].reverse().map((session, index, arr) => {
    const d = new Date(session._time);
    const dateStr = d.toLocaleDateString("de-DE", { day: '2-digit', month: '2-digit' });

    let kneeFlexion = null, hipFlexion = null, valgus = null, symmetry = null;

    if (session.details) {
      const kf = session.details.sagittal?.find(c => c.id === "knee_flexion");
      if (kf && kf.extractedValue !== null) kneeFlexion = Math.round(kf.extractedValue);

      const hf = session.details.sagittal?.find(c => c.id === "hip_flexion");
      if (hf && hf.extractedValue !== null) hipFlexion = Math.round(hf.extractedValue);

      const kv = session.details.frontal?.find(c => c.id === "knee_valgus");
      if (kv && kv.extractedValue !== null) valgus = Math.round(kv.extractedValue);

      const sym = session.details.frontal?.find(c => c.id === "lr_knee_asymmetry");
      if (sym && sym.extractedValue !== null) symmetry = Math.round(sym.extractedValue);
    }

    return {
      date: dateStr,
      score: session.fms_score,
      prevScore: index > 0 ? arr[index - 1].fms_score : null,
      kneeFlexion,
      hipFlexion,
      valgus,
      symmetry
    };
  });

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      const isScoreChart = payload.length === 1 && payload[0].name === "FMS Score";

      return (
        <div className="bg-white border border-[#f0e8e0] p-3 rounded-xl shadow-lg">
          <p className="text-xs text-[#b0a49a] font-semibold mb-2">{label}</p>

          {payload.map((entry, index) => (
            <p key={index} style={{ color: entry.color }} className="text-sm font-medium">
              {isScoreChart ? "Aktueller FMS Score" : entry.name}: {entry.value}
            </p>
          ))}

          {isScoreChart && data.prevScore !== null && (
            <div className="mt-2 pt-2 border-t border-[#f0e8e0]">
              <p className="text-xs text-[#b0a49a] font-medium">
                Letzter FMS Score: {data.prevScore}
              </p>
              {data.score !== data.prevScore && (
                <p className={`text-xs font-bold mt-0.5 ${data.score > data.prevScore ? "text-green-500" : "text-red-500"}`}>
                  {data.score > data.prevScore ? "↗ Verbesserung" : "↘ Verschlechterung"} ({data.score > data.prevScore ? '+' : ''}{data.score - data.prevScore})
                </p>
              )}
            </div>
          )}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="flex flex-col gap-10">
      <Card title="Gesamtscore Verlauf">
        <div className="h-64 mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={progressData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f0ea" />
              <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: '#b0a49a', fontSize: 12 }} dy={10} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: '#b0a49a', fontSize: 12 }} />
              <Tooltip content={<CustomTooltip />} />
              <Line type="monotone" name="FMS Score" dataKey="score" stroke="#E8594F" strokeWidth={3} dot={{ r: 5, fill: '#E8594F' }} activeDot={{ r: 7 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-8">
        <Card title="Squat Tiefe (Flexion)">
          <div className="text-xs text-[#b0a49a] mb-4">Niedrigere Werte = Tieferer Squat</div>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={progressData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f0ea" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: '#b0a49a', fontSize: 10 }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#b0a49a', fontSize: 10 }} />
                <Tooltip content={<CustomTooltip />} />
                <Line type="monotone" name="Knie Flexion (°)" dataKey="kneeFlexion" stroke="#3d3129" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                <Line type="monotone" name="Hüft Flexion (°)" dataKey="hipFlexion" stroke="#b0a49a" strokeWidth={2} dot={{ r: 3 }} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Knie-Stabilität">
          <div className="text-xs text-[#b0a49a] mb-4">Niedriger Valgus & hohe Symmetrie sind besser</div>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={progressData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f0ea" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: '#b0a49a', fontSize: 10 }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#b0a49a', fontSize: 10 }} />
                <Tooltip content={<CustomTooltip />} />
                <Line type="monotone" name="Knie-Valgus (°)" dataKey="valgus" stroke="#E8594F" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                <Line type="monotone" name="Symmetrie (%)" dataKey="symmetry" stroke="#8cb369" strokeWidth={2} dot={{ r: 3 }} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  );
}
