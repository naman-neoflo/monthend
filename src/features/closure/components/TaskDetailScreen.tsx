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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tag,
  TextField,
  Typography,
} from "@neofloai/atoms";
import { surface } from "@neofloai/atoms/tokens";
import { useState } from "react";
import type { ReactNode } from "react";
import { Link as RouterLink } from "react-router";

import { pathTo, paths } from "@/shared/config/paths";
import { formatBytes } from "@/shared/lib/download";
import { modeColor } from "@/shared/lib/modeColor";
import { dayLabel, formatLong, formatShort } from "@/shared/lib/workday";

import {
  folderFor,
  returnTask,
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
import { DONE_RULE_LABEL, waitingMessage } from "../model/handoff";
import { TASK_STATUS_LABEL, isDone } from "../model/status";
import type { TaskView } from "../model/status";
import { confirmRechecked, setManualDate, startAnyway } from "../model/workflow";
import { useClosure } from "../state/useClosure";
import { CommentThread } from "./CommentThread";
import { HandoffTag } from "./HandoffTag";
import { ReasonDialog } from "./ReasonDialog";
import { TaskStatusTag } from "./TaskStatusTag";
import { usePublishedChange } from "./usePublishedChange";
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

/** Waits for / Feeds into: each linked task with its owner, status and due date. */
function LinkTable({ rows, empty }: { rows: { view: TaskView; note?: string | undefined }[]; empty: string }) {
  const { state } = useClosure();
  if (rows.length === 0)
    return (
      <CardContent>
        <Typography variant="body2" color="text.secondary">
          {empty}
        </Typography>
      </CardContent>
    );
  return (
    <TableContainer sx={{ maxHeight: 320 }}>
      <Table size="sm">
        <TableHead>
          <TableRow>
            <TableCell>Task</TableCell>
            <TableCell>Owner</TableCell>
            <TableCell>Due</TableCell>
            <TableCell>Status</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map(({ view: v, note }) => (
            <TableRow key={v.task.ref}>
              <TableCell sx={{ whiteSpace: "normal" }} secondary={note}>
                <Link component={RouterLink} to={pathTo(paths.task, { ref: v.task.ref })}>
                  {`${v.task.ref} ${v.task.name}`}
                </Link>
              </TableCell>
              <TableCell>{shortName(state.users, v.task.ownerId)}</TableCell>
              <TableCell>
                <Box component="span" sx={v.overdue ? TONE_SX.warning : undefined}>
                  {formatShort(v.due)}
                </Box>
              </TableCell>
              <TableCell>
                <TaskStatusTag status={v.status} overdue={v.overdue} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

/** Screen 3: one task — its facts, steps, evidence, sign-off and comments. */
export function TaskDetailScreen({ taskRef }: { taskRef: string }) {
  const { state, period, views, allViews, user, locked, simulate } = useClosure();
  const run = useRun();
  const guard = usePublishedChange();
  const [dialog, setDialog] = useState<"start" | "date" | "return" | null>(null);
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
  const handoff = view.handoff;
  const byRef = new Map(allViews.map((v) => [v.task.ref, v]));
  const waitsFor = handoff.waitsFor.flatMap((d) => {
    const v = byRef.get(d.predecessorRef);
    return v ? [{ view: v, note: d.doneRule === "reviewed" ? `Needs: ${DONE_RULE_LABEL.reviewed}` : undefined }] : [];
  });
  const feeds = handoff.feeds.flatMap((r) => {
    const v = byRef.get(r);
    return v ? [{ view: v }] : [];
  });
  const changedBy = task.inputChanged;
  const changedTask = changedBy ? byRef.get(changedBy.predecessorRef)?.task : undefined;
  const admin = isController(user) && !locked;
  const isReviewer = user?.id === task.reviewerId || isController(user);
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
          <HandoffTag handoff={handoff} />
          {admin && handoff.state === "waiting" && (
            <Button variant="secondary" appearance="outline" onClick={() => setDialog("start")}>
              Start anyway
            </Button>
          )}
          {admin && (
            <Button variant="secondary" appearance="outline" onClick={() => setDialog("date")}>
              {task.dueManual ? "Change due date" : "Set due date"}
            </Button>
          )}
          {!locked && isReviewer && task.submittedAt && !task.reviewerSignedBy && (
            <Button variant="secondary" appearance="outline" onClick={() => setDialog("return")}>
              Return to preparer
            </Button>
          )}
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
      {changedBy && (
        <Alert
          severity="warning"
          title="Input changed after start"
          action={
            worker ? (
              <Button size="sm" variant="secondary" appearance="outline" onClick={() => run(`${task.ref} marked rechecked.`, confirmRechecked, task.ref)}>
                I have rechecked it
              </Button>
            ) : undefined
          }
        >
          {`${changedTask ? `${changedTask.ref} ${changedTask.name}` : changedBy.predecessorRef} was reopened by ${shortName(state.users, changedBy.by)} on ${formatShort(changedBy.at.slice(0, 10))} after work here began. Recheck this task against the new figures.`}
        </Alert>
      )}
      {handoff.state === "waiting" && (
        <Alert severity="info" title={waitingMessage(handoff.open)}>
          {`Steps can start once ${handoff.open.length === 1 ? "that task is" : "those tasks are"} Complete. You can still mark a step N/A.${isController(user) ? " As Controller you can Start anyway, with a reason." : ""}`}
        </Alert>
      )}
      {handoff.state === "started_early" && (
        <Alert severity="warning" title="Started early">
          {`${waitingMessage(handoff.open)}.${task.overrideReason ? ` Started anyway: ${task.overrideReason}.` : " Work began before the inputs were done."}`}
        </Alert>
      )}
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
                {task.dueManual && (
                  <Box>
                    <Tag size="sm" variant="information" label="Manual date" />
                  </Box>
                )}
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

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Panel title={`Waits for (${waitsFor.length})`} subheader={handoff.open.length ? `${handoff.open.length} not done yet` : "Every input is done"} flush>
            <LinkTable rows={waitsFor} empty="Starts on its own: it waits for no other task." />
          </Panel>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <Panel title={`Feeds into (${feeds.length})`} subheader="These tasks wait for this one" flush>
            <LinkTable rows={feeds} empty="No task waits for this one." />
          </Panel>
        </Grid>
      </Grid>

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
      {dialog === "start" && (
        <ReasonDialog
          title={`Start ${task.ref} anyway`}
          subtitle={`${waitingMessage(handoff.open)}. The owner is told and the audit log records it.`}
          confirmLabel="Start anyway"
          placeholder="e.g. Estimate needed for board pack"
          onClose={() => setDialog(null)}
          onConfirm={(reason) => {
            if (run(`${task.ref} can start early.`, startAnyway, task.ref, reason)) setDialog(null);
          }}
        />
      )}
      {dialog === "date" && (
        <ReasonDialog
          title={`Due date for ${task.ref}`}
          subtitle="A manual date stays put when holidays or month-end change."
          confirmLabel="Set date"
          date={view.due}
          onClose={() => setDialog(null)}
          onClear={
            task.dueManual
              ? (reason) =>
                  guard.request(simulate(setManualDate, task.ref, null, reason), (why) => {
                    const done = run("Back to the calculated date.", setManualDate, task.ref, null, why || reason);
                    if (done) setDialog(null);
                    return done;
                  })
              : undefined
          }
          onConfirm={(reason, date) =>
            guard.request(simulate(setManualDate, task.ref, date, reason), (why) => {
              const done = run(`${task.ref} now due ${formatShort(date)}.`, setManualDate, task.ref, date, why || reason);
              if (done) setDialog(null);
              return done;
            })
          }
        />
      )}
      {dialog === "return" && (
        <ReasonDialog
          title={`Return ${task.ref} to the preparer`}
          subtitle="The preparer sign-off is cleared and they are told what to fix."
          confirmLabel="Return"
          reasonLabel="What needs fixing"
          onClose={() => setDialog(null)}
          onConfirm={(reason) => {
            if (run(`${task.ref} returned.`, returnTask, task.ref, reason)) setDialog(null);
          }}
        />
      )}
      {guard.dialog}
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
