"use client"

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { ArrowLeft, Bell, Plus, Users, Mail, MessageSquare } from 'lucide-react'

type Category = 'announcement' | 'assignment' | 'assignment_review' | 'quiz' | 'payment' | 'enrollment' | 'certificate' | 'live_class' | 'system' | 'content_unlock' | 'progress_milestone' | 'inactivity_reminder'
type Priority = 'normal' | 'important' | 'urgent'
type TargetType = 'all' | 'cohort' | 'student'

interface Notification {
  id: string
  title: string
  message: string
  category: Category
  priority: Priority
  target_type: TargetType
  target_id: string | null
  action_url: string | null
  action_label: string | null
  created_at: string
  created_by: string
  recipient_count: number
  delivery_summary: any
}

export default function AdminNotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreateModal, setShowCreateModal] = useState(false)
  
  const [formData, setFormData] = useState({
    title: '',
    message: '',
    category: 'announcement' as Category,
    priority: 'normal' as Priority,
    target_type: 'all' as TargetType,
    target_id: '',
    action_url: '',
    action_label: '',
    send_email: true
  })
  
  const [submitting, setSubmitting] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')

  useEffect(() => {
    fetchNotifications()
  }, [])

  const fetchNotifications = async () => {
    try {
      const res = await fetch('/api/admin/notifications')
      if (res.ok) {
        const data = await res.json()
        setNotifications(data.notifications || [])
      }
    } catch (err) {
      console.error('Failed to fetch notifications', err)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      const res = await fetch('/api/admin/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      })
      
      if (res.ok) {
        setShowCreateModal(false)
        setFormData({
          title: '',
          message: '',
          category: 'announcement',
          priority: 'normal',
          target_type: 'all',
          target_id: '',
          action_url: '',
          action_label: '',
          send_email: true
        })
        fetchNotifications()
      } else {
        const data = await res.json()
        alert(data.error || 'Failed to create notification')
      }
    } catch (err) {
      console.error(err)
      alert('An error occurred')
    } finally {
      setSubmitting(false)
    }
  }

  const filteredNotifications = notifications.filter(n => 
    n.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
    n.message.toLowerCase().includes(searchTerm.toLowerCase()) ||
    n.category.toLowerCase().includes(searchTerm.toLowerCase())
  )

  return (
    <main className="min-h-screen bg-brand-bg text-brand-text">
      <nav className="sticky top-0 z-50 flex h-16 items-center justify-between border-b border-brand-border bg-[var(--card)] brightness-95/95 px-4 backdrop-blur sm:px-6">
        <Link className="flex items-center gap-2 font-mono text-sm font-bold uppercase text-brand-text" href="/admin">
          <ArrowLeft className="h-4 w-4" />
          <span className="text-[#10b981]">//</span>
          <span className="underline decoration-[#b9cacb] decoration-2 underline-offset-2">Admin</span>
        </Link>
        <div className="font-mono text-xs uppercase text-brand-text/70">
          Notifications
        </div>
      </nav>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-8 flex items-center justify-between">
          <h1 className="font-heading text-3xl font-bold uppercase text-brand-text">Notification Center</h1>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 border border-[#10b981] bg-brand-bg px-4 py-2 font-mono text-xs uppercase font-bold text-black transition hover:bg-[var(--card)] brightness-95"
          >
            <Plus className="h-4 w-4" />
            New Notification
          </button>
        </div>

        <div className="mb-6 flex gap-4 items-center">
          <input
            type="text"
            placeholder="Search notifications..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full max-w-md border border-brand-border bg-brand-bg px-4 py-2 font-mono text-sm text-brand-text focus:border-[#10b981] focus:outline-none"
          />
        </div>

        <div className="rounded-xl border border-brand-border bg-[var(--card)] brightness-95 overflow-hidden">
          {/* Mobile Card View */}
          <div className="md:hidden divide-y divide-[#1f2229] font-mono">
            {loading ? (
              <div className="p-8 text-center text-sm text-brand-text/70">Loading...</div>
            ) : filteredNotifications.length === 0 ? (
              <div className="p-8 text-center text-sm text-brand-text/70">No notifications found.</div>
            ) : (
              filteredNotifications.map((notif) => (
                <div key={notif.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-sm text-brand-text flex items-center gap-2 flex-wrap">
                      {notif.title}
                      {notif.priority === 'urgent' && (
                        <span className="bg-red-500 text-black text-[10px] px-1.5 py-0.5 rounded uppercase">Urgent</span>
                      )}
                    </span>
                    <span className="text-[10px] text-brand-text/70 shrink-0">
                      {new Date(notif.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-xs text-brand-text/70 break-words">{notif.message}</p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                    <span className="text-[10px] text-[#10b981] uppercase">{notif.category}</span>
                    <span className="text-brand-text capitalize">Target: {notif.target_type}</span>
                    <span className="flex items-center gap-1 text-brand-text">
                      <Users className="h-3 w-3 text-brand-text/70" />
                      {notif.recipient_count}
                    </span>
                    <span className="flex items-center gap-1 text-brand-text" title="In-App Sent">
                      <Bell className="h-3 w-3 text-[#10b981]" />
                      {notif.delivery_summary?.in_app_sent || 0}
                    </span>
                    <span className="flex items-center gap-1 text-brand-text" title="Emails Sent">
                      <Mail className="h-3 w-3 text-purple-400" />
                      {notif.delivery_summary?.email_sent || 0}
                    </span>
                  </div>
                  {notif.target_id && (
                    <div className="text-[10px] text-brand-text/60 break-all">ID: {notif.target_id}</div>
                  )}
                  <div className="text-[10px] text-brand-text/60">By: {notif.created_by}</div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left font-mono text-sm">
              <thead className="bg-brand-bg text-brand-text/70">
                <tr>
                  <th className="p-4 font-normal">Notification</th>
                  <th className="p-4 font-normal hidden md:table-cell">Target</th>
                  <th className="p-4 font-normal hidden sm:table-cell">Recipients</th>
                  <th className="p-4 font-normal hidden lg:table-cell">Delivery</th>
                  <th className="p-4 font-normal">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f2229]">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-brand-text/70">Loading...</td>
                  </tr>
                ) : filteredNotifications.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-brand-text/70">No notifications found.</td>
                  </tr>
                ) : (
                  filteredNotifications.map((notif) => (
                    <tr key={notif.id} className="hover:bg-brand-bg transition-colors">
                      <td className="p-4">
                        <div className="flex flex-col">
                          <span className="font-bold text-brand-text mb-1 flex items-center gap-2">
                            {notif.title}
                            {notif.priority === 'urgent' && <span className="bg-red-500 text-black text-[10px] px-1.5 py-0.5 rounded uppercase">Urgent</span>}
                          </span>
                          <span className="text-xs text-brand-text/70 truncate max-w-xs">{notif.message}</span>
                          <span className="text-[10px] text-[#10b981] uppercase mt-1">{notif.category}</span>
                        </div>
                      </td>
                      <td className="p-4 hidden md:table-cell">
                        <span className="text-brand-text capitalize">{notif.target_type}</span>
                        {notif.target_id && <div className="text-[10px] text-brand-text/60 mt-1 truncate max-w-[150px]">{notif.target_id}</div>}
                      </td>
                      <td className="p-4 hidden sm:table-cell">
                        <div className="flex items-center gap-1 text-brand-text">
                          <Users className="h-3 w-3 text-brand-text/70" />
                          {notif.recipient_count}
                        </div>
                      </td>
                      <td className="p-4 hidden lg:table-cell">
                        <div className="flex gap-3 text-xs">
                          <div className="flex items-center gap-1 text-brand-text" title="In-App Sent">
                            <Bell className="h-3 w-3 text-[#10b981]" />
                            {notif.delivery_summary?.in_app_sent || 0}
                          </div>
                          <div className="flex items-center gap-1 text-brand-text" title="Emails Sent">
                            <Mail className="h-3 w-3 text-purple-400" />
                            {notif.delivery_summary?.email_sent || 0}
                          </div>
                        </div>
                      </td>
                      <td className="p-4 text-xs text-brand-text/70">
                        <div>{new Date(notif.created_at).toLocaleDateString()}</div>
                        <div className="text-[10px] text-brand-text/60 mt-1">{notif.created_by}</div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-xl border border-brand-border bg-[var(--card)] brightness-95 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-heading text-xl font-bold text-brand-text">Create Notification</h2>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-brand-text/70 hover:text-brand-text"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-2 block font-mono text-xs uppercase text-brand-text/70">Title *</label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={e => setFormData({...formData, title: e.target.value})}
                  className="w-full border border-brand-border bg-brand-bg px-4 py-2 font-mono text-sm text-brand-text focus:border-[#10b981] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-2 block font-mono text-xs uppercase text-brand-text/70">Message *</label>
                <textarea
                  required
                  rows={3}
                  value={formData.message}
                  onChange={e => setFormData({...formData, message: e.target.value})}
                  className="w-full border border-brand-border bg-brand-bg px-4 py-2 font-mono text-sm text-brand-text focus:border-[#10b981] focus:outline-none resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-2 block font-mono text-xs uppercase text-brand-text/70">Category</label>
                  <select
                    value={formData.category}
                    onChange={e => setFormData({...formData, category: e.target.value as Category})}
                    className="w-full border border-brand-border bg-brand-bg px-4 py-2 font-mono text-sm text-brand-text focus:border-[#10b981] focus:outline-none"
                  >
                    <option value="announcement">Announcement</option>
                    <option value="assignment">Assignment</option>
                    <option value="assignment_review">Assignment Review</option>
                    <option value="quiz">Quiz</option>
                    <option value="payment">Payment</option>
                    <option value="enrollment">Enrollment</option>
                    <option value="certificate">Certificate</option>
                    <option value="live_class">Live Class</option>
                    <option value="content_unlock">Content Unlock</option>
                    <option value="progress_milestone">Progress Milestone</option>
                    <option value="inactivity_reminder">Inactivity Reminder</option>
                    <option value="system">System</option>
                  </select>
                </div>
                <div>
                  <label className="mb-2 block font-mono text-xs uppercase text-brand-text/70">Priority</label>
                  <select
                    value={formData.priority}
                    onChange={e => setFormData({...formData, priority: e.target.value as Priority})}
                    className="w-full border border-brand-border bg-brand-bg px-4 py-2 font-mono text-sm text-brand-text focus:border-[#10b981] focus:outline-none"
                  >
                    <option value="normal">Normal</option>
                    <option value="important">Important</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-2 block font-mono text-xs uppercase text-brand-text/70">Target</label>
                  <select
                    value={formData.target_type}
                    onChange={e => setFormData({...formData, target_type: e.target.value as TargetType})}
                    className="w-full border border-brand-border bg-brand-bg px-4 py-2 font-mono text-sm text-brand-text focus:border-[#10b981] focus:outline-none"
                  >
                    <option value="all">All Active Students</option>
                    <option value="cohort">Specific Cohort</option>
                    <option value="student">Specific Student</option>
                  </select>
                </div>
                {formData.target_type !== 'all' && (
                  <div>
                    <label className="mb-2 block font-mono text-xs uppercase text-brand-text/70">Target ID *</label>
                    <input
                      type="text"
                      required
                      placeholder={formData.target_type === 'cohort' ? 'Cohort ID' : 'Student Clerk ID'}
                      value={formData.target_id}
                      onChange={e => setFormData({...formData, target_id: e.target.value})}
                      className="w-full border border-brand-border bg-brand-bg px-4 py-2 font-mono text-sm text-brand-text focus:border-[#10b981] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-2 block font-mono text-xs uppercase text-brand-text/70">Action Label</label>
                  <input
                    type="text"
                    placeholder="e.g. View Details"
                    value={formData.action_label}
                    onChange={e => setFormData({...formData, action_label: e.target.value})}
                    className="w-full border border-brand-border bg-brand-bg px-4 py-2 font-mono text-sm text-brand-text focus:border-[#10b981] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-2 block font-mono text-xs uppercase text-brand-text/70">Action URL</label>
                  <input
                    type="text"
                    placeholder="e.g. /dashboard/quiz"
                    value={formData.action_url}
                    onChange={e => setFormData({...formData, action_url: e.target.value})}
                    className="w-full border border-brand-border bg-brand-bg px-4 py-2 font-mono text-sm text-brand-text focus:border-[#10b981] focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-brand-border">
                <label className="flex items-center gap-3 cursor-pointer group">
                  <div className={`w-5 h-5 border flex items-center justify-center transition-colors ${formData.send_email ? 'border-[#10b981] bg-brand-bg/20 text-[#10b981]' : 'border-brand-border bg-brand-bg text-transparent'}`}>
                    <svg className="w-3 h-3 fill-current" viewBox="0 0 20 20"><path d="M0 11l2-2 5 5L18 3l2 2L7 18z"/></svg>
                  </div>
                  <input
                    type="checkbox"
                    className="hidden"
                    checked={formData.send_email}
                    onChange={e => setFormData({...formData, send_email: e.target.checked})}
                  />
                  <div>
                    <span className="font-mono text-xs uppercase text-brand-text group-hover:text-[#10b981] transition-colors">Also Send Email</span>
                    <p className="text-[10px] text-brand-text/60 mt-0.5">Sends to users who haven't opted out</p>
                  </div>
                </label>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-brand-bg py-3 font-mono text-sm font-bold uppercase text-black transition-colors hover:bg-[var(--card)] brightness-95 disabled:opacity-50 mt-4"
              >
                {submitting ? 'Sending...' : 'Send Notification'}
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
