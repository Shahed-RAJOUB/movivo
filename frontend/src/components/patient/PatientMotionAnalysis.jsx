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

// Component for rendering a Sagittal Graph
function SagittalGraph({ frames, title }) {
  if (!frames || frames.length === 0) return null;

  let peakValues = { knee: 0, hip: 0, ankle: 0, trunk: 0 };
  let peakTimes = { knee: 0, hip: 0, ankle: 0, trunk: 0 };

  const chartData = frames.map(frame => {
    const timeInSeconds = frame.frame_number ? (frame.frame_number / 30).toFixed(1) : 0;
    
    const kneeFlexion = frame.knee_angle ? 180 - parseFloat(frame.knee_angle) : null;
    const hipFlexion = frame.hip_angle ? 180 - parseFloat(frame.hip_angle) : null;
    const ankleAngle = frame.ankle_angle ? parseFloat(frame.ankle_angle) : null;
    const trunkLean = frame.trunk_lean_angle ? Math.abs(parseFloat(frame.trunk_lean_angle)) : null;

    if (kneeFlexion !== null && kneeFlexion > peakValues.knee) {
      peakValues.knee = Math.round(kneeFlexion);
      peakTimes.knee = timeInSeconds;
    }
    if (hipFlexion !== null && hipFlexion > peakValues.hip) {
      peakValues.hip = Math.round(hipFlexion);
      peakTimes.hip = timeInSeconds;
    }
    if (ankleAngle !== null && ankleAngle > peakValues.ankle) {
      peakValues.ankle = Math.round(ankleAngle);
      peakTimes.ankle = timeInSeconds;
    }
    if (trunkLean !== null && trunkLean > peakValues.trunk) {
      peakValues.trunk = Math.round(trunkLean);
      peakTimes.trunk = timeInSeconds;
    }

    return {
      time: timeInSeconds,
      kneeFlexion: kneeFlexion ? Math.round(kneeFlexion) : null,
      hipFlexion: hipFlexion ? Math.round(hipFlexion) : null,
      ankleAngle: ankleAngle ? Math.round(ankleAngle) : null,
      trunkLean: trunkLean ? Math.round(trunkLean) : null,
    };
  });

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
          <div className="text-xs text-[#b0a49a] mb-1">Knie (Peak)</div>
          <div className="text-2xl font-bold text-[#3b82f6]">{peakValues.knee}°</div>
          <div className="text-[10px] text-[#b0a49a] mt-1">bei {peakTimes.knee}s</div>
        </div>
        <div className="bg-[#faf5f0] p-4 rounded-xl text-center">
          <div className="text-xs text-[#b0a49a] mb-1">Hüfte (Peak)</div>
          <div className="text-2xl font-bold text-[#E8594F]">{peakValues.hip}°</div>
          <div className="text-[10px] text-[#b0a49a] mt-1">bei {peakTimes.hip}s</div>
        </div>
        <div className="bg-[#faf5f0] p-4 rounded-xl text-center">
          <div className="text-xs text-[#b0a49a] mb-1">Sprunggelenk</div>
          <div className="text-2xl font-bold text-[#10b981]">{peakValues.ankle}°</div>
          <div className="text-[10px] text-[#b0a49a] mt-1">bei {peakTimes.ankle}s</div>
        </div>
        <div className="bg-[#faf5f0] p-4 rounded-xl text-center">
          <div className="text-xs text-[#b0a49a] mb-1">Trunk (Max)</div>
          <div className="text-2xl font-bold text-[#8b5cf6]">{peakValues.trunk}°</div>
          <div className="text-[10px] text-[#b0a49a] mt-1">bei {peakTimes.trunk}s</div>
        </div>
      </div>
    </Card>
  );
}

