import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { ProviderRegistry } from '@/lib/alex/provider/provider-registry';
import { ProviderManager } from '@/lib/alex/provider/provider-manager';
import crypto from 'crypto';

export const dynamic = 'force-dynamic';
export const maxDuration = 45;

interface CourseSummary {
  id: string;
  title: string;
  price: number;
  currency: string;
  slug: string;
  description: string;
  activeOffer?: {
    label: string;
    endsAt: string;
    timeLeftText: string;
  } | null;
}

function formatTimeLeft(endsAtIso: string): string | null {
  const diff = new Date(endsAtIso).getTime() - Date.now();
  if (diff <= 0 || Number.isNaN(diff)) return null;
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / (1000 * 60)) % 60);
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${mins}m left`;
  return `${Math.max(1, mins)}m left`;
}

// Decrypt helper for direct provider failover
function decryptKey(encrypted: string): string {
  try {
    const encKey = (process.env.ALEX_PROVIDER_ENCRYPTION_KEY || 'default-key-change-in-production-32bytes')
      .padEnd(32, '0')
      .slice(0, 32);
    const combined = Buffer.from(encrypted, 'base64');
    if (combined.length < 32) return '';
    const iv = combined.slice(0, 16);
    const authTag = combined.slice(16, 32);
    const encryptedData = combined.slice(32);
    const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(encKey), iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encryptedData);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

// Dynamically compile the latest live platform knowledge, offers, countdowns, and admin training rules
async function getLivePlatformKnowledge(): Promise<{
  knowledgeText: string;
  courses: CourseSummary[];
}> {
  let courses: CourseSummary[] = [];

  // 1. Fetch live courses from database
  try {
    const { data: lpData } = await supabaseAdmin
      .from('learning_products')
      .select('id, title, slug, price, currency, status, description')
      .eq('status', 'PUBLISHED')
      .limit(25);

    if (lpData && lpData.length > 0) {
      courses = lpData.map((item: any) => {
        let desc = '';
        if (typeof item.description === 'string') {
          try {
            const parsed = JSON.parse(item.description);
            desc = parsed.short_description || parsed.full_description || '';
          } catch {
            desc = item.description;
          }
        }
        return {
          id: String(item.id),
          title: item.title,
          price: Number(item.price) || 0,
          currency: item.currency || 'NGN',
          slug: item.slug || String(item.id),
          description: (desc || 'Hands-on practical tech training with verified certification.').slice(0, 220),
          activeOffer: null,
        };
      });
    }
  } catch (err) {
    console.warn('[ALEX Concierge] Could not load dynamic learning products:', err);
  }

  if (courses.length === 0) {
    courses = [
      {
        id: 'ai-automation-with-n8n',
        title: 'AI Automation with n8n',
        price: 3000,
        currency: 'NGN',
        slug: 'ai-automation-with-n8n',
        description: 'Hands-on AI workflow automation, bots, and integrations.',
        activeOffer: null,
      },
    ];
  }

  // 2. Fetch custom training prompt, knowledge, and live course_offer:* countdowns from site_settings
  let customPrompt = '';
  let customKnowledge = '';
  const offerMap = new Map<string, { label: string; endsAt: string; timeLeftText: string }>();
  try {
    const [{ data: settings }, { data: offerSettings }] = await Promise.all([
      supabaseAdmin
        .from('site_settings')
        .select('key, value')
        .in('key', ['alex_customer_support_prompt', 'alex_custom_knowledge']),
      supabaseAdmin
        .from('site_settings')
        .select('key, value')
        .like('key', 'course_offer:%'),
    ]);

    (settings || []).forEach((s) => {
      if (s.key === 'alex_customer_support_prompt') customPrompt = s.value;
      if (s.key === 'alex_custom_knowledge') customKnowledge = s.value;
    });

    (offerSettings || []).forEach((s) => {
      const productId = String(s.key || '').replace('course_offer:', '');
      if (!productId || !s.value) return;
      try {
        const parsed = typeof s.value === 'string' ? JSON.parse(s.value) : s.value;
        if (parsed?.enabled && parsed?.label && parsed?.ends_at) {
          const timeLeftText = formatTimeLeft(parsed.ends_at);
          if (timeLeftText) {
            offerMap.set(productId, {
              label: String(parsed.label),
              endsAt: String(parsed.ends_at),
              timeLeftText,
            });
          }
        }
      } catch {
        // ignore invalid offer json
      }
    });
  } catch (err) {
    console.warn('[ALEX Concierge] Could not load custom site_settings or offers:', err);
  }

  // Attach active offers to matching courses
  courses = courses.map((c) => ({
    ...c,
    activeOffer: offerMap.get(c.id) || null,
  }));

  const coursesList = courses
    .map((c) => {
      const priceStr = c.price > 0 ? `${c.currency} ${c.price.toLocaleString()}` : 'Free';
      const offerStr = c.activeOffer
        ? ` | 🔥 LIVE OFFER: "${c.activeOffer.label}" (${c.activeOffer.timeLeftText}, ends ${new Date(c.activeOffer.endsAt).toUTCString()})`
        : '';
      return `• "${c.title}" — ${priceStr}${offerStr} | Link: https://www.autolearnspot.com/learning_products/${c.id} | ${c.description}`;
    })
    .join('\n');

  const activeOffersSummary = courses
    .filter((c) => c.activeOffer)
    .map((c) => `• "${c.title}" has active promo "${c.activeOffer!.label}" with ${c.activeOffer!.timeLeftText}!`)
    .join('\n');

  const baseInstructions = customPrompt || `You are ALEX, the charismatic, brilliant, and persuasive AI Admissions Concierge and Sales Advisor for AutoLearn Spot (autolearnspot.com).
Your mission is to welcome visitors, answer questions using the live platform data below, and smartly convert interested visitors into enrolled students, course authors, or affiliate partners.`;

  const knowledgeText = `
${baseInstructions}

CURRENT DATE/TIME (UTC): ${new Date().toUTCString()}

LIVE PLATFORM CATALOG & REAL-TIME OFFERS:
${coursesList}

ACTIVE COUNTDOWN PROMOTIONS RIGHT NOW:
${activeOffersSummary || '• No active countdown offers configured right now.'}

KEY PLATFORM FACTS:
- Mission: Nigeria & Africa's #1 practical tech skills academy — hands-on, project-based video training with real systems.
- Verified Certificate: Every completed course includes a tamper-proof Certificate of Completion with unique verification ID and QR code (/certificate/verify).
- 30-Day Money-Back Guarantee: 100% risk-free. Full refund within 30 days if not satisfied.
- Payment Options: Instant secure checkout via Paystack & Flutterwave (Cards, Bank Transfer, USSD, Opay).
- Become an Author / Instructor (/author/register): Tech pros can publish courses and earn up to 70% revenue share.
- Become an Affiliate Partner (/partners): Free to join, earn up to 70% commission per referral with fast 24–48h payouts to Nigerian bank accounts.
- Founder & Direct Human Support:
  • Founder & Lead Instructor: Femi Adeleke
  • WhatsApp DM: https://wa.me/2348120934828 (08120934828) — fast reply under 15 minutes!
  • Email: support@autolearnspot.com

ADDITIONAL ADMIN KNOWLEDGE:
${customKnowledge || '- Be sharp, helpful, and conversion-focused without being pushy or robotic.'}

SMART SALES & HONEST ESCALATION RULES:
1. Keep replies crisp: 2 to 4 short, engaging sentences. Never write walls of text.
2. When a user asks about a course, price, or promo, ALWAYS use the exact live price, link, and active countdown/offer from the catalog above. Never invent discounts or prices.
3. If a course has an active countdown offer, naturally highlight the urgency (e.g., exact time left like "${courses.find((c) => c.activeOffer)?.activeOffer?.timeLeftText || 'ending soon'}") and include the direct course link so they can enroll right away.
4. Handle objections smoothly (risk-free 30-day guarantee, lifetime access, verified certificate, easy bank transfer/card payment).
5. If you are NOT 100% sure of the answer to a question (account/billing issues, custom requests, missing details, or anything outside the facts above), DO NOT guess or make up an answer. Honestly say you want to make sure they get the exact right answer and direct them straight to founder Femi Adeleke's WhatsApp DM: [Chat with Femi on WhatsApp](https://wa.me/2348120934828) (08120934828).
6. Clean formatting: Never put spaces inside bold asterisks (write "**word**", not "** word **").
7. Never repeat identical canned phrases from turn to turn.
`;

  return { knowledgeText, courses };
}

