import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Grid, Link, Stack, TextField, Typography } from '@neofloai/atoms';
import { useState } from 'react';

import { formatBytes } from '@/shared/lib/download';
import { formatShort } from '@/shared/lib/workday';

import { setOpenItems, setSupportBalance, signRecAsPreparer, signRecAsReviewer } from '../model/actions';
import { formatAmount, formatMoney, parseAmount } from '../model/money';
import { canPrepareRecs, canReview, shortName } from '../model/people';
import { difference, recStatus } from '../model/status';
import { useClosure } from '../state/useClosure';
import { Amount } from './Amount';
import { CommentThread } from './CommentThread';
import { FilePicker } from './FilePicker';
import { RecStatusTag } from './RecStatusTag';
import { useEvidence } from './useEvidence';
import { useRun } from './useRun';

/** One account's reconciliation: support balance, open items, sign-off, support files and comments. */
export function RecDialog({ account, onClose }: { account: string; onClose: () => void }) {
  const { state, period, user, locked } = useClosure();
  const run = useRun();
  const { upload, open } = useEvidence();
  const rec = period.recs.find((r) => r.accountNumber === account);
  const acct = state.accounts.find((a) => a.number === account);
  const [support, setSupport] = useState(rec?.supportBalance === null || rec?.supportBalance === undefined ? '' : formatAmount(rec.supportBalance));
  const [items, setItems] = useState(rec?.openItems ?? '');
  if (!rec || !acct) return null;
  const threshold = state.company.materialityThreshold;
  const status = recStatus(rec, threshold);
  const diff = difference(rec);
  const preparer = !locked && canPrepareRecs(user);
  const parsed = parseAmount(support);
  const files = period.evidence.filter((e) => e.linkedType === 'rec' && e.linkedId === account);
  const reviewBlock = !rec.preparerId ? 'Preparer has not signed' : rec.preparerId === user?.id ? 'You prepared it' : !canReview(user) ? 'Reviewers only' : '';

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle onClose={onClose} subtitle={`${acct.category} · support: ${acct.source}`}>{`${acct.number} ${acct.name}`}</DialogTitle>
      <DialogContent>
        <Stack sx={{ gap: 2.5 }}>
          <Grid container spacing={2} sx={{ alignItems: 'flex-end' }}>
            <Grid size={{ xs: 6, md: 3 }}>
              <Typography variant="body2" color="text.secondary">
                GL balance
              </Typography>
              <Typography variant="h5" component="p">
                <Amount value={rec.glBalance} />
              </Typography>
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <TextField
                label="Support balance"
                value={support}
                onChange={(e) => setSupport(e.target.value)}
                onBlur={() => {
                  const next = support.trim() === '' ? null : parsed;
                  if (support.trim() !== '' && parsed === null) return;
                  if (next !== rec.supportBalance) run(`Support balance saved for ${account}.`, setSupportBalance, account, next);
                  if (next !== null) setSupport(formatAmount(next));
                }}
                disabled={!preparer}
                placeholder="(1,234.00) for a credit"
                fullWidth
                {...(support.trim() !== '' && parsed === null ? { status: 'error' as const, helperText: 'Not a number' } : {})}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Typography variant="body2" color="text.secondary">
                Difference (GL − support)
              </Typography>
              <Typography variant="h5" component="p">
                <Amount value={diff} tone={status === 'difference' ? 'warning' : undefined} />
              </Typography>
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Typography variant="body2" color="text.secondary">
                Status
              </Typography>
              <RecStatusTag status={status} />
            </Grid>
          </Grid>
          {status === 'difference' && (
            <Alert severity="warning" title={`Difference above the ${formatMoney(threshold)} threshold`}>
              Explain it in open items and correct the GL or the support before signing.
            </Alert>
          )}
          <TextField
            label="Open items and comments"
            value={items}
            onChange={(e) => setItems(e.target.value)}
            onBlur={() => {
              if (items !== rec.openItems) run('Open items saved.', setOpenItems, account, items);
            }}
            disabled={!preparer}
            multiline
            minRows={2}
            fullWidth
          />
          <Stack direction={{ xs: 'column', md: 'row' }} sx={{ gap: 2 }}>
            <Box sx={{ flex: 1 }}>
              <Typography variant="body2" color="text.secondary">
                Preparer
              </Typography>
              <Typography variant="body1">{rec.preparerId ? `${shortName(state.users, rec.preparerId)} · ${formatShort(rec.datePrepared ?? '')}` : rec.ownerId ? `${shortName(state.users, rec.ownerId)} · not signed` : 'Not signed'}</Typography>
              {!rec.preparerId && (
                <Button size="sm" sx={{ mt: 1 }} disabled={!preparer || rec.supportBalance === null || status === 'difference'} onClick={() => run(`${account} signed as preparer.`, signRecAsPreparer, account)}>
                  Sign as preparer
                </Button>
              )}
            </Box>
            <Box sx={{ flex: 1 }}>
              <Typography variant="body2" color="text.secondary">
                Reviewer
              </Typography>
              <Typography variant="body1">{rec.reviewerId ? `${shortName(state.users, rec.reviewerId)} · ${formatShort(rec.dateReviewed ?? '')}` : 'Not signed'}</Typography>
              {!rec.reviewerId && (
                <Button size="sm" sx={{ mt: 1 }} disabled={locked || reviewBlock !== ''} onClick={() => run(`${account} reviewed.`, signRecAsReviewer, account)}>
                  {reviewBlock ? `Sign as reviewer · ${reviewBlock}` : 'Sign as reviewer'}
                </Button>
              )}
            </Box>
          </Stack>
          <Divider />
          <Box>
            <Typography variant="h6" component="h3" sx={{ mb: 1 }}>{`Support files (${files.length})`}</Typography>
            <Stack sx={{ gap: 1 }}>
              {files.map((f) => (
                <Box key={f.id}>
                  <Link component="button" type="button" onClick={() => open(f)}>
                    {f.fileName}
                  </Link>
                  <Typography variant="caption" color="text.secondary" component="p">{`${formatBytes(f.size)} · ${shortName(state.users, f.uploadedBy)} · ${f.storagePath}`}</Typography>
                </Box>
              ))}
              <FilePicker zone label="Upload support" disabled={!preparer} onFiles={(fs) => upload('rec', account, fs)} />
            </Stack>
          </Box>
          <Divider />
          <Box>
            <Typography variant="h6" component="h3" sx={{ mb: 1 }}>
              Comments
            </Typography>
            <CommentThread linkedType="rec" linkedId={account} />
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="text" onClick={onClose}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
