# Decision records

Short records of significant technical decisions: what was decided, why, and
what it costs. They are written when a decision is made and are not rewritten
later; a changed decision gets a new record that supersedes the old one.

Name files `NNNN-short-title.md`, numbered in order, and add each record to
the table.

| # | Decision | Status |
|---|---|---|
| 1 | [Static page without dependencies](0001-static-page-without-dependencies.md) | Accepted |
| 2 | [Savings use the first known list price](0002-savings-use-the-first-known-list-price.md) | Accepted |
| 3 | [Local app for accounts and setup](0003-local-app-for-accounts-and-setup.md) | Accepted |

## Template

```markdown
# NNNN. Title

- Status: Proposed | Accepted | Superseded by NNNN
- Date: YYYY-MM-DD

## Context
What problem or force made a decision necessary.

## Decision
What we do.

## Alternatives considered
The real options that were rejected, and why.

## Consequences
What becomes easier, what becomes harder, what to watch.
```
