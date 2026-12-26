import { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { requireAdmin } from '@/lib/admin'
import { supabaseAdmin } from '@/lib/supabase'
import Link from 'next/link'
import { ArrowLeft, BarChart3, TrendingUp, TrendingDown, Target } from 'lucide-react'
import QuizSelector from '@/components/analytics/QuizSelector'
import DifficultyChart from '@/components/analytics/DifficultyChart'

export const metadata: Metadata = {
  title: 'Quiz Analytics – Admin | AutoLearn Spot',
  description: 'Analyze question difficulty and student performance',
}

export const dynamic = 'force-dynamic'

export default async function AdminAnalyticsPage({ searchParams }: { searchParams: Promise<{ quizId?: string }> }) {
  try {
    await requireAdmin()
  } catch {
    redirect('/')
  }

  const { quizId } = await searchParams

  // Fetch all quizzes for the dropdown
  const { data: quizzes, error: quizzesError } = await supabaseAdmin
    .from('quizzes')
    .select('id, title, week_number, is_active')
    .order('week_number', { ascending: true })

  if (quizzesError) {
    return <div className="text-red-400 p-8">Failed to load quizzes</div>
  }

  // If a quiz is selected, calculate analytics
  let analyticsData = null

  if (quizId) {
    // 1. Fetch questions
    const { data: questions } = await supabaseAdmin
      .from('questions')
      .select('*')
      .eq('quiz_id', quizId)
      .order('order_index', { ascending: true })

    // 2. Fetch responses
    const { data: responses } = await supabaseAdmin
      .from('quiz_responses')
      .select('answers, user_id, percentage, passed')
      .eq('quiz_id', quizId)

    if (questions && responses && responses.length > 0) {
      const totalStudents = responses.length
      
      const questionStats = questions.map((q: { id: string; question_text: string }) => {
        let correctCount = 0

        responses.forEach((response: { answers: Record<string, string> }) => {
          const userAnswer = (response.answers?.[q.id] || '').trim()
          const correctAnswer = (q.correct_answer || '').trim()
          
          let isCorrect = userAnswer === correctAnswer

          if (!isCorrect && q.question_type === 'multiple_choice') {
             const correctLetterMatch = correctAnswer.match(/^[A-D][.)]?$/i)
             if (correctLetterMatch) {
                const letter = correctAnswer.charAt(0).toUpperCase()
                if (userAnswer.toUpperCase().startsWith(`${letter}.`) || userAnswer.toUpperCase().startsWith(`${letter})`) || userAnswer.toUpperCase().startsWith(`${letter} `)) {
                  isCorrect = true
                }
             }
             if (!isCorrect && userAnswer.length > 2 && correctAnswer.length > 2) {
                const cleanUser = userAnswer.toLowerCase().replace(/^[a-d][.)]\s*/, '').trim()
                const cleanCorrect = correctAnswer.toLowerCase().replace(/^[a-d][.)]\s*/, '').trim()
                if (cleanUser === cleanCorrect || cleanUser.includes(cleanCorrect) || cleanCorrect.includes(cleanUser)) {
                  isCorrect = true
                }
             }
          }

          if (isCorrect) correctCount++
        })

        const successRate = (correctCount / totalStudents) * 100
        
        let difficulty = 'Moderate'
        if (successRate >= 80) difficulty = 'Easiest'
        else if (successRate <= 40) difficulty = 'Most Difficult'

        return {
          ...q,
          correctCount,
          successRate,
          difficulty
        }
      })

      // Sort by success rate to get easiest and hardest
      const sortedBySuccess = [...questionStats].sort((a, b) => b.successRate - a.successRate)
      const easiest = sortedBySuccess.filter(q => q.difficulty === 'Easiest')
      const hardest = sortedBySuccess.filter(q => q.difficulty === 'Most Difficult')
      const moderate = sortedBySuccess.filter(q => q.difficulty === 'Moderate')

      const averageScore = responses.reduce((acc: number, r: { percentage: number }) => acc + r.percentage, 0) / totalStudents
      const passRate = (responses.filter((r: { passed: boolean }) => r.passed).length / totalStudents) * 100

      analyticsData = {
        totalStudents,
        averageScore,
        passRate,
        questionStats,
        easiest,
        hardest,
        moderate
      }
    }
  }

  return (
    <div className="min-h-screen bg-brand-bg">
      <div className="container mx-auto px-4 py-12 max-w-5xl">
        <div className="mb-12">
          <Link
            href="/admin"
            className="flex items-center gap-2 text-brand-text/70 hover:text-brand-text font-mono text-sm mb-4"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Admin
          </Link>
          <h1 className="font-heading text-4xl font-bold text-brand-text mb-4">Quiz Analytics</h1>
          <p className="font-mono text-sm text-brand-text/70">Analyze question difficulty and student performance</p>
        </div>

        {/* Quiz Selector (Client Component) */}
        <QuizSelector quizzes={quizzes || []} selectedQuizId={quizId} />

        {/* Analytics Dashboard */}
        {quizId && !analyticsData && (
          <div className="text-center p-12 border border-brand-border bg-[var(--card)] brightness-95 rounded-xl">
            <p className="font-mono text-brand-text/70">No submissions yet for this quiz.</p>
          </div>
        )}

        {analyticsData && (
          <div className="space-y-8">
            {/* Top Level Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="border border-brand-border bg-[var(--card)] brightness-95 p-6 rounded-xl text-center">
                <p className="font-mono text-xs text-brand-text/60 uppercase tracking-wider mb-2">Total Submissions</p>
                <p className="font-heading text-4xl font-bold text-brand-text">{analyticsData.totalStudents}</p>
              </div>
              <div className="border border-brand-border bg-[var(--card)] brightness-95 p-6 rounded-xl text-center">
                <p className="font-mono text-xs text-brand-text/60 uppercase tracking-wider mb-2">Average Score</p>
                <p className="font-heading text-4xl font-bold text-[#10b981]">{Math.round(analyticsData.averageScore)}%</p>
              </div>
              <div className="border border-brand-border bg-[var(--card)] brightness-95 p-6 rounded-xl text-center">
                <p className="font-mono text-xs text-brand-text/60 uppercase tracking-wider mb-2">Pass Rate</p>
                <p className="font-heading text-4xl font-bold text-emerald-400">{Math.round(analyticsData.passRate)}%</p>
              </div>
            </div>

            {/* Difficulty Bar Chart */}
            <DifficultyChart data={analyticsData.questionStats} quizTitle={quizzes?.find(q => q.id === quizId)?.title || 'Quiz'} />

            {/* Question breakdown */}
            <div className="border border-brand-border bg-[var(--card)] brightness-95 rounded-xl overflow-hidden">
              <div className="p-6 border-b border-brand-border bg-brand-bg">
                <h2 className="font-heading text-xl font-bold text-brand-text flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-[#10b981]" />
                  Question Difficulty Breakdown
                </h2>
              </div>
              {/* Mobile Cards */}
              <div className="md:hidden divide-y divide-brand-border">
                {analyticsData.questionStats.map((q: any, i: number) => {
                  let diffClass = 'text-amber-400 bg-amber-400/10'
                  let icon = <Target className="h-4 w-4" />
                  if (q.difficulty === 'Easiest') {
                    diffClass = 'text-emerald-400 bg-emerald-400/10'
                    icon = <TrendingUp className="h-4 w-4" />
                  } else if (q.difficulty === 'Most Difficult') {
                    diffClass = 'text-red-400 bg-red-400/10'
                    icon = <TrendingDown className="h-4 w-4" />
                  }

                  return (
                    <div key={q.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="font-mono text-xs text-brand-text/60 shrink-0 pt-0.5">Q{i + 1}</span>
                          <p className="font-mono text-sm text-brand-text break-words">{q.question_text}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-sm font-bold text-brand-text">
                            {Math.round(q.successRate)}%
                          </p>
                          <p className="font-mono text-[11px] text-brand-text/60">
                            {q.correctCount} / {analyticsData.totalStudents}
                          </p>
                        </div>
                      </div>
                      <div>
                        <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-mono text-xs font-bold ${diffClass}`}>
                          {icon}
                          {q.difficulty}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-brand-border bg-[var(--card)] brightness-95">
                      <th className="px-6 py-4 text-left font-mono text-xs uppercase tracking-wider text-brand-text/60">Q#</th>
                      <th className="px-6 py-4 text-left font-mono text-xs uppercase tracking-wider text-brand-text/60">Question Preview</th>
                      <th className="px-6 py-4 text-left font-mono text-xs uppercase tracking-wider text-brand-text/60">Difficulty</th>
                      <th className="px-6 py-4 text-right font-mono text-xs uppercase tracking-wider text-brand-text/60">Correct Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analyticsData.questionStats.map((q: any, i: number) => {
                      let diffClass = 'text-amber-400 bg-amber-400/10' // Moderate
                      let icon = <Target className="h-4 w-4" />
                      if (q.difficulty === 'Easiest') {
                        diffClass = 'text-emerald-400 bg-emerald-400/10'
                        icon = <TrendingUp className="h-4 w-4" />
                      } else if (q.difficulty === 'Most Difficult') {
                        diffClass = 'text-red-400 bg-red-400/10'
                        icon = <TrendingDown className="h-4 w-4" />
                      }

                      return (
                        <tr key={q.id} className="border-b border-brand-border hover:bg-brand-bg transition-colors">
                          <td className="px-6 py-4 font-mono text-sm text-brand-text/70">
                            {i + 1}
                          </td>
                          <td className="px-6 py-4">
                            <p className="font-mono text-sm text-brand-text line-clamp-1 max-w-md">
                              {q.question_text}
                            </p>
                          </td>
                          <td className="px-6 py-4">
                            <div className={`inline-flex items-center gap-2 px-3 py-1 rounded font-mono text-xs font-bold ${diffClass}`}>
                              {icon}
                              {q.difficulty}
                            </div>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <p className="font-mono text-sm font-bold text-brand-text">
                              {Math.round(q.successRate)}%
                            </p>
                            <p className="font-mono text-xs text-brand-text/60">
                              {q.correctCount} / {analyticsData.totalStudents} students
                            </p>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
