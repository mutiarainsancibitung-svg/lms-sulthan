import React, { useRef, useState } from 'react';
import { UploadCloud, FileText, X, CheckCircle2 } from 'lucide-react';
import { formatBytes } from '../../utils/format';

export function fileToPayload(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        base64: String(reader.result || ''),
      });
    };
    reader.onerror = () => reject(new Error('Gagal membaca file yang dipilih.'));
    reader.readAsDataURL(file);
  });
}

export function FileDropzone({
  file,
  onSelect,
  onClear,
  accept = '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.png,.jpg,.jpeg,.webp,.zip,.mp4',
  maxMb = 15,
  label = 'Upload File ke Google Drive',
  helper = 'PDF, Word, PPT, Excel, Gambar, ZIP, atau Video (maks 15 MB)',
}) {
  const inputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState('');

  const handleFiles = async (files) => {
    setError('');
    const picked = files?.[0];
    if (!picked) return;
    if (picked.size > maxMb * 1024 * 1024) {
      setError(`Ukuran file terlalu besar (${formatBytes(picked.size)}). Maksimal ${maxMb} MB.`);
      return;
    }
    try {
      const payload = await fileToPayload(picked);
      onSelect(payload);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      {!file ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          className={`cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center transition-all ${
            dragOver
              ? 'border-blue-500 bg-blue-50/70'
              : 'border-slate-200 hover:border-blue-400 hover:bg-slate-50/70'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept={accept}
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-2.5">
            <UploadCloud className="w-5 h-5" />
          </div>
          <div className="text-sm font-semibold text-slate-700">{label}</div>
          <div className="text-xs text-slate-500 mt-1">{helper}</div>
        </div>
      ) : (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold text-slate-800 truncate">{file.name}</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {formatBytes(file.size)} · Siap diunggah ke Drive
            </div>
          </div>
          <button
            type="button"
            onClick={onClear}
            className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
            title="Hapus file terpilih"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {error && <p className="text-xs font-medium text-rose-600 mt-1.5">{error}</p>}
    </div>
  );
}
