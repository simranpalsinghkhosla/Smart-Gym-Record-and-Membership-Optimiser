"use client";

import { useEffect, useState } from "react";
import { 
  Users, 
  Search, 
  Plus, 
  Download, 
  Trash2, 
  Eye, 
  CalendarPlus,
  UserCheck,
  X,
  Sparkles,
  Phone,
  Mail,
  MapPin,
  HeartHandshake,
  CheckCircle2,
  AlertCircle,
  Scale,
  Flame,
  Dumbbell,
  Calendar,
  Edit3,
  Save,
  LineChart as LineChartIcon,
  Apple,
  Info
} from "lucide-react";
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from "recharts";
import { customerService, membershipService, paymentService, attendanceService, authService } from "@/lib/api";

export default function CustomersPage() {
  const [customers, setCustomers] = useState<any[]>([]);
  const [filteredCustomers, setFilteredCustomers] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("ALL"); // ALL, ACTIVE, EXPIRED, EXPIRING_SOON, OVERDUE
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState("STAFF");
  
  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<any | null>(null);
  
  // Toast notifications
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  // Tabbed profile details state
  const [activeTab, setActiveTab] = useState<"overview" | "fitness">("overview");
  const [isEditingHealth, setIsEditingHealth] = useState(false);
  const [activeChartTab, setActiveChartTab] = useState<"weight" | "bmi" | "bodyfat">("weight");

  // Health Profile Update Form inputs
  const [healthAge, setHealthAge] = useState("");
  const [healthGender, setHealthGender] = useState("Male");
  const [healthHeight, setHealthHeight] = useState("");
  const [healthWeight, setHealthWeight] = useState("");
  const [healthActivity, setHealthActivity] = useState("SEDENTARY");
  const [healthGoal, setHealthGoal] = useState("WEIGHT_LOSS");
  const [healthBodyFat, setHealthBodyFat] = useState("");
  const [healthTargetWeight, setHealthTargetWeight] = useState("");

  // Log Progress Form inputs
  const [logWeight, setLogWeight] = useState("");
  const [logBodyFat, setLogBodyFat] = useState("");

  // Form states for new customer
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [emergency, setEmergency] = useState("");
  const [notes, setNotes] = useState("");
  const [memType, setMemType] = useState("Monthly");
  const [memCost, setMemCost] = useState("50.00");
  const [payStatus, setPayStatus] = useState("PAID");

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const loadCustomers = async () => {
    try {
      setLoading(true);
      const list = await customerService.list();
      
      // Fetch status for each customer in parallel
      const enrichedList = await Promise.all(
        list.map(async (c: any) => {
          try {
            const status = await membershipService.getStatus(c.id);
            return { ...c, membershipStatus: status };
          } catch {
            return { ...c, membershipStatus: { status: "expired", remaining_days: 0, color: "red" } };
          }
        })
      );
      
      setCustomers(enrichedList);
      setFilteredCustomers(enrichedList);
    } catch {
      showToast("Failed to load customer list.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers();
    authService.getCurrentUser().then(profile => setUserRole(profile.role)).catch(() => {});
    
    // Check if redirect parameters exist
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get("action") === "add") {
        setShowAddModal(true);
      }
    }
  }, []);

  // Filter & Search handler
  useEffect(() => {
    let result = customers;
    
    if (search) {
      result = result.filter(c => 
        c.full_name.toLowerCase().includes(search.toLowerCase()) ||
        c.phone.includes(search) ||
        (c.email && c.email.toLowerCase().includes(search.toLowerCase()))
      );
    }
    
    if (filterType !== "ALL") {
      result = result.filter(c => {
        const status = c.membershipStatus?.status;
        const pStatus = c.membershipStatus?.payment_status;
        
        if (filterType === "ACTIVE") return status === "active" || status === "expiring_soon";
        if (filterType === "EXPIRED") return status === "expired";
        if (filterType === "EXPIRING_SOON") return status === "expiring_soon";
        if (filterType === "OVERDUE") return pStatus === "OVERDUE" || pStatus === "PENDING";
        return true;
      });
    }
    
    setFilteredCustomers(result);
  }, [search, filterType, customers]);

  // Add Customer Form Submit handler
  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      // 1. Create customer profile
      const customer = await customerService.create({
        full_name: name,
        phone,
        email: email || undefined,
        address: address || undefined,
        emergency_contact: emergency || undefined,
        notes: notes || undefined
      });

      // 2. Set dates
      const start = new Date();
      const end = new Date();
      if (memType === "Monthly") {
        end.setDate(start.getDate() + 30);
      } else if (memType === "Quarterly") {
        end.setDate(start.getDate() + 90);
      } else {
        end.setDate(start.getDate() + 365);
      }

      // 3. Create membership contract
      const membership = await membershipService.create({
        customer_id: customer.id,
        membership_type: memType,
        start_date: start.toISOString().split("T")[0],
        end_date: end.toISOString().split("T")[0],
        cost: parseFloat(memCost),
        payment_status: payStatus
      });

      // 4. Record transaction log if Paid
      if (payStatus === "PAID") {
        await paymentService.create({
          customer_id: customer.id,
          membership_id: membership.id,
          amount: parseFloat(memCost),
          payment_method: "CARD",
          status: "PAID"
        });
      }

      showToast(`Successfully registered ${name}!`);
      setShowAddModal(false);
      
      // Reset Form fields
      setName("");
      setPhone("");
      setEmail("");
      setAddress("");
      setEmergency("");
      setNotes("");
      
      loadCustomers();
    } catch (err: any) {
      showToast(err.response?.data?.detail || "Could not add customer profile.", "error");
    }
  };

  // Check In member handler
  const handleCheckIn = async (customerId: string, name: string) => {
    try {
      await attendanceService.checkIn(customerId);
      showToast(`Checked in ${name} present today!`);
      loadCustomers();
    } catch (err: any) {
      showToast(err.response?.data?.detail || "Already checked in today.", "error");
    }
  };

  // Delete Customer handler
  const handleDeleteCustomer = async (customerId: string, name: string) => {
    if (!confirm(`Are you sure you want to permanently delete ${name}?`)) return;
    try {
      await customerService.delete(customerId);
      showToast(`Deleted ${name} from databases.`);
      loadCustomers();
    } catch {
      showToast("Could not delete customer.", "error");
    }
  };

  // Load and show details modal
  const handleViewProfile = async (customerId: string) => {
    try {
      setSelectedCustomerId(customerId);
      const profile = await customerService.getProfile(customerId);
      setSelectedProfile(profile);
      
      // Initialize health form states from loaded profile
      const cust = profile.customer || {};
      setHealthAge(cust.age !== null && cust.age !== undefined ? cust.age.toString() : "");
      setHealthGender(cust.gender || "Male");
      setHealthHeight(cust.height_cm !== null && cust.height_cm !== undefined ? cust.height_cm.toString() : "");
      setHealthWeight(cust.weight_kg !== null && cust.weight_kg !== undefined ? cust.weight_kg.toString() : "");
      setHealthActivity(cust.activity_level || "SEDENTARY");
      setHealthGoal(cust.goal || "WEIGHT_LOSS");
      setHealthBodyFat(cust.body_fat !== null && cust.body_fat !== undefined ? cust.body_fat.toString() : "");
      setHealthTargetWeight(cust.target_weight !== null && cust.target_weight !== undefined ? cust.target_weight.toString() : "");
      
      setLogWeight(cust.weight_kg !== null && cust.weight_kg !== undefined ? cust.weight_kg.toString() : "");
      setLogBodyFat(cust.body_fat !== null && cust.body_fat !== undefined ? cust.body_fat.toString() : "");
      
      setActiveTab("overview");
      setIsEditingHealth(false);
      setShowProfileModal(true);
    } catch {
      showToast("Could not retrieve profile files.", "error");
    }
  };

  const handleUpdateHealth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerId) return;
    try {
      const data = {
        age: healthAge !== "" ? parseInt(healthAge) : null,
        gender: healthGender,
        height_cm: healthHeight !== "" ? parseFloat(healthHeight) : null,
        weight_kg: healthWeight !== "" ? parseFloat(healthWeight) : null,
        activity_level: healthActivity,
        goal: healthGoal,
        body_fat: healthBodyFat !== "" ? parseFloat(healthBodyFat) : null,
        target_weight: healthTargetWeight !== "" ? parseFloat(healthTargetWeight) : null,
      };
      
      await customerService.update(selectedCustomerId, data);
      showToast("Health profile updated successfully!");
      setIsEditingHealth(false);
      
      // Reload profile
      const profile = await customerService.getProfile(selectedCustomerId);
      setSelectedProfile(profile);
      loadCustomers(); // Refresh grid
    } catch (err: any) {
      showToast(err.response?.data?.detail || "Could not update health profile.", "error");
    }
  };

  const handleLogProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerId) return;
    try {
      const data = {
        weight: parseFloat(logWeight),
        body_fat: logBodyFat !== "" ? parseFloat(logBodyFat) : undefined,
      };
      
      await customerService.addProgress(selectedCustomerId, data);
      showToast("Fitness progress logged!");
      
      // Reload profile
      const profile = await customerService.getProfile(selectedCustomerId);
      setSelectedProfile(profile);
      loadCustomers(); // Refresh grid
    } catch (err: any) {
      showToast(err.response?.data?.detail || "Could not log progress.", "error");
    }
  };

  return (
    <div className="p-8 bg-slate-50 dark:bg-slate-950 min-h-screen relative">
      {/* Toast Alert */}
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

      {/* Header operations */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">Customer Database</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Add, search, edit membership statuses, and check-in members.</p>
        </div>
        <div className="flex items-center gap-3">
          <a
            href={customerService.exportUrl()}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors shadow-sm"
          >
            <Download size={16} />
            <span>Export CSV</span>
          </a>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white shadow-lg shadow-blue-500/10 transition-colors"
          >
            <Plus size={16} />
            <span>Add Customer</span>
          </button>
        </div>
      </div>

      {/* Search & Filter section */}
      <div className="flex flex-col md:flex-row gap-4 mb-6 bg-white dark:bg-slate-900/60 p-4 border border-slate-200 dark:border-slate-800/80 rounded-2xl">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-3 text-slate-400" size={16} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by full name, phone number or email..."
            className="w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-sm placeholder-slate-400 dark:placeholder-slate-650 focus:outline-none focus:border-blue-500 transition-colors"
          />
        </div>
        
        {/* Filter Badges */}
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {["ALL", "ACTIVE", "EXPIRED", "EXPIRING_SOON", "OVERDUE"].map((t) => (
            <button
              key={t}
              onClick={() => setFilterType(t)}
              className={`text-xs font-bold px-3.5 py-2.5 rounded-xl border transition-all ${
                filterType === t 
                  ? "bg-blue-600 border-blue-650 text-white" 
                  : "bg-slate-50 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-450 hover:bg-slate-100 dark:hover:bg-slate-850"
              }`}
            >
              {t.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      {/* Main Customers Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800/80 text-slate-400 dark:text-slate-400 text-xs font-bold uppercase tracking-wider bg-slate-50 dark:bg-slate-900/50">
                <th className="py-4 px-6">Member Details</th>
                <th className="py-4 px-6">Phone Number</th>
                <th className="py-4 px-6">Membership Plan</th>
                <th className="py-4 px-6 text-center">Remaining Days</th>
                <th className="py-4 px-6 text-center">Status</th>
                <th className="py-4 px-6 text-right">Desk Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400 bg-slate-900/10">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-t-transparent mx-auto mb-2" />
                    Syncing customer ledger...
                  </td>
                </tr>
              ) : filteredCustomers.length > 0 ? (
                filteredCustomers.map((cust) => {
                  const status = cust.membershipStatus || { status: "expired", remaining_days: 0, color: "red" };
                  
                  return (
                    <tr key={cust.id} className="border-b border-slate-200 dark:border-slate-800/40 hover:bg-slate-500/5 transition-colors">
                      <td className="py-4 px-6">
                        <div className="flex flex-col">
                          <span className="font-bold text-slate-900 dark:text-slate-100">{cust.full_name}</span>
                          <span className="text-xs text-slate-550 dark:text-slate-450">{cust.email || "No Email listed"}</span>
                        </div>
                      </td>
                      <td className="py-4 px-6 text-slate-600 dark:text-slate-400">{cust.phone}</td>
                      <td className="py-4 px-6 font-semibold text-slate-700 dark:text-slate-300">
                        {status.membership_type || "No Plan active"}
                      </td>
                      <td className="py-4 px-6 text-center font-bold text-slate-650 dark:text-slate-350">
                        {status.remaining_days > 0 ? `${status.remaining_days} days` : "0 days"}
                      </td>
                      <td className="py-4 px-6 text-center">
                        <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                          status.color === "green" 
                            ? "bg-emerald-500/10 text-emerald-500" 
                            : status.color === "yellow"
                            ? "bg-amber-500/10 text-amber-500 animate-pulse"
                            : "bg-rose-500/10 text-rose-500"
                        }`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${
                            status.color === "green" 
                              ? "bg-emerald-500" 
                              : status.color === "yellow"
                              ? "bg-amber-500"
                              : "bg-rose-500"
                          }`} />
                          {status.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-right space-x-2">
                        {/* Attendance present today checkbox */}
                        <button
                          onClick={() => handleCheckIn(cust.id, cust.full_name)}
                          className="p-2 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 transition-colors"
                          title="Check-In Present"
                        >
                          <UserCheck size={15} />
                        </button>
                        
                        <button
                          onClick={() => handleViewProfile(cust.id)}
                          className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-600 dark:text-slate-300 transition-colors"
                          title="View Profile Details"
                        >
                          <Eye size={15} />
                        </button>

                        {(userRole === "OWNER" || userRole === "MANAGER") && (
                          <button
                            onClick={() => handleDeleteCustomer(cust.id, cust.full_name)}
                            className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 transition-colors"
                            title="Delete Customer Account"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    No customers found matching filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Add Customer Form */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Title */}
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Users size={18} className="text-blue-500" />
                <span>Register Gym Member</span>
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-200">
                <X size={20} />
              </button>
            </div>
            
            <form onSubmit={handleAddCustomer}>
              {/* Form grid */}
              <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[70vh] overflow-y-auto">
                <h4 className="font-bold text-xs uppercase text-blue-500 tracking-wider md:col-span-2">1. Personal Profile</h4>
                
                <div>
                  <label className="block text-xs text-slate-400 font-bold uppercase mb-1">Full Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="John Doe"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 font-bold uppercase mb-1">Phone Number</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 555-0100"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 font-bold uppercase mb-1">Email (Optional)</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="johndoe@gmail.com"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 font-bold uppercase mb-1">Emergency Contact (Optional)</label>
                  <input
                    type="text"
                    value={emergency}
                    onChange={(e) => setEmergency(e.target.value)}
                    placeholder="Spouse Name - +1555-0199"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs text-slate-400 font-bold uppercase mb-1">Postal Address</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="123 Active Lane, Gym City"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
                
                <h4 className="font-bold text-xs uppercase text-blue-500 tracking-wider md:col-span-2 mt-4">2. Membership Contract</h4>
                
                <div>
                  <label className="block text-xs text-slate-400 font-bold uppercase mb-1">Membership Plan</label>
                  <select
                    value={memType}
                    onChange={(e) => {
                      setMemType(e.target.value);
                      setMemCost(e.target.value === "Monthly" ? "50.00" : e.target.value === "Quarterly" ? "135.00" : "480.00");
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none"
                  >
                    <option value="Monthly">Monthly Flexible ($50)</option>
                    <option value="Quarterly">Quarterly Plan ($135)</option>
                    <option value="Annual">Annual Gold Plan ($480)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 font-bold uppercase mb-1">Plan Cost ($)</label>
                  <input
                    type="number"
                    value={memCost}
                    onChange={(e) => setMemCost(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 font-bold uppercase mb-1">Billing Status</label>
                  <select
                    value={payStatus}
                    onChange={(e) => setPayStatus(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none"
                  >
                    <option value="PAID">Paid / Completed</option>
                    <option value="PENDING">Pending Payment</option>
                  </select>
                </div>
                
                <div className="md:col-span-2">
                  <label className="block text-xs text-slate-400 font-bold uppercase mb-1">Health Notes / Goal</label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Health restrictions, personal trainer assignments, fitness goals..."
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2 text-sm focus:outline-none h-20"
                  />
                </div>
              </div>
              
              <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white shadow-lg shadow-blue-500/10"
                >
                  Confirm Registration
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: View Profile details & Invoices */}
      {showProfileModal && selectedProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Title */}
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles size={18} className="text-blue-550" />
                <span>Gym Member Dossier</span>
              </h3>
              <button onClick={() => setShowProfileModal(false)} className="text-slate-400 hover:text-slate-200">
                <X size={20} />
              </button>
            </div>

            {/* Tabs Selector */}
            <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/20 px-6">
              <button
                onClick={() => setActiveTab("overview")}
                className={`py-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-all ${
                  activeTab === "overview"
                    ? "border-blue-600 text-blue-600 dark:text-blue-500"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                Overview & Payments
              </button>
              <button
                onClick={() => setActiveTab("fitness")}
                className={`py-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 ${
                  activeTab === "fitness"
                    ? "border-blue-600 text-blue-600 dark:text-blue-500"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                <Dumbbell size={14} />
                <span>Health & Fitness Profile</span>
              </button>
            </div>
            
            <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
              
              {activeTab === "overview" ? (
                <>
                  {/* Profile Card Summary */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-100 dark:bg-slate-950 p-6 rounded-2xl border border-slate-200 dark:border-slate-850">
                    <div>
                      <h3 className="text-xl font-extrabold text-slate-900 dark:text-white mb-4">
                        {selectedProfile.customer.full_name}
                      </h3>
                      <div className="space-y-2 text-sm text-slate-650 dark:text-slate-400">
                        <div className="flex items-center gap-2">
                          <Phone size={14} className="text-slate-500" />
                          <span>{selectedProfile.customer.phone}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Mail size={14} className="text-slate-500" />
                          <span>{selectedProfile.customer.email || "No Email Address"}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin size={14} className="text-slate-500" />
                          <span>{selectedProfile.customer.address || "No Address registered"}</span>
                        </div>
                      </div>
                    </div>
                    
                    <div>
                      <h4 className="text-xs uppercase text-slate-400 font-bold mb-3 tracking-wider">Membership & Risks</h4>
                      {selectedProfile.active_membership ? (
                        <div className="space-y-3">
                          <div>
                            <span className="text-xs text-slate-450 block">Active Contract:</span>
                            <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                              {selectedProfile.active_membership.type} Plan
                            </span>
                          </div>
                          <div>
                            <span className="text-xs text-slate-450 block">Valid Until:</span>
                            <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                              {selectedProfile.active_membership.end_date}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs">
                            <HeartHandshake size={14} className="text-slate-500" />
                            <span>Emergency: {selectedProfile.customer.emergency_contact || "N/A"}</span>
                          </div>
                        </div>
                      ) : (
                        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold">
                          No active membership found. Customer contract has expired or not initiated.
                        </div>
                      )}
                      
                      {/* Churn predictor warning */}
                      <div className="mt-4 p-3 rounded-xl bg-slate-900 border border-slate-800 flex justify-between items-center text-xs">
                        <span className="text-slate-400">Monthly Attendance Count:</span>
                        <span className="font-bold text-blue-500">{selectedProfile.attendance_count_30_days} visits/mo</span>
                      </div>
                    </div>
                  </div>

                  {/* Invoices list */}
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white mb-3">Invoice & Payment History</h4>
                    <div className="border border-slate-200 dark:border-slate-850 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-850 bg-slate-50 dark:bg-slate-900/50 font-semibold text-slate-400">
                            <th className="py-2.5 px-4">Receipt Date</th>
                            <th className="py-2.5 px-4">Payment Method</th>
                            <th className="py-2.5 px-4 text-center">Amount Paid</th>
                            <th className="py-2.5 px-4 text-right">Invoices</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedProfile.payments && selectedProfile.payments.length > 0 ? (
                            selectedProfile.payments.map((p: any) => (
                              <tr key={p.id} className="border-b border-slate-100 dark:border-slate-800/50">
                                <td className="py-3 px-4 text-slate-700 dark:text-slate-350">{p.date.split("T")[0]}</td>
                                <td className="py-3 px-4 font-semibold text-slate-650 dark:text-slate-400">{p.method}</td>
                                <td className="py-3 px-4 text-center font-bold text-emerald-500">${p.amount.toFixed(2)}</td>
                                <td className="py-3 px-4 text-right">
                                  <button
                                    onClick={async () => {
                                      try {
                                        const blob = await paymentService.getInvoiceBlob(p.id);
                                        const url = window.URL.createObjectURL(blob);
                                        const link = document.createElement("a");
                                        link.href = url;
                                        link.setAttribute("download", `invoice_${p.id.slice(0,8)}.pdf`);
                                        document.body.appendChild(link);
                                        link.click();
                                        link.parentNode?.removeChild(link);
                                      } catch {
                                        showToast("Failed to fetch invoice PDF.", "error");
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600/10 hover:bg-blue-600/25 border border-blue-500/20 text-blue-500 text-[10px] font-bold transition-colors"
                                  >
                                    <Download size={10} />
                                    <span>PDF receipt</span>
                                  </button>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={4} className="py-4 text-center text-slate-500">
                                No transactions recorded on this profile.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  
                  {/* Left Column - Parameters and Recommendations */}
                  <div className="lg:col-span-6 space-y-6">
                    
                    {/* Health Profile Stats */}
                    <div className="bg-slate-50 dark:bg-slate-950 p-5 rounded-2xl border border-slate-200 dark:border-slate-850">
                      <div className="flex justify-between items-center mb-4">
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                          <Scale size={16} className="text-blue-500" />
                          <span>Health Parameters</span>
                        </h4>
                        <button
                          type="button"
                          onClick={() => setIsEditingHealth(!isEditingHealth)}
                          className="flex items-center gap-1 text-xs font-bold text-blue-500 hover:text-blue-400 transition-colors"
                        >
                          {isEditingHealth ? (
                            <>
                              <X size={12} />
                              <span>Cancel</span>
                            </>
                          ) : (
                            <>
                              <Edit3 size={12} />
                              <span>Edit Parameters</span>
                            </>
                          )}
                        </button>
                      </div>

                      {isEditingHealth ? (
                        <form onSubmit={handleUpdateHealth} className="grid grid-cols-2 gap-3 text-xs">
                          <div>
                            <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">Age</label>
                            <input
                              type="number"
                              value={healthAge}
                              onChange={(e) => setHealthAge(e.target.value)}
                              placeholder="e.g. 28"
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">Gender</label>
                            <select
                              value={healthGender}
                              onChange={(e) => setHealthGender(e.target.value)}
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 focus:outline-none"
                            >
                              <option value="Male">Male</option>
                              <option value="Female">Female</option>
                              <option value="Other">Other</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">Height (cm)</label>
                            <input
                              type="number"
                              step="0.1"
                              value={healthHeight}
                              onChange={(e) => setHealthHeight(e.target.value)}
                              placeholder="e.g. 175"
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">Weight (kg)</label>
                            <input
                              type="number"
                              step="0.1"
                              value={healthWeight}
                              onChange={(e) => setHealthWeight(e.target.value)}
                              placeholder="e.g. 72.5"
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">Body Fat (%)</label>
                            <input
                              type="number"
                              step="0.1"
                              value={healthBodyFat}
                              onChange={(e) => setHealthBodyFat(e.target.value)}
                              placeholder="e.g. 18.5"
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">Target Weight (kg)</label>
                            <input
                              type="number"
                              step="0.1"
                              value={healthTargetWeight}
                              onChange={(e) => setHealthTargetWeight(e.target.value)}
                              placeholder="e.g. 68.0"
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">Activity Level</label>
                            <select
                              value={healthActivity}
                              onChange={(e) => setHealthActivity(e.target.value)}
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 focus:outline-none"
                            >
                              <option value="SEDENTARY">Sedentary (desk job)</option>
                              <option value="LIGHT">Light Active (1-3 days/wk)</option>
                              <option value="MODERATE">Moderate Active (3-5 days/wk)</option>
                              <option value="ACTIVE">Very Active (6-7 days/wk)</option>
                              <option value="VERY_ACTIVE">Extra Active (heavy workouts)</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">Fitness Goal</label>
                            <select
                              value={healthGoal}
                              onChange={(e) => setHealthGoal(e.target.value)}
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 focus:outline-none"
                            >
                              <option value="WEIGHT_LOSS">Weight Loss (Fat Cut)</option>
                              <option value="MUSCLE_GAIN">Muscle Gain (Bulk)</option>
                              <option value="MAINTENANCE">Maintenance</option>
                            </select>
                          </div>
                          <div className="col-span-2 mt-2">
                            <button
                              type="submit"
                              className="w-full flex items-center justify-center gap-2 py-2 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold transition-all shadow-md shadow-blue-500/10"
                            >
                              <Save size={14} />
                              <span>Save Health Profile</span>
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="grid grid-cols-3 gap-4 text-center">
                          <div className="p-3 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-xl">
                            <span className="text-[10px] text-slate-400 font-semibold block uppercase">Age</span>
                            <span className="text-base font-extrabold text-slate-800 dark:text-white mt-1 block">
                              {selectedProfile.customer.age ?? "--"}
                            </span>
                          </div>
                          <div className="p-3 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-xl">
                            <span className="text-[10px] text-slate-400 font-semibold block uppercase">Gender</span>
                            <span className="text-sm font-extrabold text-slate-800 dark:text-white mt-1 block truncate">
                              {selectedProfile.customer.gender || "--"}
                            </span>
                          </div>
                          <div className="p-3 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-xl">
                            <span className="text-[10px] text-slate-400 font-semibold block uppercase">Height</span>
                            <span className="text-base font-extrabold text-slate-800 dark:text-white mt-1 block">
                              {selectedProfile.customer.height_cm ? `${selectedProfile.customer.height_cm} cm` : "--"}
                            </span>
                          </div>
                          <div className="p-3 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-xl">
                            <span className="text-[10px] text-slate-400 font-semibold block uppercase">Weight</span>
                            <span className="text-base font-extrabold text-slate-800 dark:text-white mt-1 block">
                              {selectedProfile.customer.weight_kg ? `${selectedProfile.customer.weight_kg} kg` : "--"}
                            </span>
                          </div>
                          <div className="p-3 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-xl">
                            <span className="text-[10px] text-slate-400 font-semibold block uppercase">BMI</span>
                            <span className={`text-base font-extrabold mt-1 block ${
                              selectedProfile.customer.bmi && selectedProfile.customer.bmi >= 25 
                                ? "text-amber-500" 
                                : selectedProfile.customer.bmi && selectedProfile.customer.bmi < 18.5 
                                ? "text-blue-400" 
                                : "text-emerald-500"
                            }`}>
                              {selectedProfile.customer.bmi ?? "--"}
                            </span>
                          </div>
                          <div className="p-3 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-xl">
                            <span className="text-[10px] text-slate-400 font-semibold block uppercase">Body Fat</span>
                            <span className="text-base font-extrabold text-slate-800 dark:text-white mt-1 block">
                              {selectedProfile.customer.body_fat ? `${selectedProfile.customer.body_fat}%` : "--"}
                            </span>
                          </div>
                          <div className="p-3 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-xl">
                            <span className="text-[10px] text-slate-400 font-semibold block uppercase">Target Wt</span>
                            <span className="text-base font-extrabold text-slate-800 dark:text-white mt-1 block">
                              {selectedProfile.customer.target_weight ? `${selectedProfile.customer.target_weight} kg` : "--"}
                            </span>
                          </div>
                          <div className="col-span-2 p-3 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-xl flex flex-col justify-center">
                            <span className="text-[10px] text-slate-400 font-semibold block uppercase leading-none">Goal & Activity</span>
                            <span className="text-xs font-bold text-blue-500 mt-1 block leading-tight">
                              {selectedProfile.customer.goal ? selectedProfile.customer.goal.replace("_", " ") : "--"}
                            </span>
                            <span className="text-[9px] text-slate-400 mt-0.5 block leading-none">
                              {selectedProfile.customer.activity_level ? selectedProfile.customer.activity_level.replace("_", " ") : "--"}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* AI Nutrition Recommendations */}
                    {selectedProfile.nutrition_recommendation ? (
                      <div className="bg-gradient-to-br from-slate-900 to-slate-950 p-5 rounded-2xl border border-blue-900/40 shadow-lg shadow-blue-550/5 relative overflow-hidden text-slate-100">
                        <div className="absolute top-0 right-0 p-4 opacity-10">
                          <Apple size={80} className="text-blue-500" />
                        </div>
                        <h4 className="font-bold text-sm text-white flex items-center gap-2 mb-4 relative z-10">
                          <Flame size={16} className="text-amber-500 animate-pulse" />
                          <span>AI Nutrition recommendation</span>
                        </h4>

                        <div className="grid grid-cols-2 gap-4 relative z-10">
                          <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-xl">
                            <span className="text-[10px] text-slate-400 uppercase font-semibold">Recommended Energy</span>
                            <span className="text-2xl font-extrabold text-blue-400 block mt-1">
                              {selectedProfile.nutrition_recommendation.calories} <span className="text-xs font-medium text-slate-400">kcal</span>
                            </span>
                          </div>

                          <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-xl">
                            <span className="text-[10px] text-slate-400 uppercase font-semibold">Expected Change</span>
                            <span className="text-base font-extrabold text-amber-500 block mt-1.5">
                              {selectedProfile.nutrition_recommendation.expected_weekly_weight_change > 0 ? "+" : ""}
                              {selectedProfile.nutrition_recommendation.expected_weekly_weight_change} <span className="text-xs font-medium text-slate-400">kg/week</span>
                            </span>
                          </div>
                        </div>

                        {/* Macros Split */}
                        <div className="mt-4 space-y-3 relative z-10 text-xs">
                          <div>
                            <div className="flex justify-between font-bold mb-1">
                              <span className="text-rose-400 flex items-center gap-1">
                                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                                Protein
                              </span>
                              <span>{selectedProfile.nutrition_recommendation.protein} g ({selectedProfile.nutrition_recommendation.protein * 4} kcal)</span>
                            </div>
                            <div className="w-full bg-slate-850 h-2 rounded-full overflow-hidden">
                              <div className="bg-rose-500 h-full rounded-full" style={{ width: `${(selectedProfile.nutrition_recommendation.protein * 4 / selectedProfile.nutrition_recommendation.calories) * 100}%` }} />
                            </div>
                          </div>

                          <div>
                            <div className="flex justify-between font-bold mb-1">
                              <span className="text-emerald-450 flex items-center gap-1">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                Carbs
                              </span>
                              <span>{selectedProfile.nutrition_recommendation.carbs} g ({selectedProfile.nutrition_recommendation.carbs * 4} kcal)</span>
                            </div>
                            <div className="w-full bg-slate-850 h-2 rounded-full overflow-hidden">
                              <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${(selectedProfile.nutrition_recommendation.carbs * 4 / selectedProfile.nutrition_recommendation.calories) * 100}%` }} />
                            </div>
                          </div>

                          <div>
                            <div className="flex justify-between font-bold mb-1">
                              <span className="text-amber-400 flex items-center gap-1">
                                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                Fats
                              </span>
                              <span>{selectedProfile.nutrition_recommendation.fats} g ({selectedProfile.nutrition_recommendation.fats * 9} kcal)</span>
                            </div>
                            <div className="w-full bg-slate-850 h-2 rounded-full overflow-hidden">
                              <div className="bg-amber-500 h-full rounded-full" style={{ width: `${(selectedProfile.nutrition_recommendation.fats * 9 / selectedProfile.nutrition_recommendation.calories) * 100}%` }} />
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-slate-50 dark:bg-slate-950 p-5 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center flex flex-col items-center justify-center h-48 text-xs text-slate-400">
                        <Info size={28} className="text-blue-550 mb-2" />
                        <p className="font-bold text-slate-650 dark:text-slate-350">AI recommendation pending</p>
                        <p className="mt-1 px-4 text-center">Complete the customer's Age, Gender, Height, Weight, Activity, and Goal parameters to activate the AI Fitness Coach recommendations.</p>
                      </div>
                    )}
                  </div>

                  {/* Right Column - Progress Logger and Trends */}
                  <div className="lg:col-span-6 space-y-6">
                    
                    {/* Log New Stats Form */}
                    <div className="bg-slate-50 dark:bg-slate-950 p-5 rounded-2xl border border-slate-200 dark:border-slate-850">
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2 mb-3">
                        <Flame size={16} className="text-rose-500" />
                        <span>Log fitness progress</span>
                      </h4>
                      <form onSubmit={handleLogProgress} className="flex items-end gap-3 text-xs">
                        <div className="flex-1">
                          <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">Weight (kg)</label>
                          <input
                            type="number"
                            step="0.1"
                            value={logWeight}
                            onChange={(e) => setLogWeight(e.target.value)}
                            placeholder="e.g. 72.0"
                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 focus:outline-none"
                            required
                          />
                        </div>
                        <div className="flex-1">
                          <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">Body Fat (%, Optional)</label>
                          <input
                            type="number"
                            step="0.1"
                            value={logBodyFat}
                            onChange={(e) => setLogBodyFat(e.target.value)}
                            placeholder="e.g. 18.0"
                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 focus:outline-none"
                          />
                        </div>
                        <div>
                          <button
                            type="submit"
                            className="flex items-center gap-1.5 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-555 text-white font-bold transition-all shadow-md shadow-emerald-500/10"
                          >
                            <CalendarPlus size={14} />
                            <span>Log entry</span>
                          </button>
                        </div>
                      </form>
                    </div>

                    {/* Progress Chart Container */}
                    <div className="bg-slate-50 dark:bg-slate-950 p-5 rounded-2xl border border-slate-200 dark:border-slate-855 flex flex-col h-80">
                      <div className="flex justify-between items-center mb-4">
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                          <LineChartIcon size={16} className="text-emerald-500" />
                          <span>Progress Trends</span>
                        </h4>
                        
                        {/* Sub-tabs for charts */}
                        <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-0.5 rounded-lg border border-slate-200 dark:border-slate-800">
                          {["weight", "bmi", "bodyfat"].map((chart) => (
                            <button
                              key={chart}
                              onClick={() => setActiveChartTab(chart as any)}
                              className={`text-[9px] font-bold uppercase px-2 py-1.5 rounded-md transition-all ${
                                activeChartTab === chart
                                  ? "bg-blue-650 text-white shadow-sm"
                                  : "text-slate-400 hover:text-slate-250"
                              }`}
                            >
                              {chart === "bodyfat" ? "Body Fat" : chart}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex-1 min-h-0 w-full">
                        {selectedProfile.fitness_progress && selectedProfile.fitness_progress.length > 0 ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart
                              data={selectedProfile.fitness_progress.map((p: any) => ({
                                ...p,
                                formattedDate: new Date(p.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })
                              }))}
                              margin={{ top: 10, right: 10, left: -25, bottom: 0 }}
                            >
                              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                              <XAxis dataKey="formattedDate" stroke="#64748B" fontSize={10} />
                              <YAxis stroke="#64748B" fontSize={10} domain={['auto', 'auto']} />
                              <Tooltip
                                contentStyle={{ backgroundColor: "#0F172A", border: "1px solid #1E293B", borderRadius: "12px", fontSize: "11px" }}
                                labelStyle={{ color: "#94A3B8", fontWeight: "bold" }}
                              />
                              {activeChartTab === "weight" && (
                                <Line type="monotone" dataKey="weight" stroke="#3B82F6" strokeWidth={2} dot={{ r: 3 }} name="Weight (kg)" />
                              )}
                              {activeChartTab === "bmi" && (
                                <Line type="monotone" dataKey="bmi" stroke="#10B981" strokeWidth={2} dot={{ r: 3 }} name="BMI" />
                              )}
                              {activeChartTab === "bodyfat" && (
                                <Line type="monotone" dataKey="body_fat" stroke="#F59E0B" strokeWidth={2} dot={{ r: 3 }} name="Body Fat (%)" />
                              )}
                            </LineChart>
                          </ResponsiveContainer>
                        ) : (
                          <div className="h-full flex flex-col items-center justify-center text-center text-xs text-slate-500">
                            <LineChartIcon size={24} className="text-slate-600 mb-1" />
                            <span>No logs logged yet.</span>
                            <span className="text-[10px] text-slate-400 mt-0.5">Use the quick log form above to record stats.</span>
                          </div>
                        )}
                      </div>
                    </div>
                    
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
