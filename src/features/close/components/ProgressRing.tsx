import { Box, CircularProgress, Stack, Typography } from '@neofloai/atoms';

/** A determinate ring with the percentage and a caption in its middle. */
export function ProgressRing({ value, caption, size = 120, color = 'primary' }: { value: number; caption?: string; size?: number; color?: 'primary' | 'success' }) {
  return (
    <Box sx={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <CircularProgress variant="determinate" value={value} size={size} thickness={4} enableTrackSlot color={color} />
      <Stack sx={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
        <Typography variant="h5">{`${Math.round(value)}%`}</Typography>
        {caption && (
          <Typography variant="caption" color="text.secondary">
            {caption}
          </Typography>
        )}
      </Stack>
    </Box>
  );
}
