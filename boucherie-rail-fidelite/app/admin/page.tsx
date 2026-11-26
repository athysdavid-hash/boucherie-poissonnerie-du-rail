'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import QrScanner from '@/components/QrScanner';

interface CardRow {
  id?: string;
  card_number: string;
  client_name: string | null;
  points: number;
  discount_rate: number | null;
  created_at?: string;
}

export default function AdminPage() {
  const router = useRouter();
  const [cards, setCards] = useState<CardRow[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const [targetCardNumber, setTargetCardNumber] = useState('');
  const [clientNameInput, setClientNameInput] = useState('');
  const [pointsDelta, setPointsDelta] = useState<string>('10');
  const [discountInput, setDiscountInput] = useState<string>('0');

  const [submittingPoints, setSubmittingPoints] = useState(false);
  const [submittingDiscount, setSubmittingDiscount] = useState(false);
  const [submittingName, setSubmittingName] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [scannerOpen, setScannerOpen] = useState(false);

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

  useEffect(() => {
    fetchCards();
  }, [fetchCards]);

  const selectCardForAction = (card: CardRow) => {
    setTargetCardNumber(card.card_number);
    setClientNameInput(card.client_name || '');
    setDiscountInput(String(card.discount_rate ?? 0));
    setStatusMessage(null);
  };

  useEffect(() => {
    const clean = targetCardNumber.trim().toUpperCase();
    if (!clean) return;
    const matched = cards.find((c) => c.card_number.toUpperCase() === clean);
    if (matched) {
      setClientNameInput(matched.client_name || '');
      setDiscountInput(String(matched.discount_rate ?? 0));
    }
  }, [targetCardNumber, cards]);

  const currentCard = cards.find(
    (c) => c.card_number.toUpperCase() === targetCardNumber.trim().toUpperCase()
  );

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

  const handleApplyPoints = async () => {
    const cleanCard = targetCardNumber.trim().toUpperCase();
    if (!cleanCard) {
      setStatusMessage({
        type: 'error',
        text: 'Sélectionnez ou saisissez un numéro de carte.',
      });
      return;
    }

    const delta = parseInt(pointsDelta, 10);
    if (Number.isNaN(delta) || delta === 0) {
      setStatusMessage({
        type: 'error',
        text: 'Entrez un nombre de points non nul (ex: 10 ou -10).',
      });
      return;
    }

    setSubmittingPoints(true);
    setStatusMessage(null);

    try {
      const existingPoints = currentCard?.points ?? 0;
      const nextPoints = Math.max(0, existingPoints + delta);

      const { data, error } = await supabase
        .from('cards')
        .update({ points: nextPoints })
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
        text: `Points mis à jour pour ${cleanCard} : ${nextPoints} pts.`,
      });
    } catch (err: any) {
      console.error('Erreur mise à jour points:', err);
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Impossible de mettre à jour les points.',
      });
    } finally {
      setSubmittingPoints(false);
    }
  };

  const handleUpdateDiscount = async () => {
    const cleanCard = targetCardNumber.trim().toUpperCase();
    if (!cleanCard) {
      setStatusMessage({
        type: 'error',
        text: 'Sélectionnez ou saisissez un numéro de carte.',
      });
      return;
    }

    const rate = parseInt(discountInput, 10);
    if (Number.isNaN(rate) || rate < 0 || rate > 100) {
      setStatusMessage({
        type: 'error',
        text: 'La remise VIP doit être comprise entre 0 et 100 (%).',
      });
      return;
    }

    setSubmittingDiscount(true);
    setStatusMessage(null);

    try {
      const { data, error } = await supabase
        .from('cards')
        .update({ discount_rate: rate })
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
        text: `Remise VIP mise à jour pour ${cleanCard} : -${rate}%.`,
      });
    } catch (err: any) {
      console.error('Erreur mise à jour remise:', err);
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Impossible de mettre à jour la remise.',
      });
    } finally {
      setSubmittingDiscount(false);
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
                {cards.length} carte(s) enregistrée(s)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => router.push('/generate-qrs')}
            className="rounded-2xl bg-gray-900 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-gray-800 transition"
          >
            Générer QR
          </button>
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
                      <th className="py-3 px-3">Points</th>
                      <th className="py-3 pl-3">VIP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50 text-sm">
                    {filteredCards.map((card, index) => {
                      const isSelected =
                        card.card_number.toUpperCase() ===
                        targetCardNumber.trim().toUpperCase();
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
                            {card.points ?? 0} pts
                          </td>
                          <td className="py-3.5 pl-3">
                            {card.discount_rate && card.discount_rate > 0 ? (
                              <span className="inline-block rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-bold text-purple-700">
                                -{card.discount_rate}%
                              </span>
                            ) : (
                              <span className="text-gray-300">—</span>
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
                <p className="text-xs text-gray-600 pt-1">
                  Client :{' '}
                  <strong className="text-gray-900">
                    {currentCard?.client_name || 'Non renseigné'}
                  </strong>{' '}
                  • Solde :{' '}
                  <strong className="text-red-600">
                    {currentCard?.points ?? 0} pts
                  </strong>
                </p>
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

            <div className="space-y-3 border-b border-gray-100 pb-5">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400">
                Ajouter / retirer des points
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[10, 50, 100].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPointsDelta(String(preset))}
                    className="rounded-xl bg-red-50 py-2 text-xs font-bold text-red-600 hover:bg-red-100 transition"
                  >
                    +{preset} pts
                  </button>
                ))}
              </div>
              <input
                type="number"
                value={pointsDelta}
                onChange={(e) => setPointsDelta(e.target.value)}
                className="w-full rounded-2xl border border-gray-200 px-4 py-2.5 text-sm font-bold outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
              />
              <button
                type="button"
                onClick={handleApplyPoints}
                disabled={submittingPoints}
                className="w-full rounded-2xl bg-red-600 py-3 text-xs font-black uppercase tracking-wider text-white shadow-md shadow-red-100 hover:bg-red-700 disabled:opacity-50 transition"
              >
                {submittingPoints ? 'Mise à jour...' : 'Appliquer les points'}
              </button>
            </div>

            <div className="space-y-3">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400">
                Remise VIP (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                className="w-full rounded-2xl border border-gray-200 px-4 py-2.5 text-sm font-bold outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-100"
              />
              <button
                type="button"
                onClick={handleUpdateDiscount}
                disabled={submittingDiscount}
                className="w-full rounded-2xl bg-purple-600 py-3 text-xs font-black uppercase tracking-wider text-white shadow-md shadow-purple-100 hover:bg-purple-700 disabled:opacity-50 transition"
              >
                {submittingDiscount
                  ? 'Mise à jour...'
                  : 'Mettre à jour la remise'}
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