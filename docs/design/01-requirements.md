# Week planner: discovery and requirements

Status: agreed (2026-12-23)

## Purpose

Help two people plan their week together: what to eat, what else is happening,
and whether the plan fits the energy they have.

## Users

Two named users with equal rights. No public sign-up, no other roles.

## How planning works today

- Once a week, on the weekend, before the big shop.
- Meals with fresh ingredients (for example fish) go early in the week; longer-lasting ones later.
- Evenings out and hobbies are taken into account.
- Recipes come from various websites, with the couple's own adjustments and notes.

## Version 1

### Recipes
- Import from a web address (title, ingredients, steps, times, servings, source link). The result is always editable before saving.
- A default amount to cook per recipe, so typical leftovers are planned for.
- Manual entry and paste-as-text for pages that cannot be imported.
- Own notes and adjustments, kept separate from the original text.
- Tags, search, effort (energy cost), how quickly the meal should be cooked after shopping.
- Full Unicode, including searching.

### Week planning
- A week view with dinner for each day; other meals can be added.
- Meals from a recipe, or free entries (leftovers, eating out, ordering in).
- Activities (one-off and recurring) for one or both people, including chores such as laundry and ironing.
- Blocked days or evenings, entered by hand.
- Freshness hint: warns when a perishable meal sits late after the shopping day.
- Ingredient overlap: suggests recipes that share ingredients with those already planned.

### Energy
- Points per person, with a daily and a weekly budget set separately for each person.
- Meals and activities cost points; restful activities can give points back.
- Over-budget days and weeks are flagged, never blocked.

### Shopping list
- Generated from the planned meals, with quantities combined where units allow.
- Manual items, "already have it" ticks, grouped by shop section.
- Shared and live: ticking on one phone shows on the other.
- Works with poor or no signal in the shop.

## Later, not in version 1
- Calendar sync.
- Automatic whole-week suggestions.
- Pantry stock tracking.
- Notifications and reminders.
- Nutrition data.

## Quality requirements
- English interface only; no translation layer.
- Private: only the two enrolled users can read or change anything.
- Sign-in with passkeys; a password set by the owner is the first-time and recovery path.
- iPhone first, installable to the home screen; usable on a laptop.
- Edits by both people must not silently overwrite each other.
- Automated backups and a full data export.
- Accessible: readable text sizes, sufficient contrast, large touch targets, dark mode.
- Running cost at or near zero.
- Automated tests and repeatable deployment.

## Assumptions to confirm
- Either person may cook; each meal can name who does.
- A meal's energy cost goes to the cook, or is split if both cook.
- Dinner is usually for two, with extra portions possible as planned leftovers.
- The week starts on the shopping day, which is configurable.
