import { useState } from 'react';
import { Check, Copy, FileCode2 } from 'lucide-react';

interface CodeViewerProps {
  filename: string;
  content: string;
  unifiedDiff?: string;
  subtitle?: string;
  maxHeightClass?: string;
}

export function CodeViewer({
  filename,
  content,
  unifiedDiff,
  subtitle,
  maxHeightClass = 'max-h-[520px]',
}: CodeViewerProps) {
  const [viewMode, setViewMode] = useState<'file' | 'diff'>('file');
  const [copied, setCopied] = useState(false);

  const activeText = viewMode === 'diff' && unifiedDiff ? unifiedDiff : content;
  const lines = activeText.replace(/\r\n/g, '\n').split('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  return (
    <div className="border border-[#223042] rounded-lg bg-[#0D141C] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#121B26] border-b border-[#223042]">
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 className="w-4 h-4 text-[#64748B] shrink-0" />
          <span className="font-mono text-xs text-[#E6EDF3] truncate">{filename}</span>
          {subtitle && (
            <>
              <span className="text-[#475569]" aria-hidden="true">
                ·
              </span>
              <span className="text-xs text-[#94A3B8] truncate">{subtitle}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {unifiedDiff && (
            <div className="inline-flex items-center p-0.5 rounded-md bg-[#0B1117] border border-[#223042]">
              <button
                type="button"
                onClick={() => setViewMode('file')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'file'
                    ? 'bg-[#1E293B] text-[#E6EDF3]'
                    : 'text-[#8B9BB0] hover:text-[#E6EDF3]'
                }`}
              >
                Full File
              </button>
              <button
                type="button"
                onClick={() => setViewMode('diff')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'diff'
                    ? 'bg-[#1E293B] text-[#E6EDF3]'
                    : 'text-[#8B9BB0] hover:text-[#E6EDF3]'
                }`}
              >
                Unified Diff
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#CBD5E1] hover:text-white bg-[#172230] hover:bg-[#1E2D3F] border border-[#223042] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>

      <div className={`overflow-auto ${maxHeightClass}`}>
        <table className="w-full border-collapse font-mono text-xs leading-5">
          <tbody>
            {lines.map((line, index) => {
              let rowClass = '';
              let textClass = 'text-[#DCE5F0]';
              if (viewMode === 'diff' && unifiedDiff) {
                if (line.startsWith('+') && !line.startsWith('+++')) {
                  rowClass = 'bg-emerald-500/10';
                  textClass = 'text-emerald-200';
                } else if (line.startsWith('-') && !line.startsWith('---')) {
                  rowClass = 'bg-rose-500/10';
                  textClass = 'text-rose-200';
                } else if (line.startsWith('@@')) {
                  rowClass = 'bg-blue-500/10';
                  textClass = 'text-blue-300';
                }
              }

              return (
                <tr key={index} className={rowClass}>
                  <td className="select-none text-right pr-3 pl-3 py-0.5 text-[#52647A] tabular-nums w-12 align-top border-r border-[#1A2533]">
                    {index + 1}
                  </td>
                  <td className={`pl-4 pr-4 py-0.5 whitespace-pre ${textClass}`}>
                    {line || ' '}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
