################################################################################
# script.rpy
#
# A short, self-contained scene demonstrating the core Ren'Py patterns:
#
#   1. dialogue between two characters
#   2. a `menu` choice that branches into two outcomes
#   3. a stat (`trust`) modified by that choice
#   4. the stat read back later to vary a line of dialogue
#
# Ren'Py scripts are indentation-sensitive like Python, but the top level is a
# sequence of *statements* (say, show, menu, jump...), not Python expressions.
# A line beginning with `$` runs a single line of Python; a `python:` block runs
# several.
################################################################################


init python:

    def change_trust(amount):
        """Adjust the trust stat, clamped to a sane range.

        Functions defined in an `init python` block live in Ren'Py's store, so
        `global trust` refers to the same variable the script sees. Routing
        every change through one helper means the clamp can never be forgotten
        at a call site, and there is a single place to hook logging or an
        on-screen notification later.

        Call it from a `$` statement (`$ change_trust(1)`) rather than from
        `init` time, so the change participates in save/rollback normally.
        """
        global trust
        trust = max(-3, min(3, trust + amount))

    def trust_tier():
        """Bucket the raw stat into a label the script can branch on.

        Scripts that compare raw numbers everywhere (`if trust >= 2`) get
        painful to retune, because the thresholds are scattered across dozens
        of files. Naming the tiers once keeps the balancing in one place.
        """
        if trust >= 2:
            return "warm"
        elif trust <= -1:
            return "cold"
        return "neutral"


# `label start:` is the entry point every Ren'Py game must define.
label start:

    scene bg dock with fade

    # `show screen` puts the stat readout up for the rest of the demo.
    show screen trust_meter

    pc "The cargo dock smelled like ozone and wet rope."

    show ada neutral at left
    with dissolve

    ada "You're late, Rook. The manifest closed twenty minutes ago."

    show rook wary at right
    with dissolve

    rook "The lift jammed on sublevel four. Again."
    rook "I'm not signing a late slip for a machine that eats its own gearbox."

    ada "Then you can explain the gearbox to the harbourmaster."

    # Showing a new attribute for an existing tag swaps the sprite in place.
    show rook neutral

    rook "Or you could look at it with me. Five minutes."

    jump ch01_choice


label ch01_choice:

    pc "He's not wrong about the lift. He is wrong about the paperwork."

    # A `menu` presents choices and runs the indented block under whichever one
    # the player picks. Each choice block ends by jumping somewhere, which keeps
    # the control flow explicit -- without a jump, execution would simply fall
    # through to the statement after the menu.
    menu:

        "Help him check the lift.":
            $ helped_rook = True
            $ change_trust(2)
            jump ch01_help

        "Tell him to file the slip.":
            $ helped_rook = False
            $ change_trust(-1)
            jump ch01_refuse


## Branch A -------------------------------------------------------------------

label ch01_help:

    scene bg corridor with fade
    show ada neutral at left
    show rook neutral at right

    ada "Five minutes. Then the slip gets filed either way."

    rook "Deal."

    pc "The gearbox housing was scored straight through. Not wear -- a bad part."

    ada "...That's a manufacturing fault. This whole batch is suspect."

    rook "Told you."

    jump ch01_after


## Branch B -------------------------------------------------------------------

label ch01_refuse:

    show ada neutral at left
    show rook wary at right

    ada "File the slip, Rook. I'm not the one who builds the lifts."

    rook "No. You're just the one who signs off on them."

    pc "He filed it. He didn't look up once while he did."

    jump ch01_after


## Converged path -------------------------------------------------------------
#
# Both branches rejoin here. This is the usual shape for branching in a VN:
# short divergences that reconverge, with the *stat* -- not a forest of
# duplicated labels -- carrying the consequences forward. Two branches that
# never rejoin double the script you have to write and maintain from that
# point on.

label ch01_after:

    scene bg dock with fade
    show ada neutral at left
    show rook neutral at right

    ada "Same time tomorrow, then."

    # Reading the stat back to vary a line. `trust_tier()` is called in a `$`
    # statement first because Ren'Py's `if` takes a Python expression but the
    # result reads more clearly when named.
    $ tier = trust_tier()

    # With a single choice only "warm" (+2) and "cold" (-1) are reachable;
    # "neutral" is the fallback that a second choice, or a retune of the
    # thresholds, would start hitting. Writing the full if/elif/else now means
    # adding that choice never requires revisiting this block.
    if tier == "warm":
        rook "Tomorrow. And... thanks for looking."
    elif tier == "cold":
        rook "Tomorrow."
        pc "He said it the way you'd read a serial number."
    else:
        rook "Tomorrow, sure."

    # Square brackets interpolate a variable straight into dialogue. Curly
    # braces are text tags ({i}...{/i} for italics), which is why a literal
    # brace in dialogue has to be doubled as {{.
    ada "{i}(Trust reading: [trust]. Tier: [tier].){/i}"

    # A second, independent use of the flag: the stat says how Rook feels, the
    # flag says what happened. Keeping them separate lets a later scene mention
    # the gearbox regardless of how the relationship went.
    if helped_rook:
        pc "Somewhere below, a bad gearbox kept turning. At least now two people knew."
    else:
        pc "Somewhere below, a bad gearbox kept turning. Nobody had written that part down."

    hide screen trust_meter

    pc "End of demo."

    # `return` from the top-level script ends the game and returns to the main
    # menu. Inside a called label, it returns to the caller instead.
    return
