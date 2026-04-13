import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

// ── Official brand logos from Wikimedia Commons ────────────────────────────
export const CAR_BRANDS = [
  {
    id: 'tesla',
    name: 'Tesla',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/b/bd/Tesla_Motors.svg',
    bg: '#CC0000',
    logoFilter: 'brightness(0) invert(1)',
  },
  {
    id: 'byd',
    name: 'BYD',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/e/e2/BYD_Auto_2022_logo.svg',
    bg: '#003087',
    logoFilter: 'brightness(0) invert(1)',
  },
  {
    id: 'hyundai',
    name: 'Hyundai',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/4/44/Hyundai_Motor_Company_logo.svg',
    bg: '#002C5F',
    logoFilter: 'brightness(0) invert(1)',
  },
  {
    id: 'kia',
    name: 'Kia',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/b/b6/KIA_logo3.svg',
    bg: '#05141F',
    logoFilter: 'brightness(0) invert(1)',
  },
  {
    id: 'geely',
    name: 'Geely',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/d/d4/Geely_logo.svg',
    bg: '#1B5E9B',
    logoFilter: 'none',
  },
  {
    id: 'mg',
    name: 'MG',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/c/c8/MG_Motor_2021_logo.svg',
    bg: '#BE1E2D',
    logoFilter: 'brightness(0) invert(1)',
  },
  {
    id: 'zeekr',
    name: 'Zeekr',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/1/1e/Zeekr_logo.svg',
    bg: '#000000',
    logoFilter: 'brightness(0) invert(1)',
  },
  {
    id: 'xpeng',
    name: 'Xpeng',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/c/ca/XPeng_logo.svg',
    bg: '#1F2937',
    logoFilter: 'brightness(0) invert(1)',
  },
  {
    id: 'chery',
    name: 'Chery',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/b/b6/Chery_logo.svg',
    bg: '#C8102E',
    logoFilter: 'brightness(0) invert(1)',
  },
  {
    id: 'ora',
    name: 'Ora',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/0/0c/Ora_logo.svg',
    bg: '#1A1A1A',
    logoFilter: 'brightness(0) invert(1)',
  },
  {
    id: 'jaecoo',
    name: 'Jaecoo',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/4/4b/Jaecoo_wordmark.svg',
    bg: '#111827',
    logoFilter: 'brightness(0) invert(1)',
  },
  {
    id: 'audi',
    name: 'Audi',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/9/92/Audi-Logo_2016.svg',
    bg: '#000000',
    logoFilter: 'brightness(0) invert(1)',
  },
  {
    id: 'bmw',
    name: 'BMW',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/4/44/BMW.svg',
    bg: '#FFFFFF',
    logoFilter: 'none',
  },
  {
    id: 'mercedes',
    name: 'Mercedes',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/9/9e/Mercedes-Benz_Logo_2010.svg',
    bg: '#1C1C1C',
    logoFilter: 'brightness(0) invert(1)',
  },
  {
    id: 'other',
    name: 'Other',
    logo: null,
    bg: '#64748B',
    logoFilter: 'none',
  },
];

const CAR_COLORS = [
  { id: 'white',   hex: '#FFFFFF', label: 'White'  },
  { id: 'black',   hex: '#1C1C1E', label: 'Black'  },
  { id: 'gray',    hex: '#6B7280', label: 'Gray'   },
  { id: 'silver',  hex: '#C0C0C0', label: 'Silver' },
  { id: 'red',     hex: '#DC2626', label: 'Red'    },
  { id: 'blue',    hex: '#3B82F6', label: 'Blue'   },
  { id: 'green',   hex: '#16A34A', label: 'Green'  },
  { id: 'yellow',  hex: '#EAB308', label: 'Yellow' },
  { id: 'purple',  hex: '#9333EA', label: 'Purple' },
];

