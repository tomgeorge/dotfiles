---
name: neon-dispatch
description: Run helper agents (pi on Gemini 4 Neon through Vertex AI, or on a Codex GPT model) as tabs in a Rex session and hand them hard tasks from this session - start a helper with its own workspace and standing brief, write a task file, dispatch it, wait for it to finish without polling the screen, check every finding before acting on it, and close the helpers when nothing is queued. Scale up to several helpers for independent hard tasks, and down to zero. Use when asked to /neon-dispatch, use neon or Gemini or Codex as a helper, get a second model's read, dispatch this to neon, spin up workers, parallelize with helpers, fan out hard tasks, scale the helpers up or down, or scale them to zero.
user-invocable: true
allowed-tools:
- Bash(rex ls:*)
- Bash(rex new:*)
- Bash(rex run:*)
- Bash(rex send:*)
- Bash(rex send-key:*)
- Bash(rex capture:*)
- Bash(rex window:*)
- Bash(rex block call:*)
- Bash(rex block close:*)
- Bash(mkdir:*)
- Bash(ls:*)
- Bash(cat:*)
- Read
- Write
---

# /neon-dispatch - helper agents in Rex, from zero to many and back

Adapted from Josh Dolitsky's neon-dispatch. His version runs `neon` (Antigravity's `agy`) under
his `wsd` supervisor. This one needs neither: the helper is `pi`, and Rex does the supervising.
Rex starts, addresses, reads, and closes the helpers, and pi reports its state to Rex
(idle, working, blocked, done, failed), so there is no screen-scraping to tell whether a helper
is busy.

A helper is one interactive `pi` in a tab of the Rex session `helpers`, with a workspace of its
own. This session stays the lead: it writes the tasks, checks the results, and is the only one
that commits, pushes, or posts. The helpers read, build, run, and report.

Arguments are optional: `/neon-dispatch <what to hand off>` dispatches that;
`/neon-dispatch status` lists the helpers; `/neon-dispatch down` closes the idle ones (scale to
zero); `/neon-dispatch up N` allows up to N at once. With no argument, look at the work in hand
and decide what, if anything, is worth a helper.

## When a helper is worth it

Hand off a task when all of these hold:

- It is hard and takes minutes, not seconds: a bug hunt, an adversarial review of a change, a
  ground-truth experiment on a real runtime, a rig that needs building, a second design.
- It is independent: it can run while this session does something else, in a copy.
- A second model's read adds something. Give it the code and the question, never the answer
  this session already believes. A helper handed a conclusion returns it confirmed.

Do not hand off a lookup, a one-line fix, anything that needs my credentials, or anything that
pushes or posts. One helper per independent task. The limit on helpers is how many reports this
session can check properly, not how many tabs the machine can hold. Three is plenty.

## Models

| Model | `--model` | Use it for |
| --- | --- | --- |
| Gemini 4 Neon (default) | `google-vertex/gemini-4-neon` | A read from outside the Claude family. Billed to a Google Cloud project. |
| Codex | `openai-codex/gpt-6.1-sol` | A third opinion, or when Vertex AI is down. Uses my ChatGPT sign-in in pi. |

For two independent reads of the same change, start one helper on each model.

## 1. Look at what is running

```sh
rex window ls -s helpers --json | jq -r '.windows[].layers[].blocks[] | .label'
rex block call -s helpers -b NAME program_status | jq -r '.records[0].state'
```

If `helpers` does not exist, nothing is running. Name helpers `<project>-worker`,
`<project>-worker-2`, and so on. Each one is a block whose label is that name; pass it as
`-s helpers -b NAME` to every `rex` command. Never touch a block this skill did not start.

## 2. Start a helper (scale up)

Each helper gets a workspace outside every checkout:

```sh
W=~/work/<project>-worker          # -2, -3 for more
mkdir -p $W/tasks $W/reports $W/scratch $W/src $W/.gh
```

Put a copy of the code it needs under `$W/src`
(`git -C <checkout> archive <ref> <path> | tar -x -C $W/src`). Use a copy, not a checkout I
work in: the helper builds and runs things there.

Write `$W/WORKER.md`, the standing brief. Keep these rules in it:

```markdown
# <project>-worker: standing brief

You are a helper. Another agent dispatches tasks to you by typing into this session. Each task
is a file under `tasks/`. Do the task, write the result to the file it names under `reports/`,
and finish your reply with the single line `DONE <report path>`.

Rules, always:
- Work only inside this directory. `src/` is yours to build and test in. New files go in
  `scratch/`.
- Never commit, push, open or comment on a pull request, or post to GitHub, Linear, or Slack.
- Nothing about this work leaves the machine: no web posts, no public registries, no public
  signing services. Looking things up on the web is fine.
- Do not touch any Rex session, tab, or pane, including your own.
- Do not ask questions. Take the choice you would recommend and say so in the report.
- Reports: plain short sentences. For each finding give file:line, the input or state that
  triggers it, what happens, and what should happen. Give the command that shows it and its
  output. Say what you ran and what you only read. Mark anything you are unsure of. No praise,
  no padding. If you find nothing, say so and list what you checked.
```

Add a paragraph on what the project is and where its code sits in `src/`.

Start it. The first helper creates the `helpers` session; later ones open a tab in it:

