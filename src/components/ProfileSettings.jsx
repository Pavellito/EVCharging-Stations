import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useI18n } from '../i18n';

// ── Official brand logos from Wikimedia Commons ────────────────────────────
export const CAR_BRANDS = [
  {
    id: 'tesla',
    name: 'Tesla',
    logo: '/logos/tesla.svg',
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
    logo: '/logos/hyundai.png',
    bg: '#002C5F',
    logoFilter: '',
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
    logo: '/logos/geely.svg',
    bg: '#1B5E9B',
    logoFilter: 'brightness(0) invert(1)',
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
    logo: '/logos/zeekr.png',
    bg: '#000000',
    logoFilter: '',
  },
  {
    id: 'xpeng',
    name: 'Xpeng',
    logo: '/logos/xpeng.png',
    bg: '#1a1a2e',
    logoFilter: '',
  },
  {
    id: 'chery',
    name: 'Chery',
    logo: '/logos/chery.svg',
    bg: '#C8102E',
    logoFilter: 'brightness(0) invert(1)',
  },
  {
    id: 'ora',
    name: 'Ora',
    logo: '/logos/ora.png',
    bg: '#1A1A1A',
    logoFilter: 'brightness(0) invert(1)',
  },
  {
    id: 'jaecoo',
    name: 'Jaecoo',
    logo: '/logos/jaecoo.svg',
    bg: '#1B2A3D',
    logoFilter: 'none',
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
    logo: '/logos/mercedes.png',
    bg: '#1C1C1C',
    logoFilter: '',
  },
  {
    id: 'other',
    name: 'Other',
    logo: null,
    bg: '#64748B',
    logoFilter: 'none',
  },
];

