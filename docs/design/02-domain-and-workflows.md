# Week planner: domain model and workflows

Status: draft for review (2026-12-23)

## Things the app knows about

| Thing | Holds |
|---|---|
| Person | Name, daily energy budget (may vary by weekday), weekly budget |
| Recipe | Title, source link, ingredient lines, steps, our notes, tags, written yield, default cook amount, effort, cook-within days |
| Ingredient | Name and alternative names, shop section, how long it keeps, staple flag |
| Week | Starts on the shopping day |
| Meal | Day, slot, kind (cook, leftovers, eat out, order in, other), recipe, portions cooked and eaten, cook |
| Activity | Title, who, day and time of day, energy per person, optional repeat rule |
| Flexible task | Title, who, how often per week, energy; placed on a day during planning |
| Blocked time | Day or evening, who, reason |
| Shopping item | Ingredient or free text, quantity, section, ticked, origin (which meals, or added by hand) |

## Rules

### Portions and leftovers
- **Written yield** is what the source says ("serves 4"). **Default cook amount** is what we usually make. Quantities scale from the first to the second, and can be changed per meal.
- Portions cooked minus portions eaten become leftovers, offered for later dinners or lunches.
- A leftovers meal stays linked to the meal it came from. Moving or deleting the source flags it.
- Leftovers planned more than 3 days after cooking get a warning (adjustable per recipe).

### Energy
- A day's load for a person is the sum of their meals cooked, activities and placed tasks.
- Cooking costs the recipe's effort; two cooks split it. Leftovers cost little (default 0 or 1).
- A recipe, activity or task can cost each person a different amount.
- Restful activities are negative and lower the load.
- Budgets warn and never block.
- A planned entry keeps the cost it had, so editing a recipe does not rewrite past weeks.

### Blocked time
- One person's blocked evening: the other cooks, or it is a leftovers evening.
- Both blocked: no dinner is expected.

### Freshness and overlap
- A recipe keeps as long as its most perishable ingredient, unless overridden.
- Suggestions rank recipes by: fits the day's energy, keeps until that day, shares perishable ingredients with the week, not eaten recently. Each suggestion says why.
- Staples (salt, oil and the like) are ignored for overlap and listed separately as "check you have".

### Shopping list
- Built from the week's cooked meals. It updates when the plan changes.
- Quantities combine only when units convert safely; otherwise they are listed side by side.
- Ticks and hand-added items survive updates. If a ticked item's quantity rises, it is flagged.

### Two people editing
- Changes to different items never collide.
- If both edit the same text (a note or recipe), the second save shows the conflict instead of overwriting.

## Weekend planning session

1. **Set the scene.** Repeating activities are already there. Add evenings out and blocked time.
2. **Place dinners.** Tap a day, pick from suggestions or search, adjust portions and cook.
3. **Use leftovers.** Drag spare portions to a later day.
4. **Place tasks.** Laundry and ironing go on days with room to spare.
5. **Check the week.** One view lists over-budget days, freshness warnings and empty evenings.
6. **Shop.** Review the list, remove what we have, add extras.

## Midweek

- **Tonight:** open the app, see dinner, open the recipe, add a note afterwards.
- **Plans change:** swap two days or move a meal; warnings and the list update.
