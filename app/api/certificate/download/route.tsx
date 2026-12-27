import { ImageResponse } from 'next/og'
import { PDFDocument } from 'pdf-lib'
import React from 'react'
import { auth, currentUser } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { CertificateTemplate } from '@/components/certificate/CertificateTemplate'
import { getPublicSettings } from '@/lib/public-settings'
import { supabaseAdmin } from '@/lib/supabase'
import QRCode from 'qrcode'
import fs from 'fs'
import path from 'path'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function getAssetArrayBuffer(relativePath: string): ArrayBuffer | null {
  try {
    const fullPath = path.join(process.cwd(), 'public', relativePath.replace(/^\//, ''))
    if (fs.existsSync(fullPath)) {
      const buf = fs.readFileSync(fullPath)
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    }
  } catch (err) {
    console.warn(`Could not read asset from disk (${relativePath}):`, err)
  }
  return null
}

function detectImageMime(buf: Buffer, relativePath: string): string {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg'
  }
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'image/png'
  }
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp'
  }
  if (buf.length >= 4 && buf.toString('ascii', 0, 4) === 'GIF8') {
    return 'image/gif'
  }
  const ext = path.extname(relativePath).toLowerCase().replace('.', '') || 'png'
  return ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'svg' ? 'image/svg+xml' : 'image/png'
}

function getAssetDataUri(relativePath: string): string | null {
  try {
    const fullPath = path.join(process.cwd(), 'public', relativePath.replace(/^\//, ''))
    if (fs.existsSync(fullPath)) {
      const buf = fs.readFileSync(fullPath)
      const mime = detectImageMime(buf, relativePath)
      return `data:${mime};base64,${buf.toString('base64')}`
    }
  } catch (err) {
    console.warn(`Could not read asset as data URI (${relativePath}):`, err)
  }
  return null
}

async function resolveAssetForSatori(configuredUrl?: string | null): Promise<string | null> {
  if (!configuredUrl) return null
  const trimmed = configuredUrl.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('data:')) return trimmed
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const res = await fetch(trimmed)
      if (!res.ok) {
        console.warn(`Failed to fetch certificate asset (${trimmed}): HTTP ${res.status}`)
        return null
      }
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.length === 0) return null
      const mime = detectImageMime(buf, trimmed)
      return `data:${mime};base64,${buf.toString('base64')}`
    } catch (err) {
      console.warn(`Could not fetch certificate asset (${trimmed}):`, err)
      return null
    }
  }
  if (trimmed.startsWith('/')) {
    return getAssetDataUri(trimmed)
  }
  return null
}

