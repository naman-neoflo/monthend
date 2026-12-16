import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Grid,
  Link,
  Stack,
  TextField,
  Typography,
} from "@neofloai/atoms";
import { surface } from "@neofloai/atoms/tokens";
import { useState } from "react";
import type { ReactNode } from "react";
import { Link as RouterLink } from "react-router";

import { paths } from "@/shared/config/paths";
import { formatBytes } from "@/shared/lib/download";
import { modeColor } from "@/shared/lib/modeColor";
import { dayLabel, formatLong, formatShort } from "@/shared/lib/workday";

import {
  folderFor,
  setTaskField,
  signTaskAsPreparer,
  signTaskAsReviewer,
  submitForReview,
} from "../model/actions";
import {
  canReview,
  canWork,
  isController,
  rolesOf,
  shortName,
} from "../model/people";
import { TASK_STATUS_LABEL, isDone } from "../model/status";
import { useClosure } from "../state/useClosure";
import { CommentThread } from "./CommentThread";
import { FilePicker } from "./FilePicker";
import { Panel } from "./Panel";
import { ReassignDialog } from "./ReassignDialog";
import { Screen } from "./Screen";
import { StepsTable } from "./StepsTable";
import { TONE_SX } from "./tones";
import { useEvidence } from "./useEvidence";
import { useRun } from "./useRun";

function kind(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") return "PDF";
  if (ext === "zip") return "ZIP bundle";
  if (ext === "xlsx" || ext === "xls" || ext === "csv") return "Excel";
  if (ext === "docx" || ext === "doc") return "Word";
  return ext.toUpperCase() || "File";
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box>
      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ textTransform: "uppercase", letterSpacing: 0.5 }}
      >
        {label}
      </Typography>
      <Typography variant="body1" component="div">
        {children}
      </Typography>
    </Box>
  );
}

