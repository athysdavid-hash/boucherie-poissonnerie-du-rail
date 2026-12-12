import { NextResponse } from 'next/server';

const ADMIN_PIN = /^\d{4}$/.test(process.env.ADMIN_PIN || process.env.NEXT_PUBLIC_ADMIN_PIN || '')
  ? (process.env.ADMIN_PIN || process.env.NEXT_PUBLIC_ADMIN_PIN)
  : '2027';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const pin = String(body?.pin ?? body?.password ?? '').trim();

    if (!/^\d{4}$/.test(pin)) {
      return NextResponse.json(
        { success: false, message: 'Code PIN à 4 chiffres requis' },
        { status: 400 }
      );
    }

    if (pin !== ADMIN_PIN) {
      return NextResponse.json(
        { success: false, message: 'Code PIN incorrect' },
        { status: 401 }
      );
    }

    const response = NextResponse.json({ success: true });
    response.cookies.set('admin_session', 'authenticated', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 7,
      path: '/',
    });

    return response;
  } catch {
    return NextResponse.json(
      { success: false, message: 'Requête invalide' },
      { status: 400 }
    );
  }
}