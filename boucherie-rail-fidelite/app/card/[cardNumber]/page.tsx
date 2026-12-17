'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { getTierFromSpent } from '@/lib/loyalty';
import { QRCodeSVG } from 'qrcode.react';

const STORAGE_KEY = 'bdr_card_number';

interface LastPurchase {
  gross_amount: number;
  discount_rate: number;
  net_amount: number;
  created_at: string;
}

function safeGetStorage(key: string): string {
  try {
    if (typeof window === 'undefined') return '';
    return window.localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or privacy mode restrictions
  }
}

function safeRemoveStorage(key: string): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage restrictions
  }
}

function generateFourDigitCardCode(): string {
  const randomPart = Math.floor(101 + Math.random() * 9899);
  return `BDR-${String(randomPart).padStart(4, '0')}`;
}

export default function CartePage() {
  const router = useRouter();
  const params = useParams<{ cardNumber?: string }>();

  const [cardNumber, setCardNumber] = useState<string>('');
  const [clientName, setClientName] = useState<string>('');
  const [totalSpent, setTotalSpent] = useState<number>(0);
  const [discountRate, setDiscountRate] = useState<number>(0);
  const [lastPurchase, setLastPurchase] = useState<LastPurchase | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<boolean>(false);
  const [origin, setOrigin] = useState<string>('');

  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
    }
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const fetchLastPurchase = useCallback(async (num: string) => {
    const { data, error } = await supabase
      .from('card_transactions')
      .select('gross_amount, discount_rate, net_amount, created_at')
      .eq('card_number', num)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!isMountedRef.current) return;
    if (!error && data) {
      setLastPurchase(data);
    } else {
      setLastPurchase(null);
    }
  }, []);

  const fetchOrCreateCard = useCallback(
    async (num: string) => {
      if (!num) return;

      setLoading(true);
      setErrorMsg(null);

      try {
        const { data, error } = await supabase
          .from('cards')
          .select('card_number, client_name, total_spent, discount_rate')
          .eq('card_number', num)
          .maybeSingle();

        if (error) throw error;

        if (!isMountedRef.current) return;

        if (data) {
          setTotalSpent(Number(data.total_spent) || 0);
          setClientName(data.client_name || '');
          setDiscountRate(Number(data.discount_rate) || 0);
          await fetchLastPurchase(num);
        } else {
          const { data: created, error: insertError } = await supabase
            .from('cards')
            .insert([
              {
                card_number: num,
                total_spent: 0,
                client_name: null,
                discount_rate: 0,
              },
            ])
            .select('card_number, client_name, total_spent, discount_rate')
            .single();

          if (insertError) throw insertError;

          if (!isMountedRef.current) return;

          if (created) {
            setTotalSpent(Number(created.total_spent) || 0);
            setClientName(created.client_name || '');
            setDiscountRate(Number(created.discount_rate) || 0);
            setLastPurchase(null);
          }
        }
      } catch (err: unknown) {
        if (!isMountedRef.current) return;
        const message =
          err instanceof Error
            ? err.message
            : typeof err === 'object' && err !== null && 'message' in err
              ? String((err as { message?: unknown }).message)
              : 'Impossible de charger la carte.';
        setErrorMsg(message);
      } finally {
        if (isMountedRef.current) {
          setLoading(false);
        }
      }
    },
    [fetchLastPurchase]
  );

  const rawParam = params?.cardNumber;

  useEffect(() => {
    let decodedParam = '';
    if (rawParam) {
      try {
        decodedParam = decodeURIComponent(rawParam).trim().toUpperCase();
      } catch {
        decodedParam = String(rawParam).trim().toUpperCase();
      }
    }

    let activeCard = decodedParam || safeGetStorage(STORAGE_KEY) || '';
    if (!activeCard) {
      activeCard = generateFourDigitCardCode();
    }

    safeSetStorage(STORAGE_KEY, activeCard);
    setCardNumber(activeCard);
    void fetchOrCreateCard(activeCard);

    const channelName = `card-${activeCard}-${Date.now()}`;
    const subscription = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'cards',
          filter: `card_number=eq.${activeCard}`,
        },
        (payload: { eventType?: string; new?: Record<string, unknown> }) => {
          if (!isMountedRef.current) return;
          if (payload.eventType === 'DELETE') {
            setTotalSpent(0);
            setDiscountRate(0);
            return;
          }
          const nextRow = payload.new;
          if (nextRow) {
            if (nextRow.total_spent !== undefined) {
              setTotalSpent(Number(nextRow.total_spent) || 0);
            }
            if (nextRow.client_name !== undefined) {
              setClientName(String(nextRow.client_name || ''));
            }
            if (nextRow.discount_rate !== undefined) {
              setDiscountRate(Number(nextRow.discount_rate) || 0);
            }
            void fetchLastPurchase(activeCard);
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(subscription);
    };
  }, [rawParam, fetchOrCreateCard, fetchLastPurchase]);

  const handleResetCard = () => {
    safeRemoveStorage(STORAGE_KEY);
    router.push('/');
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-100 font-sans">
        <p className="text-sm text-gray-500 animate-pulse">
          Chargement de votre carte...
        </p>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gray-100 p-4 font-sans text-center">
        <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-md border border-red-100">
          <p className="text-sm font-bold text-red-600 mb-2">
            Erreur de chargement
          </p>
          <p className="text-xs text-gray-600 mb-4">{errorMsg}</p>
          <button
            type="button"
            onClick={() => cardNumber && void fetchOrCreateCard(cardNumber)}
            className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white"
          >
            Réessayer
          </button>
        </div>
      </div>
    );
  }

  const tier = getTierFromSpent(totalSpent);
  const activeRate = tier.discountRate > 0 ? tier.discountRate : discountRate;
  const remainingForNextTier =
    tier.nextTierMin !== null ? Math.max(0, tier.nextTierMin - totalSpent) : 0;

  const progressPercent =
    tier.nextTierMin !== null
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(
              ((totalSpent - tier.minAmount) /
                Math.max(1, tier.nextTierMin - tier.minAmount)) *
                100
            )
          )
        )
      : 100;

  const motivationMessage =
    tier.nextTierMin === null
      ? 'Niveau Platine VIP (-3%) atteint. Merci pour votre fidélité !'
      : remainingForNextTier <= 25000
        ? `Vous y êtes presque : plus que ${remainingForNextTier.toLocaleString('fr-FR')} FCFA pour débloquer ${tier.nextTierName} !`
        : `Encore ${remainingForNextTier.toLocaleString('fr-FR')} FCFA d'achats pour atteindre ${tier.nextTierName}.`;

  const qrValue = origin ? `${origin}/card/${cardNumber}` : `/card/${cardNumber}`;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gray-100 p-4 font-sans text-gray-900">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-gray-100 relative overflow-hidden">
        {/* En-tête de la boucherie */}
        <div className="text-center mb-4">
          {!logoError && (
            <img
              src="/logo-du-rail.png"
              alt="Logo Boucherie Poissonnerie Du Rail"
              onError={() => setLogoError(true)}
              className="mx-auto mb-2 h-14 w-auto object-contain"
            />
          )}
          <h1 className="text-lg font-black tracking-wider text-red-600 uppercase">
            Boucherie Poissonnerie
          </h1>
          <p className="text-xs font-bold tracking-widest text-gray-400 uppercase">
            DU RAIL
          </p>
        </div>

        {/* Bannière d'aide PWA Mobile */}
        <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs p-2.5 rounded-xl text-center mb-4">
          📲 <strong>Installer l&apos;application :</strong> Appuyez sur le menu
          de votre navigateur (ou <i>Partager</i> sur iPhone) puis{' '}
          <strong>« Ajouter à l&apos;écran d&apos;accueil »</strong>.
        </div>

        {/* Nom du client si défini */}
        {clientName && (
          <div className="mb-4 text-center bg-gray-50 py-2 rounded-xl border border-gray-100">
            <span className="text-xs text-gray-500 block">
              Titulaire de la carte
            </span>
            <span className="text-sm font-bold text-gray-800">
              {clientName}
            </span>
          </div>
        )}

        {/* Badge Statut & Remise */}
        {activeRate > 0 ? (
          <div className="mb-4 p-2.5 bg-purple-50 border border-purple-200 rounded-xl text-purple-900 text-xs font-bold text-center">
            ⭐ STATUT {tier.name.toUpperCase()} : -{activeRate}% de remise
            <span className="block text-[11px] font-semibold text-purple-800 mt-0.5">
              Applicable sur achats : 50 000 FCFA = 1 % • 100 000 FCFA = 2 % •
              500 000 FCFA = 3 %
            </span>
          </div>
        ) : (
          <div className="mb-4 p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-gray-700 text-xs font-semibold text-center">
            Statut {tier.name} (0% de remise) — Prochain palier : Argent (-1%)
          </div>
        )}

        {/* QR Code dynamique */}
        <div className="flex flex-col items-center justify-center my-5 p-4 bg-gray-50 rounded-2xl border border-gray-200">
          <div className="bg-white p-3 rounded-xl shadow-sm">
            <QRCodeSVG
              value={qrValue}
              size={180}
              fgColor="#111827"
              level="M"
              includeMargin={true}
            />
          </div>
          <span className="mt-3 font-mono text-xs font-bold text-gray-500 tracking-wider">
            {cardNumber}
          </span>
        </div>

        {/* Carte fidélité colorée selon le niveau + jauge motivante */}
        <div
          className={`rounded-2xl border p-4 text-center shadow-md ${tier.cardClass}`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider mb-2">
            <span className={`rounded-full border px-2.5 py-0.5 ${tier.badgeClass}`}>
              Niveau {tier.name}
            </span>
            <span className={tier.accentTextClass}>-{activeRate}%</span>
          </div>

          <span
            className={`block text-xs font-medium uppercase tracking-wider ${tier.accentTextClass}`}
          >
            Cumul d&apos;achats fidélité
          </span>
          <span className="text-3xl font-black mt-0.5 block">
            {totalSpent.toLocaleString('fr-FR')} FCFA
          </span>

          {tier.nextTierMin !== null && (
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-black/25">
              <div
                className="h-full rounded-full bg-white transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          )}

          <p className={`text-[11px] mt-2 font-medium ${tier.accentTextClass}`}>
            {motivationMessage}
          </p>
        </div>

        {/* Encadré permanent : conditions d'application des pourcentages (toujours visible) */}
        <div className="mt-3 rounded-2xl bg-slate-50 border border-slate-200 p-3 text-xs">
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">
            Application des pourcentages sur achats
          </p>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between rounded-lg bg-white border border-slate-100 px-2.5 py-1.5 text-slate-700 font-medium">
              <span>Achats de 50 000 FCFA</span>
              <span className="font-bold text-slate-900">1 %</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-white border border-slate-100 px-2.5 py-1.5 text-slate-700 font-medium">
              <span>Achats de 100 000 FCFA</span>
              <span className="font-bold text-slate-900">2 %</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-white border border-slate-100 px-2.5 py-1.5 text-slate-700 font-medium">
              <span>Achats de 500 000 FCFA</span>
              <span className="font-bold text-slate-900">3 %</span>
            </div>
          </div>
          <p className="mt-2 text-[10px] text-slate-500 leading-snug">
            Ces pourcentages sont applicables uniquement sur les achats de 50 000
            FCFA (1 %), de 100 000 FCFA (2 %) et de 500 000 FCFA (3 %).
          </p>
        </div>

        {/* Dernier achat reconnu */}
        {lastPurchase && (
          <div className="mt-3 rounded-2xl bg-gray-50 border border-gray-200 px-3.5 py-2.5 text-center">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400">
              Dernier achat enregistré
            </span>
            <span className="text-xs font-bold text-gray-800">
              {lastPurchase.net_amount.toLocaleString('fr-FR')} FCFA
            </span>{' '}
            <span className="text-[11px] text-gray-500">
              le{' '}
              {new Date(lastPurchase.created_at).toLocaleDateString('fr-FR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
              })}
            </span>
          </div>
        )}

        <p className="text-[10px] text-center text-gray-400 mt-4">
          Présentez ce QR Code en caisse lors de vos achats.
        </p>

        <div className="mt-3 text-center">
          <button
            type="button"
            onClick={handleResetCard}
            className="text-[11px] font-semibold text-gray-400 hover:text-red-600 underline transition"
          >
            Changer de carte / Déconnexion
          </button>
        </div>
      </div>
    </div>
  );
}