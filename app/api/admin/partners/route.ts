import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { createClient } from '@supabase/supabase-js';
import { AdminEmailService } from '@/lib/growth-engine/AdminEmailService';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

function generatePartnerId(): string {
  const prefix = 'ALS';
  const suffix = Math.floor(1000 + Math.random() * 9000).toString();
  return `${prefix}${suffix}`;
}

function generateReferralCode(): string {
  return Math.random().toString(36).substring(2, 10).toUpperCase();
}

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    await requireAdmin();

    const { data: partners, error } = await supabaseAdmin
      .from('partners')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;

    // Fetch all referral codes to associate with partners
    const { data: refCodes } = await supabaseAdmin
      .from('referral_codes')
      .select('id, code, owner_id, partner_id, clicks, conversions');

    // Fetch all commissions so sales/earnings reflect live even if partners summary columns lag
    const { data: commissions } = await supabaseAdmin
      .from('commissions')
      .select('id, referrer_id, amount, status, learning_product_id, payment_date, created_at');

    // Fetch all product-specific affiliate links with product details
    const { data: affiliateLinks } = await supabaseAdmin
      .from('affiliate_links')
      .select(`
        id,
        unique_code,
        referral_code_id,
        learning_product_id,
        created_at,
        learning_products (
          id,
          title,
          slug,
          price,
          affiliate_commission_rate,
          thumbnail_url
        )
      `);

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.autolearnspot.com';

    // Map referral_code_id -> array of product links
    const linksByRefCodeId = new Map<string, any[]>();
    (affiliateLinks || []).forEach((link: any) => {
      const prod = link.learning_products;
      const formatted = {
        id: link.id,
        product_id: link.learning_product_id,
        title: prod?.title || 'Course',
        slug: prod?.slug,
        price: prod?.price || 0,
        commission_rate: prod?.affiliate_commission_rate || 20,
        commission_amount: prod?.price ? Math.round((prod.price * (prod.affiliate_commission_rate || 20)) / 100) : 0,
        unique_code: link.unique_code,
        url: `${appUrl}/marketplace/${prod?.slug || link.learning_product_id}?ref=${link.unique_code}`,
        created_at: link.created_at,
      };
      const arr = linksByRefCodeId.get(link.referral_code_id) || [];
      arr.push(formatted);
      linksByRefCodeId.set(link.referral_code_id, arr);
    });

    // Map partner identifiers -> array of product links, referral codes, and click/conversion stats
    const linksByPartnerId = new Map<string, any[]>();
    const refStatsByPartnerKey = new Map<string, { clicks: number; conversions: number; code?: string }>();
    (refCodes || []).forEach((rc) => {
      const links = linksByRefCodeId.get(rc.id) || [];
      const keys = [rc.partner_id, rc.owner_id].filter(Boolean) as string[];
      const uniqueKeys = Array.from(new Set(keys));
      uniqueKeys.forEach((key) => {
        if (links.length > 0) {
          const arr = linksByPartnerId.get(key) || [];
          linksByPartnerId.set(key, [...arr, ...links]);
        }
        const prev = refStatsByPartnerKey.get(key) || { clicks: 0, conversions: 0 };
        refStatsByPartnerKey.set(key, {
          clicks: prev.clicks + (rc.clicks || 0),
          conversions: prev.conversions + (rc.conversions || 0),
          code: prev.code || rc.code,
        });
      });
    });

    // Aggregate commissions by referrer_id
    const commStatsByReferrer = new Map<string, { count: number; total: number; available: number }>();
    (commissions || []).forEach((c: any) => {
      if (!c.referrer_id) return;
      const amt = Number(c.amount) || 0;
      const prev = commStatsByReferrer.get(c.referrer_id) || { count: 0, total: 0, available: 0 };
      const isAvailable = c.status === 'available' || c.status === 'approved';
      commStatsByReferrer.set(c.referrer_id, {
        count: prev.count + 1,
        total: prev.total + amt,
        available: prev.available + (isAvailable ? amt : 0),
      });
    });

    const enriched = (partners || []).map((p) => {
      const keys = Array.from(new Set([p.id, p.partner_id, p.user_id].filter(Boolean) as string[]));
      const seenLinkIds = new Set<string>();
      const partnerLinks: any[] = [];
      let refClicks = 0;
      let refConversions = 0;
      let primaryCode: string | undefined;
      let commCount = 0;
      let commTotal = 0;
      let commAvailable = 0;

      for (const k of keys) {
        for (const l of linksByPartnerId.get(k) || []) {
          if (!seenLinkIds.has(l.id)) {
            seenLinkIds.add(l.id);
            partnerLinks.push(l);
          }
        }
        const rs = refStatsByPartnerKey.get(k);
        if (rs) {
          refClicks += rs.clicks;
          refConversions += rs.conversions;
          if (!primaryCode && rs.code) primaryCode = rs.code;
        }
        const cs = commStatsByReferrer.get(k);
        if (cs) {
          commCount += cs.count;
          commTotal += cs.total;
          commAvailable += cs.available;
        }
      }

      const resolvedRegistrations = Math.max(p.total_registrations || 0, refConversions, commCount);
      const resolvedClicks = Math.max(p.total_clicks || 0, refClicks);
      const resolvedTotalEarnings = Math.max(p.total_earnings || 0, commTotal);
      const resolvedAvailableEarnings = Math.max(p.available_earnings || 0, commAvailable);

      return {
        ...p,
        full_name: p.name || p.full_name || 'Partner',
        name: p.name || p.full_name || 'Partner',
        partner_id: p.partner_id || 'N/A',
        referral_code: primaryCode || p.referral_code || null,
        total_clicks: resolvedClicks,
        total_registrations: resolvedRegistrations,
        sales_count: resolvedRegistrations,
        total_earnings: resolvedTotalEarnings,
        available_earnings: resolvedAvailableEarnings,
        promoted_products: partnerLinks,
        promoted_products_count: partnerLinks.length,
        partner_type: p.partner_type || 'affiliate',
      };
    });

    return NextResponse.json({ success: true, partners: enriched });
  } catch (error: any) {
    console.error('[GET /api/admin/partners] Error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    await requireAdmin();

    const body = await request.json();
    const {
      full_name,
      name,
      email,
      phone,
      whatsapp,
      status,
    } = body;

    const partnerName = (full_name || name || '').trim();
    const partnerEmail = (email || '').trim().toLowerCase();

    if (!partnerName || !partnerEmail) {
      return NextResponse.json(
        { error: 'Name and email are required' },
        { status: 400 }
      );
    }

    // Check if partner already exists
    const { data: existing } = await supabaseAdmin
      .from('partners')
      .select('id, email, status')
      .eq('email', partnerEmail)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { error: 'A partner with this email already exists' },
        { status: 400 }
      );
    }

    const partnerId = generatePartnerId();

    // Insert only existing columns
    const insertData = {
      partner_id: partnerId,
      name: partnerName,
      email: partnerEmail,
      phone: phone || whatsapp || null,
      status: status || 'active',
      total_clicks: 0,
      total_registrations: 0,
      available_earnings: 0,
      total_earnings: 0,
    };

    const { data: partner, error: partnerError } = await supabaseAdmin
      .from('partners')
      .insert(insertData)
      .select()
      .single();

    if (partnerError) {
      console.error('[POST /api/admin/partners] Error inserting partner:', partnerError);
      return NextResponse.json(
        { error: partnerError.message || 'Failed to create partner' },
        { status: 500 }
      );
    }

    // Automatically create a referral code for this partner
    const referralCode = generateReferralCode();
    await supabaseAdmin.from('referral_codes').insert({
      code: referralCode,
      owner_id: partner.id,
      partner_id: partner.id,
      clicks: 0,
      conversions: 0,
    });

    // Optionally notify
    try {
      await AdminEmailService.sendPartnerWelcomeEmail({
        partnerName: partnerName,
        partnerEmail: partnerEmail,
        partnerId: partner.partner_id,
        partnerType: 'affiliate',
        referralCode: referralCode,
        tempPassword: 'Use your email OTP code to log in at /partners/login',
      });
    } catch (e) {
      console.warn('[POST /api/admin/partners] Welcome email notification skipped or failed:', e);
    }

    return NextResponse.json({
      success: true,
      partner: {
        ...partner,
        referral_code: referralCode,
      },
    });
  } catch (error: any) {
    console.error('[POST /api/admin/partners] Error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    await requireAdmin();

    const body = await request.json();
    const { id, status, name, phone } = body;

    if (!id) {
      return NextResponse.json({ error: 'Partner ID required' }, { status: 400 });
    }

    const updateData: any = {};
    if (status) updateData.status = status;
    if (name) updateData.name = name;
    if (phone !== undefined) updateData.phone = phone;

    const { data, error } = await supabaseAdmin
      .from('partners')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ success: true, partner: data });
  } catch (error: any) {
    console.error('[PATCH /api/admin/partners] Error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    await requireAdmin();

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Partner ID required' }, { status: 400 });
    }

    // Clean up referral codes & links if any
    await supabaseAdmin
      .from('referral_codes')
      .delete()
      .or(`owner_id.eq.${id},partner_id.eq.${id}`);

    const { error } = await supabaseAdmin
      .from('partners')
      .delete()
      .eq('id', id);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[DELETE /api/admin/partners] Error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
