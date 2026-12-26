"use client";

import { useState, useEffect } from "react";
import { Loader2, TrendingUp, Users, DollarSign, Settings, CheckCircle2, XCircle, Search, AlertCircle } from "lucide-react";

export default function AdminGrowthCenter() {
  const [activeTab, setActiveTab] = useState<'overview' | 'applications' | 'partners' | 'withdrawals'>('overview');
  const [stats, setStats] = useState<any>(null);
  const [applications, setApplications] = useState<any[]>([]);
  const [partners, setPartners] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // New Influencer Form
  const [newInfluencer, setNewInfluencer] = useState({ full_name: '', email: '', phone: '', commission_rate: '2000', platform: 'Instagram' });
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    fetchData();
  }, [activeTab]);

  const fetchData = async () => {
    setLoading(true);
    try {
      if (activeTab === 'overview') {
        const res = await fetch('/api/admin/growth/stats');
        const data = await res.json();
        if (data.success) setStats(data.stats);
      } else if (activeTab === 'applications') {
        const res = await fetch('/api/admin/growth/applications');
        const data = await res.json();
        if (data.success) setApplications(data.applications);
      } else if (activeTab === 'partners') {
        const res = await fetch('/api/admin/growth/partners?type=influencer');
        const data = await res.json();
        if (data.success) setPartners(data.partners);
      } else if (activeTab === 'withdrawals') {
        const res = await fetch('/api/admin/growth/withdrawals');
        const data = await res.json();
        if (data.success) setWithdrawals(data.withdrawals);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleApplicationAction = async (id: string, action: 'approve' | 'reject') => {
    if (!confirm(`Are you sure you want to ${action} this application?`)) return;
    try {
      const res = await fetch('/api/admin/growth/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action })
      });
      if (res.ok) fetchData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateInfluencer = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/admin/growth/partners', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...newInfluencer,
          commission_rate: Number(newInfluencer.commission_rate)
        })
      });
      if (res.ok) {
        alert("Influencer created successfully. Check server logs for temporary password.");
        setNewInfluencer({ full_name: '', email: '', phone: '', commission_rate: '2000', platform: 'Instagram' });
        fetchData();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleProcessWithdrawal = async (id: string, action: 'approve' | 'reject') => {
    let payload: any = { id, action };
    
    if (action === 'approve') {
      const ref = prompt("Enter Payment Reference (e.g. Paystack Txn ID):");
      if (!ref) return;
      payload.paymentReference = ref;
    } else {
      const reason = prompt("Enter Rejection Reason:");
      if (!reason) return;
      payload.reason = reason;
    }

    try {
      const res = await fetch('/api/admin/growth/withdrawals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) fetchData();
      else alert((await res.json()).error);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Growth Center</h1>
          <p className="text-brand-text/70 text-sm">Manage ambassadors, partners, and payouts.</p>
        </div>
      </div>

      <div className="flex border-b border-brand-border">
        {(['overview', 'applications', 'partners', 'withdrawals'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-6 py-3 font-medium text-sm capitalize transition-colors border-b-2 ${
              activeTab === tab 
                ? 'border-[#10b981] text-[#10b981]' 
                : 'border-transparent text-brand-text/70 hover:text-brand-text hover:border-white/20'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {loading && <div className="py-12 flex justify-center"><Loader2 className="h-8 w-8 animate-spin text-[#10b981]" /></div>}

      {!loading && activeTab === 'overview' && stats && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-brand-bg border border-brand-border p-6 rounded-2xl">
            <h3 className="text-sm text-brand-text/70 mb-1">Student Ambassadors</h3>
            <p className="text-3xl font-bold">{stats.studentAmbassadors}</p>
          </div>
          <div className="bg-brand-bg border border-brand-border p-6 rounded-2xl">
            <h3 className="text-sm text-brand-text/70 mb-1">Community Ambassadors</h3>
            <p className="text-3xl font-bold">{stats.communityAmbassadors}</p>
          </div>
          <div className="bg-brand-bg border border-brand-border p-6 rounded-2xl">
            <h3 className="text-sm text-brand-text/70 mb-1">Influencer Partners</h3>
            <p className="text-3xl font-bold">{stats.influencerPartners}</p>
          </div>
          <div className="bg-brand-bg border border-[#10b981]/20 p-6 rounded-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-brand-bg/10 blur-3xl rounded-full" />
            <h3 className="text-sm text-[#10b981] mb-1 relative z-10">Total Payouts</h3>
            <p className="text-3xl font-bold relative z-10">₦{stats.totalPayouts.toLocaleString()}</p>
          </div>
        </div>
      )}

      {!loading && activeTab === 'applications' && (
        <div className="bg-brand-bg border border-brand-border rounded-2xl overflow-hidden">
          {/* Mobile Card Layout */}
          <div className="md:hidden divide-y divide-[#1f2229]">
            {applications.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-brand-text/70">No applications found.</div>
            ) : (
              applications.map(app => (
                <div key={app.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-brand-text text-sm truncate">{app.full_name}</p>
                      <p className="text-brand-text/70 text-xs truncate">{app.email}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[11px] font-medium shrink-0 ${
                      app.status === 'approved' ? 'bg-green-500/10 text-green-400' :
                      app.status === 'rejected' ? 'bg-red-500/10 text-red-400' :
                      'bg-yellow-500/10 text-yellow-400'
                    }`}>
                      {app.status.toUpperCase()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-2 py-0.5 rounded bg-[var(--card)] brightness-95/5 shrink-0">{app.is_student ? 'Student' : 'Community'}</span>
                      <span className="text-brand-text/70 truncate">{app.promotion_method}</span>
                    </div>
                    {app.status === 'pending' && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button onClick={() => handleApplicationAction(app.id, 'approve')} className="p-2 hover:bg-green-500/20 text-green-400 rounded transition-colors" title="Approve">
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                        <button onClick={() => handleApplicationAction(app.id, 'reject')} className="p-2 hover:bg-red-500/20 text-red-400 rounded transition-colors" title="Reject">
                          <XCircle className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
            <thead className="bg-brand-bg/50 border-b border-brand-border">
              <tr>
                <th className="px-6 py-4 font-medium text-brand-text/70">Applicant</th>
                <th className="px-6 py-4 font-medium text-brand-text/70">Type</th>
                <th className="px-6 py-4 font-medium text-brand-text/70">Promotion Method</th>
                <th className="px-6 py-4 font-medium text-brand-text/70">Status</th>
                <th className="px-6 py-4 font-medium text-brand-text/70 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f2229]">
              {applications.map(app => (
                <tr key={app.id} className="hover:bg-[var(--card)] brightness-95/5 transition-colors">
                  <td className="px-6 py-4">
                    <p className="font-medium text-brand-text">{app.full_name}</p>
                    <p className="text-brand-text/70 text-xs">{app.email}</p>
                  </td>
                  <td className="px-6 py-4">
                    <span className="px-2 py-1 rounded bg-[var(--card)] brightness-95/5 text-xs">{app.is_student ? 'Student' : 'Community'}</span>
                  </td>
                  <td className="px-6 py-4 text-brand-text/70 truncate max-w-[200px]" title={app.promotion_method}>
                    {app.promotion_method}
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${
                      app.status === 'approved' ? 'bg-green-500/10 text-green-400' :
                      app.status === 'rejected' ? 'bg-red-500/10 text-red-400' :
                      'bg-yellow-500/10 text-yellow-400'
                    }`}>
                      {app.status.toUpperCase()}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    {app.status === 'pending' && (
                      <div className="flex items-center justify-end gap-2">
                        <button onClick={() => handleApplicationAction(app.id, 'approve')} className="p-2 hover:bg-green-500/20 text-green-400 rounded transition-colors" title="Approve">
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                        <button onClick={() => handleApplicationAction(app.id, 'reject')} className="p-2 hover:bg-red-500/20 text-red-400 rounded transition-colors" title="Reject">
                          <XCircle className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {applications.length === 0 && (
                <tr><td colSpan={5} className="px-6 py-12 text-center text-brand-text/70">No applications found.</td></tr>
              )}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {!loading && activeTab === 'partners' && (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-brand-bg border border-brand-border rounded-2xl overflow-hidden">
            <div className="p-6 border-b border-brand-border">
              <h3 className="font-bold">Influencer Partners</h3>
            </div>
            {/* Mobile Card Layout */}
            <div className="md:hidden divide-y divide-[#1f2229]">
              {partners.length === 0 ? (
                <div className="px-6 py-8 text-center text-sm text-brand-text/70">No influencer partners found.</div>
              ) : (
                partners.map(p => (
                  <div key={p.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-brand-text text-sm truncate">{p.full_name}</p>
                        <p className="text-brand-text/70 text-xs truncate">{p.email}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-green-500/10 text-green-400 text-[11px] shrink-0">{p.status.toUpperCase()}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="text-brand-text/70">{p.platform}</span>
                      <span className="font-medium">₦{p.commission_rate?.toLocaleString() || '2,000'}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
              <thead className="bg-brand-bg/50 border-b border-brand-border">
                <tr>
                  <th className="px-6 py-4 font-medium text-brand-text/70">Partner</th>
                  <th className="px-6 py-4 font-medium text-brand-text/70">Platform</th>
                  <th className="px-6 py-4 font-medium text-brand-text/70">Rate</th>
                  <th className="px-6 py-4 font-medium text-brand-text/70">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f2229]">
                {partners.map(p => (
                  <tr key={p.id}>
                    <td className="px-6 py-4">
                      <p className="font-medium text-brand-text">{p.full_name}</p>
                      <p className="text-brand-text/70 text-xs">{p.email}</p>
                    </td>
                    <td className="px-6 py-4 text-brand-text/70">{p.platform}</td>
                    <td className="px-6 py-4 font-medium">₦{p.commission_rate?.toLocaleString() || '2,000'}</td>
                    <td className="px-6 py-4">
                      <span className="px-2 py-1 rounded bg-green-500/10 text-green-400 text-xs">{p.status.toUpperCase()}</span>
                    </td>
                  </tr>
                ))}
                {partners.length === 0 && (
                  <tr><td colSpan={4} className="px-6 py-8 text-center text-brand-text/70">No influencer partners found.</td></tr>
                )}
              </tbody>
            </table>
            </div>
          </div>

          <div className="bg-brand-bg border border-brand-border rounded-2xl p-6 h-fit">
            <h3 className="font-bold mb-6">Invite Influencer</h3>
            <form onSubmit={handleCreateInfluencer} className="space-y-4 text-sm">
              <input required value={newInfluencer.full_name} onChange={e => setNewInfluencer({...newInfluencer, full_name: e.target.value})} className="w-full bg-[var(--card)] brightness-95 border border-brand-border rounded-lg px-4 py-2 focus:border-[#10b981] outline-none" placeholder="Full Name" />
              <input required type="email" value={newInfluencer.email} onChange={e => setNewInfluencer({...newInfluencer, email: e.target.value})} className="w-full bg-[var(--card)] brightness-95 border border-brand-border rounded-lg px-4 py-2 focus:border-[#10b981] outline-none" placeholder="Email Address" />
              <input value={newInfluencer.phone} onChange={e => setNewInfluencer({...newInfluencer, phone: e.target.value})} className="w-full bg-[var(--card)] brightness-95 border border-brand-border rounded-lg px-4 py-2 focus:border-[#10b981] outline-none" placeholder="Phone Number" />
              <input required value={newInfluencer.platform} onChange={e => setNewInfluencer({...newInfluencer, platform: e.target.value})} className="w-full bg-[var(--card)] brightness-95 border border-brand-border rounded-lg px-4 py-2 focus:border-[#10b981] outline-none" placeholder="Platform (e.g. YouTube)" />
              <input required type="number" value={newInfluencer.commission_rate} onChange={e => setNewInfluencer({...newInfluencer, commission_rate: e.target.value})} className="w-full bg-[var(--card)] brightness-95 border border-brand-border rounded-lg px-4 py-2 focus:border-[#10b981] outline-none" placeholder="Commission Rate (e.g. 2000)" />
              <button disabled={isSubmitting} type="submit" className="w-full py-2.5 rounded-lg bg-brand-bg text-black font-bold hover:bg-[var(--card)] brightness-95 transition-colors disabled:opacity-50">
                {isSubmitting ? "Inviting..." : "Create Partner"}
              </button>
            </form>
          </div>
        </div>
      )}

      {!loading && activeTab === 'withdrawals' && (
        <div className="bg-brand-bg border border-brand-border rounded-2xl overflow-hidden">
          {/* Mobile Card Layout */}
          <div className="md:hidden divide-y divide-[#1f2229]">
            {withdrawals.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-brand-text/70">No withdrawals found.</div>
            ) : (
              withdrawals.map(w => (
                <div key={w.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-brand-text text-sm">₦{w.amount.toLocaleString()}</p>
                      <p className="text-xs text-brand-text/70 capitalize">{w.user_type} · {new Date(w.created_at).toLocaleDateString()}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[11px] font-medium shrink-0 ${
                      w.status === 'paid' ? 'bg-green-500/10 text-green-400' :
                      w.status === 'rejected' ? 'bg-red-500/10 text-red-400' :
                      'bg-yellow-500/10 text-yellow-400'
                    }`}>
                      {w.status.toUpperCase()}
                    </span>
                  </div>
                  <div className="text-xs">
                    <p className="font-medium text-brand-text">{w.bank_name}</p>
                    <p className="text-brand-text/70">{w.account_number} ({w.account_name})</p>
                  </div>
                  {w.status === 'pending' && (
                    <div className="flex items-center gap-2 pt-1">
                      <button onClick={() => handleProcessWithdrawal(w.id, 'approve')} className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-green-500/10 hover:bg-green-500/20 text-green-400 rounded text-xs transition-colors">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Mark Paid
                      </button>
                      <button onClick={() => handleProcessWithdrawal(w.id, 'reject')} className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded text-xs transition-colors">
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
            <thead className="bg-brand-bg/50 border-b border-brand-border">
              <tr>
                <th className="px-6 py-4 font-medium text-brand-text/70">Date</th>
                <th className="px-6 py-4 font-medium text-brand-text/70">Type</th>
                <th className="px-6 py-4 font-medium text-brand-text/70">Bank Details</th>
                <th className="px-6 py-4 font-medium text-brand-text/70">Amount</th>
                <th className="px-6 py-4 font-medium text-brand-text/70">Status</th>
                <th className="px-6 py-4 font-medium text-brand-text/70 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f2229]">
              {withdrawals.map(w => (
                <tr key={w.id} className="hover:bg-[var(--card)] brightness-95/5 transition-colors">
                  <td className="px-6 py-4 text-brand-text/70">{new Date(w.created_at).toLocaleDateString()}</td>
                  <td className="px-6 py-4 capitalize">{w.user_type}</td>
                  <td className="px-6 py-4">
                    <p className="font-medium text-brand-text">{w.bank_name}</p>
                    <p className="text-brand-text/70 text-xs">{w.account_number} ({w.account_name})</p>
                  </td>
                  <td className="px-6 py-4 font-medium text-brand-text">₦{w.amount.toLocaleString()}</td>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${
                      w.status === 'paid' ? 'bg-green-500/10 text-green-400' :
                      w.status === 'rejected' ? 'bg-red-500/10 text-red-400' :
                      'bg-yellow-500/10 text-yellow-400'
                    }`}>
                      {w.status.toUpperCase()}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    {w.status === 'pending' && (
                      <div className="flex items-center justify-end gap-2">
                        <button onClick={() => handleProcessWithdrawal(w.id, 'approve')} className="p-2 hover:bg-green-500/20 text-green-400 rounded transition-colors" title="Mark Paid">
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                        <button onClick={() => handleProcessWithdrawal(w.id, 'reject')} className="p-2 hover:bg-red-500/20 text-red-400 rounded transition-colors" title="Reject">
                          <XCircle className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {withdrawals.length === 0 && (
                <tr><td colSpan={6} className="px-6 py-12 text-center text-brand-text/70">No withdrawals found.</td></tr>
              )}
            </tbody>
          </table>
          </div>
        </div>
      )}
    </div>
  );
}
