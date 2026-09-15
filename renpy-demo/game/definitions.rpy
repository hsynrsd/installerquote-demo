################################################################################
# definitions.rpy
#
# Ren'Py loads every .rpy file in the `game/` folder, so splitting declarations
# away from the script is purely for readability -- the engine does not care.
#
# The one rule that matters here is `define` vs `default`:
#
#   define  -> evaluated once at load time. The value is baked into the game and
#              is NOT stored in save files. Use it for things that never change
#              during play: characters, colours, config constants.
#
#   default -> evaluated once at the start of a playthrough, and the value IS
#              tracked in save files and rollback. Use it for every mutable
#              game-state variable.
#
# Using `define` for a stat is the classic beginner bug: the value survives
# across playthroughs and breaks save/load, because Ren'Py never learned that
# the variable belongs to the story state.
################################################################################


## Characters -----------------------------------------------------------------
#
# Character(name, ...) builds a callable. Saying `ada "text"` is really
# `ada("text")` -- the object renders the name box and the dialogue together.

define ada  = Character("Ada",  color="#8ecae6")
define rook = Character("Rook", color="#ffb703")

# A Character with no name shows dialogue with an empty name box. This is the
# usual way to write narration attributed to the player character.
define pc = Character(None, what_italic=True)


## Story variables -------------------------------------------------------------
#
# `trust` is the demo's stat. It starts neutral and is nudged by the player's
# choice, then read back later to vary a line of dialogue.

default trust = 0

# A flag recording which branch the player took. Storing the choice separately
# from the stat keeps the two concerns apart: `trust` answers "how does Rook
# feel?", `helped_rook` answers "what literally happened?". Conflating them is
# what makes branching scripts hard to extend later.
default helped_rook = False

# Even a scratch variable that only holds a computed value for a few lines gets
# a `default`. Ren'Py's `lint` tool flags store variables that were never
# declared, and the declaration is what guarantees a clean value on a new
# playthrough instead of one inherited from the previous session.
default tier = "neutral"


## Placeholder art -------------------------------------------------------------
#
# `Placeholder` is built into Ren'Py and draws a labelled silhouette, so this
# demo runs with zero image files in the project. In a real game these lines
# would point at actual assets, e.g.
#
#     image ada neutral = "images/ada/neutral.png"
#
# The image *name* is a space-separated tuple: `image ada neutral` means the
# tag is `ada` and the attribute is `neutral`, which is what lets
# `show ada neutral` later replace `show ada worried` in place rather than
# stacking a second sprite on screen.

image bg dock     = Solid("#1b2430")
image bg corridor = Solid("#2a1f2d")

image ada neutral = Placeholder("girl")
image ada worried = Placeholder("girl")

image rook neutral = Placeholder("boy")
image rook wary    = Placeholder("boy")


## Stat readout ----------------------------------------------------------------
#
# A minimal screen, shown for the whole demo, that displays the live stat. It
# is here mostly to show the screen-language pattern: a screen re-renders
# automatically whenever a variable it reads changes, so there is no "update
# the HUD" code to write anywhere.

screen trust_meter():
    # `zorder` keeps it above the background but below menus.
    zorder 50

    frame:
        align (1.0, 0.0)
        margin (12, 12)
        padding (14, 8)
        text "Trust: [trust]" size 22
