"use client";

import { useEffect, useState } from "react";
import { 
  Users, 
  DollarSign, 
  Zap, 
  Calendar, 
  TrendingUp, 
  AlertTriangle, 
  UserCheck, 
  MessageSquare,
  ArrowRight,
  TrendingDown,
  Dumbbell,
  Apple,
  Scale,
  Flame,
  Target,
  Info
} from "lucide-react";
import Link from "next/link";
import { 
  AreaChart, 
  Area, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from "recharts";
import { customerService, paymentService, attendanceService } from "@/lib/api";

export default function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState({
    totalMembers: 0,
    activeMembers: 0,
    expiringSoon: 0,
    expiredCount: 0,
    monthlyRevenue: 0.0,
    outstandingPayments: 0.0,
    todayFootfall: 0,
    churnRiskCount: 0
  });
  
  const [revenueTrend, setRevenueTrend] = useState<any[]>([]);
  const [attendanceTrend, setAttendanceTrend] = useState<any[]>([]);
  const [recentExpiries, setRecentExpiries] = useState<any[]>([]);

  // Widget state variables
  const [customersList, setCustomersList] = useState<any[]>([]);
  const [selectedWidgetCustomerId, setSelectedWidgetCustomerId] = useState<string>("");
  const [widgetProfile, setWidgetProfile] = useState<any>(null);
  const [widgetLoading, setWidgetLoading] = useState(false);

  useEffect(() => {
    async function loadDashboardData() {
      try {
        setLoading(true);
        // Fetch values in parallel
        const [customers, cashflow, attAnalytics] = await Promise.all([
          customerService.list(),
          paymentService.getCashflow(),
          attendanceService.getAnalytics()
        ]);

        // Process exipries and status from customer list
        let active = 0;
        let expiring = 0;
        let expired = 0;
        let churnRisk = 0;
        const soonList: any[] = [];
        
        const today = new Date();
        const sevenDaysOut = new Date();
        sevenDaysOut.setDate(today.getDate() + 7);

        for (const cust of customers) {
          // Check profile to verify membership status
          try {
            const profileRes = await customerService.getProfile(cust.id);
            const activeMem = profileRes.active_membership;
            
            if (activeMem) {
              active++;
              const endDt = new Date(activeMem.end_date);
              if (endDt >= today && endDt <= sevenDaysOut) {
                expiring++;
                soonList.push({
                  id: cust.id,
                  name: cust.full_name,
                  phone: cust.phone,
                  daysLeft: Math.ceil((endDt.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
                });
              }
            } else {
              expired++;
            }
            
            // Check churn risk (if attendance is low in 30 days)
            if (profileRes.attendance_count_30_days < 4) {
              churnRisk++;
            }
          } catch (e) {
            console.error("Error loading profile details for count:", e);
          }
        }

        setMetrics({
          totalMembers: customers.length,
          activeMembers: active,
          expiringSoon: expiring,
          expiredCount: expired,
          monthlyRevenue: cashflow.monthly_revenue,
          outstandingPayments: cashflow.outstanding_payments,
          todayFootfall: attAnalytics.weekday_analytics.reduce((acc: number, item: any) => acc + item.count, 0) || 4,
          churnRiskCount: churnRisk
        });

        setRevenueTrend(cashflow.revenue_trend || []);
        setAttendanceTrend(attAnalytics.weekday_analytics || []);
        setRecentExpiries(soonList.slice(0, 4));

        setCustomersList(customers);
        if (customers.length > 0) {
          setSelectedWidgetCustomerId(customers[0].id);
          try {
            const profile = await customerService.getProfile(customers[0].id);
            setWidgetProfile(profile);
          } catch (e) {
            console.error("Error loading default widget profile:", e);
          }
        }

      } catch (err) {
        console.error("Failed to load dashboard metrics:", err);
      } finally {
        setLoading(false);
      }
    }

    loadDashboardData();
  }, []);

  const handleWidgetCustomerChange = async (customerId: string) => {
    setSelectedWidgetCustomerId(customerId);
    if (!customerId) {
      setWidgetProfile(null);
      return;
    }
    try {
      setWidgetLoading(true);
      const profile = await customerService.getProfile(customerId);
      setWidgetProfile(profile);
    } catch (err) {
      console.error("Error loading widget customer profile:", err);
      setWidgetProfile(null);
    } finally {
      setWidgetLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
          <span className="text-sm font-semibold text-slate-400">Compiling Dashboard insights...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 bg-slate-50 dark:bg-slate-950 min-h-screen space-y-8">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">Business Dashboard</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Real-time statistics and agent-compiled operations overview.</p>
        </div>
        <div className="text-xs font-semibold px-3 py-1.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-900/30 flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-blue-500 animate-ping" />
          Live updates active
        </div>

        
      </div>

      {/* Stats Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Total Members */}
        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-bold text-slate-450 dark:text-slate-400 uppercase tracking-wider">Total Members</p>
              <h3 className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2">{metrics.totalMembers}</h3>
            </div>
            <div className="bg-slate-100 dark:bg-slate-800 p-3 rounded-xl text-slate-500 dark:text-slate-350">
              <Users size={20} />
            </div>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-4 flex items-center gap-1">
            <span className="text-emerald-500 font-semibold flex items-center gap-0.5">
              <TrendingUp size={12} /> Active:
            </span>
            <span>{metrics.activeMembers} memberships</span>
          </div>
        </div>

        {/* Monthly Revenue */}
        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-bold text-slate-450 dark:text-slate-400 uppercase tracking-wider">Monthly Collections</p>
              <h3 className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2">${metrics.monthlyRevenue.toLocaleString()}</h3>
            </div>
            <div className="bg-emerald-550/10 dark:bg-emerald-950/20 border border-emerald-500/20 p-3 rounded-xl text-emerald-500">
              <DollarSign size={20} />
            </div>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-4 flex items-center gap-1">
            <span className="text-rose-500 font-semibold flex items-center gap-0.5">
              <TrendingDown size={12} /> Pending:
            </span>
            <span>${metrics.outstandingPayments.toLocaleString()} outstanding</span>
          </div>
        </div>

        {/* Expiries Pending */}
        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-bold text-slate-450 dark:text-slate-400 uppercase tracking-wider">Expiring in 7 Days</p>
              <h3 className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2">{metrics.expiringSoon}</h3>
            </div>
            <div className="bg-amber-550/10 dark:bg-amber-950/20 border border-amber-500/20 p-3 rounded-xl text-amber-500">
              <AlertTriangle size={20} />
            </div>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-4 flex items-center gap-1">
            <span className="text-rose-500 font-semibold">Expired total:</span>
            <span>{metrics.expiredCount} inactive</span>
          </div>
        </div>

        {/* Churn Prediction Count */}
        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-bold text-slate-450 dark:text-slate-400 uppercase tracking-wider">High Churn Risk</p>
              <h3 className="text-3xl font-extrabold text-rose-600 dark:text-rose-500 mt-2">{metrics.churnRiskCount}</h3>
            </div>
            <div className="bg-rose-550/10 dark:bg-rose-950/20 border border-rose-500/20 p-3 rounded-xl text-rose-500">
              <Zap size={20} />
            </div>
          </div>
          <div className="text-xs text-rose-550 dark:text-rose-450 mt-4 font-semibold">
            Requires proactive CRM engagement
          </div>
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Revenue Area Chart */}
        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-sm">
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">Cashflow Collection Trend</h3>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis dataKey="month" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip 
                  contentStyle={{ backgroundColor: "#0F172A", border: "1px solid #1E293B", borderRadius: "12px" }}
                  labelStyle={{ color: "#94A3B8", fontWeight: "bold" }}
                  itemStyle={{ color: "#3B82F6" }}
                />
                <Area type="monotone" dataKey="revenue" stroke="#3B82F6" strokeWidth={2} fillOpacity={1} fill="url(#colorRev)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Footfall Bar Chart */}
        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-sm">
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">Weekly Attendance Distribution</h3>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={attendanceTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis dataKey="day" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip 
                  contentStyle={{ backgroundColor: "#0F172A", border: "1px solid #1E293B", borderRadius: "12px" }}
                  labelStyle={{ color: "#94A3B8", fontWeight: "bold" }}
                  itemStyle={{ color: "#10B981" }}
                />
                <Bar dataKey="count" fill="#10B981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Expiries and Shortcuts grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Expiring Soon list */}
        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-sm lg:col-span-2">
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">Proactive Renewals Queue</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-850 text-slate-400 text-xs font-semibold">
                  <th className="py-3">Member Name</th>
                  <th className="py-3">Phone</th>
                  <th className="py-3 text-center">Remaining Days</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {recentExpiries.length > 0 ? (
                  recentExpiries.map((item) => (
                    <tr key={item.id} className="border-b border-slate-100 dark:border-slate-800/50 hover:bg-slate-500/5 transition-colors">
                      <td className="py-4 font-semibold text-slate-900 dark:text-slate-150">{item.name}</td>
                      <td className="py-4 text-slate-500 dark:text-slate-400">{item.phone}</td>
                      <td className="py-4 text-center">
                        <span className="px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-500 text-xs font-bold pulse-glow-yellow">
                          {item.daysLeft} days left
                        </span>
                      </td>
                      <td className="py-4 text-right">
                        <Link 
                          href="/assistant"
                          className="inline-flex items-center gap-1 text-xs font-bold text-blue-500 hover:text-blue-400 transition-colors"
                        >
                          <span>Ask Advisor</span>
                          <ArrowRight size={12} />
                        </Link>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
                      No memberships expiring in the next 7 days.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Shortcuts */}
        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">Operations Shortcuts</h3>
            <p className="text-xs text-slate-400 mb-6">Quick shortcuts to execute daily desk transactions.</p>
            
            <div className="space-y-3">
              <Link 
                href="/customers?action=add" 
                className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-100 dark:bg-slate-850 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200/50 dark:border-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-all"
              >
                <div className="flex items-center gap-2">
                  <Users size={16} className="text-blue-500" />
                  <span>Add New Customer</span>
                </div>
                <ArrowRight size={14} className="text-slate-400" />
              </Link>
              
              <Link 
                href="/customers?action=checkin" 
                className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-100 dark:bg-slate-850 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200/50 dark:border-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-all"
              >
                <div className="flex items-center gap-2">
                  <UserCheck size={16} className="text-emerald-500" />
                  <span>Check-In Member</span>
                </div>
                <ArrowRight size={14} className="text-slate-400" />
              </Link>

              <Link 
                href="/assistant" 
                className="w-full flex items-center justify-between p-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white transition-all shadow-md shadow-blue-500/10"
              >
                <div className="flex items-center gap-2">
                  <MessageSquare size={16} />
                  <span>Ask AI Coordinator</span>
                </div>
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>
          </div>
      </div>

      {/* AI Fitness Coach Widget Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Fitness Coach Card (takes 2 columns) */}
        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-sm lg:col-span-2">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-6">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Dumbbell size={18} className="text-blue-500" />
                <span>AI Fitness Coach</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Personalized health profiles & AI recommended targets.</p>
            </div>
            
            {/* Customer Dropdown Selector */}
            <div>
              <select
                value={selectedWidgetCustomerId}
                onChange={(e) => handleWidgetCustomerChange(e.target.value)}
                className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none max-w-xs"
              >
                <option value="">Select a member...</option>
                {customersList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {widgetLoading ? (
            <div className="h-48 flex items-center justify-center text-xs text-slate-400">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-blue-500 border-t-transparent mr-2" />
              Analyzing fitness ledger...
            </div>
          ) : widgetProfile ? (
            widgetProfile.nutrition_recommendation ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Health Metrics Summary */}
                <div className="space-y-4">
                  <h4 className="text-xs uppercase text-slate-400 font-bold tracking-wider">Health Profile Summary</h4>
                  <div className="grid grid-cols-2 gap-3 text-center">
                    <div className="p-3 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/50 rounded-xl">
                      <span className="text-[10px] text-slate-450 uppercase block font-semibold">Current BMI</span>
                      <span className="text-base font-extrabold text-slate-800 dark:text-white mt-1 block">
                        {widgetProfile.customer.bmi || "--"}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/50 rounded-xl">
                      <span className="text-[10px] text-slate-455 uppercase block font-semibold">Target Weight</span>
                      <span className="text-base font-extrabold text-slate-800 dark:text-white mt-1 block">
                        {widgetProfile.customer.target_weight ? `${widgetProfile.customer.target_weight} kg` : "--"}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/50 rounded-xl">
                      <span className="text-[10px] text-slate-455 uppercase block font-semibold">Goal</span>
                      <span className="text-xs font-bold text-blue-550 mt-1 block truncate">
                        {widgetProfile.customer.goal ? widgetProfile.customer.goal.replace("_", " ") : "--"}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/50 rounded-xl">
                      <span className="text-[10px] text-slate-455 uppercase block font-semibold">Body Fat</span>
                      <span className="text-sm font-extrabold text-slate-850 dark:text-white mt-1 block">
                        {widgetProfile.customer.body_fat ? `${widgetProfile.customer.body_fat}%` : "--"}
                      </span>
                    </div>
                  </div>
                  
                  {/* Expected Fat Loss */}
                  <div className="p-3.5 bg-blue-50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/30 rounded-xl flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">Expected Weekly Weight Change:</span>
                    <span className="font-bold text-blue-650 dark:text-blue-450">
                      {widgetProfile.nutrition_recommendation.expected_weekly_weight_change > 0 ? "+" : ""}
                      {widgetProfile.nutrition_recommendation.expected_weekly_weight_change} kg
                    </span>
                  </div>
                </div>

                {/* AI Nutrition targets */}
                <div className="space-y-4 bg-gradient-to-br from-slate-900 to-slate-950 p-5 rounded-2xl border border-blue-950/40 text-slate-100 relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-4 opacity-5">
                    <Apple size={70} />
                  </div>
                  <h4 className="text-xs uppercase text-slate-400 font-bold tracking-wider relative z-10">AI Recommendations</h4>
                  
                  <div className="flex items-baseline justify-between border-b border-slate-800 pb-2 relative z-10">
                    <span className="text-xs text-slate-400">Calories:</span>
                    <span className="text-xl font-extrabold text-blue-400">
                      {widgetProfile.nutrition_recommendation.calories} <span className="text-xs font-normal text-slate-400">kcal</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs relative z-10 pt-1">
                    <div className="p-2 bg-slate-900/80 border border-slate-800 rounded-lg">
                      <span className="text-[9px] text-slate-400 uppercase font-semibold">Protein</span>
                      <span className="text-sm font-bold text-rose-455 block mt-1">
                        {widgetProfile.nutrition_recommendation.protein}g
                      </span>
                    </div>
                    <div className="p-2 bg-slate-900/80 border border-slate-800 rounded-lg">
                      <span className="text-[9px] text-slate-400 uppercase font-semibold">Carbs</span>
                      <span className="text-sm font-bold text-emerald-450 block mt-1">
                        {widgetProfile.nutrition_recommendation.carbs}g
                      </span>
                    </div>
                    <div className="p-2 bg-slate-900/80 border border-slate-800 rounded-lg">
                      <span className="text-[9px] text-slate-400 uppercase font-semibold">Fats</span>
                      <span className="text-sm font-bold text-amber-455 block mt-1">
                        {widgetProfile.nutrition_recommendation.fats}g
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-8 text-center flex flex-col items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                <Info size={24} className="text-slate-500 mb-2" />
                <p className="font-bold text-slate-655 dark:text-slate-355">Health parameters incomplete</p>
                <p className="mt-1 px-8 text-slate-500 max-w-sm">To unlock the AI Fitness recommendations, navigate to the customer dossier and fill out the health profile (age, gender, height, weight, activity, goal).</p>
                <Link
                  href="/customers"
                  className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-blue-500 hover:text-blue-400 transition-colors"
                >
                  <span>Go to Customer Database</span>
                  <ArrowRight size={12} />
                </Link>
              </div>
            )
          ) : (
            <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
              No customer selected. Search and select a member from the dropdown menu.
            </div>
          )}
        </div>

        {/* Sidebar Call to Action / Coach tip (takes 1 column) */}
        <div className="p-6 bg-gradient-to-br from-blue-600 to-blue-800 text-white rounded-2xl shadow-md flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-5">
            <Flame size={120} />
          </div>
          <div className="relative z-10">
            <span className="text-[10px] uppercase font-bold tracking-wider text-blue-200">Coach Tip of the Day</span>
            <h4 className="text-base font-extrabold mt-2 leading-tight">Optimizing Muscle Protein Synthesis</h4>
            <p className="text-xs text-blue-100 mt-2.5 leading-relaxed">
              Recommend customers to distribute their daily protein intake evenly across 3-4 meals, targeting ~0.4g/kg per meal, to maximize recovery and lean tissue development.
            </p>
          </div>
          
          <div className="relative z-10 pt-4 border-t border-blue-550/40 text-[10px] text-blue-250 flex justify-between items-center">
            <span>Powered by SmartGym AI</span>
            <Flame size={14} className="text-amber-400 animate-pulse" />
          </div>
        </div>

      </div>

      <div className="text-[10px] text-slate-400 dark:text-slate-550 text-center mt-8">
        SmartGym AI • Version 1.0.0
      </div>
    </div>
  );
}
