"use client";

import { useEffect, useState } from "react";
import { 
  CalendarCheck, 
  Search, 
  ArrowRight,
  TrendingUp, 
  UserCheck, 
  Users, 
  AlertTriangle,
  Smile,
  CheckCircle2,
  AlertCircle
} from "lucide-react";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from "recharts";
import { attendanceService, customerService } from "@/lib/api";

export default function AttendancePage() {
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  // Analytics states
  const [weekdayData, setWeekdayData] = useState<any[]>([]);
  const [mostActive, setMostActive] = useState<any[]>([]);
  const [leastActive, setLeastActive] = useState<any[]>([]);

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const [allLogs, analytics, cList] = await Promise.all([
        attendanceService.list(),
        attendanceService.getAnalytics(),
        customerService.list()
      ]);
      
      // Enrich logs with customer details
      const enrichedLogs = allLogs.map((log: any) => {
        const cust = cList.find((c: any) => c.id === log.customer_id);
        return {
          ...log,
          name: cust ? cust.full_name : "Unknown Member",
          phone: cust ? cust.phone : "N/A"
        };
      });

      setLogs(enrichedLogs);
      setCustomers(cList);
      setWeekdayData(analytics.weekday_analytics || []);
      setMostActive(analytics.most_active || []);
      setLeastActive(analytics.least_active || []);
    } catch {
      showToast("Could not sync attendance registries.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    
    // Check for checkin parameter in redirect
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get("action") === "checkin") {
        // Can focus the select dropdown
      }
    }
  }, []);

  const handlePostCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerId) {
      showToast("Please select a customer.", "error");
      return;
    }
    try {
      await attendanceService.checkIn(selectedCustomerId);
      const cust = customers.find(c => c.id === selectedCustomerId);
      showToast(`Checked in ${cust ? cust.full_name : "member"}!`);
      setSelectedCustomerId("");
      loadData();
    } catch (err: any) {
      showToast(err.response?.data?.detail || "Check-in failed.", "error");
    }
  };

  // Filter logs by search input
  const filteredLogs = logs.filter(l => 
    l.name.toLowerCase().includes(search.toLowerCase()) || 
    l.phone.includes(search)
  );

  return (
    <div className="p-8 bg-slate-50 dark:bg-slate-950 min-h-screen relative">
      {/* Toast alert */}
      {toast && (
        <div className={`fixed bottom-6 right-6 z-55 flex items-center gap-2 px-5 py-3.5 rounded-xl border text-sm font-semibold shadow-2xl transition-all duration-300 ${
          toast.type === "success" 
            ? "bg-slate-900 border-slate-800 text-emerald-450" 
            : "bg-rose-950 border-rose-900 text-rose-400"
        }`}>
          {toast.type === "success" ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">Attendance Monitor</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Register daily check-ins, observe weekday footfall, and track customer engagement rates.</p>
        </div>
      </div>

      {/* Grid: Quick check-in & statistics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
        {/* Quick Check-in card */}
        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">Front Desk Check-In</h3>
            <p className="text-xs text-slate-400 mb-6">Select checking-in member to log timestamp.</p>
            
            <form onSubmit={handlePostCheckIn} className="space-y-4">
              <div>
                <label className="block text-[10px] text-slate-455 font-bold uppercase tracking-wider mb-1">Choose Member</label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm focus:outline-none"
                  required
                >
                  <option value="">-- Choose Member --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={!selectedCustomerId}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-650 hover:bg-emerald-600 disabled:bg-emerald-800 disabled:text-slate-400 text-sm font-semibold text-white transition-all shadow-md shadow-emerald-500/10"
              >
                <UserCheck size={16} />
                <span>Mark Present Today</span>
              </button>
            </form>
          </div>
          
          <div className="text-[10px] text-emerald-500 font-semibold flex items-center gap-1.5 mt-6 justify-center">
            <Smile size={12} />
            <span>Updates database cache immediately.</span>
          </div>
        </div>

        {/* Attendance chart card */}
        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-sm lg:col-span-2">
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">Traffic Peaks</h3>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekdayData} margin={{ top: 5, right: 5, left: -25, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis dataKey="day" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip 
                  contentStyle={{ backgroundColor: "#0F172A", border: "1px solid #1E293B", borderRadius: "12px" }}
                  labelStyle={{ color: "#94A3B8", fontWeight: "bold" }}
                  itemStyle={{ color: "#10B981" }}
                />
                <Bar dataKey="count" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Lists of Active and Inactive members */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Live check-ins table */}
        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-sm lg:col-span-2">
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">Today's Check-In Log</h3>
          <div className="relative mb-4">
            <Search className="absolute left-3 top-2.5 text-slate-400" size={14} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search check-ins by name or phone..."
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs focus:outline-none"
            />
          </div>
          <div className="overflow-y-auto max-h-80">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 font-semibold text-slate-400 bg-slate-50 dark:bg-slate-900/10">
                  <th className="py-2.5 px-4">Checked-In At</th>
                  <th className="py-2.5 px-4">Member Name</th>
                  <th className="py-2.5 px-4">Phone Number</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-slate-400">Loading daily log...</td>
                  </tr>
                ) : filteredLogs.length > 0 ? (
                  filteredLogs.map((l) => (
                    <tr key={l.id} className="border-b border-slate-100 dark:border-slate-800/50">
                      <td className="py-3 px-4 font-mono text-slate-500">
                        {new Date(l.timestamp).toLocaleTimeString()}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-800 dark:text-slate-200">{l.name}</td>
                      <td className="py-3 px-4 text-slate-500">{l.phone}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-slate-505">No members checked in yet today.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Engagement lists */}
        <div className="space-y-6">
          {/* Most Active */}
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-sm">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <TrendingUp size={16} className="text-emerald-500" />
              <span>High Engagement (30 Days)</span>
            </h4>
            <div className="space-y-3">
              {mostActive.map((item, idx) => (
                <div key={idx} className="flex justify-between items-center p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-350">{item.name}</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 font-bold">
                    {item.count} sessions
                  </span>
                </div>
              ))}
              {mostActive.length === 0 && (
                <p className="text-xs text-slate-500 text-center py-4">No active attendance recorded.</p>
              )}
            </div>
          </div>

          {/* Churn Alarm (Inactive Members) */}
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-sm">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <AlertTriangle size={16} className="text-rose-500" />
              <span>CRM Recall Targets</span>
            </h4>
            <div className="space-y-3">
              {leastActive.map((item, idx) => (
                <div key={idx} className="flex justify-between items-center p-2.5 rounded-xl bg-rose-500/5 border border-rose-500/10 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-350">{item.name}</span>
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-500 font-bold">
                    0 sessions
                  </span>
                </div>
              ))}
              {leastActive.length === 0 && (
                <p className="text-xs text-slate-500 text-center py-4 text-emerald-500">All members actively training!</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
