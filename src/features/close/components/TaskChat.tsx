import { Box, Button, Card, CardContent, CardHeader, IconButton, Stack, Tag, TextField, Typography, useSnackbar } from '@neofloai/atoms';
import { FileIcon, PaperclipIcon, PaperPlaneRightIcon } from '@neofloai/atoms/icons';
import { surface } from '@neofloai/atoms/tokens';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { sha256Hex } from '@/shared/lib/hash';
import { modeColor } from '@/shared/lib/modeColor';

import { postMessage } from '../model/actions';
import { stamp } from '../model/calendar';
import { nameOf, teamName } from '../model/close';
import type { CloseTask } from '../model/types';
import { useClose } from '../state/useClose';

/** Highlights @mentions in a message. */
function Body({ text }: { text: string }) {
  const nodes: ReactNode[] = [];
  let offset = 0;
  for (const p of text.split(/(@[A-Za-z&.]+)/g)) {
    nodes.push(
      p.startsWith('@') ? (
        <Box key={offset} component="span" sx={{ color: 'primary.main', fontWeight: 600 }}>
          {p}
        </Box>
      ) : (
        p
      ),
    );
    offset += p.length;
  }
  return <Typography variant="body2">{nodes}</Typography>;
}

/**
 * Team chat on one account. Mention a team (@Treasury) or a person (@Rahul)
 * and they are notified; files posted here stay on the task and go into
 * the evidence pack.
 */
export function TaskChat({ task, autoFocus }: { task: CloseTask; autoFocus?: boolean }) {
  const { state, user, run } = useClose();
  const { error, success } = useSnackbar();
  const [text, setText] = useState('');
  const [file, setFile] = useState<{ name: string; size: number; sha256: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const teams = [...new Set([task.team, ...task.messages.flatMap((m) => m.mentions.filter((x) => state.teams.some((t) => t.id === x)))])];
  const send = () => {
    const r = run((s, u) => postMessage(s, u, task.id, text, file ?? undefined));
    if (r.ok) {
      setText('');
      setFile(null);
      success('Message posted. Mentioned people were notified.');
    } else error(r.error);
  };
  return (
    <Card component="section" sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <CardHeader title="Team chat" action={<Typography variant="body2" color="text.secondary">{teams.map((t) => state.teams.find((x) => x.id === t)?.name ?? teamName(state, task.team)).join(' · ')}</Typography>} />
      <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Stack spacing={1.5} sx={{ flex: 1, overflowY: 'auto', maxHeight: 480 }}>
          {task.messages.length === 0 && (
            <Typography variant="body2" color="text.secondary">
              No messages yet. Mention a team, for example @Treasury, to ask them something about this account.
            </Typography>
          )}
          {task.messages.map((m) => (
            <Box key={m.id} sx={{ p: 1.5, borderRadius: 2, bgcolor: modeColor(m.userId === user.id ? surface.primary.subtle : surface.layers.card2), ml: m.userId === user.id ? 3 : 0, mr: m.userId === user.id ? 0 : 3 }}>
              <Typography variant="caption" color="text.secondary">{`${nameOf(state, m.userId)} · ${stamp(m.at)}`}</Typography>
              <Body text={m.body} />
              {m.attachment && <Tag size="sm" variant="secondary" icon={<FileIcon />} label={m.attachment.name} sx={{ mt: 0.5 }} />}
            </Box>
          ))}
        </Stack>
        {file && <Tag variant="secondary" icon={<FileIcon />} label={`${file.name} attached`} />}
        <Stack
          component="form"
          direction="row"
          spacing={1}
          sx={{ alignItems: 'center' }}
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <TextField placeholder="Message, or @mention a team" value={text} onChange={(e) => setText(e.target.value)} fullWidth autoFocus={autoFocus} />
          <input
            ref={input}
            type="file"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              void sha256Hex(f).then((h) => setFile({ name: f.name, size: f.size, sha256: h }));
            }}
          />
          <IconButton variant="secondary" appearance="text" aria-label="Attach a file" onClick={() => input.current?.click()}>
            <PaperclipIcon />
          </IconButton>
          <Button type="submit" aria-label="Send" startIcon={<PaperPlaneRightIcon />}>
            Send
          </Button>
        </Stack>
      </CardContent>
    </Card>
  );
}
