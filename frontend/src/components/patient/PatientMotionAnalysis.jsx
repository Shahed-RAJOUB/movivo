import React from "react";
import Card from "../shared/Card";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from "recharts";

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white border border-[#f0e8e0] p-3 rounded-xl shadow-lg">
        <p className="text-xs text-[#b0a49a] font-semibold mb-2">Zeit: {label}s</p>
        {payload.map((entry, index) => (
          <p key={index} style={{ color: entry.color }} className="text-sm font-medium">
            {entry.name}: {entry.value}°
          </p>
        ))}
      </div>
    );
  }
  return null;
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

// Component for rendering a Sagittal Graph
function SagittalGraph({ frames, title }) {
  if (!frames || frames.length === 0) return null;

  const startTime = frames.length > 0 ? new Date(frames[0]._time).getTime() : 0;

  const chartData = frames.map((frame, i) => {
    let timeInSeconds = 0;
    if (frame.frame_number) {
      timeInSeconds = (frame.frame_number / 30).toFixed(1);
    } else if (frame._time) {
      timeInSeconds = ((new Date(frame._time).getTime() - startTime) / 1000).toFixed(1);
    } else {
      timeInSeconds = (i * 0.1).toFixed(1);
    }
    
    const kneeFlexion = frame.knee_angle ? parseFloat(frame.knee_angle) : null;
    const hipFlexion = frame.hip_angle ? parseFloat(frame.hip_angle) : null;
    const ankleAngle = frame.ankle_angle ? parseFloat(frame.ankle_angle) : null;
    const trunkLean = frame.trunk_lean_angle ? Math.abs(parseFloat(frame.trunk_lean_angle)) : null;

    return {
      time: timeInSeconds,
      kneeFlexion: kneeFlexion ? Math.round(kneeFlexion) : null,
      hipFlexion: hipFlexion ? Math.round(hipFlexion) : null,
      ankleAngle: ankleAngle ? Math.round(ankleAngle) : null,
      trunkLean: trunkLean ? Math.round(trunkLean) : null,
    };
  });

  const avgKnee = getAverageOfProminentPeaks(chartData, 'kneeFlexion', 'min');
  const avgHip = getAverageOfProminentPeaks(chartData, 'hipFlexion', 'min');
  const avgAnkle = getAverageOfProminentPeaks(chartData, 'ankleAngle', 'min');
  const avgTrunk = getAverageOfProminentPeaks(chartData, 'trunkLean', 'max');

  return (
    <Card title={title}>
      <div className="h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 20, right: 20, left: -20, bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f0ea" />
            <XAxis dataKey="time" axisLine={false} tickLine={false} tick={{ fill: '#b0a49a', fontSize: 12 }} dy={10} label={{ value: "Zeit (s)", position: "bottom", fill: "#b0a49a", fontSize: 12 }} />
            <YAxis axisLine={false} tickLine={false} tick={{ fill: '#b0a49a', fontSize: 12 }} domain={['auto', 'auto']} />
            <Tooltip content={<CustomTooltip />} />
            <Legend verticalAlign="bottom" height={36} wrapperStyle={{ paddingTop: "20px" }} />
            <Line type="monotone" name="Knie-Flexion" dataKey="kneeFlexion" stroke="#3b82f6" strokeWidth={2} dot={false} activeDot={{ r: 6 }} />
            <Line type="monotone" name="Hüft-Flexion" dataKey="hipFlexion" stroke="#E8594F" strokeWidth={2} dot={false} activeDot={{ r: 6 }} />
            <Line type="monotone" name="Sprunggelenk" dataKey="ankleAngle" stroke="#10b981" strokeWidth={2} dot={false} activeDot={{ r: 6 }} />
            <Line type="monotone" name="Trunk-Vorneigung" dataKey="trunkLean" stroke="#8b5cf6" strokeWidth={2} dot={false} activeDot={{ r: 6 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="grid grid-cols-4 gap-4 mt-8">
        <div className="bg-[#faf5f0] p-4 rounded-xl text-center">
          <div className="text-xs text-[#b0a49a] mb-1">Knie (Ø Peak)</div>
          <div className="text-2xl font-bold text-[#3b82f6]">{avgKnee}°</div>
        </div>
        <div className="bg-[#faf5f0] p-4 rounded-xl text-center">
          <div className="text-xs text-[#b0a49a] mb-1">Hüfte (Ø Peak)</div>
          <div className="text-2xl font-bold text-[#E8594F]">{avgHip}°</div>
        </div>
        <div className="bg-[#faf5f0] p-4 rounded-xl text-center">
          <div className="text-xs text-[#b0a49a] mb-1">Sprunggelenk (Ø Peak)</div>
          <div className="text-2xl font-bold text-[#10b981]">{avgAnkle}°</div>
        </div>
        <div className="bg-[#faf5f0] p-4 rounded-xl text-center">
          <div className="text-xs text-[#b0a49a] mb-1">Trunk (Ø Max)</div>
          <div className="text-2xl font-bold text-[#8b5cf6]">{avgTrunk}°</div>
        </div>
      </div>
    </Card>
  );
}

// Component for rendering a Frontal Graph
function FrontalGraph({ frames, title }) {
  if (!frames || frames.length === 0) return null;

  const startTime = frames.length > 0 ? new Date(frames[0]._time).getTime() : 0;

  const chartData = frames.map((frame, i) => {
    let timeInSeconds = 0;
    if (frame.frame_number) {
      timeInSeconds = (frame.frame_number / 30).toFixed(1);
    } else if (frame._time) {
      timeInSeconds = ((new Date(frame._time).getTime() - startTime) / 1000).toFixed(1);
    } else {
      timeInSeconds = (i * 0.1).toFixed(1);
    }
    
    const leftKnee = frame.left_knee_angle ? parseFloat(frame.left_knee_angle) : null;
    const rightKnee = frame.right_knee_angle ? parseFloat(frame.right_knee_angle) : null;
    const asymmetry = frame.knee_symmetry ? parseFloat(frame.knee_symmetry) : null;
    
    const lAlign = frame.left_alignment ? 100 - parseFloat(frame.left_alignment) : null;
    const rAlign = frame.right_alignment ? 100 - parseFloat(frame.right_alignment) : null;
    const maxValgus = (lAlign !== null && rAlign !== null) ? Math.max(lAlign, rAlign) : null;

    return {
      time: timeInSeconds,
      leftKnee: leftKnee ? Math.round(leftKnee) : null,
      rightKnee: rightKnee ? Math.round(rightKnee) : null,
      asymmetry: asymmetry ? Math.round(asymmetry) : null,
      valgus: maxValgus ? Math.round(maxValgus) : null,
    };
  });

  const avgLeftKnee = getAverageOfProminentPeaks(chartData, 'leftKnee', 'min');
  const avgRightKnee = getAverageOfProminentPeaks(chartData, 'rightKnee', 'min');
  const avgAsymmetry = getAverageOfProminentPeaks(chartData, 'asymmetry', 'min');
  const avgValgus = getAverageOfProminentPeaks(chartData, 'valgus', 'max');

  return (
    <Card title={title}>
      <div className="h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 20, right: 20, left: -20, bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f0ea" />
            <XAxis dataKey="time" axisLine={false} tickLine={false} tick={{ fill: '#b0a49a', fontSize: 12 }} dy={10} label={{ value: "Zeit (s)", position: "bottom", fill: "#b0a49a", fontSize: 12 }} />
            <YAxis axisLine={false} tickLine={false} tick={{ fill: '#b0a49a', fontSize: 12 }} domain={['auto', 'auto']} />
            <Tooltip content={<CustomTooltip />} />
            <Legend verticalAlign="bottom" height={36} wrapperStyle={{ paddingTop: "20px" }} />
            <Line type="monotone" name="Knie (Links)" dataKey="leftKnee" stroke="#3b82f6" strokeWidth={2} dot={false} activeDot={{ r: 6 }} />
            <Line type="monotone" name="Knie (Rechts)" dataKey="rightKnee" stroke="#E8594F" strokeWidth={2} dot={false} activeDot={{ r: 6 }} />
            <Line type="monotone" name="Symmetrie (%)" dataKey="asymmetry" stroke="#10b981" strokeWidth={2} dot={false} activeDot={{ r: 6 }} />
            <Line type="monotone" name="Knie-Valgus (°)" dataKey="valgus" stroke="#8b5cf6" strokeWidth={2} dot={false} activeDot={{ r: 6 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="grid grid-cols-4 gap-4 mt-8">
        <div className="bg-[#faf5f0] p-4 rounded-xl text-center">
          <div className="text-xs text-[#b0a49a] mb-1">Knie L (Ø Peak)</div>
          <div className="text-2xl font-bold text-[#3b82f6]">{avgLeftKnee}°</div>
        </div>
        <div className="bg-[#faf5f0] p-4 rounded-xl text-center">
          <div className="text-xs text-[#b0a49a] mb-1">Knie R (Ø Peak)</div>
          <div className="text-2xl font-bold text-[#E8594F]">{avgRightKnee}°</div>
        </div>
        <div className="bg-[#faf5f0] p-4 rounded-xl text-center">
          <div className="text-xs text-[#b0a49a] mb-1">Symmetrie (Ø Peak)</div>
          <div className="text-2xl font-bold text-[#10b981]">{avgAsymmetry}%</div>
        </div>
        <div className="bg-[#faf5f0] p-4 rounded-xl text-center">
          <div className="text-xs text-[#b0a49a] mb-1">Valgus (Ø Max)</div>
          <div className="text-2xl font-bold text-[#8b5cf6]">{avgValgus}°</div>
        </div>
      </div>
    </Card>
  );
}

export default function PatientMotionAnalysis({ history }) {
  if (!history || history.length === 0) {
    return (
      <Card className="flex flex-col items-center justify-center py-20 text-center">
        <div className="text-lg font-semibold text-[#3d3129] mb-1">Keine Daten verfügbar</div>
        <div className="text-sm text-[#b0a49a] max-w-xs">Es gibt keine aufgezeichneten Assessments für diesen Patienten.</div>
      </Card>
    );
  }

  // Render a graph for each session depending on whether it has sagittal or frontal frames
  return (
    <div className="flex flex-col gap-10">
      {history.map((session, index) => {
        const d = new Date(session._time);
        const dateStr = d.toLocaleDateString("de-DE", { 
          day: '2-digit', month: '2-digit', year: 'numeric', 
          hour: '2-digit', minute: '2-digit' 
        });

        const hasSagittal = session.sagittalFrames && session.sagittalFrames.length > 0;
        const hasFrontal = session.frontalFrames && session.frontalFrames.length > 0;

        return (
          <div key={session.session_id} className="flex flex-col gap-6 border-b border-[#f0e8e0] pb-10 last:border-b-0 last:pb-0">
            {hasSagittal && (
              <SagittalGraph 
                frames={session.sagittalFrames} 
                title={`Sagittal Analyse — Session ${index + 1} (${dateStr} Uhr)`} 
              />
            )}
            
            {hasFrontal && (
              <FrontalGraph 
                frames={session.frontalFrames} 
                title={`Frontal Analyse — Session ${index + 1} (${dateStr} Uhr)`} 
              />
            )}

            {!hasSagittal && !hasFrontal && (
              <Card title={`Session ${index + 1} (${dateStr} Uhr)`}>
                <div className="text-[#b0a49a] text-sm">Keine Frame-Daten für diese Session vorhanden.</div>
              </Card>
            )}
          </div>
        );
      })}
    </div>
  );
}