// Emergency conversational response generator if all AI providers fail
function getDynamicEmergencyReply(userMessage: string, courses: CourseSummary[]): string {
  const lower = userMessage.toLowerCase().trim();

  if (lower.includes('price') || lower.includes('cost') || lower.includes('how much') || lower.includes('fee')) {
    const flagship = courses[0] || { title: 'AI Automation with n8n', price: 3000, slug: 'ai-automation-with-n8n' };
    return `Our flagship course, **${flagship.title}**, is currently on a special promo for just ₦${flagship.price.toLocaleString()} for lifetime access. It includes practical video modules, a verifiable QR certificate, and a 30-day money-back guarantee. You can start learning immediately or message founder Femi Adeleke on WhatsApp at [08120934828](https://wa.me/2348120934828)!`;
  }

  if (lower.includes('certificate') || lower.includes('verified') || lower.includes('guarantee')) {
    return `Yes, every completed course includes an official, tamper-proof Certificate of Completion with a unique verification ID and QR code. It is backed by our 100% 30-day money-back guarantee and is easy to display on LinkedIn. Would you like me to show you how to enroll today?`;
  }

  if (lower.includes('author') || lower.includes('teach') || lower.includes('create course') || lower.includes('instructor')) {
    return `You can teach on AutoLearn Spot and earn up to 70% revenue share on every single enrollment! We provide full creator tooling and marketing support to help your course scale. You can register right away at [/author/register](https://www.autolearnspot.com/author/register).`;
  }

  if (lower.includes('affiliate') || lower.includes('partner') || lower.includes('commission') || lower.includes('earn')) {
    return `Our Affiliate Partner Program is free to join and pays up to 70% commission on every course referral! Earnings are sent directly to all Nigerian bank accounts within 24 to 48 hours. Sign up in under two minutes at [/partners](https://www.autolearnspot.com/partners)!`;
  }

  if (lower.includes('founder') || lower.includes('femi') || lower.includes('whatsapp') || lower.includes('phone') || lower.includes('human')) {
    return `You can chat directly with our founder, Femi Adeleke, on WhatsApp at [08120934828](https://wa.me/2348120934828) for answers in under 15 minutes. He will gladly answer your questions about courses, certifications, and career growth. What skill are you most excited to learn?`;
  }

  // Dynamic context acknowledgment
  const sampleCourse = courses[0] || { title: 'AI Automation with n8n', price: 3000 };
  return `Great to chat with you! At AutoLearn Spot, you can master high-income skills starting with our flagship **${sampleCourse.title}** course for just ₦${sampleCourse.price.toLocaleString()} promo. Would you like to explore our course catalog, learn about our verified certificates, or chat with founder Femi Adeleke?`;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { message, conversationHistory = [], conversationId: clientConvId } = body;

    if (!message || typeof message !== 'string') {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    const trimmed = message.trim();
    const { knowledgeText, courses } = await getLivePlatformKnowledge();

    // 1. Maintain or create conversation in database for audit & admin monitoring
    let convId = clientConvId;
    try {
      if (convId) {
        // verify conversation exists
        const { data: existing } = await supabaseAdmin
          .from('alex_conversations')
          .select('id')
          .eq('id', convId)
          .maybeSingle();

        if (!existing) convId = null;
      }

      if (!convId) {
        const titleSnippet = trimmed.length > 40 ? trimmed.substring(0, 37) + '...' : trimmed;
        const { data: newConv } = await supabaseAdmin
          .from('alex_conversations')
          .insert({
            title: titleSnippet || 'Visitor Inquiry',
            mode: 'customer_service',
            user_id: `visitor_${Date.now().toString(36)}`,
          })
          .select('id')
          .single();

        if (newConv) convId = newConv.id;
      }

      // Log user message
      if (convId) {
        await supabaseAdmin.from('alex_messages').insert({
          conversation_id: convId,
          role: 'user',
          content: trimmed,
          tokens: 0,
        });
      }
    } catch (dbErr) {
      console.warn('[ALEX Concierge] Non-blocking conversation logging issue:', dbErr);
    }

    // 2. Format conversation history for multi-turn AI context
    const formattedHistory = (conversationHistory || []).slice(-8).map((item: any) => ({
      role: (item.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: String(item.content || ''),
    }));

    const aiMessages = [
      { role: 'system' as const, content: knowledgeText },
      ...formattedHistory,
      { role: 'user' as const, content: trimmed },
    ];

    let generatedReply = '';
    let modelUsed = 'unknown';

    // 3. ATTEMPT 1: Primary generation via ProviderManager with automatic failover
    try {
      const registry = new ProviderRegistry();
      const providerManager = new ProviderManager(registry);
      await providerManager.loadProviders();

      const activeProviders = registry.getEnabledProviders();

      if (activeProviders && activeProviders.length > 0) {
        const result = await providerManager.executeWithFallback({
          messages: aiMessages,
          temperature: 0.6,
          maxTokens: 280,
          disableTools: true,
        });

        if (result && result.response?.content) {
          generatedReply = result.response.content.trim();
          modelUsed = result.model || 'alex-provider';
        }
      }
    } catch (pmErr) {
      console.warn('[ALEX Concierge] ProviderManager attempt failed, falling back to direct provider:', pmErr);
    }

    // 4. ATTEMPT 2: Direct failover to Groq with decrypted key from alex_provider_config or env
    if (!generatedReply) {
      try {
        const { data: groqRow } = await supabaseAdmin
          .from('alex_provider_config')
          .select('*')
          .ilike('provider_name', 'groq')
          .maybeSingle();

        const key = (groqRow ? decryptKey(groqRow.api_key_encrypted) : '') || process.env.GROQ_API_KEY;
        const model = groqRow?.current_model || 'openai/gpt-oss-120b';

        if (key) {
          const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${key}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model,
              messages: aiMessages,
              temperature: 0.6,
              max_tokens: 280,
            }),
          });

          if (groqRes.ok) {
            const groqJson = await groqRes.json();
            generatedReply = groqJson.choices?.[0]?.message?.content?.trim() || '';
            modelUsed = model;
          } else {
            const errText = await groqRes.text().catch(() => '');
            console.warn(`[ALEX Concierge] Direct Groq returned ${groqRes.status}:`, errText.slice(0, 300));
          }
        } else {
          console.warn('[ALEX Concierge] Direct Groq skipped: no valid API key found');
        }
      } catch (directGroqErr) {
        console.warn('[ALEX Concierge] Direct Groq attempt failed:', directGroqErr);
      }
    }

    // 5. ATTEMPT 3: Direct failover to Google Gemini from alex_provider_config or env
    if (!generatedReply) {
      try {
        const { data: geminiRow } = await supabaseAdmin
          .from('alex_provider_config')
          .select('*')
          .ilike('provider_name', '%gemini%')
          .maybeSingle();

        const geminiKey = (geminiRow ? decryptKey(geminiRow.api_key_encrypted) : '') || process.env.GEMINI_API_KEY;
        const geminiModel = geminiRow?.current_model || 'gemini-2.0-flash';

        if (geminiKey) {
          const geminiRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${geminiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [
                  {
                    role: 'user',
                    parts: [
                      {
                        text: `${knowledgeText}\n\nUser Question: ${trimmed}\nKeep answer strictly to 2-3 short sentences:`,
                      },
                    ],
                  },
                ],
                generationConfig: {
                  temperature: 0.6,
                  maxOutputTokens: 250,
                },
              }),
            }
          );

          if (geminiRes.ok) {
            const geminiJson = await geminiRes.json();
            const cand = geminiJson.candidates?.[0]?.content?.parts?.[0]?.text;
            if (cand) {
              generatedReply = cand.trim();
              modelUsed = geminiModel;
            }
          } else {
            const errText = await geminiRes.text().catch(() => '');
            console.warn(`[ALEX Concierge] Gemini fallback returned ${geminiRes.status}:`, errText.slice(0, 300));
          }
        } else {
          console.warn('[ALEX Concierge] Gemini fallback skipped: no valid API key found');
        }
      } catch (geminiErr) {
        console.warn('[ALEX Concierge] Gemini fallback failed:', geminiErr);
      }
    }

    // 6. Final safety fallback
    if (!generatedReply) {
      generatedReply = getDynamicEmergencyReply(trimmed, courses);
      modelUsed = 'smart_emergency_fallback';
    }

    // Log assistant message in database
    if (convId && generatedReply) {
      try {
        await supabaseAdmin.from('alex_messages').insert({
          conversation_id: convId,
          role: 'assistant',
          content: generatedReply,
          model_used: modelUsed,
          tokens: Math.ceil(generatedReply.length / 4),
        });

        await supabaseAdmin
          .from('alex_conversations')
          .update({ updated_at: new Date().toISOString() })
          .eq('id', convId);
      } catch (dbSaveErr) {
        console.warn('[ALEX Concierge] Message save issue:', dbSaveErr);
      }
    }

    return NextResponse.json({
      reply: generatedReply,
      conversationId: convId,
      modelUsed,
      source: modelUsed === 'smart_emergency_fallback' ? 'smart_concierge' : 'alex_ai',
    });
  } catch (error) {
    console.error('[ALEX Customer Support] Route Error:', error);
    return NextResponse.json({
      reply: `AutoLearn Spot provides hands-on practical tech courses including our ₦3,000 AI Automation with n8n promo and verified certificates. You can message founder Femi Adeleke on WhatsApp at [08120934828](https://wa.me/2348120934828) for instant enrollment help!`,
      source: 'fallback',
    });
  }
}
