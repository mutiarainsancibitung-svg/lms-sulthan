import React, { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';

export function PasswordInput({
  value,
  onChange,
  placeholder = 'Masukkan password',
  required = false,
  minLength,
  autoComplete,
  showLeftLock = true,
  className = '',
  inputClassName = '',
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={`relative ${className}`}>
      {showLeftLock && (
        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      )}
      <input
        type={visible ? 'text' : 'password'}
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className={`w-full ${showLeftLock ? 'pl-10' : 'pl-3.5'} pr-10 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white transition-colors ${inputClassName}`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Sembunyikan password' : 'Lihat password'}
        title={visible ? 'Sembunyikan password' : 'Lihat password'}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors"
      >
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}
