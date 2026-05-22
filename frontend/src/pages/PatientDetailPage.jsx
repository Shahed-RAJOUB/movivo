import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { db } from "../firebase";
import { doc, getDoc, updateDoc, deleteDoc } from "firebase/firestore";
import { theme } from "../theme/theme";
import Card from "../components/shared/Card";
import PatientHistory from "../components/patient/PatientHistory";
import { CONFIG } from "../config";
import PatientProgress from "../components/patient/PatientProgress";
import PatientRom from "../components/patient/PatientRom";
import PatientMotionAnalysis from "../components/patient/PatientMotionAnalysis";


export default function PatientDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [patient, setPatient] = useState(null);
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [editingField, setEditingField] = useState(null);

  const [name, setName] = useState("");
  const [surname, setSurname] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [gender, setGender] = useState("");

  const [saveTimeout, setSaveTimeout] = useState(null);
  const [status, setStatus] = useState("");
  const [lastSavedData, setLastSavedData] = useState(null);

  const [deleting, setDeleting] = useState(false);

  const [activeTab, setActiveTab] = useState("overview"); // "overview" or "history"


  // ─── FETCH ───
  useEffect(() => {
    const fetchPatient = async () => {
      const snap = await getDoc(doc(db, "patients", id));

      if (snap.exists()) {
        const data = snap.data();
        setPatient(data);

        setName(data.firstName || "");
        setSurname(data.surname || "");
        setBirthDate(data.birthDate || "");
        setGender(data.gender || "");
      }

      setLoading(false);
    };

    fetchPatient();
  }, [id]);

  useEffect(() => {
    if (patient) {
      setHistoryLoading(true);
      const fullName = `${patient.surname} ${patient.firstName}`;
      fetch(`${CONFIG.API_BASE_URL}/api/history/${encodeURIComponent(fullName)}`)
        .then(res => res.json())
        .then(data => {
          const sortedData = data.sort((a, b) => new Date(b._time) - new Date(a._time));
          setHistory(sortedData);
          setHistoryLoading(false);
        })
        .catch(err => {
          console.error("Error fetching history:", err);
          setHistoryLoading(false);
        });
    }
  }, [patient]);



  // ─── AGE ───
  const calculateAge = (birthDate) => {
    if (!birthDate) return "-";

    const today = new Date();
    const birth = new Date(birthDate);

    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();

    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;

    return age;
  };

  const initials = `${name?.[0] || ""}${surname?.[0] || ""}`.toUpperCase();

  // ─── SAVE ───
  const debouncedSave = (field, value) => {
    if (saveTimeout) clearTimeout(saveTimeout);

    const timeout = setTimeout(async () => {
      setStatus("saving");

      const updatedData = {
        firstName: field === "firstName" ? value : name,
        surname: field === "surname" ? value : surname,
        birthDate: field === "birthDate" ? value : birthDate,
        gender: field === "gender" ? value : gender,
      };

      const fullName = `${updatedData.surname} ${updatedData.firstName}`;

      setLastSavedData({
        firstName: patient.firstName,
        surname: patient.surname,
        birthDate: patient.birthDate,
        gender: patient.gender,
      });

      await updateDoc(doc(db, "patients", id), {
        ...updatedData,
        name: fullName,
      });

      setPatient({ ...patient, ...updatedData, name: fullName });

      setStatus("saved");
      setTimeout(() => setStatus(""), 2000);
    }, 500);

    setSaveTimeout(timeout);
  };

  const handleUndo = async () => {
    if (!lastSavedData) return;

    const fullName = `${lastSavedData.surname} ${lastSavedData.firstName}`;

    await updateDoc(doc(db, "patients", id), {
      ...lastSavedData,
      name: fullName,
    });

    setPatient({ ...patient, ...lastSavedData, name: fullName });

    setName(lastSavedData.firstName);
    setSurname(lastSavedData.surname);
    setBirthDate(lastSavedData.birthDate);
    setGender(lastSavedData.gender);
  };

  const handleDelete = async () => {
    setDeleting(true);
    await deleteDoc(doc(db, "patients", id));
    navigate("/patients");
  };

  const startAssessment = async (viewMode) => {
    const fullName = `${surname} ${name}`;
    try {
      await fetch(`${CONFIG.VIDEO_BASE_URL}/api/start_recording`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patient_id: id,
          patient_name: fullName,
          view_mode: viewMode
        })
      });
    } catch (e) {
      console.error("Failed to start recording:", e);
    }
  };

  const stopAssessment = async () => {
    try {
      await fetch(`${CONFIG.VIDEO_BASE_URL}/api/stop_recording/${id}`, { method: 'POST' });
    } catch (e) {
      console.error("Failed to stop recording:", e);
    }
  };

  // ─── INLINE EDIT CLEAN ───
  const InlineEdit = ({ value, onChange, field, type = "text" }) => {
    const isEditing = editingField === field;

    return isEditing ? (
      <input
        type={type}
        value={value}
        autoFocus
        onChange={(e) => {
          onChange(e.target.value);
          debouncedSave(field, e.target.value);
        }}
        onBlur={() => setEditingField(null)}
        className="w-full px-1 border-b border-[#e8e0da] bg-transparent outline-none text-[#3d3129] focus:border-[#E8594F]"
      />
    ) : (
      <span
        onClick={() => setEditingField(field)}
        className="block w-full px-1 py-1 cursor-pointer rounded hover:bg-[#faf5f0]"
      >
        {value || <span className="text-[#a09488] italic">Nicht gesetzt</span>}
      </span>
    );
  };

  if (loading) return <div>Lade Patient...</div>;
  if (!patient) return <div>Patient nicht gefunden</div>;

  return (

    <div className="flex flex-col">

      {/* ─── HEADER ─── */}
      <div className="sticky top-16 z-10 px-10 pt-4 pb-2 bg-white border-b border-[#f0e8e0]">

        <div className="flex items-center justify-between pb-3">

          <div className="flex items-center gap-4">

            {/* Avatar */}
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center text-white font-semibold text-sm"
              style={{ background: theme.colors.primaryGradient }}
            >
              {initials}
            </div>

            {/* Name + Meta */}
            <div>
              <div className="text-[20px] font-semibold tracking-tight text-[#3d3129]">
                {name} {surname}
              </div>

              <div className="text-[13px] text-[#b0a49a]">
                {calculateAge(birthDate)} Jahre
                {gender && ` • ${gender === "male"
                  ? "Männlich"
                  : gender === "female"
                    ? "Weiblich"
                    : "Divers"
                  }`}
              </div>
            </div>

          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => startAssessment("sagittal")}
              className="text-[13px] bg-[#E8594F] text-white px-4 py-1.5 rounded-md hover:bg-red-600 transition-colors font-medium shadow-sm"
            >
              Sagittal Assessment
            </button>
            <button
              onClick={() => startAssessment("frontal")}
              className="text-[13px] border border-[#E8594F] text-[#E8594F] px-4 py-1.5 rounded-md hover:bg-[#faf5f0] transition-colors font-medium"
            >
              Frontal Assessment
            </button>
            <button
              onClick={stopAssessment}
              className="text-[13px] bg-[#3d3129] text-white px-4 py-1.5 rounded-md hover:bg-black transition-colors font-medium shadow-sm ml-2"
            >
              Stop
            </button>
            {/* Delete */}
            <button
              onClick={handleDelete}
              className="text-[13px] text-red-500 hover:underline ml-4"
            >
              Löschen
            </button>
          </div>

        </div>

        {/* ─── NAVIGATION ─── */}
        <div className="flex gap-6 text-[13px] mt-2">

          <div
            onClick={() => setActiveTab("overview")}
            className={`relative pb-3 cursor-pointer transition-colors ${activeTab === "overview" ? "font-medium text-[#3d3129]" : "text-[#b0a49a] hover:text-[#3d3129]"}`}
          >
            Übersicht
            {activeTab === "overview" && <div className="absolute bottom-0 left-0 w-full h-[2px] bg-[#E8594F]" />}
          </div>

          <div
            onClick={() => setActiveTab("history")}
            className={`relative pb-3 cursor-pointer transition-colors ${activeTab === "history" ? "font-medium text-[#3d3129]" : "text-[#b0a49a] hover:text-[#3d3129]"}`}
          >
            Verlauf
            {activeTab === "history" && <div className="absolute bottom-0 left-0 w-full h-[2px] bg-[#E8594F]" />}
          </div>

          <div
            onClick={() => setActiveTab("progress")}
            className={`relative pb-3 cursor-pointer transition-colors ${activeTab === "progress" ? "font-medium text-[#3d3129]" : "text-[#b0a49a] hover:text-[#3d3129]"}`}
          >
            Fortschritt
            {activeTab === "progress" && <div className="absolute bottom-0 left-0 w-full h-[2px] bg-[#E8594F]" />}
          </div>

          <div
            onClick={() => setActiveTab("rom")}
            className={`relative pb-3 cursor-pointer transition-colors ${activeTab === "rom" ? "font-medium text-[#3d3129]" : "text-[#b0a49a] hover:text-[#3d3129]"}`}
          >
            ROM
            {activeTab === "rom" && <div className="absolute bottom-0 left-0 w-full h-[2px] bg-[#E8594F]" />}
          </div>

          <div
            onClick={() => setActiveTab("motion")}
            className={`relative pb-3 cursor-pointer transition-colors ${activeTab === "motion" ? "font-medium text-[#3d3129]" : "text-[#b0a49a] hover:text-[#3d3129]"}`}
          >
            Bewegungsanalyse
            {activeTab === "motion" && <div className="absolute bottom-0 left-0 w-full h-[2px] bg-[#E8594F]" />}
          </div>

        </div>

      </div>

      {/* ─── CONTENT ─── */}
      <div className="px-10 py-8">

        {activeTab === "overview" ? (
          <div className="grid grid-cols-[1fr_360px] gap-10">

            {/* ─── LEFT: STAMMDATEN ─── */}
            <Card title="Stammdaten">
              {/* ... Stammdaten content ... */}
              <div className="text-xs text-[#b0a49a] mb-4 uppercase tracking-wide">
                Basisdaten
              </div>

              <div className="grid grid-cols-2 gap-y-4 gap-x-6 text-sm">

                <div className="text-[#b0a49a]">Vorname</div>
                <InlineEdit field="firstName" value={name} onChange={setName} />

                <div className="text-[#b0a49a]">Nachname</div>
                <InlineEdit field="surname" value={surname} onChange={setSurname} />

                <div className="text-[#b0a49a]">Geburtsdatum</div>
                <InlineEdit
                  field="birthDate"
                  value={birthDate}
                  onChange={setBirthDate}
                  type="date"
                />

                <div className="text-[#b0a49a]">Alter</div>
                <div className="text-[#3d3129]">
                  {calculateAge(birthDate)} Jahre
                </div>

                <div className="text-[#b0a49a]">Geschlecht</div>
                <InlineEdit
                  field="gender"
                  value={
                    gender === "male"
                      ? "Männlich"
                      : gender === "female"
                        ? "Weiblich"
                        : gender === "other"
                          ? "Divers"
                          : ""
                  }
                  onChange={(val) => {
                    const map = {
                      "Männlich": "male",
                      "Weiblich": "female",
                      "Divers": "other",
                    };
                    setGender(map[val] || val);
                  }}
                />

              </div>

              <div className="border-t border-[#f0e8e0] my-6" />

              <div className="text-xs text-[#b0a49a] mb-4 uppercase tracking-wide">
                System
              </div>

              <div className="grid grid-cols-2 gap-y-4 gap-x-6 text-sm">

                <div className="text-[#b0a49a]">Therapeut</div>
                <div className="text-[#3d3129]">
                  {patient.createdByName || "-"}
                </div>

                <div className="text-[#b0a49a]">Erstellt am</div>
                <div className="text-[#3d3129]">
                  {patient.createdAt?.toDate
                    ? patient.createdAt.toDate().toLocaleDateString()
                    : "-"}
                </div>

              </div>

            </Card>

            {/* ─── RIGHT: DASHBOARD ─── */}
            <div className="flex flex-col gap-6">

              {/* SCORE */}
              <Card title="Aktueller Status">
                {(() => {
                  const latestSession = history[0];
                  const scoreText = latestSession && latestSession.fms_score !== null
                    ? `${latestSession.fms_score} / ${latestSession.fms_max || '?'}`
                    : "–";
                  const scorePercent = latestSession && latestSession.fms_max
                    ? (latestSession.fms_score / latestSession.fms_max) * 100
                    : 0;

                  let improvementText = "";
                  let improvementColor = "text-[#b0a49a]";
                  if (history.length >= 2 && latestSession.fms_score !== null && history[1].fms_score !== null) {
                    const diff = latestSession.fms_score - history[1].fms_score;
                    if (diff > 0) {
                      improvementText = `+${diff} Verbesserung`;
                      improvementColor = "text-green-500";
                    } else if (diff < 0) {
                      improvementText = `${diff} Verschlechterung`;
                      improvementColor = "text-red-500";
                    } else {
                      improvementText = "Keine Veränderung";
                    }
                  }

                  return (
                    <>
                      <div className="text-3xl font-bold text-[#3d3129]">
                        {scoreText}
                      </div>

                      <div className="text-sm text-[#b0a49a] mt-1">
                        letzter FMS Score
                      </div>

                      <div className="mt-4 h-2 bg-[#f5f0ea] rounded-full overflow-hidden">
                        <div
                          className="h-full transition-all duration-500"
                          style={{
                            width: `${scorePercent}%`,
                            background: theme.colors.primaryGradient,
                          }}
                        />
                      </div>

                      {improvementText && (
                        <div className={`text-xs mt-2 ${improvementColor}`}>
                          {improvementText}
                        </div>
                      )}
                    </>
                  );
                })()}
              </Card>

              {/* SESSIONS */}
              <Card title="Behandlung">

                <div className="flex justify-between items-center">

                  <div>
                    <div className="text-2xl font-bold text-[#3d3129]">
                      {history.length}
                    </div>
                    <div className="text-sm text-[#b0a49a]">
                      Sessions gesamt
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-sm font-medium text-[#3d3129]">
                      {history.length > 0 ? "Aktiv" : "-"}
                    </div>
                    <div className="text-xs text-[#b0a49a]">
                      Status
                    </div>
                  </div>

                </div>

              </Card>

              {/* SCREENINGS */}
              <Card title="Letzte Screenings">

                <div className="flex flex-col gap-3 text-sm">
                  {history.slice(0, 3).map((session, i) => {
                    const d = new Date(session._time);
                    const dateStr = d.toLocaleDateString("de-DE", { day: '2-digit', month: '2-digit', year: 'numeric' });
                    const scoreStr = session.fms_score !== null ? `${session.fms_score} / ${session.fms_max || '?'}` : "–";
                    return (
                      <div key={i} className="flex justify-between">
                        <span>{dateStr}</span>
                        <span className="font-medium">{scoreStr}</span>
                      </div>
                    );
                  })}
                  {history.length === 0 && (
                    <div className="text-[#b0a49a] text-xs">Keine Aufnahmen vorhanden</div>
                  )}
                </div>

              </Card>

            </div>

          </div>
        ) : activeTab === "history" ? (
          <PatientHistory patient={patient} />
        ) : activeTab === "rom" ? (
          <PatientRom history={history} />
        ) : activeTab === "motion" ? (
          <PatientMotionAnalysis patient={patient} history={history} />
        ) : (
          <PatientProgress history={history} />
        )}


      </div>

    </div>

  );
}