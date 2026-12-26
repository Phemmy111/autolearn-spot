import React from 'react';
import { ShoppingBag } from 'lucide-react';
import { requireAdmin } from '@/lib/admin';
import { supabaseAdmin } from '@/lib/supabase';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AdminMarketplacePage() {
  try {
    await requireAdmin();
  } catch (error) {
    redirect('/');
  }

  const { data: products } = await supabaseAdmin
    .from('learning_products')
    .select('*')
    .order('created_at', { ascending: false });

  const { data: authors } = await supabaseAdmin
    .from('authors')
    .select('id, display_name');
    
  const authorsMap = new Map((authors || []).map(a => [a.id, a]));

  const safeProducts = (products || []).map(p => ({
    ...p,
    authors: authorsMap.get(p.author_id)
  }));

  return (
    <div className="min-h-screen p-8 text-brand-text bg-brand-bg">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-extrabold capitalize">Marketplace Products</h1>
      </div>
      <div className="bg-[var(--card)] brightness-95 rounded-2xl p-4 sm:p-6 shadow-sm border border-gray-100">
        {safeProducts.length > 0 ? (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {safeProducts.map((item) => (
                <div key={item.id} className="py-3.5 first:pt-1 last:pb-1 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-9 w-9 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
                        <ShoppingBag className="h-4 w-4 text-blue-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900 text-sm break-words">{item.title}</p>
                        <p className="text-xs text-brand-text/70">{item.authors?.display_name || '-'}</p>
                      </div>
                    </div>
                    <span className={`shrink-0 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${item.is_published ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`}>
                      {item.is_published ? 'Published' : 'Draft'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs pl-12">
                    <span className="text-brand-text/60">Price</span>
                    <span className="font-medium">₦{item.price?.toLocaleString() || 0}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 text-gray-500">
                    <th className="p-4 font-medium">Product Name</th>
                    <th className="p-4 font-medium">Author</th>
                    <th className="p-4 font-medium">Price</th>
                    <th className="p-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {safeProducts.map((item) => (
                    <tr key={item.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50/50 transition-colors">
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
                            <ShoppingBag className="h-5 w-5 text-blue-600" />
                          </div>
                          <div className="font-medium text-gray-900">{item.title}</div>
                        </div>
                      </td>
                      <td className="p-4 text-brand-text/70">
                        {item.authors?.display_name || '-'}
                      </td>
                      <td className="p-4 font-medium">
                        ₦{item.price?.toLocaleString() || 0}
                      </td>
                      <td className="p-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${item.is_published ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`}>
                          {item.is_published ? 'Published' : 'Draft'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="text-brand-text/60">No products found.</p>
        )}
      </div>
    </div>
  );
}