export const ProfileSettings = ({ isOpen, onClose, user }) => {
  const [displayName, setDisplayName] = useState(user?.name || '');
  const [email,       setEmail]       = useState('');
  const [carBrand,    setCarBrand]    = useState('');
  const [carModel,    setCarModel]    = useState('');
  const [carColor,    setCarColor]    = useState('');
  const [saving,      setSaving]      = useState(false);
  const [saved,       setSaved]       = useState(false);

  // Load existing profile from Firestore
  useEffect(() => {
    if (!isOpen || !user?.name) return;
    getDoc(doc(db, 'users', user.name)).then((snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setDisplayName(data.displayName || user.name);
        setEmail(data.email      || '');
        setCarBrand(data.carBrand   || '');
        setCarModel(data.carModel   || '');
        setCarColor(data.carColor   || '');
      }
    });
  }, [isOpen, user?.name]);

  const handleSave = async () => {
    if (!user?.name) return;
    setSaving(true);
    try {
      await setDoc(
        doc(db, 'users', user.name),
        { displayName, email, carBrand, carModel, carColor, updatedAt: Date.now() },
        { merge: true }
      );
      setSaved(true);
      setTimeout(() => { setSaved(false); onClose(); }, 1000);
    } catch (e) {
      console.error('Profile save error:', e);
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
        <motion.div
          initial={{ opacity: 0, y: 60 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 60 }}
          transition={{ type: 'spring', damping: 28, stiffness: 300 }}
          className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        >
          {/* Drag handle (mobile) */}
          <div className="flex justify-center pt-3 pb-1 sm:hidden">
            <div className="w-10 h-1 bg-slate-200 rounded-full" />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h2 className="text-lg font-bold text-slate-800">Profile Settings</h2>
            <button onClick={onClose} className="p-1.5 rounded-full hover:bg-slate-100 transition-colors">
              <svg className="w-5 h-5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Scrollable body */}
          <div className="overflow-y-auto flex-1 px-5 py-4 space-y-6">

            {/* Display Name */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:outline-none transition-all"
                placeholder="Your name"
              />
            </div>

            {/* Teams Email */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                Work Email <span className="normal-case font-normal text-slate-400">(for Teams notifications)</span>
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:outline-none transition-all"
                placeholder="your.name@example.com"
              />
            </div>

            {/* Car Brand */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
                Car Brand
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {CAR_BRANDS.map((brand) => {
                  const isSelected = carBrand === brand.id;
                  return (
                    <button
                      key={brand.id}
                      onClick={() => setCarBrand(brand.id)}
                      className={`flex flex-col items-center gap-2 p-2 rounded-2xl border-2 transition-all ${
                        isSelected
                          ? 'border-blue-500 bg-blue-50 shadow-md shadow-blue-500/20'
                          : 'border-slate-100 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div
                        className="w-12 h-12 rounded-full flex items-center justify-center overflow-hidden flex-shrink-0 shadow-sm"
                        style={{ backgroundColor: brand.bg }}
                      >
                        {brand.logo ? (
                          <img
                            src={brand.logo}
                            alt={brand.name}
                            className="w-8 h-8 object-contain"
                            style={{ filter: brand.logoFilter }}
                            loading="lazy"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                              e.currentTarget.nextSibling.style.display = 'flex';
                            }}
                          />
                        ) : null}
                        {/* Fallback initials */}
                        <span
                          className="text-white font-bold text-sm"
                          style={{ display: brand.logo ? 'none' : 'flex' }}
                        >
                          {brand.name.slice(0, 2).toUpperCase()}
                        </span>
                      </div>
                      <span className={`text-xs font-semibold truncate w-full text-center ${
                        isSelected ? 'text-blue-600' : 'text-slate-600'
                      }`}>
                        {brand.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Model */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                Model <span className="normal-case font-normal text-slate-400">(optional)</span>
              </label>
              <input
                type="text"
                value={carModel}
                onChange={(e) => setCarModel(e.target.value)}
                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:outline-none transition-all"
                placeholder="e.g. Model 3, EV6, iX"
              />
            </div>

            {/* Car Color */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
                Car Color
              </label>
              <div className="flex flex-wrap gap-2.5">
                {CAR_COLORS.map((color) => {
                  const isSelected = carColor === color.id;
                  return (
                    <button
                      key={color.id}
                      onClick={() => setCarColor(color.id)}
                      title={color.label}
                      className={`relative w-10 h-10 rounded-full transition-all ${
                        isSelected ? 'ring-2 ring-offset-2 ring-blue-500 scale-110' : 'hover:scale-105'
                      }`}
                      style={{
                        backgroundColor: color.hex,
                        border: color.id === 'white' ? '2px solid #E2E8F0' : '2px solid transparent',
                      }}
                    >
                      {isSelected && (
                        <span className="absolute inset-0 flex items-center justify-center">
                          <svg
                            className="w-4 h-4"
                            style={{ color: color.id === 'white' || color.id === 'silver' || color.id === 'yellow' ? '#1C1C1E' : '#FFFFFF' }}
                            fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Save button */}
          <div className="px-5 py-4 border-t border-slate-100 bg-white">
            <button
              onClick={handleSave}
              disabled={saving || !displayName.trim()}
              className={`w-full py-3.5 rounded-2xl font-bold text-white text-sm transition-all ${
                saved
                  ? 'bg-emerald-500'
                  : saving
                  ? 'bg-blue-400 cursor-not-allowed'
                  : 'bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 active:scale-95 shadow-lg shadow-blue-500/30'
              }`}
            >
              {saved ? '✓ Saved!' : saving ? 'Saving…' : 'Save Profile'}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
