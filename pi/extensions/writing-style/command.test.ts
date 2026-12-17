import assert from "node:assert/strict";
import { test } from "node:test";
import { commitSubject, isConventional, writesCommitMessage, writesGitHub, writesLinear } from "./command.ts";

test("only commits that supply a message count", () => {
  for (const c of [
    `git commit -m "feat: x"`,
    `git add -A && git commit -am 'fix: y'`,
    `git -c commit.gpgsign=false commit --message="docs: z"`,
    `git -C repo commit -F - <<'EOF'\nchore: w\nEOF`,
  ]) assert.ok(writesCommitMessage(c), c);
  for (const c of [`git commit --amend --no-edit`, `git log --oneline`, `git status && echo commit -m`, `ls`]) {
    assert.ok(!writesCommitMessage(c), c);
  }
});

test("reads the subject from quoted, heredoc, and -F - messages", () => {
  assert.equal(commitSubject(`git commit -m "feat(rex): add key" -m "body"`), "feat(rex): add key");
  assert.equal(commitSubject(`git commit -am 'fix: y'`), "fix: y");
  assert.equal(commitSubject(`git commit --message="docs: z"`), "docs: z");
  assert.equal(commitSubject(`git commit -m "$(cat <<'EOF'\n  Add a thing\n\n  Body.\n  EOF\n)"`), "Add a thing");
  assert.equal(commitSubject(`git commit -F - <<'EOF'\nchore: w\n\nWhy.\nEOF`), "chore: w");
  assert.equal(commitSubject(`git commit -m "Subject\n\nBody"`), "Subject");
  assert.equal(commitSubject(`git commit -F msg.txt`), undefined);
  assert.equal(commitSubject(`git commit -m unquoted`), undefined);
});

test("Conventional Commit subjects", () => {
  for (const s of ["feat: add x", "fix(rex): y", "refactor!: z", "chore(deps)!: bump"]) assert.ok(isConventional(s), s);
  for (const s of ["Add x", "feat:x", "feature: x", "feat(): x", "Feat: x", "fix : y"]) assert.ok(!isConventional(s), s);
});

test("GitHub writes, not reads", () => {
  for (const c of [
    `gh pr create --title "x" --body "y"`,
    `gh -R chainguard-dev/mono pr edit 12 --body-file b.md`,
    `gh pr comment 12 --body hi`,
    `gh pr review 12 --comment -b ok`,
    `gh issue create --title x`,
    `linear issue pr ENG-1`,
    `gh api -X POST $R/123/replies -f body='Fixed in abc.'`,
    `gh api -X PATCH repos/o/r/pulls/1 -f title=x`,
    `gh api repos/o/r/pulls/1/reviews --method POST --input - <<'EOF'\n{}\nEOF`,
    `gh api graphql -f query='mutation($b:String!){addPullRequestReviewThreadReply(input:{body:$b}){comment{id}}}'`,
  ]) assert.ok(writesGitHub(c), c);
  for (const c of [
    `gh pr view 12`,
    `gh pr list`,
    `gh api repos/o/r/pulls/1/comments`,
    `gh api -X POST repos/o/r/check-runs/1/rerequest`,
    `gh api -X POST repos/o/r/pulls/1/requested_reviewers -f 'reviewers[]=a'`,
    `gh api graphql -f query='mutation{resolveReviewThread(input:{threadId:"t"}){thread{id}}}'`,
  ]) assert.ok(!writesGitHub(c), c);
});

test("Linear writes, not reads", () => {
  for (const c of [
    `linear issue create --title x`,
    `linear --workspace cg i update ENG-1 -d y`,
    `linear issue comment add ENG-1 --body z`,
    `linear issue comment update c1 --body z`,
    `linear doc update d1 --content x`,
    `linear project-update create p --body x`,
    `linear api 'mutation($d:String!){issueUpdate(id:"x",input:{description:$d}){success}}'`,
  ]) assert.ok(writesLinear(c), c);
  for (const c of [
    `linear issue list`,
    `linear issue comment list ENG-1`,
    `linear issue view ENG-1`,
    `linear api 'query { viewer { id } }'`,
    `linear api 'mutation($a:String!,$b:String!){issueRelationCreate(input:{issueId:$a,relatedIssueId:$b}){success}}'`,
  ]) assert.ok(!writesLinear(c), c);
});
