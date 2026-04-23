'use client';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts';
import {
  ShieldCheck, ShieldAlert, AlertTriangle, Clock, Settings,
  Smartphone, Bell, Activity, Filter, PawPrint, Users, Calendar,
  Moon, Sun
} from 'lucide-react';
import { supabase } from '@/lib/supabase';

// --- Tipos ---
type ThreatClass = 'Perro' | 'Gato' | 'Humano';

interface Alert {
  id: string;
  threatClass: ThreatClass;
  confidence: number;
  timestamp: number;
  quantity: number;
}

// --- Generación de Datos Simulados ---
const MOCK_CLASSES: ThreatClass[] = ['Perro', 'Gato', 'Humano'];
// Fijamos una fecha de referencia para las métricas locales
const REFERENCE_DATE = new Date();

function generateMockData(): Alert[] {
  const alerts: Alert[] = [];
  for (let i = 0; i < 400; i++) {
    const isRecent = Math.random() > 0.6;
    const daysAgo = isRecent ? Math.random() * 7 : Math.random() * 365;

    // Horas sesgadas (más actividad nocturna 20:00 - 04:00)
    let hour = Math.floor(Math.random() * 24);
    if (Math.random() > 0.5) hour = (Math.floor(Math.random() * 9) + 20) % 24;

    const date = new Date(REFERENCE_DATE.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    date.setHours(hour, Math.floor(Math.random() * 60));

    let threatClass = MOCK_CLASSES[Math.floor(Math.random() * MOCK_CLASSES.length)];
    // Sesgar para que los gatos sean más comunes
    if (Math.random() > 0.6) threatClass = 'Gato';

    alerts.push({
      id: `alert-${Math.random().toString(36).substr(2, 9)}`,
      threatClass,
      confidence: Math.floor(60 + Math.random() * 39), // 60 a 99
      timestamp: date.getTime(),
      quantity: Math.floor(Math.random() * 2) + 1,
    });
  }
  return alerts.sort((a, b) => b.timestamp - a.timestamp);
}


// --- Constantes UI ---
const COLORS: Record<ThreatClass, string> = {
  Perro: '#ef4444',  // red-500
  Gato: '#fb923c',   // orange-400
  Humano: '#e4e4e7', // zinc-200
};

type HistoryFilter = 'hoy' | 'semana' | 'mes' | 'anio';

export default function App() {
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [systemActive, setSystemActive] = useState(true);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('semana');
  const [mockAlerts, setMockAlerts] = useState<Alert[]>([]);
  const [latency, setLatency] = useState<string>('...');
  const [uptime, setUptime] = useState<string>('0D 00H 00M');
  const mountTime = useRef(new Date());

  useEffect(() => {
    async function ping() {
      try {
        const t0 = performance.now();
        await fetch('/api/ping');
        setLatency(`${Math.round(performance.now() - t0)}MS`);
      } catch {
        setLatency('N/A');
      }
    }
    ping();
    const id = setInterval(ping, 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    function tick() {
      const diff = Math.floor((Date.now() - mountTime.current.getTime()) / 1000);
      const d = Math.floor(diff / 86400);
      const h = Math.floor((diff % 86400) / 3600);
      const m = Math.floor((diff % 3600) / 60);
      setUptime(`${d}D ${String(h).padStart(2, '0')}H ${String(m).padStart(2, '0')}M`);
    }
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    supabase
      .from('alerts')
      .select('*')
      .order('timestamp', { ascending: false })
      .limit(400)
      .then(({ data }) => {
        if (data) setMockAlerts(data.map(a => ({
          id: a.id,
          threatClass: a.class as ThreatClass,
          confidence: Math.round(a.confidence * 100),
          timestamp: new Date(a.timestamp).getTime(),
          quantity: 1
        })))
      })
  }, [])

  useEffect(() => {
    const channel = supabase
      .channel('alerts-realtime')
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'alerts'
      }, (payload) => {
        const newAlert: Alert = {
          id: payload.new.id,
          threatClass: payload.new.class as ThreatClass,
          confidence: Math.round(payload.new.confidence * 100),
          timestamp: new Date(payload.new.timestamp).getTime(),
          quantity: 1
        }
        setMockAlerts(prev => [newAlert, ...prev])
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [])

  // Ajustes
  const [threshold, setThreshold] = useState(85);
  const [activeClasses, setActiveClasses] = useState<Record<ThreatClass, boolean>>({
    Perro: true,
    Gato: true,
    Humano: true,
  });
  const [scheduleMode, setScheduleMode] = useState('Noche (22:00 - 06:00)');
  const [pushEnabled, setPushEnabled] = useState(true);
  const [smsEnabled, setSmsEnabled] = useState(false);

  // --- Lógica y Derivación de Datos ---
  const lastAlert = mockAlerts[0] || null;

  const filteredHistory = useMemo(() => {
    const now = REFERENCE_DATE.getTime();
    const dayMs = 24 * 60 * 60 * 1000;
    let cutoff = now;

    switch (historyFilter) {
      case 'hoy': cutoff = now - dayMs; break;
      case 'semana': cutoff = now - dayMs * 7; break;
      case 'mes': cutoff = now - dayMs * 30; break;
      case 'anio': cutoff = now - dayMs * 365; break;
    }

    return mockAlerts.filter(a => a.timestamp >= cutoff);
  }, [historyFilter]);

  // KPIs
  const kpis = useMemo(() => {
    const now = REFERENCE_DATE.getTime();
    const dayMs = 24 * 60 * 60 * 1000;

    let totalHoy = 0;
    let totalSemana = 0;
    let totalMes = 0;
    let totalAnio = 0;

    const classCounts: Record<string, number> = { Perro: 0, Gato: 0, Humano: 0 };
    const hourCounts: Record<number, number> = {};

    mockAlerts.forEach(a => {
      const timeDiff = now - a.timestamp;
      if (timeDiff <= dayMs) totalHoy++;
      if (timeDiff <= dayMs * 7) totalSemana++;
      if (timeDiff <= dayMs * 30) totalMes++;
      if (timeDiff <= dayMs * 365) totalAnio++;

      classCounts[a.threatClass] = (classCounts[a.threatClass] || 0) + 1;

      const hour = new Date(a.timestamp).getHours();
      hourCounts[hour] = (hourCounts[hour] || 0) + 1;
    });

    let mostFrequentThreat = 'Ninguna';
    let maxThreatCount = 0;
    for (const [cls, count] of Object.entries(classCounts)) {
      if (count > maxThreatCount) {
        mostFrequentThreat = cls;
        maxThreatCount = count;
      }
    }

    let peakHour = 0;
    let maxHourCount = 0;
    for (const [hour, count] of Object.entries(hourCounts)) {
      if (count > maxHourCount) {
        peakHour = parseInt(hour, 10);
        maxHourCount = count;
      }
    }

    return { totalHoy, totalSemana, totalMes, totalAnio, mostFrequentThreat, peakHour };
  }, []);

  // Datos para Gráficas
  const barChartData = useMemo(() => {
    const hours = Array.from({ length: 24 }, (_, i) => ({ hora: `${i}:00`, cantidad: 0 }));
    mockAlerts.forEach(a => {
      const hour = new Date(a.timestamp).getHours();
      hours[hour].cantidad += 1;
    });
    return hours;
  }, []);

  const pieChartData = useMemo(() => {
    const counts: Record<ThreatClass, number> = { Perro: 0, Gato: 0, Humano: 0 };
    mockAlerts.forEach(a => {
      counts[a.threatClass]++;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, []);

  const formatDate = (ts: number, full = false) => {
    const d = new Date(ts);
    const dateStr = `${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getDate().toString().padStart(2, '0')}`;
    const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    return full ? `HOY, ${timeStr}` : `${dateStr} ${timeStr}`;
  };

  // --- Componentes Reutilizables ---
  const Card = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
    <div className={`glass rounded-2xl ${className}`}>
      {children}
    </div>
  );

  const Toggle = ({ active, onChange }: { active: boolean; onChange: (v: boolean) => void }) => (
    <button
      type="button"
      className={`relative inline-flex h-4 w-8 flex-shrink-0 cursor-pointer rounded-full p-1 transition-colors duration-200 ease-in-out focus:outline-none ${active ? 'bg-emerald-500 justify-end' : 'bg-zinc-700 justify-start'}`}
      onClick={() => onChange(!active)}
    >
      <span className={`inline-block h-2 w-2 transform rounded-full bg-white transition duration-200 ease-in-out`} />
    </button>
  );

  return (
    <div className={`min-h-screen ${isDarkMode ? 'dark bg-[#09090b] text-zinc-100' : 'bg-slate-50 text-slate-900'} font-mono p-4 md:p-6 lg:p-8 select-none transition-colors duration-300`}>
      <div className="max-w-6xl mx-auto space-y-4">

        {/* CABECERA */}
        <header className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 dark:bg-zinc-900/50 bg-white p-3 rounded-xl border dark:border-zinc-800 border-slate-200 shadow-sm dark:shadow-none">
          <div className="flex items-center gap-4">
            <div>
              <h1 className="text-xl font-bold tracking-tighter dark:text-zinc-100 text-slate-800">
                GALLINERO SEGURO <span className="text-emerald-500">v2.4</span>
              </h1>
              <p className="text-[10px] dark:text-zinc-500 text-slate-500 uppercase tracking-widest">Sistema de Vigilancia</p>
            </div>
            <div className="hidden md:block h-8 w-[1px] dark:bg-zinc-800 bg-slate-200 mx-2"></div>
            <div className={`flex items-center gap-2 px-3 py-1 rounded-full border ${systemActive ? 'bg-emerald-500/10 border-emerald-500/30 active-glow' : 'bg-red-500/10 border-red-500/30 alert-glow'}`}>
              <div className={`w-2 h-2 rounded-full ${systemActive ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`}></div>
              <span className={`text-[11px] font-bold uppercase ${systemActive ? 'text-emerald-500' : 'text-red-500'}`}>
                SISTEMA {systemActive ? 'ACTIVO' : 'INACTIVO'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-6 text-[11px] dark:text-zinc-400 text-slate-500">
            <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-zinc-800 transition-colors"
              aria-label="Toggle theme"
            >
              {isDarkMode ? <Sun className="w-4 h-4 text-zinc-400" /> : <Moon className="w-4 h-4 text-slate-500" />}
            </button>
            <Toggle active={systemActive} onChange={setSystemActive} />
            <div className="text-right hidden sm:block">
              <p className="dark:text-zinc-600 text-slate-400">TIEMPO DE ACTIVIDAD</p>
              <p className="font-mono dark:text-zinc-300 text-slate-700">{uptime}</p>
            </div>
            <div className="text-right hidden sm:block">
              <p className="dark:text-zinc-600 text-slate-400">SERVIDOR</p>
              <p className="text-emerald-400 dark:text-emerald-400 text-emerald-600">LATENCY {latency}</p>
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">

          {/* ASIDE IZQUIERDO: Última Alerta + Ajustes */}
          <aside className="lg:col-span-3 flex flex-col gap-4">
            <Card className="p-4 alert-glow border-red-500/50">
              <h2 className="text-xs font-bold text-red-500 mb-3 flex items-center gap-2 uppercase tracking-widest">
                <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></span> Última Alerta Detectada
              </h2>
              <div className="dark:bg-zinc-950/50 bg-white p-3 rounded-lg border dark:border-zinc-800 border-slate-200">
                {lastAlert ? (
                  <>
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <p className="text-[10px] dark:text-zinc-500 text-slate-500 uppercase">Clase detectada</p>
                        <p className="text-lg font-bold dark:text-zinc-100 text-slate-800 uppercase">{lastAlert.threatClass}</p>
                      </div>
                      <div className="bg-red-500/20 text-red-400 text-[10px] px-2 py-1 rounded font-bold uppercase">
                        {lastAlert.confidence > 90 ? 'CRÍTICO' : 'ALTO'}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-4">
                      <div className="dark:bg-zinc-900/50 bg-slate-50 p-2 rounded border dark:border-zinc-800/50 border-slate-200">
                        <p className="text-[9px] dark:text-zinc-500 text-slate-500 uppercase">Confianza</p>
                        <p className="text-md font-bold text-emerald-400">{lastAlert.confidence}%</p>
                      </div>
                      <div className="dark:bg-zinc-900/50 bg-slate-50 p-2 rounded border dark:border-zinc-800/50 border-slate-200">
                        <p className="text-[9px] dark:text-zinc-500 text-slate-500 uppercase">Cantidad</p>
                        <p className="text-md font-bold dark:text-zinc-200 text-slate-700">{String(lastAlert.quantity).padStart(2, '0')}</p>
                      </div>
                    </div>
                    <p className="text-[10px] dark:text-zinc-500 text-slate-500 mt-3 flex items-center gap-1 uppercase">
                      <Clock className="w-3 h-3" /> {formatDate(lastAlert.timestamp, true)}
                    </p>
                  </>
                ) : (
                  <p className="text-sm font-bold dark:text-zinc-500 text-slate-500 py-4 text-center">NO HAY ALERTAS</p>
                )}
              </div>
            </Card>

            <Card className="p-4 flex-1 flex flex-col gap-3">
              <h2 className="text-xs font-bold dark:text-zinc-400 text-slate-500 uppercase tracking-widest">Ajustes del Sistema</h2>

              <div className="space-y-4 text-[11px]">
                {/* Threshold */}
                <div>
                  <label className="dark:text-zinc-500 text-slate-500 block mb-1 uppercase">Umbral de Confianza ({threshold}%)</label>
                  <input
                    type="range"
                    min="50" max="99"
                    value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                    className="w-full h-1 dark:bg-zinc-800 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                  />
                </div>

                <div className="h-[1px] dark:bg-zinc-800 bg-slate-200"></div>

                {/* Classes */}
                <div className="space-y-2">
                  <label className="dark:text-zinc-500 text-slate-500 uppercase">Detección por Clase</label>
                  {MOCK_CLASSES.map(cls => (
                    <div key={cls} className="flex items-center justify-between p-2 dark:bg-zinc-900/30 bg-slate-50 rounded border dark:border-zinc-800 border-slate-200 transition-colors hover:bg-slate-100 dark:hover:bg-zinc-800/50">
                      <span className="dark:text-zinc-300 text-slate-700 capitalize">{cls}</span>
                      <input
                        type="checkbox"
                        checked={activeClasses[cls]}
                        onChange={(e) => setActiveClasses(prev => ({...prev, [cls]: e.target.checked}))}
                        className="accent-emerald-500 float-right cursor-pointer w-3.5 h-3.5 dark:bg-zinc-800 bg-slate-200 dark:border-zinc-700 border-slate-300 rounded"
                      />
                    </div>
                  ))}
                </div>

                <div className="h-[1px] dark:bg-zinc-800 bg-slate-200"></div>

                {/* Schedule */}
                <div>
                  <label className="dark:text-zinc-500 text-slate-500 block mb-1 uppercase">Horario Activo</label>
                  <select
                    className="w-full dark:bg-zinc-900 bg-slate-50 border dark:border-zinc-800 border-slate-200 p-2 rounded dark:text-zinc-300 text-slate-700 outline-none focus:border-emerald-500"
                    value={scheduleMode}
                    onChange={(e) => setScheduleMode(e.target.value)}
                  >
                    <option>Noche (22:00 - 06:00)</option>
                    <option>Día (06:00 - 22:00)</option>
                    <option>24 Horas</option>
                  </select>
                </div>

                <div className="h-[1px] dark:bg-zinc-800 bg-slate-200"></div>

                {/* Notifications */}
                <div className="flex items-center justify-between pt-1">
                  <span className="dark:text-zinc-400 text-slate-600 uppercase text-[10px]">Notificaciones Push</span>
                  <Toggle active={pushEnabled} onChange={setPushEnabled} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="dark:text-zinc-400 text-slate-600 uppercase text-[10px]">Notificaciones SMS</span>
                  <Toggle active={smsEnabled} onChange={setSmsEnabled} />
                </div>
              </div>
            </Card>
          </aside>

          {/* MAIN CENTRAL: KPIs + Gráficas + Historial */}
          <main className="lg:col-span-6 flex flex-col gap-4">

            {/* Rejilla de Mini KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <Card className="p-3 text-center sm:text-left shadow-sm dark:shadow-none">
                <p className="text-[9px] dark:text-zinc-500 text-slate-500 uppercase">Amenaza Común</p>
                <p className="text-sm font-bold text-red-500 dark:text-red-400 uppercase truncate">{kpis.mostFrequentThreat}</p>
              </Card>
              <Card className="p-3 text-center sm:text-left shadow-sm dark:shadow-none">
                <p className="text-[9px] dark:text-zinc-500 text-slate-500 uppercase">Hora Pico</p>
                <p className="text-sm font-bold dark:text-zinc-100 text-slate-800">{String(kpis.peakHour).padStart(2, '0')}:00</p>
              </Card>
              <Card className="p-3 text-center sm:text-left shadow-sm dark:shadow-none">
                <p className="text-[9px] dark:text-zinc-500 text-slate-500 uppercase">Hoy</p>
                <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">{kpis.totalHoy}</p>
              </Card>
              <Card className="p-3 text-center sm:text-left shadow-sm dark:shadow-none">
                <p className="text-[9px] dark:text-zinc-500 text-slate-500 uppercase">Semana</p>
                <p className="text-sm font-bold dark:text-zinc-100 text-slate-800">{kpis.totalSemana}</p>
              </Card>
              <Card className="p-3 text-center sm:text-left hidden sm:block shadow-sm dark:shadow-none">
                <p className="text-[9px] dark:text-zinc-500 text-slate-500 uppercase">Mes</p>
                <p className="text-sm font-bold dark:text-zinc-100 text-slate-800">{kpis.totalMes}</p>
              </Card>
            </div>

            {/* Actividad por Hora (Bar Chart) */}
            <Card className="p-4 flex flex-col h-[280px] shadow-sm dark:shadow-none">
              <div className="flex justify-between items-end mb-4">
                <h2 className="text-xs font-bold dark:text-zinc-400 text-slate-500 uppercase tracking-widest">Frecuencia de Alertas por Hora</h2>
              </div>
              <div className="flex-1 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barChartData} margin={{ top: 0, right: 0, left: -25, bottom: 0 }}>
                    <XAxis
                      dataKey="hora"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 10, fill: isDarkMode ? '#52525b' : '#94a3b8', fontFamily: 'monospace' }}
                      dy={5}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 10, fill: isDarkMode ? '#52525b' : '#94a3b8', fontFamily: 'monospace' }}
                    />
                    <RechartsTooltip
                      cursor={{ fill: isDarkMode ? 'rgba(39, 39, 42, 0.4)' : 'rgba(241, 245, 249, 0.8)' }}
                      contentStyle={{ backgroundColor: isDarkMode ? 'rgba(24, 24, 27, 0.9)' : 'rgba(255, 255, 255, 0.9)', borderColor: isDarkMode ? '#3f3f46' : '#e2e8f0', borderRadius: '8px', color: isDarkMode ? '#f4f4f5' : '#1e293b', fontSize: '12px' }}
                      itemStyle={{ color: '#ef4444' }}
                    />
                    <Bar dataKey="cantidad" fill="#ef4444" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            {/* Historial Reciente */}
            <Card className="p-4 flex-1 flex flex-col min-h-[300px] shadow-sm dark:shadow-none">
              <div className="flex justify-between items-center mb-3">
                <h2 className="text-xs font-bold dark:text-zinc-400 text-slate-500 uppercase tracking-widest">Historial Reciente</h2>
                <div className="flex gap-1">
                  {(['hoy', 'semana', 'mes', 'anio'] as const).map((filter, i) => (
                    <button
                      key={filter}
                      onClick={() => setHistoryFilter(filter)}
                      className={`text-[9px] px-2 py-1 uppercase font-bold border transition-colors ${
                        i === 0 ? 'rounded-l' : i === 3 ? 'rounded-r' : ''
                      } ${
                        historyFilter === filter
                          ? 'dark:bg-zinc-800 bg-slate-200 dark:border-zinc-700 border-slate-300 dark:text-emerald-400 text-emerald-600'
                          : 'dark:bg-zinc-900 bg-slate-50 dark:border-zinc-800 border-slate-200 dark:text-zinc-500 text-slate-500 hover:text-slate-700 dark:hover:text-zinc-300'
                      }`}
                    >
                      {filter === 'semana' ? 'Sem' : filter}
                    </button>
                  ))}
                </div>
              </div>
              <div className="overflow-hidden border dark:border-zinc-800 border-slate-200 rounded-xl dark:bg-zinc-950/50 bg-white flex-1 flex flex-col">
                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-[10px] text-left border-collapse">
                    <thead className="dark:bg-zinc-900/80 bg-slate-100 dark:text-zinc-500 text-slate-500 uppercase sticky top-0 z-10">
                      <tr className="border-b dark:border-zinc-800 border-slate-200 font-bold">
                        <th className="p-2.5">Marca de Tiempo</th>
                        <th className="p-2.5 text-center">Clase</th>
                        <th className="p-2.5 text-center">Cant.</th>
                        <th className="p-2.5 text-right">Confianza</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y dark:divide-zinc-800/50 divide-slate-100 font-mono dark:text-zinc-400 text-slate-600 overflow-y-auto custom-scrollbar">
                      {filteredHistory.slice(0, 10).map(alert => (
                        <tr key={alert.id} className="dark:hover:bg-zinc-800/30 hover:bg-slate-50 transition-colors">
                          <td className="p-2.5 dark:text-zinc-500 text-slate-500">
                            {formatDate(alert.timestamp)}
                          </td>
                          <td className={`p-2.5 text-center uppercase font-bold`} style={{ color: COLORS[alert.threatClass] }}>
                            {alert.threatClass}
                          </td>
                          <td className="p-2.5 text-center dark:text-zinc-300 text-slate-700">
                            {alert.quantity}
                          </td>
                          <td className="p-2.5 text-right dark:text-emerald-400 text-emerald-600">
                            {alert.confidence}%
                          </td>
                        </tr>
                      ))}
                      {filteredHistory.length === 0 && (
                        <tr>
                          <td colSpan={4} className="p-8 text-center dark:text-zinc-600 text-slate-400">
                            SIN REGISTROS EN ESTE PERIODO
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </Card>
          </main>

          {/* ASIDE DERECHO: Distribución Cíclica + Sistema */}
          <aside className="lg:col-span-3 flex flex-col gap-4">

            {/* Pie Chart / Distribución */}
            <Card className="p-4 flex flex-col flex-1 min-h-[300px] shadow-sm dark:shadow-none">
              <h2 className="text-xs font-bold dark:text-zinc-400 text-slate-500 uppercase tracking-widest mb-2">Distribución de Amenazas</h2>
              <div className="flex-1 w-full min-h-[180px] relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieChartData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={85}
                      paddingAngle={5}
                      dataKey="value"
                      stroke="none"
                    >
                      {pieChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[entry.name as ThreatClass]} />
                      ))}
                    </Pie>
                    <RechartsTooltip
                      contentStyle={{ backgroundColor: isDarkMode ? 'rgba(24, 24, 27, 0.9)' : 'rgba(255, 255, 255, 0.9)', borderColor: isDarkMode ? '#3f3f46' : '#e2e8f0', borderRadius: '8px', color: isDarkMode ? '#f4f4f5' : '#1e293b', fontSize: '12px' }}
                      itemStyle={{ color: isDarkMode ? '#fff' : '#000' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                {/* Centered Total */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-2xl font-bold dark:text-zinc-100 text-slate-800">{mockAlerts.length}</span>
                  <span className="text-[9px] dark:text-zinc-500 text-slate-500 uppercase">Eventos</span>
                </div>
              </div>
              <div className="space-y-3 mt-4">
                {pieChartData.map((data, idx) => {
                  const percentage = mockAlerts.length > 0 ? Math.round((data.value / mockAlerts.length) * 100) : 0;
                  return (
                    <div key={idx} className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: COLORS[data.name as ThreatClass] }}></div>
                        <span className="text-[11px] dark:text-zinc-300 text-slate-600 uppercase">{data.name}</span>
                      </div>
                      <span className="text-[11px] font-bold dark:text-zinc-100 text-slate-800">{percentage}%</span>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Estado de Sensores */}
            <Card className="p-4 shadow-sm dark:shadow-none">
              <h2 className="text-xs font-bold dark:text-zinc-400 text-slate-500 uppercase tracking-widest mb-3">Estado de Sensores</h2>
              <div className="space-y-2">
                <div className="flex justify-between items-center p-2 dark:bg-zinc-900/50 bg-slate-50 border dark:border-zinc-800/50 border-slate-200 rounded">
                  <span className="text-[10px] dark:text-zinc-400 text-slate-500 uppercase">Sensor PIR Frontal</span>
                  <span className="text-[10px] font-bold text-emerald-500 uppercase">OK</span>
                </div>
                <div className="flex justify-between items-center p-2 dark:bg-zinc-900/50 bg-slate-50 border dark:border-zinc-800/50 border-slate-200 rounded">
                  <span className="text-[10px] dark:text-zinc-400 text-slate-500 uppercase">Micrófono DB</span>
                  <span className="text-[10px] font-bold text-emerald-500 uppercase">64DB</span>
                </div>
                <div className="flex justify-between items-center p-2 dark:bg-zinc-900/50 bg-slate-50 border dark:border-zinc-800/50 border-slate-200 rounded">
                  <span className="text-[10px] dark:text-zinc-400 text-slate-500 uppercase">Luminosidad</span>
                  <span className="text-[10px] font-bold dark:text-zinc-500 text-slate-400 uppercase">1.2LUX</span>
                </div>
              </div>
            </Card>
          </aside>

        </div>

        <footer className="flex flex-col sm:flex-row justify-between items-center text-[9px] dark:text-zinc-600 text-slate-400 px-2 uppercase tracking-widest mt-4">
          <p>© 2024 POULTRY DEFENSE SYSTEMS INT. SECURE_CONNECTION: AES-256-GCM</p>
          <p className="mt-2 sm:mt-0">ESTADO: OPERACIONAL | SIN ERRORES EN LOG</p>
        </footer>

      </div>
    </div>
  );
}
