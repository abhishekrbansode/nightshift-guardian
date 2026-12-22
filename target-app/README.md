# Dispatch Window

A small warehouse-dispatch package. Carriers charge for each started kilogram. Orders arriving at or after the carrier cutoff roll to the next pickup. Tracking labels use trimmed uppercase identifiers, and reported capacity must never drop below zero.

Run the package suite with `npm test --workspace dispatch-window` from the repository root. NightShift Guardian uses this intentionally imperfect package as its maintenance target.
