# Ren'Py branching-dialogue demo

A small, self-contained Ren'Py scene written as a code sample. Generic
placeholder characters and setting; the point is the structure, not the story.

## What it demonstrates

| Pattern | Where |
| --- | --- |
| `define` vs `default` (constants vs saved story state) | `game/definitions.rpy` |
| `Character()` objects, including an unnamed narrator | `game/definitions.rpy` |
| Image naming as tag + attribute, so `show` swaps sprites in place | `game/definitions.rpy` |
| A screen that re-renders itself when the stat changes | `game/definitions.rpy` |
| `menu:` with two choices, each jumping to its own label | `game/script.rpy` |
| A stat (`trust`) mutated through a single clamped helper | `game/script.rpy` |
| Branches reconverging, with the stat carrying the consequence | `game/script.rpy` |
| `if`/`elif`/`else` on the stat to vary a later line | `game/script.rpy` |
| `[variable]` interpolation and `{i}` text tags in dialogue | `game/script.rpy` |

## Running it

1. Install the [Ren'Py SDK](https://www.renpy.org/latest.html) (8.x).
2. Launch the SDK, choose **Create New Project**, accept the defaults.
3. Copy both files from `game/` in this folder into the new project's `game/`
   folder, replacing the generated `script.rpy`.
4. Press **Launch Project**.

No image or audio assets are needed — backgrounds are `Solid` colours and
sprites use Ren'Py's built-in `Placeholder`, so the scene runs immediately on a
fresh project.

Run **Check script (lint)** from the SDK launcher to confirm the script is clean
before launching; it catches undeclared variables and unreachable labels.

## Flow

```
start
  └─ ch01_choice ── menu
                     ├─ "Help him check the lift."  → trust +2 → ch01_help   ─┐
                     └─ "Tell him to file the slip." → trust -1 → ch01_refuse ─┤
                                                                              │
                        ch01_after  ◄────────────────────────────────────────┘
                          └─ reads trust_tier() → warm / neutral / cold line
```

## Design notes

The two branches are deliberately short and reconverge at `ch01_after`. Branches
that never rejoin double the amount of script to maintain from the split
onward; letting a stat carry the difference keeps one authoring path while
still making the choice visible later.

`trust` (how Rook feels) and `helped_rook` (what actually happened) are stored
separately for the same reason. A later scene may need to reference the faulty
gearbox without caring about the relationship, or vice versa; collapsing both
into one number makes that impossible without re-deriving it.

Only the `warm` and `cold` tiers are reachable from this one choice; `neutral`
is written in as the fallback a second choice would hit, so adding one later
does not mean revisiting the branch.

Thresholds live in `trust_tier()` rather than as bare comparisons scattered
through the script, so re-balancing is a one-line change.
