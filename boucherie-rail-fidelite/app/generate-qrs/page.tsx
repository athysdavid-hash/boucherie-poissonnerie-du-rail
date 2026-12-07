'use client';

import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';

const DEFAULT_PROD_URL = 'https://boucherie-rail-fidelite.vercel.app';

export default function GenerateQRsPage() {
  const [baseUrl, setBaseUrl] = useState(DEFAULT_PROD_URL);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.origin) {
      setBaseUrl(window.location.origin);
    }
  }, []);

  const cleanBaseUrl = baseUrl.trim().replace(/\/+$/, '');

  // Liste exacte des 100 cartes pré-générées : BDR-0001 à BDR-0100
  const cards = Array.from({ length: 100 }, (_, i) => {
    const num = String(i + 1).padStart(4, '0');
    return `BDR-${num}`;
  });

  return (
    <div className="min-h-screen bg-gray-100 p-8 text-gray-900 font-sans print:bg-white print:p-2">
      <div className="max-w-5xl mx-auto bg-white p-6 rounded-2xl shadow-md mb-8 print:hidden">
        <h1 className="text-2xl font-bold text-red-600 mb-2">
          Générateur de QR Codes — Boucherie Poissonnerie Du Rail
        </h1>
        <p className="text-sm text-gray-600 mb-4">
          100 QR codes prêts pour les cartes <span className="font-mono font-semibold">BDR-0001</span> à{' '}
          <span className="font-mono font-semibold">BDR-0100</span>. Vérifiez l&apos;URL de base avant impression.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-center">
          <label
            htmlFor="baseUrlInput"
            className="text-xs font-semibold uppercase text-gray-700 shrink-0"
          >
            URL de base du site :
          </label>
          <input
            id="baseUrlInput"
            type="text"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
            placeholder="https://votre-domaine.vercel.app"
          />
          <button
            type="button"
            onClick={() => window.print()}
            className="bg-red-600 text-white font-bold px-4 py-2 rounded-lg text-sm hover:bg-red-700 transition shrink-0"
          >
            Imprimer / Exporter en PDF
          </button>
        </div>
      </div>

      {/* Grille des 100 QR Codes */}
      <div className="max-w-5xl mx-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-6 print:grid-cols-4 print:gap-3">
        {cards.map((cardNum) => {
          const cardUrl = `${cleanBaseUrl}/card/${cardNum}`;
          return (
            <div
              key={cardNum}
              className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex flex-col items-center justify-center text-center break-inside-avoid print:shadow-none"
            >
              <QRCodeSVG value={cardUrl} size={140} level="M" includeMargin={true} />
              <span className="mt-3 font-mono font-bold text-sm text-gray-800">
                {cardNum}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}