// Component for rendering a Frontal Graph
function FrontalGraph({ frames, title }) {
  if (!frames || frames.length === 0) return null;

  let peakValues = { leftKnee: 0, rightKnee: 0, asymmetry: 0, valgus: 0 };
  let peakTimes = { leftKnee: 0, rightKnee: 0, asymmetry: 0, valgus: 0 };

  const chartData = frames.map(frame => {
    const timeInSeconds = frame.frame_number ? (frame.frame_number / 30).toFixed(1) : 0;
    
    // For knees, we plot raw angles (closer to 0 is deeper in front view)
    // Or we plot flexion (180 - angle) for consistency
    const leftKnee = frame.left_knee_angle ? 180 - parseFloat(frame.left_knee_angle) : null;
    const rightKnee = frame.right_knee_angle ? 180 - parseFloat(frame.right_knee_angle) : null;
    
    // Asymmetry is 0-100%, we track it raw
    const asymmetry = frame.knee_symmetry ? parseFloat(frame.knee_symmetry) : null;
    
    // Valgus deviation: worst of left/right alignment
    const lAlign = frame.left_alignment ? 100 - parseFloat(frame.left_alignment) : null;
    const rAlign = frame.right_alignment ? 100 - parseFloat(frame.right_alignment) : null;
    const maxValgus = (lAlign !== null && rAlign !== null) ? Math.max(lAlign, rAlign) : null;

    if (leftKnee !== null && leftKnee > peakValues.leftKnee) {
      peakValues.leftKnee = Math.round(leftKnee);
      peakTimes.leftKnee = timeInSeconds;
    }
    if (rightKnee !== null && rightKnee > peakValues.rightKnee) {
      peakValues.rightKnee = Math.round(rightKnee);
      peakTimes.rightKnee = timeInSeconds;
    }
    if (asymmetry !== null && asymmetry > peakValues.asymmetry) {
      peakValues.asymmetry = Math.round(asymmetry);
      peakTimes.asymmetry = timeInSeconds;
    }
    if (maxValgus !== null && maxValgus > peakValues.valgus) {
      peakValues.valgus = Math.round(maxValgus);
      peakTimes.valgus = timeInSeconds;
    }

    return {
      time: timeInSeconds,
      leftKnee: leftKnee ? Math.round(leftKnee) : null,
      rightKnee: rightKnee ? Math.round(rightKnee) : null,
      asymmetry: asymmetry ? Math.round(asymmetry) : null,
      valgus: maxValgus ? Math.round(maxValgus) : null,
    };
  });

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
          <div className="text-xs text-[#b0a49a] mb-1">Knie L (Peak)</div>
          <div className="text-2xl font-bold text-[#3b82f6]">{peakValues.leftKnee}°</div>
          <div className="text-[10px] text-[#b0a49a] mt-1">bei {peakTimes.leftKnee}s</div>
        </div>
        <div className="bg-[#faf5f0] p-4 rounded-xl text-center">
          <div className="text-xs text-[#b0a49a] mb-1">Knie R (Peak)</div>
          <div className="text-2xl font-bold text-[#E8594F]">{peakValues.rightKnee}°</div>
          <div className="text-[10px] text-[#b0a49a] mt-1">bei {peakTimes.rightKnee}s</div>
        </div>
        <div className="bg-[#faf5f0] p-4 rounded-xl text-center">
          <div className="text-xs text-[#b0a49a] mb-1">Symmetrie (Peak)</div>
          <div className="text-2xl font-bold text-[#10b981]">{peakValues.asymmetry}%</div>
          <div className="text-[10px] text-[#b0a49a] mt-1">bei {peakTimes.asymmetry}s</div>
        </div>
        <div className="bg-[#faf5f0] p-4 rounded-xl text-center">
          <div className="text-xs text-[#b0a49a] mb-1">Valgus (Max)</div>
          <div className="text-2xl font-bold text-[#8b5cf6]">{peakValues.valgus}°</div>
          <div className="text-[10px] text-[#b0a49a] mt-1">bei {peakTimes.valgus}s</div>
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
