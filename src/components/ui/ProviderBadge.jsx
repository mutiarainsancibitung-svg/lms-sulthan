import React from 'react';
import {
  Youtube,
  HardDrive,
  Cloud,
  FileText,
  FileSpreadsheet,
  Presentation,
  Image as ImageIcon,
  Globe,
  Sparkles,
  FileCheck2,
  AlertCircle,
} from 'lucide-react';
import { Badge } from './Badge';
import { detectSourceMeta } from '../../utils/format';

const ICON_MAP = {
  youtube: Youtube,
  gdrive: HardDrive,
  onedrive: Cloud,
  pdf: FileText,
  word: FileText,
  excel: FileSpreadsheet,
  ppt: Presentation,
  image: ImageIcon,
  canva: Sparkles,
  zai: Sparkles,
  file: FileCheck2,
  web: Globe,
  invalid: AlertCircle,
};

export function ProviderBadge({ url, type = 'link', fileName = '' }) {
  const meta = detectSourceMeta(url, type, fileName);
  const Icon = ICON_MAP[meta.key] || Globe;
  return (
    <Badge tone={meta.tone}>
      <Icon className="w-3.5 h-3.5" />
      <span>{meta.label}</span>
    </Badge>
  );
}
