import { Box, Button, Stack, TextField, Typography } from '@neofloai/atoms';
import { surface } from '@neofloai/atoms/tokens';
import { useState } from 'react';

import { modeColor } from '@/shared/lib/modeColor';
import { formatShort } from '@/shared/lib/workday';

import { addComment } from '../model/actions';
import { shortName } from '../model/people';
import type { LinkedType } from '../model/types';
import { useClosure } from '../state/useClosure';
import { useRun } from './useRun';

function time(at: string): string {
  const [h = 0, m = 0] = at.slice(11, 16).split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Comments on a task or account. @First, @First.Last or @Last mentions notify that person. */
export function CommentThread({ linkedType, linkedId }: { linkedType: LinkedType; linkedId: string }) {
  const { state, period, user, locked } = useClosure();
  const run = useRun();
  const [text, setText] = useState('');
  const items = period.comments.filter((c) => c.linkedType === linkedType && c.linkedId === linkedId);
  const can = !locked && user?.role !== 'Viewer';
  const post = () => {
    if (run('Comment posted.', addComment, linkedType, linkedId, text)) setText('');
  };
  return (
    <Stack sx={{ gap: 1.5 }}>
      {items.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          No comments yet.
        </Typography>
      )}
      {items.map((c) => (
        <Box key={c.id} sx={{ p: 1.5, borderRadius: 1, bgcolor: modeColor(surface.layers.card2) }}>
          <Typography variant="body2">
            <b>{shortName(state.users, c.userId)}</b>
            <Box component="span" sx={{ color: 'text.secondary' }}>{` · ${formatShort(c.createdAt.slice(0, 10))}, ${time(c.createdAt)}`}</Box>
          </Typography>
          <Typography variant="body2">{c.text}</Typography>
        </Box>
      ))}
      {can && (
        <Stack
          component="form"
          sx={{ gap: 1 }}
          onSubmit={(e) => {
            e.preventDefault();
            post();
          }}
        >
          <TextField label="Add a comment" placeholder="Write a comment, @mention a reviewer" value={text} onChange={(e) => setText(e.target.value)} multiline minRows={2} fullWidth />
          <Box>
            <Button type="submit" size="sm" disabled={!text.trim()}>
              Post comment
            </Button>
          </Box>
        </Stack>
      )}
    </Stack>
  );
}
