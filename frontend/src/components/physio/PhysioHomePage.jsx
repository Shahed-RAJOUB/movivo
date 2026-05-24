import { theme } from "../../theme/theme";
import { useAuth } from "../../context/AuthContext";
import QuickActionCard from "../ui/QuickActionCard";
import NewPatientPage from "../../pages/NewPatientPage";

const THRESHOLDS = {
  knee:   { optimal: 120, acceptable: 90,  label: "Knie-Flexion",     unit: "°", invert: false },
  hip:    { optimal: 110, acceptable: 80,  label: "Hüft-Flexion",     unit: "°", invert: false },
  ankle:  { optimal: 30,  acceptable: 20,  label: "Sprunggelenk",     unit: "°", invert: false },
  trunk:  { optimal: 15,  acceptable: 35,  label: "Trunk-Vorneigung", unit: "°", invert: true  },
  valgus: { optimal: 5,   acceptable: 12,  label: "Knie-Valgus",      unit: "°", invert: true  },
  asym:   { optimal: 5,   acceptable: 10,  label: "L/R Asymmetrie",   unit: "°", invert: true  },
};

export default function PhysioHomePage({ userName, onNavigate, onStartScreening }) {
  const today = new Date();
  const greeting =
    today.getHours() < 12
      ? "Guten Morgen"
      : today.getHours() < 18
      ? "Guten Tag"
      : "Guten Abend";
  const { userData } = useAuth();

  return (
    <div className="p-6" style={{ fontFamily: theme.font.body }}>
      
      {/* ─── HEADER ─── */}
      <div className="mb-6">
        <h1
          className="text-2xl font-bold"
          style={{
            color: theme.colors.textPrimary,
            fontFamily: theme.font.heading,
          }}
        >
          {greeting}, {userData?.name || "Therapeut:in"}
        </h1>

        <p
          className="text-sm mt-1"
          style={{ color: theme.colors.textSecondary }}
        >
          Bereit für deinen nächsten Patienten?
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* ─── QUICK ACTIONS CARD ─── */}
        <div className="bg-white rounded-2xl p-6 shadow-[0_2px_10px_rgba(0,0,0,0.05)]">
          <h3 className="text-lg font-bold text-gray-800">Quick Actions</h3>
          <p className="text-sm text-gray-400 mb-2">Häufige Aktionen</p>
          <div className="w-8 h-[3px] bg-red-500 rounded-full mb-6"></div>

          <div className="space-y-3">
            {/* Neuer Patient */}
            <button 
              onClick={() => onNavigate?.("/new-patient")}
              className="w-full flex items-center p-3 border border-red-50 bg-red-50/30 rounded-xl hover:bg-red-50 transition-colors"
            >
              <div className="w-10 h-10 rounded-lg bg-red-500 text-white flex items-center justify-center text-xl font-light">
                +
              </div>
              <span className="ml-4 font-medium text-gray-700">Neuer Patient anlegen</span>
            </button>

            {/* FMS Screening */}
            <button 
              onClick={() => onStartScreening?.()}
              className="w-full flex items-center p-3 border border-blue-50 bg-blue-50/30 rounded-xl hover:bg-blue-50 transition-colors"
            >
              <div className="w-10 h-10 rounded-lg bg-blue-500 text-white flex items-center justify-center">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <circle cx="12" cy="12" r="10" strokeWidth="2" />
                  <circle cx="12" cy="12" r="4" strokeWidth="2" fill="currentColor" />
                </svg>
              </div>
              <span className="ml-4 font-medium text-gray-700">FMS Screening starten</span>
            </button>

            {/* Behandlungsplan */}
            <button className="w-full flex items-center p-3 border border-emerald-50 bg-emerald-50/30 rounded-xl hover:bg-emerald-50 transition-colors">
              <div className="w-10 h-10 rounded-lg bg-emerald-500 text-white flex items-center justify-center">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                </svg>
              </div>
              <span className="ml-4 font-medium text-gray-700">Behandlungsplan erstellen</span>
            </button>

            {/* Bericht generieren */}
            <button className="w-full flex items-center p-3 border border-indigo-50 bg-indigo-50/30 rounded-xl hover:bg-indigo-50 transition-colors">
              <div className="w-10 h-10 rounded-lg bg-indigo-500 text-white flex items-center justify-center">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2" />
                </svg>
              </div>
              <span className="ml-4 font-medium text-gray-700">Bericht generieren</span>
            </button>
          </div>
        </div>

        {/* ─── AMPEL-REGELWERK CARD ─── */}
        <div className="bg-white rounded-2xl p-6 shadow-[0_2px_10px_rgba(0,0,0,0.05)] flex flex-col">
          <h3 className="text-lg font-bold text-gray-800">Ampel-Regelwerk</h3>
          <p className="text-sm text-gray-400 mb-2">Schwellenwerte für Gelenke</p>
          <div className="w-8 h-[3px] bg-red-500 rounded-full mb-6"></div>
          
          <div className="space-y-3.5 flex-1">
            {Object.entries(THRESHOLDS).map(([key, t]) => (
              <div key={key}>
                <span className="text-[12px] font-medium text-gray-700">{t.label}</span>
                <div className="flex gap-0.5 mt-1">
                  <div className="flex-1 h-[22px] rounded-l-md flex items-center justify-center text-[10px] font-semibold text-white" style={{ background: "#34C759" }}>
                    {t.invert ? `≤${t.optimal}${t.unit}` : `≥${t.optimal}${t.unit}`}
                  </div>
                  <div className="flex-1 h-[22px] flex items-center justify-center text-[10px] font-semibold text-white" style={{ background: "#E8A317" }}>
                    {t.invert ? `${t.optimal}-${t.acceptable}${t.unit}` : `${t.acceptable}-${t.optimal}${t.unit}`}
                  </div>
                  <div className="flex-1 h-[22px] rounded-r-md flex items-center justify-center text-[10px] font-semibold text-white" style={{ background: "#E8594F" }}>
                    {t.invert ? `>${t.acceptable}${t.unit}` : `<${t.acceptable}${t.unit}`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ─── TERMINE HEUTE CARD ─── */}
        <div className="bg-white rounded-2xl p-6 shadow-[0_2px_10px_rgba(0,0,0,0.05)]">
          <h3 className="text-lg font-bold text-gray-800">Termine heute</h3>
          <p className="text-sm text-gray-400 mb-2">5 Termine geplant</p>
          <div className="w-8 h-[3px] bg-red-500 rounded-full mb-5"></div>

          {/* Legend */}
          <div className="flex space-x-3 text-xs font-medium text-gray-500 mb-6">
            <div className="flex items-center"><span className="w-2 h-2 rounded-full bg-emerald-500 mr-1.5"></span> <span className="text-gray-800 font-semibold mr-1">3</span> Bestätigt</div>
            <div className="flex items-center"><span className="w-2 h-2 rounded-full bg-amber-500 mr-1.5"></span> <span className="text-gray-800 font-semibold mr-1">1</span> Offen</div>
            <div className="flex items-center"><span className="w-2 h-2 rounded-full bg-red-500 mr-1.5"></span> <span className="text-gray-800 font-semibold mr-1">1</span> Abgesagt</div>
          </div>

          {/* List */}
          <div className="space-y-4">
            {/* Item 1 */}
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <div className="text-red-500 font-bold w-12 text-center">08:30</div>
                <div className="w-px h-8 bg-gray-200 mx-3"></div>
                <div>
                  <div className="text-sm font-semibold text-gray-800">Lukas Reindl</div>
                  <div className="text-xs text-gray-400">FMS Screening</div>
                </div>
              </div>
              <div className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-600 text-xs font-semibold">
                Bestätigt
              </div>
            </div>

            {/* Item 2 */}
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <div className="text-red-500 font-bold w-12 text-center">09:45</div>
                <div className="w-px h-8 bg-gray-200 mx-3"></div>
                <div>
                  <div className="text-sm font-semibold text-gray-800">Veronika Strasser</div>
                  <div className="text-xs text-gray-400">Behandlung</div>
                </div>
              </div>
              <div className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-600 text-xs font-semibold">
                Bestätigt
              </div>
            </div>

            {/* Item 3 */}
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <div className="text-red-500 font-bold w-12 text-center">11:00</div>
                <div className="w-px h-8 bg-gray-200 mx-3"></div>
                <div>
                  <div className="text-sm font-semibold text-gray-800">Hubert Nötstaler</div>
                  <div className="text-xs text-gray-400">Kontrolltermin</div>
                </div>
              </div>
              <div className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-600 text-xs font-semibold">
                Offen
              </div>
            </div>
          </div>

          <div className="mt-8 text-center">
            <button className="text-xs font-semibold text-red-500 hover:text-red-600 transition-colors">
              Alle 5 Termine anzeigen &rarr;
            </button>
          </div>
        </div>

      </div>

    </div>
  );
}