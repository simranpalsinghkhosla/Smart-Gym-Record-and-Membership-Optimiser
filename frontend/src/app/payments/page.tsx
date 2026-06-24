"use client";

import { useEffect, useState } from "react";
import { 
  CreditCard, 
  Search, 
  Plus, 
  Download, 
  DollarSign, 
  Calendar,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  X
} from "lucide-react";
import { paymentService, customerService, membershipService } from "@/lib/api";

export default function PaymentsPage() {
  const [payments, setPayments] = useState<any[]>([]);
  const [filteredPayments, setFilteredPayments] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  // Financial statistics
  const [stats, setStats] = useState({
    today: 0,
    monthly: 0,
    annual: 0,
    outstanding: 0
  });

  // Intake Form states
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [customerMemberships, setCustomerMemberships] = useState<any[]>([]);
  const [selectedMembershipId, setSelectedMembershipId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CARD");
  const [txnId, setTxnId] = useState("");

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const [pList, cashflow, cList] = await Promise.all([
        paymentService.list(),
        paymentService.getCashflow(),
        customerService.list()
      ]);
      
      // Enrich payments with customer names
      const enrichedPayments = pList.map((p: any) => {
        const cust = cList.find((c: any) => c.id === p.customer_id);
        return {
          ...p,
          customer_name: cust ? cust.full_name : "Unknown Member"
        };
      });

      setPayments(enrichedPayments);
      setFilteredPayments(enrichedPayments);
      setCustomers(cList);
      setStats({
        today: cashflow.today_revenue,
        monthly: cashflow.monthly_revenue,
        annual: cashflow.annual_revenue,
        outstanding: cashflow.outstanding_payments
      });
    } catch {
      showToast("Could not sync transaction logs.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Update membership choices when customer selection changes
  useEffect(() => {
    if (selectedCustomerId) {
      customerService.getProfile(selectedCustomerId).then((profile) => {
        // filter memberships that are pending or overdue
        setCustomerMemberships(profile.memberships || []);
        if (profile.memberships && profile.memberships.length > 0) {
          setSelectedMembershipId(profile.memberships[0].id);
          setAmount(profile.memberships[0].cost.toString());
        } else {
          setSelectedMembershipId("");
          setAmount("");
        }
      }).catch(() => {
        setCustomerMemberships([]);
      });
    } else {
      setCustomerMemberships([]);
      setSelectedMembershipId("");
      setAmount("");
    }
  }, [selectedCustomerId]);

  // Search filter handler
  useEffect(() => {
    if (search) {
      setFilteredPayments(
        payments.filter(p => 
          p.customer_name.toLowerCase().includes(search.toLowerCase()) ||
          p.transaction_id?.toLowerCase().includes(search.toLowerCase()) ||
          p.payment_method.toLowerCase().includes(search.toLowerCase())
        )
      );
    } else {
      setFilteredPayments(payments);
    }
  }, [search, payments]);

  // Form Submit handler
  const handleIntakePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerId || !selectedMembershipId || !amount) {
      showToast("Please complete all required entries.", "error");
      return;
    }
    try {
      await paymentService.create({
        customer_id: selectedCustomerId,
        membership_id: selectedMembershipId,
        amount: parseFloat(amount),
        payment_method: method,
        transaction_id: txnId || undefined
      });
      showToast("Payment recorded successfully!");
      setShowAddModal(false);
      
      // Reset forms
      setSelectedCustomerId("");
      setTxnId("");
      
      loadData();
    } catch {
      showToast("Failed to post transaction details.", "error");
    }
  };

  // Download Invoice handler
  const downloadReceipt = async (paymentId: string) => {
    try {
      const blob = await paymentService.getInvoiceBlob(paymentId);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `receipt_${paymentId.slice(0, 8)}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      showToast("PDF receipt downloaded.");
    } catch {
      showToast("Could not download receipt PDF.", "error");
    }
  };

  return (
    <div className="p-8 bg-slate-50 dark:bg-slate-950 min-h-screen relative">
      {/* Toast Alert */}
      {toast && (
        <div className={`fixed bottom-6 right-6 z-55 flex items-center gap-2 px-5 py-3.5 rounded-xl border text-sm font-semibold shadow-2xl transition-all duration-300 ${
          toast.type === "success" 
            ? "bg-slate-900 border-slate-800 text-emerald-455" 
            : "bg-rose-950 border-rose-900 text-rose-400"
        }`}>
          {toast.type === "success" ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header operations */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">Transaction Logs</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Record collections, trace cashflows, and archive PDF billing invoices.</p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white shadow-lg shadow-blue-500/10 transition-colors self-start md:self-auto"
        >
          <Plus size={16} />
          <span>Record Payment</span>
        </button>
      </div>

      {/* Cashflow Statistics Widgets */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {[
          { label: "Today's Revenue", value: stats.today, color: "text-emerald-500" },
          { label: "Monthly Cashflow", value: stats.monthly, color: "text-blue-500" },
          { label: "Annual Collections", value: stats.annual, color: "text-indigo-500" },
          { label: "Outstanding Receivables", value: stats.outstanding, color: "text-rose-500" }
        ].map((item, idx) => (
          <div key={idx} className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-sm">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">{item.label}</span>
            <div className="flex items-center justify-between mt-3">
              <span className={`text-2xl font-extrabold ${item.color}`}>${item.value.toLocaleString()}</span>
              <DollarSign size={18} className="text-slate-550 dark:text-slate-450" />
            </div>
          </div>
        ))}
      </div>

      {/* Search and Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-2.5 text-slate-400" size={16} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by customer name or transaction ID..."
              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-10 pr-4 py-2 text-sm focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-400 text-xs font-bold uppercase tracking-wider bg-slate-50 dark:bg-slate-900/20">
                <th className="py-4 px-6">Billing Date</th>
                <th className="py-4 px-6">Member Name</th>
                <th className="py-4 px-6">Transaction ID</th>
                <th className="py-4 px-6">Payment Mode</th>
                <th className="py-4 px-6 text-center">Amount</th>
                <th className="py-4 px-6 text-right">Invoices</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400 bg-slate-900/10">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-t-transparent mx-auto mb-2" />
                    Syncing payment ledgers...
                  </td>
                </tr>
              ) : filteredPayments.length > 0 ? (
                filteredPayments.map((p) => (
                  <tr key={p.id} className="border-b border-slate-200 dark:border-slate-800/40 hover:bg-slate-500/5 transition-colors">
                    <td className="py-4 px-6 text-slate-650 dark:text-slate-400">
                      {new Date(p.payment_date).toLocaleString()}
                    </td>
                    <td className="py-4 px-6 font-bold text-slate-900 dark:text-slate-200">
                      {p.customer_name}
                    </td>
                    <td className="py-4 px-6 font-mono text-xs text-slate-400 dark:text-slate-450">
                      {p.transaction_id || "N/A"}
                    </td>
                    <td className="py-4 px-6 font-semibold text-slate-650 dark:text-slate-350">
                      {p.payment_method}
                    </td>
                    <td className="py-4 px-6 text-center font-extrabold text-emerald-500">
                      ${p.amount.toFixed(2)}
                    </td>
                    <td className="py-4 px-6 text-right">
                      <button
                        onClick={() => downloadReceipt(p.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600/10 hover:bg-blue-600/25 border border-blue-500/20 text-blue-500 text-xs font-bold transition-colors"
                      >
                        <Download size={13} />
                        <span>PDF Invoice</span>
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    No transactions matched search criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Intake Payment Form */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CreditCard size={18} className="text-blue-500" />
                <span>Post Gym Collection</span>
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-200">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleIntakePayment} className="p-6 space-y-4">
              <div>
                <label className="block text-xs text-slate-450 font-bold uppercase mb-1">Select Gym Member</label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none"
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

              {selectedCustomerId && (
                <>
                  <div>
                    <label className="block text-xs text-slate-450 font-bold uppercase mb-1">Select Contract Plan</label>
                    <select
                      value={selectedMembershipId}
                      onChange={(e) => {
                        setSelectedMembershipId(e.target.value);
                        const targetMem = customerMemberships.find((m) => m.id === e.target.value);
                        if (targetMem) setAmount(targetMem.cost.toString());
                      }}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none"
                      required
                    >
                      {customerMemberships.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.membership_type} Plan - Valid until {m.end_date} (${m.cost})
                        </option>
                      ))}
                      {customerMemberships.length === 0 && (
                        <option value="">No pending/overdue contracts on file</option>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-450 font-bold uppercase mb-1">Collection Amount ($)</label>
                    <input
                      type="number"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500"
                      required
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs text-slate-450 font-bold uppercase mb-1">Payment Method</label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none"
                >
                  <option value="CARD">Credit/Debit Card</option>
                  <option value="CASH">Cash Drawer</option>
                  <option value="UPI">UPI Mobile Payment</option>
                  <option value="BANK_TRANSFER">Bank Wire Transfer</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-450 font-bold uppercase mb-1">Transaction ID (Optional)</label>
                <input
                  type="text"
                  value={txnId}
                  onChange={(e) => setTxnId(e.target.value)}
                  placeholder="e.g. TXN-998877"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 -mx-6 -mb-6 p-4">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-550 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedMembershipId}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:text-slate-400 text-sm font-semibold text-white shadow-lg shadow-blue-500/10 transition-colors"
                >
                  Post Transaction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