/** Screen 3: one task — its facts, steps, evidence, sign-off and comments. */
export function TaskDetailScreen({ taskRef }: { taskRef: string }) {
  const { state, period, views, allViews, user, locked } = useClosure();
  const run = useRun();
  const { upload, open } = useEvidence();
  const [reassign, setReassign] = useState(false);
  const view = views.find((v) => v.task.ref === taskRef);
  const [notes, setNotes] = useState(view?.task.comments ?? "");
  const [notesFor, setNotesFor] = useState(taskRef);
  if (notesFor !== taskRef) {
    setNotesFor(taskRef);
    setNotes(view?.task.comments ?? "");
  }

  if (!view) {
    return (
      <Screen title={allViews.some((v) => v.task.ref === taskRef) ? 'Not in your work' : 'Task not found'}>
        <Alert
          severity="warning"
          title={allViews.some((v) => v.task.ref === taskRef) ? `Task ${taskRef} is not assigned to ${user?.name ?? 'you'}` : `There is no task ${taskRef} in this period`}
          action={
            <Link component={RouterLink} to={paths.checklist}>
              Close checklist
            </Link>
          }
        >
          It may be quarter-end only, or removed from the template.
        </Alert>
      </Screen>
    );
  }

  const { task, steps } = view;
  const phase = state.phases.find((p) => p.number === task.phase);
  const [primaryRole = task.owner, backupRole] = rolesOf(task.owner);
  const roleOf = (id: string) =>
    state.users.find((u) => u.id === id)?.title ?? "";
  const openSteps = steps.filter((s) => !isDone(s.status)).length;
  const worker = !locked && canWork(user, task);
  const evidence = period.evidence.filter(
    (e) =>
      (e.linkedType === "step" && steps.some((s) => s.ref === e.linkedId)) ||
      (e.linkedType === "task" && e.linkedId === task.ref),
  );
  const folder = folderFor(period, task.area, state.company.evidenceRootPath);
  const reviewerBlock = !task.preparerSignedBy
    ? "Waiting for the preparer"
    : task.preparerSignedBy === user?.id
      ? "You signed as preparer"
      : !canReview(user)
        ? "Reviewers only"
        : "";

  return (
    <Screen
      eyebrow={
        <>
          <Link component={RouterLink} to={paths.checklist}>
            Close checklist
          </Link>
          {` / ${phase ? `${phase.number}. ${phase.name}` : ""} / ${task.ref}`}
          <br />
          {`Task ${task.ref} · ${task.area}`}
        </>
      }
      title={task.name}
      actions={
        <>
          <Button
            variant="secondary"
            appearance="outline"
            disabled={
              locked || !(isController(user) || user?.id === task.ownerId)
            }
            onClick={() => setReassign(true)}
          >
            Reassign
          </Button>
          <Button
            disabled={
              locked ||
              !task.preparerSignedBy ||
              Boolean(task.submittedAt) ||
              !worker
            }
            onClick={() =>
              run(
                `${task.ref} sent to ${shortName(state.users, task.reviewerId)} for review.`,
                submitForReview,
                task.ref,
              )
            }
          >
            {task.submittedAt && !task.reviewerSignedBy
              ? "Submitted for review"
              : "Submit for review"}
          </Button>
        </>
      }
    >
      <Card component="section">
        <CardContent>
          <Grid container spacing={2}>
            <Grid size={{ xs: 6, md: 2 }}>
              <Fact label="Status">
                <Box
                  component="span"
                  sx={view.overdue ? TONE_SX.warning : undefined}
                >
                  {`${view.overdue ? "Overdue" : TASK_STATUS_LABEL[view.status]} · ${view.done} of ${view.total} steps`}
                </Box>
              </Fact>
            </Grid>
            <Grid size={{ xs: 6, md: 2 }}>
              <Fact label="Owner">{`${shortName(state.users, task.ownerId)} · ${primaryRole}`}</Fact>
            </Grid>
            <Grid size={{ xs: 6, md: 2 }}>
              <Fact label="Backup">{`${shortName(state.users, task.backupId)} · ${backupRole ?? roleOf(task.backupId)}`}</Fact>
            </Grid>
            <Grid size={{ xs: 6, md: 1 }}>
              <Fact label="Close day">{dayLabel(task.closeDay)}</Fact>
            </Grid>
            <Grid size={{ xs: 6, md: 2 }}>
              <Fact label="Due date">
                <Box
                  component="span"
                  sx={view.overdue ? TONE_SX.warning : undefined}
                >
                  {formatLong(view.due)}
                </Box>
              </Fact>
            </Grid>
            <Grid size={{ xs: 6, md: 1.5 }}>
              <Fact label="US GAAP / reference">{task.gaap || "—"}</Fact>
            </Grid>
            <Grid size={{ xs: 6, md: 1.5 }}>
              <Fact label="Reviewer">{`${shortName(state.users, task.reviewerId)} · ${roleOf(task.reviewerId)}`}</Fact>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <Panel
        title="Process steps"
        action={
          <Typography variant="body2" color="text.secondary">
            Set each step, or mark N/A with a reason
          </Typography>
        }
        flush
      >
        <StepsTable view={view} />
        <CardContent>
          <TextField
            label="Evidence / workpaper ref & comments"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => {
              if (notes !== task.comments)
                run("Saved.", setTaskField, task.ref, "comments", notes);
            }}
            disabled={!worker}
            multiline
            minRows={2}
            fullWidth
          />
          <Typography variant="caption" color="text.secondary">
            {`Saved to ${folder} · every change is written to the audit trail`}
          </Typography>
        </CardContent>
      </Panel>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 4 }}>
          <Card component="section">
            <CardHeader title="Sign-off" />
            <CardContent>
              <Stack sx={{ gap: 1.5 }}>
                <Box
                  sx={{
                    p: 1.5,
                    borderRadius: 1,
                    bgcolor: modeColor(surface.layers.card2),
                  }}
                >
                  <Typography variant="body2" color="text.secondary">
                    Preparer
                  </Typography>
                  <Typography variant="body1">
                    {task.preparerSignedBy
                      ? `${shortName(state.users, task.preparerSignedBy)} · ${formatShort(task.preparerSignedAt ?? "")}`
                      : shortName(state.users, task.ownerId)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {task.preparerSignedBy
                      ? "Signed"
                      : "Signs once every step is Complete or N/A"}
                  </Typography>
                </Box>
                <Box
                  sx={{
                    p: 1.5,
                    borderRadius: 1,
                    bgcolor: modeColor(surface.layers.card2),
                  }}
                >
                  <Typography variant="body2" color="text.secondary">
                    Reviewer
                  </Typography>
                  <Typography variant="body1">
                    {task.reviewerSignedBy
                      ? `${shortName(state.users, task.reviewerSignedBy)} · ${formatShort(task.reviewerSignedAt ?? "")}`
                      : `${shortName(state.users, task.reviewerId)} · ${roleOf(task.reviewerId)}`}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {task.reviewerSignedBy
                      ? "Signed"
                      : "Must be a different person from the preparer"}
                  </Typography>
                </Box>
                {!task.preparerSignedBy ? (
                  <Button
                    fullWidth
                    disabled={locked || openSteps > 0 || !worker}
                    onClick={() =>
                      run(
                        `${task.ref} signed as preparer.`,
                        signTaskAsPreparer,
                        task.ref,
                      )
                    }
                  >
                    {openSteps > 0
                      ? `Sign off as preparer · ${openSteps} step${openSteps === 1 ? "" : "s"} open`
                      : "Sign off as preparer"}
                  </Button>
                ) : !task.reviewerSignedBy ? (
                  <Button
                    fullWidth
                    disabled={locked || reviewerBlock !== ""}
                    onClick={() =>
                      run(
                        `${task.ref} signed as reviewer.`,
                        signTaskAsReviewer,
                        task.ref,
                      )
                    }
                  >
                    {reviewerBlock
                      ? `Sign off as reviewer · ${reviewerBlock}`
                      : "Sign off as reviewer"}
                  </Button>
                ) : (
                  <Alert severity="success">Prepared and reviewed.</Alert>
                )}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <Card component="section">
            <CardHeader title={`Evidence (${evidence.length})`} />
            <CardContent>
              <Stack sx={{ gap: 1.5 }}>
                {evidence.map((e) => (
                  <Box key={e.id}>
                    <Link
                      component="button"
                      type="button"
                      onClick={() => open(e)}
                    >
                      {e.fileName}
                    </Link>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                    >{`${kind(e.fileName)} · ${formatBytes(e.size)} · ${shortName(state.users, e.uploadedBy)} · ${e.linkedType === "step" ? `step ${e.linkedId}` : "task"}`}</Typography>
                  </Box>
                ))}
                <FilePicker
                  zone
                  label="Upload files"
                  disabled={!worker}
                  onFiles={(fs) => upload("task", task.ref, fs)}
                />
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <Panel title="Comments">
            <CommentThread linkedType="task" linkedId={task.ref} />
          </Panel>
        </Grid>
      </Grid>
      {reassign && (
        <ReassignDialog
          task={task}
          open={reassign}
          onClose={() => setReassign(false)}
        />
      )}
    </Screen>
  );
}
