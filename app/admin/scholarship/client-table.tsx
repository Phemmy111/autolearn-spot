"use client";

import { useState, useEffect } from 'react';
import { ScholarshipApplication, ScholarshipStatus } from '@/types/scholarship';
import { updateScholarshipStatus, updateAdminNotes, updatePaymentStatus, getApplicationTimeline } from './actions';
import { Search, Edit, Eye, X, Loader2, CreditCard, Clock, User } from 'lucide-react';

export function ScholarshipClientTable({ initialData, isSuperAdmin }: { initialData: ScholarshipApplication[], isSuperAdmin: boolean }) {
  const [data, setData] = useState(initialData);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  
  const [selectedApp, setSelectedApp] = useState<ScholarshipApplication | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [notes, setNotes] = useState('');
  const [newStatus, setNewStatus] = useState<ScholarshipStatus>('Submitted');
  const [paymentStatus, setPaymentStatus] = useState('Waiting');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [timeline, setTimeline] = useState<any[]>([]);
  const [loadingTimeline, setLoadingTimeline] = useState(false);

  const filteredData = data.filter(app => {
    const matchesSearch = 
      app.full_name.toLowerCase().includes(searchTerm.toLowerCase()) || 
      app.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      app.reference_number.toLowerCase().includes(searchTerm.toLowerCase());
      
    const matchesStatus = statusFilter === 'All' || app.status === statusFilter;
    
    return matchesSearch && matchesStatus;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Submitted': return 'text-brand-text/70 bg-brand-bg/10 border-[#3b494b]';
      case 'Under Review': return 'text-[#10b981] bg-brand-bg/10 border-[#10b981]/30';
      case 'Shortlisted': return 'text-yellow-400 bg-yellow-400/10 border-yellow-400/30';
      case 'Accepted': return 'text-green-400 bg-green-400/10 border-green-400/30';
      case 'Waitlisted': return 'text-orange-400 bg-orange-400/10 border-orange-400/30';
      case 'Not Selected': return 'text-red-400 bg-red-400/10 border-red-400/30';
      default: return 'text-brand-text/70';
    }
  };

  const getPaymentStatusColor = (status: string) => {
    switch (status) {
      case 'Waiting': return 'text-brand-text/70 bg-brand-bg/10 border-[#3b494b]';
      case 'Pending Verification': return 'text-yellow-400 bg-yellow-400/10 border-yellow-400/30';
      case 'Verified': return 'text-green-400 bg-green-400/10 border-green-400/30';
      case 'Rejected': return 'text-red-400 bg-red-400/10 border-red-400/30';
      default: return 'text-brand-text/70';
    }
  };

  const handleUpdate = async () => {
    if (!selectedApp) return;
    setIsUpdating(true);
    
    try {
      if (newStatus !== selectedApp.status) {
        await updateScholarshipStatus(selectedApp.id, newStatus);
      }
      if (notes !== (selectedApp.admin_notes || '')) {
        await updateAdminNotes(selectedApp.id, notes);
      }
      if (paymentStatus !== (selectedApp.payment_status || 'Waiting') || paymentNotes !== (selectedApp.payment_notes || '')) {
        await updatePaymentStatus(selectedApp.id, paymentStatus, paymentNotes || undefined);
      }
      
      // Update local state
      setData(prev => prev.map(a => 
        a.id === selectedApp.id 
          ? { ...a, status: newStatus, admin_notes: notes, payment_status: paymentStatus, payment_notes: paymentNotes } 
          : a
      ));
      
      setSelectedApp(null);
    } catch (err) {
      console.error(err);
      alert('Failed to update application');
    } finally {
      setIsUpdating(false);
    }
  };

  const openModal = async (app: ScholarshipApplication) => {
    setSelectedApp(app);
    setNewStatus(app.status);
    setNotes(app.admin_notes || '');
    setPaymentStatus(app.payment_status || 'Waiting');
    setPaymentNotes(app.payment_notes || '');
    
    // Load timeline
    setLoadingTimeline(true);
    try {
      const timelineData = await getApplicationTimeline(app.id);
      setTimeline(timelineData);
    } catch (error) {
      console.error('Failed to load timeline:', error);
      setTimeline([]);
    } finally {
      setLoadingTimeline(false);
    }
  };

  return (
    <>
      <div className="mb-6 flex flex-col md:flex-row gap-4 justify-between items-center bg-[var(--card)] brightness-95 border border-brand-border p-4">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-text/70" />
          <input
            type="text"
            placeholder="Search by name, email, or reference..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-brand-bg border border-[#3b494b] pl-10 pr-4 py-2 text-brand-text focus:border-[#10b981] focus:outline-none transition-colors font-mono text-sm"
          />
        </div>
        
        <div className="w-full md:w-auto flex items-center gap-2">
          <label className="text-sm font-mono text-brand-text/70 whitespace-nowrap">Filter by Status:</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full md:w-auto bg-brand-bg border border-[#3b494b] px-4 py-2 text-brand-text focus:border-[#10b981] focus:outline-none transition-colors font-mono text-sm appearance-none"
          >
            <option value="All">All Statuses</option>
            <option value="Submitted">Submitted</option>
            <option value="Under Review">Under Review</option>
            <option value="Shortlisted">Shortlisted</option>
            <option value="Accepted">Accepted</option>
            <option value="Waitlisted">Waitlisted</option>
            <option value="Not Selected">Not Selected</option>
          </select>
        </div>
      </div>

      <div className="bg-[var(--card)] brightness-95 border border-brand-border">
        {/* Mobile Card View */}
        <div className="md:hidden divide-y divide-brand-border">
          {filteredData.length === 0 ? (
            <div className="p-8 text-center text-brand-text/70 font-mono text-sm">
              No applications found matching your criteria.
            </div>
          ) : (
            filteredData.map((app) => (
              <div key={app.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-xs text-[#10b981] font-bold">{app.reference_number}</div>
                    <div className="font-bold text-brand-text truncate">{app.full_name}</div>
                    <div className="text-xs text-brand-text/70 break-all">{app.email}</div>
                  </div>
                  <button
                    onClick={() => openModal(app)}
                    className="inline-flex items-center justify-center p-2 border border-[#3b494b] text-brand-text/70 hover:text-[#10b981] hover:border-[#10b981] transition-colors shrink-0"
                    title="View & Edit"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-block px-2 py-1 text-xs font-bold border rounded-full ${getStatusColor(app.status)}`}>
                    {app.status}
                  </span>
                  <span className={`inline-block px-2 py-1 text-xs font-bold border rounded-full ${getPaymentStatusColor(app.payment_status || 'Waiting')}`}>
                    {app.payment_status || 'Waiting'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-brand-text/70">
                  <div>
                    AI: <span className="text-brand-text">{app.ai_experience}</span>
                    {' · '}
                    Auto: <span className="text-brand-text">{app.automation_experience}</span>
                  </div>
                  <div>{new Date(app.created_at).toLocaleDateString()}</div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-brand-border bg-brand-bg">
                <th className="p-4 font-mono text-xs font-bold uppercase text-brand-text/70">Reference</th>
                <th className="p-4 font-mono text-xs font-bold uppercase text-brand-text/70">Applicant</th>
                <th className="p-4 font-mono text-xs font-bold uppercase text-brand-text/70">Experience</th>
                <th className="p-4 font-mono text-xs font-bold uppercase text-brand-text/70">Status</th>
                <th className="p-4 font-mono text-xs font-bold uppercase text-brand-text/70">Payment</th>
                <th className="p-4 font-mono text-xs font-bold uppercase text-brand-text/70">Applied Date</th>
                <th className="p-4 font-mono text-xs font-bold uppercase text-brand-text/70 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredData.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-brand-text/70 font-mono text-sm">
                    No applications found matching your criteria.
                  </td>
                </tr>
              ) : (
                filteredData.map((app) => (
                  <tr key={app.id} className="border-b border-brand-border hover:bg-brand-bg transition-colors">
                    <td className="p-4 font-mono text-sm text-[#10b981] font-bold">{app.reference_number}</td>
                    <td className="p-4">
                      <div className="font-bold text-brand-text">{app.full_name}</div>
                      <div className="text-xs text-brand-text/70">{app.email}</div>
                    </td>
                    <td className="p-4">
                      <div className="text-xs text-brand-text/70">AI: <span className="text-brand-text">{app.ai_experience}</span></div>
                      <div className="text-xs text-brand-text/70">Auto: <span className="text-brand-text">{app.automation_experience}</span></div>
                    </td>
                    <td className="p-4">
                      <span className={`inline-block px-2 py-1 text-xs font-bold border rounded-full ${getStatusColor(app.status)}`}>
                        {app.status}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className={`inline-block px-2 py-1 text-xs font-bold border rounded-full ${getPaymentStatusColor(app.payment_status || 'Waiting')}`}>
                        {app.payment_status || 'Waiting'}
                      </span>
                    </td>
                    <td className="p-4 text-sm text-brand-text/70">
                      {new Date(app.created_at).toLocaleDateString()}
                    </td>
                    <td className="p-4 text-right">
                      <button
                        onClick={() => openModal(app)}
                        className="inline-flex items-center justify-center p-2 border border-[#3b494b] text-brand-text/70 hover:text-[#10b981] hover:border-[#10b981] transition-colors"
                        title="View & Edit"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Application Details Modal */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[var(--card)] brightness-95 border border-brand-border w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-brand-bg border-b border-brand-border p-4 flex justify-between items-center z-10">
              <h2 className="font-heading text-xl font-bold flex items-center gap-2">
                Application <span className="text-[#10b981]">{selectedApp.reference_number}</span>
              </h2>
              <button 
                onClick={() => setSelectedApp(null)}
                className="p-2 text-brand-text/70 hover:text-brand-text transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-6 grid md:grid-cols-2 gap-8">
              <div className="space-y-6">
                <div>
                  <h3 className="font-mono text-sm uppercase text-brand-text/70 border-b border-brand-border pb-2 mb-4">Personal Info</h3>
                  <div className="space-y-2 text-sm">
                    <p><span className="text-brand-text/70">Name:</span> {selectedApp.full_name}</p>
                    <p><span className="text-brand-text/70">Email:</span> {selectedApp.email}</p>
                    <p><span className="text-brand-text/70">Phone:</span> {selectedApp.phone}</p>
                    <p><span className="text-brand-text/70">WhatsApp:</span> {selectedApp.whatsapp}</p>
                    <p><span className="text-brand-text/70">Location:</span> {selectedApp.state}, {selectedApp.country}</p>
                    <p><span className="text-brand-text/70">Occupation:</span> {selectedApp.occupation}</p>
                  </div>
                </div>

                <div>
                  <h3 className="font-mono text-sm uppercase text-brand-text/70 border-b border-brand-border pb-2 mb-4">Tech Background</h3>
                  <div className="space-y-2 text-sm">
                    <p><span className="text-brand-text/70">AI Exp:</span> {selectedApp.ai_experience}</p>
                    <p><span className="text-brand-text/70">Automation Exp:</span> {selectedApp.automation_experience}</p>
                    <p><span className="text-brand-text/70">Has Laptop:</span> {selectedApp.has_laptop ? 'Yes' : 'No'}</p>
                    <p><span className="text-brand-text/70">Has Internet:</span> {selectedApp.has_internet ? 'Yes' : 'No'}</p>
                  </div>
                </div>

                <div>
                  <h3 className="font-mono text-sm uppercase text-brand-text/70 border-b border-brand-border pb-2 mb-4">Admin Actions</h3>
                  
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-mono text-brand-text/70 mb-1">Update Status</label>
                      <select
                        value={newStatus}
                        onChange={(e) => setNewStatus(e.target.value as ScholarshipStatus)}
                        className="w-full bg-brand-bg border border-[#3b494b] px-3 py-2 text-brand-text focus:border-[#10b981] focus:outline-none transition-colors text-sm appearance-none"
                      >
                        <option value="Submitted">Submitted</option>
                        <option value="Under Review">Under Review</option>
                        <option value="Shortlisted">Shortlisted</option>
                        <option value="Accepted">Accepted</option>
                        <option value="Waitlisted">Waitlisted</option>
                        <option value="Not Selected">Not Selected</option>
                      </select>
                    </div>

                    {selectedApp.status === 'Accepted' && (
                      <div className="space-y-4 border-t border-brand-border pt-4">
                        <div className="flex items-center gap-2 text-[#10b981]">
                          <CreditCard className="w-4 h-4" />
                          <h4 className="font-mono text-xs uppercase">Payment Management</h4>
                        </div>
                        
                        <div>
                          <label className="block text-xs font-mono text-brand-text/70 mb-1">Payment Status</label>
                          <select
                            value={paymentStatus}
                            onChange={(e) => setPaymentStatus(e.target.value)}
                            className="w-full bg-brand-bg border border-[#3b494b] px-3 py-2 text-brand-text focus:border-[#10b981] focus:outline-none transition-colors text-sm appearance-none"
                          >
                            <option value="Waiting">Waiting</option>
                            <option value="Pending Verification">Pending Verification</option>
                            <option value="Verified">Verified</option>
                            <option value="Rejected">Rejected</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-mono text-brand-text/70 mb-1">Payment Notes</label>
                          <textarea
                            value={paymentNotes}
                            onChange={(e) => setPaymentNotes(e.target.value)}
                            rows={2}
                            placeholder="Add payment verification notes..."
                            className="w-full bg-brand-bg border border-[#3b494b] p-3 text-brand-text focus:border-[#10b981] focus:outline-none transition-colors text-sm resize-none"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-mono text-brand-text/70 mb-1">Admin Notes (Internal only)</label>
                      <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={4}
                        placeholder="Add internal notes about this applicant..."
                        className="w-full bg-brand-bg border border-[#3b494b] p-3 text-brand-text focus:border-[#10b981] focus:outline-none transition-colors text-sm resize-none"
                      />
                    </div>

                    <button
                      onClick={handleUpdate}
                      disabled={isUpdating}
                      className="w-full flex items-center justify-center gap-2 border border-[#10b981] bg-brand-bg px-4 py-2 font-mono text-sm font-bold uppercase text-black transition-all hover:bg-transparent hover:text-[#10b981] hover:shadow-[0_0_15px_rgba(0,240,255,0.4)] disabled:opacity-50"
                    >
                      {isUpdating ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save Changes'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-6">
                {/* Timeline Section */}
                <div>
                  <h3 className="font-mono text-sm uppercase text-brand-text/70 border-b border-brand-border pb-2 mb-4 flex items-center gap-2">
                    <Clock className="w-4 h-4" />
                    Application Timeline
                  </h3>
                  
                  {loadingTimeline ? (
                    <div className="text-sm text-brand-text/70">Loading timeline...</div>
                  ) : timeline.length === 0 ? (
                    <div className="text-sm text-brand-text/70">No timeline events recorded</div>
                  ) : (
                    <div className="space-y-3">
                      {timeline.map((event, index) => (
                        <div key={event.id} className="relative pl-6 border-l-2 border-brand-border">
                          <div className="absolute left-0 top-0 w-4 h-4 -translate-x-1/2 bg-brand-bg rounded-full"></div>
                          <div className="bg-brand-bg p-3 border border-brand-border">
                            <div className="flex justify-between items-start mb-1">
                              <span className="text-xs font-bold text-[#10b981]">
                                {event.to_status}
                              </span>
                              <span className="text-xs text-brand-text/70">
                                {new Date(event.created_at).toLocaleString()}
                              </span>
                            </div>
                            {event.from_status && (
                              <div className="text-xs text-brand-text/70 mb-1">
                                From: {event.from_status}
                              </div>
                            )}
                            {event.reason && (
                              <div className="text-xs text-brand-text mb-1">
                                Reason: {event.reason}
                              </div>
                            )}
                            {event.admin_email && (
                              <div className="text-xs text-brand-text/70 flex items-center gap-1">
                                <User className="w-3 h-3" />
                                {event.admin_email}
                              </div>
                            )}
                            {event.notes && (
                              <div className="text-xs text-gray-400 mt-2 italic">
                                {event.notes}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="font-mono text-sm uppercase text-brand-text/70 border-b border-brand-border pb-2 mb-4">Motivation</h3>
                  <p className="text-sm bg-brand-bg p-4 border border-brand-border whitespace-pre-wrap">{selectedApp.motivation}</p>
                </div>
                
                <div>
                  <h3 className="font-mono text-sm uppercase text-brand-text/70 border-b border-brand-border pb-2 mb-4">Goals</h3>
                  <p className="text-sm bg-brand-bg p-4 border border-brand-border whitespace-pre-wrap">{selectedApp.goals}</p>
                </div>
                
                <div>
                  <h3 className="font-mono text-sm uppercase text-brand-text/70 border-b border-brand-border pb-2 mb-4">Impact</h3>
                  <p className="text-sm bg-brand-bg p-4 border border-brand-border whitespace-pre-wrap">{selectedApp.impact}</p>
                </div>
                
                <div>
                  <h3 className="font-mono text-sm uppercase text-brand-text/70 border-b border-brand-border pb-2 mb-4">Why Select You</h3>
                  <p className="text-sm bg-brand-bg p-4 border border-brand-border whitespace-pre-wrap">{selectedApp.why_you}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