```sh
NAME=<project>-worker
MODEL=google-vertex/gemini-4-neon     # or openai-codex/gpt-6.1-sol
PROJECT=${NEON_PROJECT:-$(gcloud config get project)}
HELPER=(env GH_CONFIG_DIR=$W/.gh GIT_TERMINAL_PROMPT=0
  GOOGLE_CLOUD_PROJECT=$PROJECT GOOGLE_CLOUD_LOCATION=global
  pi --no-mcp --model $MODEL)

if rex ls | grep -q '^helpers '; then
  rex run -s helpers -c $W --label $NAME --focus=false --json -- "${HELPER[@]}"
else
  rex new helpers -c $W --window $NAME --json -- "${HELPER[@]}"
  # rex new labels the window, not the block; label the block so -b NAME finds it.
  rex block rename -s helpers "$(rex window ls -s helpers --json | jq -r '.windows[0].layers[0].blocks[0].block_id')" $NAME
fi
```

What the environment does:

- `GH_CONFIG_DIR` points `gh` at an empty directory, so `gh` is signed out and git's
  `gh auth git-credential` helper hands out nothing. `GIT_TERMINAL_PROMPT=0` makes a push fail
  at once instead of waiting for a username. Together they enforce the no-push rule; the brief
  alone is a request. The cost is that the helper cannot clone private repositories, so give it
  code through `src/`.
- `--no-mcp` leaves out my MCP servers, so it cannot post to Slack or Linear, and starts
  without their sign-in warnings.
- pi asks nothing before running a tool, so a helper never stops at a permission prompt.

Confirm it is up: `program_status` reads `idle`.

## 3. Write the task and dispatch it

One file per task, `$W/tasks/NNN-short-name.md`. A good task has:

- what to read first (`WORKER.md`), and that it is a review or an experiment, not a rewrite;
- the goal in two sentences, and what has already been ruled out;
- where the code is, by path;
- the specific things to try, numbered, as a start and not a full list;
- what counts as evidence: a command or a small test and its output for every finding;
- the report path, and `then print DONE`.

For a review, give it the change and the claim the change makes, and ask where the claim is
false. For an experiment, give it the rig recipe and ask for the raw output.

```sh
rex send -s helpers -b $NAME --submit "Read $W/WORKER.md, then do the task in $W/tasks/NNN-short-name.md. Take the time it needs."
rex block call -s helpers -b $NAME program_status | jq -r '.records[0].state'   # working
```

`--submit` pastes and presses Return in one write. No separate Enter is needed.

## 4. Wait without polling, and keep working

Start one waiter with `run_in_background`, then go back to this session's own work. It ends
when the helper's turn ends, which is after the report is written:

```sh
set -o pipefail
while s=$(rex block call -s helpers -b $NAME program_status | jq -er '.records[0].state'); do
  case $s in done|blocked|failed) echo "$s"; break ;; esac
  sleep 15
done || echo GONE
```

- `done`: read `$W/reports/NNN-short-name.md`. If it is missing, read the screen with
  `rex capture -s helpers -b $NAME --trim | tail -40`.
- `blocked`: read the screen. pi rarely blocks; when it does, it is usually a question it was
  told not to ask. Answer with `rex send ... --submit`, and refuse anything that pushes, posts,
  deletes, or reaches outside its workspace.
- `failed` or `GONE`: the turn errored or the tab closed. Read the screen if it is still there,
  then restart the helper (step 2) on the same workspace.

## 5. Check every finding before acting on it

A helper's report is a lead, not a result.

- Run the command it gives. Drop any finding that does not reproduce here.
- Its repro shows the symptom, not the cause. Before fixing to its explanation, check the
  explanation itself. If the claim is about what a runtime does (a container runtime, a JVM, a
  registry), check it on that runtime, not on a model of it.
- Read any patch it wrote like any other contributor's: build it, test it, turn each fix off
  and see a test fail.
- Its mistakes arrive as confidently as its findings. So do this session's own.

Then this session makes the change, commits, pushes, and posts. The helper never does. Tell me
in one line what came back and what was done with it. I don't see the report otherwise.

## 6. Close helpers that have nothing to do (scale to zero)

Close a helper with no task queued instead of leaving it idle:

```sh
rex block close -s helpers $NAME
```

When the last one is closed, `rex kill helpers` removes the empty session. The workspace stays,
with every task and report, so a later session can start a helper there again and carry on from
the numbering. `/neon-dispatch down` closes every helper whose state is not `working`.

## Things that go wrong

- **Vertex AI says the project has no access or no billing.** `NEON_PROJECT` names the project
  that pays. Without it, the helper uses gcloud's default project, which on a workstation is the
  shared `chainguard-workstations` project. Set `NEON_PROJECT` to a project of my own, with
  billing and `aiplatform.googleapis.com`, before running many tasks.
- **The gcloud login has lapsed.** Gemini calls fail with an auth error. That needs me: say so,
  and switch the helper to the Codex model or carry on without it.
- **`rex` says the block is not found.** Pass `-s helpers`. A label is found only inside its
  session.
- **The helper stops and waits.** The state is `blocked`. See step 4.
- **Its copy does not build alone.** A module with a `replace` to a sibling directory needs
  that sibling in `src/` too.
- **`pkill -f`.** Do not use it in a task or in this session: the pattern matches the shell
  that runs it.
- **Two helpers, one machine.** They share Docker, ports, and memory. Give each its own ports
  and image names in the task.
