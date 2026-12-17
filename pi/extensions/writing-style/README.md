# Writing style

Blocks tool calls that write prose for other people until the google-style
and writing-clearly-and-concisely skills are in context. Shell commands are
checked whether they run through `bash` or `shell_job`.

| Writes | Calls |
|---|---|
| Commit messages | `git commit` with `-m`, `-am`, `--message`, or `-F` |
| GitHub PRs, issues, comments, and reviews | `gh pr create`, `new`, `edit`, `comment`, `review`; `gh issue create`, `new`, `edit`, `comment`; `linear issue pr`; `gh api` calls that send a `body` or `title` field, `--input` to `pulls` or `issues`, or a GraphQL mutation with a body |
| Linear issues, comments, documents, and updates | `linear issue create`, `update`, `comment add`, `comment update`; `linear document create`, `update`; `linear project-update create`, `initiative-update create`; `linear api` mutations that create or update those |
| Docs | write or edit of `.md`, `.markdown`, `.mdx`, `.rst`, `.adoc`, or `.org` files, and `README` or `README.txt` |

A skill counts as loaded once it was read with `read` or `codemode`, or loaded
with `/skill:<name>`, and stays loaded until compaction drops it. Commits must
also have a Conventional Commit subject: `type(scope)!: description`.

The block reason names the missing skills, or the bad subject, so the model can
fix it and retry. Commits that reuse a message, such as `--amend --no-edit`,
pass. The subject check skips messages it can't read from the command line,
such as a message in a file.

`nix/modules/features/pi.nix` links this directory to
`~/.pi/agent/extensions/writing-style`. Run `node --test pi/extensions/writing-style/`
to test it.
