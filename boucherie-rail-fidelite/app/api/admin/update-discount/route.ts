import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function POST(request: Request) {
  try {
    const { cardId, discountRate } = await request.json();

    if (
      !cardId ||
      discountRate === undefined ||
      Number.isNaN(Number(discountRate)) ||
      Number(discountRate) < 0 ||
      Number(discountRate) > 100
    ) {
      return NextResponse.json(
        { message: 'Taux de réduction invalide' },
        { status: 400 }
      );
    }

    const cleanCardId = String(cardId).trim().toUpperCase();
    const nextRate = Number(discountRate);

    const { data, error } = await supabase
      .from('cards')
      .update({ discount_rate: nextRate })
      .eq('card_number', cleanCardId)
      .select()
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { message: 'Erreur lors de la mise à jour en base', error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Taux de réduction mis à jour avec succès',
      discountRate: nextRate,
      card: data,
    });
  } catch {
    return NextResponse.json(
      { message: 'Erreur lors de la mise à jour' },
      { status: 500 }
    );
  }
}