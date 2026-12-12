'use client';

import { useState, useEffect, useCallback, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { getTierFromSpent } from '@/lib/loyalty';
import QrScanner from '@/components/QrScanner';

const ADMIN_PIN = /^\d{4}$/.test(process.env.NEXT_PUBLIC_ADMIN_PIN || '')
  ? (process.env.NEXT_PUBLIC_ADMIN_PIN as string)
  : '2027';
const AUTH_STORAGE_KEY = 'bdr_admin_unlocked';

interface CardRow {
  id?: string;
  card_number: string;
  client_name: string | null;
  total_spent?: number | null;
  discount_rate: number | null;
  created_at?: string;
}

interface LastTransaction {
  gross_amount: number;
  discount_rate: number;
  net_amount: number;
  created_at: string;
}

export default function AdminPage() {
  const router = useRouter();
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [submittingPin, setSubmittingPin] = useState(false);

  const [cards, setCards] = useState<CardRow[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const [targetCardNumber, setTargetCardNumber] = useState('');
  const [clientNameInput, setClientNameInput] = useState('');
  const [purchaseAmountInput, setPurchaseAmountInput] = useState<string>('10000');
  const [lastTransaction, setLastTransaction] = useState<LastTransaction | null>(null);

  const [submittingPurchase, setSubmittingPurchase] = useState(false);
  const [submittingName, setSubmittingName] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [scannerOpen, setScannerOpen] = useState(false);

  useEffect(() => {
    const saved = sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (saved === '1') {
      setIsUnlocked(true);
    }
    setAuthChecked(true);
  }, []);

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    const cleanPin = pinInput.trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      setPinError('Entrez un code PIN à 4 chiffres.');
      return;
    }

    setSubmittingPin(true);
    setPinError('');

    try {
      const res = await fetch('/api/admin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: cleanPin }),
      });

      if (res.ok) {
        sessionStorage.setItem(AUTH_STORAGE_KEY, '1');
        setIsUnlocked(true);
        setPinInput('');
        return;
      }

      if (res.status === 401) {
        setPinError('Code PIN incorrect.');
        return;
      }
    } catch {
      // Fallback local si la route API n'est pas joignable
    } finally {
      setSubmittingPin(false);
    }

    if (cleanPin === ADMIN_PIN) {
      sessionStorage.setItem(AUTH_STORAGE_KEY, '1');
      setIsUnlocked(true);
      setPinInput('');
    } else {
      setPinError('Code PIN incorrect.');
    }
  };

  const handleLock = () => {
    sessionStorage.removeItem(AUTH_STORAGE_KEY);
    setIsUnlocked(false);
    setScannerOpen(false);
  };

  const fetchCards = useCallback(async () => {
    setLoadingList(true);
    try {
      const { data, error } = await supabase
        .from('cards')
        .select('*')
        .order('card_number', { ascending: true });

      if (error) {
        throw new Error(error.message);
      }

      setCards(data || []);
    } catch (err: any) {
      console.error('Erreur chargement cartes:', err);
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Impossible de charger les cartes.',
      });
    } finally {
      setLoadingList(false);
    }
  }, []);

  const fetchLastTransaction = useCallback(async (cardNum: string) => {
    const clean = cardNum.trim().toUpperCase();
    if (!clean) {
      setLastTransaction(null);
      return;
    }

    const { data, error } = await supabase
      .from('card_transactions')
      .select('gross_amount, discount_rate, net_amount, created_at')
      .eq('card_number', clean)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!error && data) {
      setLastTransaction(data);
    } else {
      setLastTransaction(null);
    }
  }, []);

  useEffect(() => {
    if (isUnlocked) {
      fetchCards();
    }
  }, [isUnlocked, fetchCards]);

  const selectCardForAction = (card: CardRow) => {
    setTargetCardNumber(card.card_number);
    setClientNameInput(card.client_name || '');
    setStatusMessage(null);
  };

  useEffect(() => {
    if (!isUnlocked) return;
    const clean = targetCardNumber.trim().toUpperCase();
    if (!clean) {
      setLastTransaction(null);
      return;
    }
    const matched = cards.find((c) => c.card_number.toUpperCase() === clean);
    if (matched) {
      setClientNameInput(matched.client_name || '');
    }
    void fetchLastTransaction(clean);
  }, [isUnlocked, targetCardNumber, cards, fetchLastTransaction]);

  const currentCard = cards.find(
    (c) => c.card_number.toUpperCase() === targetCardNumber.trim().toUpperCase()
  );

  const currentSpent = Number(currentCard?.total_spent ?? 0);
  const currentTier = getTierFromSpent(currentSpent);
  const activeRate = Math.max(
    Number(currentCard?.discount_rate ?? 0),
    currentTier.discountRate
  );

  const rawPurchase = Math.max(0, Number(purchaseAmountInput) || 0);
  const previewDiscountAmount = Math.round((rawPurchase * activeRate) / 100);
  const previewNetAmount = Math.max(0, rawPurchase - previewDiscountAmount);
  const previewNextSpent = currentSpent + previewNetAmount;
  const previewNextTier = getTierFromSpent(previewNextSpent);

  const handleUpdateClientName = async () => {
    const cleanCard = targetCardNumber.trim().toUpperCase();
    if (!cleanCard) {
      setStatusMessage({
        type: 'error',
        text: 'Sélectionnez ou saisissez un numéro de carte (ex: BDR-226352).',
      });
      return;
    }

    setSubmittingName(true);
    setStatusMessage(null);

    try {
      const trimmedName = clientNameInput.trim();
      const valueToSave = trimmedName === '' ? null : trimmedName;

      const { data, error } = await supabase
        .from('cards')
        .update({ client_name: valueToSave })
        .eq('card_number', cleanCard)
        .select();

      if (error) {
        throw new Error(error.message);
      }

      if (!data || data.length === 0) {
        throw new Error(
          'Carte introuvable ou mise à jour bloquée par la politique RLS Supabase.'
        );
      }

      await fetchCards();
      setStatusMessage({
        type: 'success',
        text: valueToSave
          ? `Nom du client enregistré pour ${cleanCard} : ${valueToSave}.`
          : `Nom du client effacé pour ${cleanCard}.`,
      });
    } catch (err: any) {
      console.error('Erreur mise à jour nom client:', err);
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Impossible de mettre à jour le nom du client.',
      });
    } finally {
      setSubmittingName(false);
    }
  };

  const handleRecordPurchase = async () => {
    const cleanCard = targetCardNumber.trim().toUpperCase();
    if (!cleanCard) {
      setStatusMessage({
        type: 'error',
        text: 'Sélectionnez ou saisissez un numéro de carte.',
      });
      return;
    }

    const amount = Number(purchaseAmountInput);
    if (Number.isNaN(amount) || amount <= 0) {
      setStatusMessage({
        type: 'error',
        text: 'Entrez un montant d’achat supérieur à 0 FCFA.',
      });
      return;
    }

    setSubmittingPurchase(true);
    setStatusMessage(null);

    try {
      const prevSpent = Number(currentCard?.total_spent ?? 0);
      const prevRate = Math.max(
        Number(currentCard?.discount_rate ?? 0),
        getTierFromSpent(prevSpent).discountRate
      );

      const discountFcfa = Math.round((amount * prevRate) / 100);
      const netPaid = Math.max(0, amount - discountFcfa);
      const nextSpent = prevSpent + netPaid;

      const nextTier = getTierFromSpent(nextSpent);
      const nextDiscountRate = Math.max(prevRate, nextTier.discountRate);

      const { data, error } = await supabase
        .from('cards')
        .update({
          total_spent: nextSpent,
          discount_rate: nextDiscountRate,
        })
        .eq('card_number', cleanCard)
        .select();

      if (error) {
        throw new Error(error.message);
      }

      if (!data || data.length === 0) {
        throw new Error(
          'Carte introuvable ou mise à jour bloquée par la politique RLS Supabase.'
        );
      }

      const { error: txError } = await supabase
        .from('card_transactions')
        .insert([
          {
            card_number: cleanCard,
            gross_amount: Math.round(amount),
            discount_rate: prevRate,
            net_amount: netPaid,
          },
        ]);

      if (txError) {
        console.error('Erreur enregistrement historique achat:', txError);
      }

      await fetchCards();
      await fetchLastTransaction(cleanCard);

      const tierMessage =
        nextDiscountRate > prevRate
          ? ` 🎉 Nouveau palier débloqué : ${nextTier.name} (-${nextDiscountRate}%) !`
          : '';

      setStatusMessage({
        type: 'success',
        text: `Achat validé pour ${cleanCard} : net encaissé ${netPaid.toLocaleString('fr-FR')} FCFA (cumul : ${nextSpent.toLocaleString('fr-FR')} FCFA).${tierMessage}`,
      });
    } catch (err: any) {
      console.error('Erreur enregistrement achat:', err);
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Impossible d’enregistrer l’achat.',
      });
    } finally {
      setSubmittingPurchase(false);
    }
  };

  const filteredCards = cards.filter((card) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      card.card_number.toLowerCase().includes(q) ||
      (card.client_name || '').toLowerCase().includes(q)
    );
  });

  if (!authChecked) {
    return null;
  }

  if (!isUnlocked) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4 font-sans text-gray-900">
        <form
          onSubmit={handleUnlock}
          className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-sm border border-gray-100 space-y-4"
        >
          <div className="flex items-center gap-3">
            <img
              src="/logo-du-rail.png"
              alt="Logo Boucherie Poissonnerie Du Rail"
              className="h-10 w-auto object-contain"
            />
            <div>
              <h1 className="text-sm font-black uppercase tracking-wider text-red-600">
                Accès Caisse — Du Rail
              </h1>
              <p className="text-xs text-gray-500">Réservé au personnel</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400">
              Code PIN (4 chiffres)
            </label>
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="w-full rounded-2xl border border-gray-200 px-4 py-3 text-center text-lg font-black tracking-[0.5em] outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
              autoFocus
            />
            {pinError && (
              <p className="text-xs font-semibold text-red-600">{pinError}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={submittingPin}
            className="w-full rounded-2xl bg-red-600 py-3 text-xs font-black uppercase tracking-wider text-white hover:bg-red-700 disabled:opacity-50 transition"
          >
            {submittingPin ? 'Vérification...' : 'Déverrouiller'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 p-4 md:p-6 font-sans text-gray-900">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-white p-5 shadow-sm border border-gray-100">
          <div className="flex items-center gap-4">
            <img
              src="/logo-du-rail.png"
              alt="Logo Boucherie Poissonnerie Du Rail"
              className="h-12 w-auto object-contain"
            />
            <div>
              <h1 className="text-lg md:text-xl font-black tracking-wide text-red-600 uppercase">
                Administration Fidélité — Du Rail
              </h1>
              <p className="text-xs font-semibold text-gray-500">
                {cards.length} carte(s) • Paliers : 100k (-2%), 200k (-4%), 500k (-6%)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => router.push('/generate-qrs')}
              className="rounded-2xl bg-gray-900 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-gray-800 transition"
            >
              Générer QR
            </button>
            <button
              type="button"
              onClick={handleLock}
              className="rounded-2xl border border-gray-200 bg-white px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-gray-700 hover:bg-gray-50 transition"
            >
              Verrouiller
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 rounded-3xl bg-white p-5 shadow-sm border border-gray-100">
            <div className="flex items-center gap-3 mb-4">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher par numéro (BDR-...) ou nom client..."
                className="flex-1 rounded-2xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
              />
              <button
                type="button"
                onClick={fetchCards}
                className="rounded-2xl border border-gray-200 bg-white px-4 py-2.5 text-xs font-bold text-gray-700 hover:bg-gray-50 transition"
              >
                Actualiser
              </button>
            </div>

            {loadingList ? (
              <p className="py-10 text-center text-sm text-gray-400">
                Chargement des cartes...
              </p>
            ) : filteredCards.length === 0 ? (
              <p className="py-10 text-center text-sm text-gray-400">
                Aucune carte trouvée.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-100 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                      <th className="py-3 pr-3">Carte</th>
                      <th className="py-3 px-3">Client</th>
                      <th className="py-3 px-3">Cumul achats</th>
                      <th className="py-3 pl-3">Statut / Remise</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50 text-sm">
                    {filteredCards.map((card, index) => {
                      const isSelected =
                        card.card_number.toUpperCase() ===
                        targetCardNumber.trim().toUpperCase();
                      const spent = Number(card.total_spent ?? 0);
                      const tier = getTierFromSpent(spent);
                      const rate = Math.max(
                        Number(card.discount_rate ?? 0),
                        tier.discountRate
                      );
                      return (
                        <tr
                          key={`${card.card_number}-${index}`}
                          onClick={() => selectCardForAction(card)}
                          className={`cursor-pointer transition ${
                            isSelected ? 'bg-red-50/80' : 'hover:bg-gray-50'
                          }`}
                        >
                          <td className="py-3.5 pr-3 font-mono font-bold text-gray-900">
                            {card.card_number}
                          </td>
                          <td className="py-3.5 px-3 text-gray-700">
                            {card.client_name ? card.client_name : '—'}
                          </td>
                          <td className="py-3.5 px-3 font-black text-red-600">
                            {spent.toLocaleString('fr-FR')} FCFA
                          </td>
                          <td className="py-3.5 pl-3">
                            {rate > 0 ? (
                              <span
                                className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${tier.badgeClass}`}
                              >
                                {tier.name} (-{rate}%)
                              </span>
                            ) : (
                              <span className="text-xs text-gray-400">
                                Standard (0%)
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-3xl bg-white p-6 shadow-sm border border-gray-100 space-y-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-black uppercase tracking-wider text-gray-900">
                  Action sur une carte
                </h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  Cliquez sur une ligne ou saisissez un numéro
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScannerOpen((prev) => !prev)}
                className="rounded-2xl bg-amber-100 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-200 transition"
              >
                {scannerOpen ? 'Fermer QR' : 'Scanner QR'}
              </button>
            </div>

            {scannerOpen && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3">
                <QrScanner
                  onScanSuccess={(decodedText: string) => {
                    const match = decodedText.match(/BDR-[A-Z0-9-]+/i);
                    const extracted = match
                      ? match[0].toUpperCase()
                      : decodedText.trim().toUpperCase();
                    setTargetCardNumber(extracted);
                    setScannerOpen(false);
                    setStatusMessage({
                      type: 'success',
                      text: `Carte scannée : ${extracted}`,
                    });
                  }}
                  onClose={() => setScannerOpen(false)}
                />
              </div>
            )}

            <div className="space-y-2 border-b border-gray-100 pb-5">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400">
                Numéro de carte
              </label>
              <input
                type="text"
                value={targetCardNumber}
                onChange={(e) => setTargetCardNumber(e.target.value.toUpperCase())}
                placeholder="BDR-226352"
                className="w-full rounded-2xl border border-gray-200 px-4 py-3 font-mono text-sm font-bold outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
              />
              {targetCardNumber.trim() && (
                <div className="space-y-1 pt-1">
                  <p className="text-xs text-gray-600">
                    Client :{' '}
                    <strong className="text-gray-900">
                      {currentCard?.client_name || 'Non renseigné'}
                    </strong>{' '}
                    - Cumul :{' '}
                    <strong className="text-red-600">
                      {currentSpent.toLocaleString('fr-FR')} FCFA
                    </strong>{' '}
                    - Remise :{' '}
                    <strong className="text-purple-700">-{activeRate}%</strong>
                  </p>
                  {lastTransaction && (
                    <p className="text-[11px] text-gray-500">
                      Dernier passage :{' '}
                      <strong className="text-gray-800">
                        {lastTransaction.net_amount.toLocaleString('fr-FR')} FCFA
                      </strong>{' '}
                      le{' '}
                      {new Date(lastTransaction.created_at).toLocaleDateString('fr-FR', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                      })}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2.5 border-b border-gray-100 pb-5">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400">
                Nom du client
              </label>
              <input
                type="text"
                value={clientNameInput}
                onChange={(e) => setClientNameInput(e.target.value)}
                placeholder="Ex: Moussa Diallo"
                className="w-full rounded-2xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
              />
              <button
                type="button"
                onClick={handleUpdateClientName}
                disabled={submittingName}
                className="w-full rounded-2xl bg-gray-900 py-3 text-xs font-black uppercase tracking-wider text-white hover:bg-gray-800 disabled:opacity-50 transition"
              >
                {submittingName ? 'Enregistrement...' : 'Enregistrer le nom'}
              </button>
            </div>

            <div className="space-y-3">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400">
                Montant de l’achat (FCFA)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[5000, 15000, 30000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPurchaseAmountInput(String(preset))}
                    className="rounded-xl bg-red-50 py-2 text-xs font-bold text-red-600 hover:bg-red-100 transition"
                  >
                    +{preset.toLocaleString('fr-FR')} F
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={0}
                value={purchaseAmountInput}
                onChange={(e) => setPurchaseAmountInput(e.target.value)}
                className="w-full rounded-2xl border border-gray-200 px-4 py-2.5 text-sm font-bold outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
              />
              {rawPurchase > 0 && (
                <div className="rounded-xl bg-gray-50 p-2.5 text-xs text-gray-600 space-y-1">
                  <div>
                    Remise actuelle (-{activeRate}%) :{' '}
                    <strong>-{previewDiscountAmount.toLocaleString('fr-FR')} FCFA</strong>{' '}
                    → Net à encaisser :{' '}
                    <strong className="text-gray-900">
                      {previewNetAmount.toLocaleString('fr-FR')} FCFA
                    </strong>
                  </div>
                  <div>
                    Nouveau cumul :{' '}
                    <strong>{previewNextSpent.toLocaleString('fr-FR')} FCFA</strong>{' '}
                    ({previewNextTier.name} • -{Math.max(activeRate, previewNextTier.discountRate)}%)
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={handleRecordPurchase}
                disabled={submittingPurchase}
                className="w-full rounded-2xl bg-red-600 py-3 text-xs font-black uppercase tracking-wider text-white shadow-md shadow-red-100 hover:bg-red-700 disabled:opacity-50 transition"
              >
                {submittingPurchase ? 'Validation...' : 'Valider l’achat'}
              </button>
            </div>

            {statusMessage && (
              <div
                className={`rounded-2xl p-3 text-xs font-semibold ${
                  statusMessage.type === 'success'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                    : 'bg-red-50 text-red-700 border border-red-100'
                }`}
              >
                {statusMessage.text}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}