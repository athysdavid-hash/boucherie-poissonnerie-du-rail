'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function HomePage() {
  const router = useRouter();

  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [clientName, setClientName] = useState('');
  const [existingCardNumber, setExistingCardNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const generateCardCode = () => {
    const randomPart = Math.floor(101 + Math.random() * 9899);
    return `BDR-${String(randomPart).padStart(4, '0')}`;
  };

  const handleCreateCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = clientName.trim();
    if (!trimmedName) {
      setErrorMsg('Veuillez entrer votre nom complet.');
      return;
    }

    setLoading(true);
    try {
      let cardNumber = generateCardCode();
      let created = false;

      // Jusqu'à 5 tentatives pour garantir un numéro de carte unique
      for (let attempt = 0; attempt < 5; attempt++) {
        const { data, error } = await supabase
          .from('cards')
          .insert([
            {
              card_number: cardNumber,
              client_name: trimmedName,
              total_spent: 0,
              discount_rate: 0,
            },
          ])
          .select()
          .single();

        if (!error && data) {
          created = true;
          break;
        }

        // Si conflit de clé primaire/unique, régénérer un code
        if (error?.code === '23505') {
          cardNumber = generateCardCode();
          continue;
        }

        throw new Error(error?.message || 'Impossible de créer la carte.');
      }

      if (!created) {
        throw new Error('Impossible de générer un numéro unique, réessayez.');
      }

      router.push(`/card/${encodeURIComponent(cardNumber)}`);
    } catch (err: any) {
      console.error('Erreur création carte:', err);
      setErrorMsg(err?.message || 'Une erreur est survenue lors de la création.');
    } finally {
      setLoading(false);
    }
  };

  const handleFindExistingCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanCode = existingCardNumber.trim().toUpperCase();
    if (!cleanCode) {
      setErrorMsg('Veuillez saisir votre numéro de carte (ex: BDR-0001).');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('cards')
        .select('card_number')
        .ilike('card_number', cleanCode)
        .limit(1);

      if (error) {
        throw new Error(error.message);
      }

      if (!data || data.length === 0) {
        setErrorMsg(`Aucune carte trouvée pour le numéro ${cleanCode}.`);
        return;
      }

      router.push(`/card/${encodeURIComponent(data[0].card_number)}`);
    } catch (err: any) {
      console.error('Erreur recherche carte:', err);
      setErrorMsg(err?.message || 'Erreur lors de la recherche de votre carte.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4 font-sans text-gray-900">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 md:p-8 shadow-sm border border-gray-100 space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <img
            src="/logo-du-rail.png"
            alt="Logo Boucherie Poissonnerie Du Rail"
            className="h-16 w-auto object-contain"
          />
          <h1 className="text-lg font-black uppercase tracking-wide text-red-600">
            Boucherie Poissonnerie Du Rail
          </h1>
          <p className="text-xs text-gray-500">
            Programme Fidélité — Carte & QR Code sans mot de passe
          </p>
        </div>

        {/* Sélecteur Nouvelle carte / J'ai déjà une carte */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-gray-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('new');
              setErrorMsg(null);
            }}
            className={`rounded-xl py-2.5 text-xs font-bold transition ${
              mode === 'new'
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            Nouvelle carte
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('existing');
              setErrorMsg(null);
            }}
            className={`rounded-xl py-2.5 text-xs font-bold transition ${
              mode === 'existing'
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            J&apos;ai déjà une carte
          </button>
        </div>

        {mode === 'new' ? (
          <form onSubmit={handleCreateCard} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="clientName"
                className="block text-[11px] font-bold uppercase tracking-wider text-gray-400"
              >
                Votre nom complet
              </label>
              <input
                id="clientName"
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Ex: Jean Mbemba"
                className="w-full rounded-2xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-2xl bg-red-600 py-3.5 text-xs font-black uppercase tracking-wider text-white shadow-md shadow-red-100 hover:bg-red-700 disabled:opacity-50 transition"
            >
              {loading ? 'Création en cours...' : 'Obtenir ma carte QR'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleFindExistingCard} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="existingCard"
                className="block text-[11px] font-bold uppercase tracking-wider text-gray-400"
              >
                Numéro de carte
              </label>
              <input
                id="existingCard"
                type="text"
                value={existingCardNumber}
                onChange={(e) => setExistingCardNumber(e.target.value.toUpperCase())}
                placeholder="BDR-0001"
                className="w-full rounded-2xl border border-gray-200 px-4 py-3 font-mono text-sm font-bold outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-2xl bg-gray-900 py-3.5 text-xs font-black uppercase tracking-wider text-white hover:bg-gray-800 disabled:opacity-50 transition"
            >
              {loading ? 'Recherche...' : 'Accéder à ma carte'}
            </button>
          </form>
        )}

        {errorMsg && (
          <div className="rounded-2xl border border-red-100 bg-red-50 p-3 text-xs font-semibold text-red-700">
            {errorMsg}
          </div>
        )}

        <div className="pt-2 border-t border-gray-100 text-center">
          <button
            type="button"
            onClick={() => router.push('/admin')}
            className="text-xs font-bold text-gray-400 hover:text-gray-700 transition"
          >
            Accès Administration
          </button>
        </div>
      </div>
    </div>
  );
}