import { Box, Button, Typography } from '@neofloai/atoms';
import { UploadSimpleIcon } from '@neofloai/atoms/icons';
import { useRef, useState } from 'react';

interface FilePickerProps {
  label: string;
  onFiles: (files: File[]) => void;
  disabled?: boolean | undefined;
  accept?: string | undefined;
  multiple?: boolean | undefined;
  /** A drop zone rather than a small button. */
  zone?: boolean | undefined;
}

/** Picks files from the computer, by click or by dropping them on the zone. */
export function FilePicker({ label, onFiles, disabled, accept, multiple = true, zone }: FilePickerProps) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const picker = (
    <input
      ref={input}
      type="file"
      hidden
      multiple={multiple}
      accept={accept}
      onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        if (files.length) onFiles(files);
        e.target.value = '';
      }}
    />
  );
  if (!zone) {
    return (
      <>
        {picker}
        <Button size="sm" variant="secondary" appearance="outline" disabled={disabled} onClick={() => input.current?.click()}>
          {label}
        </Button>
      </>
    );
  }
  return (
    <Box
      onDragOver={(e) => {
        if (disabled) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (disabled) return;
        const files = [...e.dataTransfer.files];
        if (files.length) onFiles(files);
      }}
      sx={{ border: '1px dashed', borderColor: over ? 'primary.main' : 'divider', borderRadius: 1, p: 2, textAlign: 'center' }}
    >
      {picker}
      <Button variant="secondary" appearance="text" startIcon={<UploadSimpleIcon />} disabled={disabled} onClick={() => input.current?.click()}>
        {label}
      </Button>
      <Typography variant="caption" color="text.secondary" component="p">
        or drop files here
      </Typography>
    </Box>
  );
}