export const CAR_COLORS = [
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

/**
 * Chrome for the settings panel. Module scope on purpose: declared inside the
 * component it would be a fresh component type each render, remounting the
 * whole form and wiping whatever the user had half-typed.
 */
const Wrap = ({ inline, children }) =>
  inline ? (
    <div className="w-full bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col">
      {children}
    </div>
  ) : (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <motion.div
        initial={{ opacity: 0, y: 60 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 60 }}
        transition={{ type: 'spring', damping: 28, stiffness: 300 }}
        className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        {children}
      </motion.div>
    </div>
  );

export const ProfileSettings = ({ isOpen, onClose, user, inline = false }) => {
  const { t } = useI18n();
  const [displayName, setDisplayName] = useState(user?.name || '');
  const [email,       setEmail]       = useState('');
  const [carBrand,    setCarBrand]    = useState('');
  const [carModel,    setCarModel]    = useState('');
  const [carColor,    setCarColor]    = useState('');
  const [saving,      setSaving]      = useState(false);
  const [saved,       setSaved]       = useState(false);
  // Quiet hours
  const [quietEnabled, setQuietEnabled] = useState(false);
  const [quietStart,   setQuietStart]   = useState('22:00');
  const [quietEnd,     setQuietEnd]     = useState('07:00');
  // Avatar
  const [avatarEmoji, setAvatarEmoji] = useState('');
  const [avatarColor, setAvatarColor] = useState('#3B82F6');
  // Daily digest opt-in
  const [dailyDigest, setDailyDigest] = useState(false);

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
        const q = data.quietHours || {};
        setQuietEnabled(q.enabled === true);
        setQuietStart(q.start || '22:00');
        setQuietEnd(q.end || '07:00');
        setAvatarEmoji(data.avatarEmoji || '');
        setAvatarColor(data.avatarColor || '#3B82F6');
        setDailyDigest(data.dailyDigest !== false);
      }
    });
  }, [isOpen, user?.name]);

  const handleSave = async () => {
    if (!user?.name) return;
    setSaving(true);
    try {
      await setDoc(
        doc(db, 'users', user.name),
        {
          displayName, email, carBrand, carModel, carColor,
          quietHours: { enabled: quietEnabled, start: quietStart, end: quietEnd },
          avatarEmoji, avatarColor,
          dailyDigest,
          updatedAt: Date.now(),
        },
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
      <Wrap inline={inline}>
          {/* Drag handle (mobile) */}
          <div className="flex justify-center pt-3 pb-1 sm:hidden">
            <div className="w-10 h-1 bg-slate-200 rounded-full" />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h2 className="text-lg font-bold text-slate-800">{t('profile.title')}</h2>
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
                {t('profile.displayName')}
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:outline-none transition-all"
                placeholder={t('app.yourName')}
              />
            </div>

            {/* Teams Email */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                {t('profile.workEmail')} <span className="normal-case font-normal text-slate-400">{t('profile.emailHint')}</span>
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
                {t('profile.carBrand')}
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
                {t('profile.model')} <span className="normal-case font-normal text-slate-400">{t('profile.modelHint')}</span>
              </label>
              <input
                type="text"
                value={carModel}
                onChange={(e) => setCarModel(e.target.value)}
                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:outline-none transition-all"
                placeholder={t('profile.modelPh')}
              />
            </div>

            {/* Car Color */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
                {t('profile.carColor')}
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

            {/* Avatar */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
                {t('profile.avatar')}
              </label>
              <div className="flex items-center gap-4 mb-3">
                <div
                  className="w-14 h-14 rounded-full flex items-center justify-center text-2xl font-bold text-white shadow-md flex-shrink-0"
                  style={{ backgroundColor: avatarColor }}
                >
                  {avatarEmoji || (displayName ? displayName.charAt(0).toUpperCase() : '?')}
                </div>
                <p className="text-xs text-slate-500">{t('profile.avatarHint')}</p>
              </div>
              <div className="grid grid-cols-8 gap-1.5 mb-3">
                {['', '⚡', '🚗', '🏎️', '🔋', '🌱', '🦊', '🐢', '🐱', '🐶', '🐼', '🦁', '🚀', '🎯', '🌟', '🔥'].map((e) => (
                  <button
                    key={e || 'none'}
                    type="button"
                    onClick={() => setAvatarEmoji(e)}
                    className={`aspect-square rounded-lg text-xl flex items-center justify-center border transition-all ${avatarEmoji === e
                      ? 'border-blue-500 bg-blue-50 shadow-sm'
                      : 'border-slate-100 bg-white hover:border-slate-300'}`}
                    title={e ? `Use ${e}` : 'No emoji'}
                  >
                    {e || <span className="text-[10px] text-slate-400 font-bold">Aa</span>}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6', '#64748B', '#1F2937'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setAvatarColor(c)}
                    className={`w-8 h-8 rounded-full transition-all ${avatarColor === c ? 'ring-2 ring-offset-2 ring-blue-500 scale-110' : 'hover:scale-105'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            {/* Quiet hours */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">
                  {t('profile.quietHours')}
                </label>
                <button
                  type="button"
                  onClick={() => setQuietEnabled((v) => !v)}
                  className={`relative w-11 h-6 rounded-full transition-colors ${quietEnabled ? 'bg-blue-600' : 'bg-slate-300'}`}
                  aria-pressed={quietEnabled}
                >
                  <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all ${quietEnabled ? 'left-5' : 'left-0.5'}`} />
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mb-3">{t('profile.quietHint')}</p>
              <div className="flex items-center gap-3">
                <div className="flex-1">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">{t('profile.from')}</label>
                  <input
                    type="time"
                    value={quietStart}
                    onChange={(e) => setQuietStart(e.target.value)}
                    disabled={!quietEnabled}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm font-medium focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50"
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">{t('profile.to')}</label>
                  <input
                    type="time"
                    value={quietEnd}
                    onChange={(e) => setQuietEnd(e.target.value)}
                    disabled={!quietEnabled}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm font-medium focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50"
                  />
                </div>
              </div>
            </div>

            {/* Daily morning digest */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">
                  {t('profile.digest')}
                </label>
                <button
                  type="button"
                  onClick={() => setDailyDigest((v) => !v)}
                  className={`relative w-11 h-6 rounded-full transition-colors ${dailyDigest ? 'bg-blue-600' : 'bg-slate-300'}`}
                  aria-pressed={dailyDigest}
                >
                  <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all ${dailyDigest ? 'left-5' : 'left-0.5'}`} />
                </button>
              </div>
              <p className="text-[11px] text-slate-500">{t('profile.digestHint')}</p>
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
              {saved ? `✓ ${t('profile.saved')}` : saving ? t('profile.saving') : t('profile.save')}
            </button>
          </div>
      </Wrap>
    </AnimatePresence>
  );
};
