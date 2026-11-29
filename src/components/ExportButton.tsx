import { Download } from 'lucide-react';
import type { Label } from '../lib/phrases';
import { BigButton } from './BigButton';

/** Downloads text as a .csv file (opens in Excel / Google Sheets). */
export function ExportButton({ label, filename, csv }: { label: Label; filename: string; csv: () => string }) {
  const download = () => {
    const url = URL.createObjectURL(new Blob([csv()], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <BigButton icon={<Download size={20} />} variant="secondary" onClick={download} label={label} className="md:w-auto" />;
}
