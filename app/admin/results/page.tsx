import { redirect } from 'next/navigation'
import { requireAdmin } from '@/lib/admin'
import { supabaseAdmin } from '@/lib/supabase'
import Link from 'next/link'
import { CheckCircle, XCircle, Clock, User } from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function AdminResultsPage() {
  try {
    await requireAdmin()
  } catch (error) {
    redirect('/')
  }

  const { data: responses, error } = await supabaseAdmin
    .from('quiz_responses')
    .select('*, quizzes(title, week_number)')
    .order('completed_at', { ascending: false })
    .limit(50)

  if (error) {
    return (
      <div className="min-h-screen bg-brand-bg flex items-center justify-center">
        <p className="text-red-400 font-mono">Error loading results: {error.message}</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-brand-bg">
      <div className="container mx-auto px-4 py-12">
        <div className="mb-12">
          <h1 className="font-heading text-4xl font-bold text-brand-text mb-4">Quiz Results</h1>
          <p className="font-mono text-sm text-brand-text/70">View all student quiz submissions and results</p>
        </div>

        {responses && responses.length === 0 ? (
          <div className="text-center py-12 border border-brand-border bg-[var(--card)] brightness-95 rounded-xl">
            <p className="font-mono text-sm text-brand-text/70">No quiz results yet.</p>
          </div>
        ) : (
          <div className="border border-brand-border bg-[var(--card)] brightness-95 rounded-xl overflow-hidden">
            {/* Mobile Card View */}
            <div className="md:hidden divide-y divide-brand-border">
              {responses?.map((response: any) => (
                <div key={response.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <User className="h-4 w-4 text-brand-text/60 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="font-mono text-sm font-bold text-brand-text truncate">{response.user_name}</p>
                        <p className="font-mono text-xs text-brand-text/60 break-all">{response.user_email}</p>
                      </div>
                    </div>
                    {response.passed ? (
                      <div className="flex items-center gap-1 text-emerald-400 shrink-0">
                        <CheckCircle className="h-4 w-4" />
                        <span className="font-mono text-xs font-bold">Passed</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 text-red-400 shrink-0">
                        <XCircle className="h-4 w-4" />
                        <span className="font-mono text-xs font-bold">Failed</span>
                      </div>
                    )}
                  </div>

                  <div>
                    <p className="font-mono text-sm text-brand-text">{response.quizzes?.title}</p>
                    <p className="font-mono text-xs text-brand-text/60">Week {response.quizzes?.week_number}</p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                    <div className="flex items-center gap-1.5">
                      <span className="text-base font-bold text-[#10b981]">{response.score}</span>
                      <span className="text-brand-text/60">/ {response.total_points}</span>
                      <span className="text-brand-text/70">({response.percentage}%)</span>
                    </div>
                    <div className="flex items-center gap-1 text-brand-text/70">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        {response.time_taken ? `${Math.floor(response.time_taken / 60)}m ${response.time_taken % 60}s` : 'N/A'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-brand-border/50">
                    <p className="font-mono text-xs text-brand-text/60">
                      {new Date(response.completed_at).toLocaleDateString()} {new Date(response.completed_at).toLocaleTimeString()}
                    </p>
                    <div className="flex items-center gap-3">
                      <Link
                        href={`/admin/results/${response.id}`}
                        className="text-[#10b981] hover:text-brand-text font-mono text-xs font-bold uppercase tracking-wider"
                      >
                        Review
                      </Link>
                      {response.passed && (
                        <>
                          <a
                            href={`/api/certificate/download?format=pdf&name=${encodeURIComponent(response.user_name || 'Student')}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-emerald-400 hover:text-brand-text font-mono text-xs font-bold uppercase tracking-wider"
                            title="Download PDF"
                          >
                            PDF
                          </a>
                          <a
                            href={`/api/certificate/download?format=png&name=${encodeURIComponent(response.user_name || 'Student')}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-emerald-400 hover:text-brand-text font-mono text-xs font-bold uppercase tracking-wider"
                            title="Download PNG"
                          >
                            PNG
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-brand-border bg-brand-bg">
                    <th className="px-6 py-4 text-left font-mono text-xs uppercase tracking-wider text-brand-text/70">
                      Student
                    </th>
                    <th className="px-6 py-4 text-left font-mono text-xs uppercase tracking-wider text-brand-text/70">
                      Quiz
                    </th>
                    <th className="px-6 py-4 text-left font-mono text-xs uppercase tracking-wider text-brand-text/70">
                      Score
                    </th>
                    <th className="px-6 py-4 text-left font-mono text-xs uppercase tracking-wider text-brand-text/70">
                      Status
                    </th>
                    <th className="px-6 py-4 text-left font-mono text-xs uppercase tracking-wider text-brand-text/70">
                      Time
                    </th>
                    <th className="px-6 py-4 text-left font-mono text-xs uppercase tracking-wider text-brand-text/70">
                      Submitted
                    </th>
                    <th className="px-6 py-4 text-left font-mono text-xs uppercase tracking-wider text-brand-text/70">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {responses?.map((response: { id: string; user_name: string | null; percentage: number; passed: boolean; created_at: string }) => (
                    <tr key={response.id} className="border-b border-brand-border hover:bg-brand-bg transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 text-brand-text/60" />
                          <div>
                            <p className="font-mono text-sm text-brand-text">{response.user_name}</p>
                            <p className="font-mono text-xs text-brand-text/60">{response.user_email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-mono text-sm text-brand-text">{response.quizzes?.title}</p>
                        <p className="font-mono text-xs text-brand-text/60">Week {response.quizzes?.week_number}</p>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-lg font-bold text-[#10b981]">{response.score}</span>
                          <span className="font-mono text-xs text-brand-text/60">/ {response.total_points}</span>
                          <span className="font-mono text-xs text-brand-text/70">({response.percentage}%)</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        {response.passed ? (
                          <div className="flex items-center gap-2 text-emerald-400">
                            <CheckCircle className="h-4 w-4" />
                            <span className="font-mono text-xs font-bold">Passed</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 text-red-400">
                            <XCircle className="h-4 w-4" />
                            <span className="font-mono text-xs font-bold">Failed</span>
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2 text-brand-text/70">
                          <Clock className="h-4 w-4" />
                          <span className="font-mono text-sm">
                            {response.time_taken ? `${Math.floor(response.time_taken / 60)}m ${response.time_taken % 60}s` : 'N/A'}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-mono text-sm text-brand-text/70">
                          {new Date(response.completed_at).toLocaleDateString()}
                        </p>
                        <p className="font-mono text-xs text-brand-text/60">
                          {new Date(response.completed_at).toLocaleTimeString()}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col gap-2">
                          <Link 
                            href={`/admin/results/${response.id}`}
                            className="text-[#10b981] hover:text-brand-text font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-1"
                          >
                            Review
                          </Link>
                          {response.passed && (
                            <div className="flex gap-2">
                              <a
                                href={`/api/certificate/download?format=pdf&name=${encodeURIComponent(response.user_name || 'Student')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-emerald-400 hover:text-brand-text font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-1"
                                title="Download PDF"
                              >
                                PDF
                              </a>
                              <a
                                href={`/api/certificate/download?format=png&name=${encodeURIComponent(response.user_name || 'Student')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-emerald-400 hover:text-brand-text font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-1"
                                title="Download PNG"
                              >
                                PNG
                              </a>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
