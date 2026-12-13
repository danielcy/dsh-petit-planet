# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker — local markdown under `.scratch/`, so a "label" is the value written on an issue file's `Status:` line.

| Role in mattpocock/skills | Label in our tracker | Meaning |
| ------------------------- | -------------------- | ------- |
| `needs-triage`            | `needs-triage`       | Maintainer needs to evaluate this issue |
| `needs-info`              | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`         | `ready-for-agent`    | Fully specified, ready for an AFK agent |
| `ready-for-human`         | `ready-for-human`    | Requires human implementation |
| `wontfix`                 | `wontfix`            | Will not be actioned |

## Local extension

| Label in our tracker | Meaning |
| -------------------- | ------- |
| `complete`           | Work is done and verified; no further action |

`complete` is not one of the canonical roles — it is an addition for this repo. Apply it once an issue's work has landed, instead of leaving it in `ready-for-agent` / `ready-for-human`.

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from these tables.

Edit the right-hand column to match whatever vocabulary you actually use.
