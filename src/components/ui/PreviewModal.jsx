import React, { useState } from 'react';
import { ExternalLink, RefreshCw, Download, Info } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';
import { ProviderBadge } from './ProviderBadge';
import { getPreviewInfo } from '../../utils/format';

export function PreviewModal({ open, onClose, title, url, type = 'link', fileName = '', mimeType = '' }) {
  const [reloadKey, setReloadKey] = useState(0);
  const info = getPreviewInfo(url, type, fileName, mimeType);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title || fileName || 'Preview Dokumen'}
      subtitle={info.host}
      size="xl"
      footer={
        <div className="flex flex-wrap items-center justify-between w-full gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Info className="w-4 h-4 text-blue-600 shrink-0" />
            <span>{info.note}</span>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            {info.kind === 'iframe' && (
              <Button variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
                <RefreshCw className="w-3.5 h-3.5" />
                Muat Ulang
              </Button>
            )}
            {url && (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                Buka Sumber Asli
              </a>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <ProviderBadge url={url} type={type} fileName={fileName} />
          {fileName && <span className="text-xs font-medium text-slate-500 truncate">{fileName}</span>}
        </div>

        <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 min-h-[420px] flex items-center justify-center">
          {info.kind === 'image' && (
            <img src={info.embedUrl} alt={title || 'Preview'} className="max-h-[65vh] w-auto object-contain" />
          )}
          {info.kind === 'video' && (
            <video src={info.embedUrl} controls className="w-full max-h-[65vh] bg-black" />
          )}
          {info.kind === 'iframe' && info.embedUrl && (
            <iframe
              key={`${info.embedUrl}_${reloadKey}`}
              src={info.embedUrl}
              title={title || 'Preview'}
              className="w-full h-[65vh] border-0 bg-white"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
            />
          )}
          {info.kind === 'download' && (
            <div className="text-center p-8">
              <p className="text-sm text-slate-600 mb-4">{info.note}</p>
              {url && (
                <a
                  href={url}
                  download={fileName || true}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
                >
                  <Download className="w-4 h-4" />
                  Unduh File
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
