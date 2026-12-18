import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Link, Stack, Typography } from '@neofloai/atoms';
import { DownloadSimpleIcon, FileIcon, XIcon } from '@neofloai/atoms/icons';
import { useEffect, useState } from 'react';

import { downloadBlob, formatBytes } from '@/shared/lib/download';
import { simplePdf } from '@/shared/lib/pdf';

import { stamp } from '../model/calendar';
import { nameOf } from '../model/close';
import type { CloseTask, Evidence } from '../model/types';
import { useClose } from '../state/useClose';

const IMAGE = /\.(png|jpe?g|gif|webp|svg)$/i;
const PDF = /\.pdf$/i;

function mimeOf(name: string): string {
  if (PDF.test(name)) return 'application/pdf';
  const ext = IMAGE.exec(name)?.[1]?.toLowerCase();
  if (ext) return ext === 'svg' ? 'image/svg+xml' : `image/${ext === 'jpg' ? 'jpeg' : ext}`;
  return 'text/plain';
}

function dataUrlBlob(dataUrl: string): Blob {
  const [head = '', body = ''] = dataUrl.split(',');
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'application/octet-stream';
  const bin = atob(body);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/**
 * The file itself when it was uploaded in this browser; for seeded sample
 * evidence, a stand-in document carrying the file's record (the demo has
 * no file store).
 */
function fileBlob(ev: Evidence, task: CloseTask, uploader: string): Blob {
  if (ev.dataUrl) return dataUrlBlob(ev.dataUrl);
  const lines = [ev.name, `${task.account} · ${task.title}`, `Uploaded by ${uploader}, ${stamp(ev.at)}`, `Size on record ${formatBytes(ev.size)}`, `SHA-256 ${ev.sha256}`, 'Sample evidence: the demo keeps the record, not the original file.'];
  return new Blob([simplePdf(lines)], { type: 'application/pdf' });
}

/** An evidence file as a link (A-08): PDFs and images open in a preview, anything else downloads. */
export function EvidenceLink({ ev, task, onRemove }: { ev: Evidence; task: CloseTask; onRemove?: (() => void) | undefined }) {
  const { state } = useClose();
  const [url, setUrl] = useState<string | null>(null);
  const [kind, setKind] = useState<'image' | 'pdf'>('pdf');
  const uploader = nameOf(state, ev.uploadedBy);
  const mime = ev.mime ?? mimeOf(ev.name);
  // Seeded sample files are shown as their stand-in PDF record.
  const shownAs: 'image' | 'pdf' | 'download' = !ev.dataUrl ? 'pdf' : mime.startsWith('image/') ? 'image' : mime === 'application/pdf' ? 'pdf' : 'download';
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  const open = () => {
    const blob = fileBlob(ev, task, uploader);
    if (shownAs === 'download') {
      downloadBlob(ev.name, blob);
      return;
    }
    setKind(shownAs);
    setUrl(URL.createObjectURL(blob));
  };
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'flex-start' }}>
      <Box sx={{ pt: 0.25, color: 'text.secondary', display: 'flex' }}>
        <FileIcon size={14} />
      </Box>
      <Stack sx={{ minWidth: 0 }}>
        <Link component="button" type="button" variant="body2" onClick={open} sx={{ textAlign: 'left', wordBreak: 'break-all' }}>
          {ev.name}
        </Link>
        <Typography variant="caption" color="text.secondary">{`${uploader} · ${stamp(ev.at)} · ${formatBytes(ev.size)}`}</Typography>
      </Stack>
      {onRemove && (
        <IconButton size="sm" variant="secondary" appearance="text" aria-label={`Remove ${ev.name}`} onClick={onRemove}>
          <XIcon />
        </IconButton>
      )}
      <Dialog open={url !== null} onClose={() => setUrl(null)} maxWidth="md" fullWidth>
        <DialogTitle>{ev.name}</DialogTitle>
        <DialogContent>
          {url && (kind === 'image' ? <Box component="img" src={url} alt={ev.name} sx={{ maxWidth: '100%', display: 'block', mx: 'auto' }} /> : <Box component="iframe" src={url} title={ev.name} sx={{ width: '100%', height: '70vh', border: 0 }} />)}
          <Typography variant="caption" color="text.secondary">{`${uploader} · ${stamp(ev.at)} · ${formatBytes(ev.size)} · SHA-256 ${ev.sha256.slice(0, 16)}…`}</Typography>
        </DialogContent>
        <DialogActions>
          <Button variant="secondary" appearance="outline" startIcon={<DownloadSimpleIcon />} onClick={() => downloadBlob(ev.dataUrl ? ev.name : `${ev.name.replace(/\.[a-z0-9]+$/i, '')}-record.pdf`, fileBlob(ev, task, uploader))}>
            Download
          </Button>
          <Button onClick={() => setUrl(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
