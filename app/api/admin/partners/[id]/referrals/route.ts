import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/admin';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const isAdminUser = await isAdmin();
    if (!isAdminUser) {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
    }

    const { id: partnerId } = await params;

    let { data: partner, error: partnerError } = await supabaseAdmin
      .from('partners')
      .select('*')
      .eq('id', partnerId)
      .maybeSingle();

    if (!partner && !partnerError) {
      const fallback = await supabaseAdmin
        .from('partners')
        .select('*')
        .eq('partner_id', partnerId)
        .maybeSingle();
      partner = fallback.data;
      partnerError = fallback.error;
    }

    if (!partner) {
      return NextResponse.json({ error: 'Partner not found', details: partnerError }, { status: 404 });
    }

    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const referrerKeys = Array.from(
      new Set(
        [partner.id, partner.user_id, partner.partner_id, (partner as any).clerk_user_id].filter(
          (v): v is string => typeof v === 'string' && UUID_RE.test(v)
        )
      )
    );

    if (referrerKeys.length === 0) {
      return NextResponse.json({ success: true, referrals: [] });
    }

    // Fetch referrals/commissions across all matching UUID partner identifiers
    const { data: referrals, error } = await supabaseAdmin
      .from('commissions')
      .select('*')
      .in('referrer_id', referrerKeys)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      console.error('Error fetching referrals:', error);
      return NextResponse.json({ error: 'Failed to fetch referrals', details: error }, { status: 500 });
    }

    const rows = referrals || [];

    // Enrich with course title, referee name/email, and transaction time
    const productIds = Array.from(new Set(rows.map((r: any) => r.learning_product_id).filter(Boolean)));
    const paymentRefs = Array.from(new Set(rows.map((r: any) => r.payment_reference).filter(Boolean)));

    const productMap = new Map<string, string>();
    if (productIds.length > 0) {
      const { data: products } = await supabaseAdmin
        .from('learning_products')
        .select('id, title')
        .in('id', productIds);
      (products || []).forEach((p: any) => productMap.set(p.id, p.title));
    }

    const orderMap = new Map<string, { customer_name?: string; customer_email?: string; total?: number; paid_at?: string; created_at?: string }>();
    if (paymentRefs.length > 0) {
      const { data: ordersByProvider } = await supabaseAdmin
        .from('orders')
        .select('provider_ref, order_ref, customer_name, customer_email, total, paid_at, created_at')
        .in('provider_ref', paymentRefs);
      (ordersByProvider || []).forEach((o: any) => {
        if (o.provider_ref) orderMap.set(o.provider_ref, o);
        if (o.order_ref) orderMap.set(o.order_ref, o);
      });

      const missingRefs = paymentRefs.filter((ref) => !orderMap.has(ref));
      if (missingRefs.length > 0) {
        const { data: ordersByOrderRef } = await supabaseAdmin
          .from('orders')
          .select('provider_ref, order_ref, customer_name, customer_email, total, paid_at, created_at')
          .in('order_ref', missingRefs);
        (ordersByOrderRef || []).forEach((o: any) => {
          if (o.order_ref) orderMap.set(o.order_ref, o);
          if (o.provider_ref) orderMap.set(o.provider_ref, o);
        });
      }
    }

    const enriched = rows.map((r: any) => {
      const order = r.payment_reference ? orderMap.get(r.payment_reference) : undefined;
      return {
        ...r,
        course_title: r.course_title || (r.learning_product_id ? productMap.get(r.learning_product_id) : null) || 'Course',
        referee_name: r.referee_name || r.student_name || order?.customer_name || null,
        referee_email: r.referee_email || r.student_email || order?.customer_email || null,
        sale_amount: order?.total ?? r.sale_amount ?? null,
        transaction_time: r.payment_date || order?.paid_at || order?.created_at || r.created_at || null,
      };
    });

    return NextResponse.json({
      success: true,
      referrals: enriched,
    });
  } catch (error) {
    console.error('[GET /api/admin/partners/[id]/referrals] Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}