export async function GET(request: Request) {
  let currentStep = 'init'
  try {
    currentStep = 'auth'
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const format = searchParams.get('format') || 'pdf'
    const studentNameParam = searchParams.get('name')
    const targetUserIdParam = searchParams.get('userId')
    const certificateIdParam = searchParams.get('certificateId')
    const cohortIdParam = searchParams.get('cohortId')
    const productIdParam = searchParams.get('productId')
    const courseParam = searchParams.get('course')

    const user = await currentUser()
    const userEmail = user?.emailAddresses?.[0]?.emailAddress?.toLowerCase()
    const currentUserName = user?.firstName && user?.lastName 
      ? `${user.firstName} ${user.lastName}` 
      : user?.username || ''

    let userName = ''
    let courseTitle = ''
    let certificateCode = ''

    // 1. If certificateId is given, fetch certificate record directly
    let certificateRecord: any = null
    if (certificateIdParam && !certificateIdParam.startsWith('pending-')) {
      const { data } = await supabaseAdmin
        .from('certificates')
        .select('*, cohorts(name, learning_products(title))')
        .eq('id', certificateIdParam)
        .limit(1)
      certificateRecord = data?.[0]
    }

    // 2. If certificate record found
    if (certificateRecord) {
      userName = certificateRecord.user_name || ''
      courseTitle = certificateRecord.course_title || ''
      certificateCode = certificateRecord.certificate_code || ''

      if (!courseTitle && certificateRecord.learning_product_id) {
        const { data: lp } = await supabaseAdmin
          .from('learning_products')
          .select('title')
          .eq('id', certificateRecord.learning_product_id)
          .limit(1)
        if (lp?.[0]?.title) courseTitle = lp[0].title
      }
    }

    // 3. If targetUserIdParam is provided or certificate search by user
    if (!userName && targetUserIdParam) {
      const { data: targetCert } = await supabaseAdmin
        .from('certificates')
        .select('user_name, course_title, certificate_code')
        .eq('user_id', targetUserIdParam)
        .order('issued_at', { ascending: false })
        .limit(1)
      if (targetCert?.[0]) {
        userName = targetCert[0].user_name
        if (!courseTitle) courseTitle = targetCert[0].course_title
        if (!certificateCode) certificateCode = targetCert[0].certificate_code
      }

      if (!userName) {
        const { data: enroll } = await supabaseAdmin
          .from('enrollments')
          .select('full_name, learning_products(title)')
          .or(`clerk_user_id.eq.${targetUserIdParam},user_id.eq.${targetUserIdParam}`)
          .limit(1)
        if (enroll?.[0]?.full_name) userName = enroll[0].full_name
        if (!courseTitle && (enroll?.[0] as any)?.learning_products?.title) {
          courseTitle = (enroll?.[0] as any).learning_products.title
        }
      }
    }

    // 4. Honor explicit query parameters (from admin tables, certificates grid, or custom URLs)
    if (studentNameParam && studentNameParam.trim()) {
      userName = studentNameParam.trim()
    }
    if (courseParam && courseParam.trim()) {
      courseTitle = courseParam.trim()
    }

    // 5. If still no user name, check logged-in user's enrollment
    if (!userName && userEmail) {
      const { data: myEnrollment } = await supabaseAdmin
        .from('enrollments')
        .select('full_name, learning_products(title)')
        .eq('email', userEmail)
        .order('enrolled_at', { ascending: false })
        .limit(1)
      if (myEnrollment?.[0]?.full_name) {
        userName = myEnrollment[0].full_name
        if (!courseTitle && (myEnrollment[0] as any)?.learning_products?.title) {
          courseTitle = (myEnrollment[0] as any).learning_products.title
        }
      }
    }

    // 6. If productIdParam or cohortIdParam provided and courseTitle still unknown
    if (!courseTitle && productIdParam) {
      const { data: lp } = await supabaseAdmin
        .from('learning_products')
        .select('title')
        .eq('id', productIdParam)
        .limit(1)
      if (lp?.[0]?.title) courseTitle = lp[0].title
    }
    if (!courseTitle && cohortIdParam) {
      const { data: ch } = await supabaseAdmin
        .from('cohorts')
        .select('name, learning_products(title)')
        .eq('id', cohortIdParam)
        .limit(1)
      if (ch?.[0]) {
        const lpObj = ch[0].learning_products
        const lpTitle = Array.isArray(lpObj) ? lpObj[0]?.title : (lpObj as any)?.title
        courseTitle = lpTitle || ch[0].name
      }
    }

    // 7. Ultimate fallbacks
    if (!userName) userName = currentUserName || 'Student'
    if (!courseTitle) courseTitle = 'AI Automation with n8n'
    if (!certificateCode) {
      certificateCode = `CERT-${Math.random().toString(36).substring(2, 10).toUpperCase()}`
    }

    // Capitalize first letters of each name word
    userName = userName
      .split(' ')
      .map(w => w ? w.charAt(0).toUpperCase() + w.slice(1) : '')
      .join(' ')

    const dateStr = new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })

    const baseUrl = new URL('/', request.url).toString().slice(0, -1)

    // Certificate settings
    const certSettings = await getPublicSettings([
      'certificateBackgroundUrl',
      'certificateLogoUrl',
      'certificateTitle',
      'certificateSubtitle',
      'certificateBodyText',
      'certificateFounderName',
      'certificateSignatureText',
      'certificateSignatureUrl',
      'certificateAccentColor',
      'certificateQrEnabled',
      'certificateQrDestination',
      'certificateFooter',
      'certificateLayout',
    ])

    let customLayout: any = null
    if (certSettings.certificateLayout) {
      try {
        customLayout = typeof certSettings.certificateLayout === 'string'
          ? JSON.parse(certSettings.certificateLayout)
          : certSettings.certificateLayout
      } catch (err) {
        console.warn('Could not parse certificateLayout:', err)
      }
    }

    const accentColor = certSettings.certificateAccentColor || '#00f0ff'
    const qrEnabled = certSettings.certificateQrEnabled !== 'false'
    const qrDestination = certSettings.certificateQrDestination || `${baseUrl}/certificate/verify`

    // Generate QR code
    let qrData = null
    if (qrEnabled) {
      const verifyUrl = `${qrDestination}?name=${encodeURIComponent(userName)}&code=${encodeURIComponent(certificateCode)}`
      const qrCodeData = QRCode.create(verifyUrl)
      qrData = { modules: { size: qrCodeData.modules.size, data: Array.from(qrCodeData.modules.data).map(byte => byte === 1) } }
    }

    // Load font weights in parallel for sharp typography matching the browser preview
    const fetchFont = async (url: string): Promise<ArrayBuffer | null> => {
      try {
        const res = await fetch(url)
        if (!res.ok) return null
        return await res.arrayBuffer()
      } catch {
        return null
      }
    }

    const [
      roboto400,
      roboto500,
      roboto700,
      playfair400,
      playfair600,
      playfair700,
      playfair600Italic,
    ] = await Promise.all([
      fetchFont('https://cdn.jsdelivr.net/fontsource/fonts/roboto@latest/latin-400-normal.ttf'),
      fetchFont('https://cdn.jsdelivr.net/fontsource/fonts/roboto@latest/latin-500-normal.ttf'),
      fetchFont('https://cdn.jsdelivr.net/fontsource/fonts/roboto@latest/latin-700-normal.ttf'),
      fetchFont('https://cdn.jsdelivr.net/fontsource/fonts/playfair-display@latest/latin-400-normal.ttf'),
      fetchFont('https://cdn.jsdelivr.net/fontsource/fonts/playfair-display@latest/latin-600-normal.ttf'),
      fetchFont('https://cdn.jsdelivr.net/fontsource/fonts/playfair-display@latest/latin-700-normal.ttf'),
      fetchFont('https://cdn.jsdelivr.net/fontsource/fonts/playfair-display@latest/latin-600-italic.ttf'),
    ])

    const fonts = [
      roboto400 && { name: 'Roboto', data: roboto400, style: 'normal' as const, weight: 400 as const },
      roboto500 && { name: 'Roboto', data: roboto500, style: 'normal' as const, weight: 500 as const },
      roboto700 && { name: 'Roboto', data: roboto700, style: 'normal' as const, weight: 700 as const },
      playfair400 && { name: 'Playfair Display', data: playfair400, style: 'normal' as const, weight: 400 as const },
      playfair600 && { name: 'Playfair Display', data: playfair600, style: 'normal' as const, weight: 600 as const },
      playfair700 && { name: 'Playfair Display', data: playfair700, style: 'normal' as const, weight: 700 as const },
      playfair600Italic && { name: 'Playfair Display', data: playfair600Italic, style: 'italic' as const, weight: 600 as const },
    ].filter(Boolean) as Array<{ name: string; data: ArrayBuffer; style: 'normal' | 'italic'; weight: 400 | 500 | 600 | 700 }>

    const [resolvedBg, resolvedLogo, resolvedSig] = await Promise.all([
      resolveAssetForSatori(certSettings.certificateBackgroundUrl || customLayout?.canvas?.backgroundSrc),
      resolveAssetForSatori(certSettings.certificateLogoUrl),
      resolveAssetForSatori(certSettings.certificateSignatureUrl),
    ])

    const bgAsset =
      resolvedBg ||
      getAssetDataUri('certificate-template-parchment-clean.png') ||
      getAssetArrayBuffer('certificate-template-parchment-clean.png') ||
      'https://www.autolearnspot.com/certificate-template-parchment-clean.png'

    const logoAsset =
      resolvedLogo ||
      getAssetDataUri('autolearn-brandmark-bold.png') ||
      getAssetDataUri('autolearn-brandmark.png') ||
      getAssetArrayBuffer('autolearn-brandmark-bold.png') ||
      'https://www.autolearnspot.com/autolearn-brandmark-bold.png'

    const sealAsset =
      getAssetDataUri('certificate-gold-seal.png') ||
      getAssetArrayBuffer('certificate-gold-seal.png') ||
      'https://www.autolearnspot.com/certificate-gold-seal.png'

    const signatureAsset =
      resolvedSig ||
      getAssetDataUri('signature-femi-real.png') ||
      getAssetArrayBuffer('signature-femi-real.png') ||
      'https://www.autolearnspot.com/signature-femi-real.png'

    const qrAsset =
      getAssetDataUri('certificate-qr-sample.png') ||
      getAssetArrayBuffer('certificate-qr-sample.png') ||
      'https://www.autolearnspot.com/certificate-qr-sample.png'

    const renderCertificate = (layoutToUse: any) =>
      new ImageResponse(
        (
          <CertificateTemplate
            layout={layoutToUse}
            name={userName}
            date={dateStr}
            course={courseTitle}
            certificateId={certificateCode}
            qrData={qrData}
            backgroundSrc={bgAsset}
            logoSrc={logoAsset}
            sealSrc={sealAsset}
            signatureUrl={signatureAsset}
            qrSrc={qrAsset}
            title={certSettings.certificateTitle}
            subtitle={certSettings.certificateSubtitle}
            bodyText={certSettings.certificateBodyText}
            founderName={certSettings.certificateFounderName}
            signatureText={certSettings.certificateSignatureText}
            footer={certSettings.certificateFooter || ''}
            accentColor={accentColor}
          />
        ),
        {
          width: 1200,
          height: 800,
          fonts,
        }
      )

    let imageResponse: ImageResponse
    let pngArrayBuffer: ArrayBuffer
    let usedFallbackLayout = false
    try {
      currentStep = 'render-image'
      imageResponse = renderCertificate(customLayout)
      pngArrayBuffer = await imageResponse.arrayBuffer()
    } catch (renderErr) {
      if (!customLayout) throw renderErr
      usedFallbackLayout = true
      console.warn('Custom certificate layout failed in ImageResponse, falling back to default layout:', renderErr)
      currentStep = 'render-image-fallback'
      imageResponse = renderCertificate(null)
      pngArrayBuffer = await imageResponse.arrayBuffer()
    }

    const commonHeaders: Record<string, string> = {
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      'X-Certificate-Layout-Fallback': usedFallbackLayout ? 'true' : 'false',
    }

    if (format === 'png') {
      return new Response(pngArrayBuffer, {
        status: 200,
        headers: {
          ...commonHeaders,
          'Content-Type': 'image/png',
          'Content-Disposition': `attachment; filename="AutoLearn-Certificate-${certificateCode}.png"`,
        },
      })
    }

    const pngUint8 = new Uint8Array(pngArrayBuffer)
    const pdfDoc = await PDFDocument.create()
    const page = pdfDoc.addPage([1200, 800])
    const pngImage = await pdfDoc.embedPng(pngUint8)
    page.drawImage(pngImage, { x: 0, y: 0, width: 1200, height: 800 })
    const pdfBytes = await pdfDoc.save()

    return new Response(pdfBytes, {
      status: 200,
      headers: {
        ...commonHeaders,
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="AutoLearn-Certificate-${certificateCode}.pdf"`,
      },
    })
  } catch (error) {
    console.error('Failed to generate certificate at step:', currentStep, error)
    return NextResponse.json({
      error: 'Internal Server Error',
      step: currentStep,
      details: String(error),
      stack: error instanceof Error ? error.stack?.split('\n').slice(0, 6) : undefined,
    }, { status: 500 })
  }
}
