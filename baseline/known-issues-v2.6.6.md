# Known Issues in V2.6.6 (Baseline)

## Confirmed Source-Level Defects

- **Synapse Render Loop:** The `requestAnimationFrame` drawing loop continuously runs even if the activity is hidden.
- **Scramble Auto Play:** The interval for Auto Play continues running in the background if the user switches activities without stopping it.
- **Synapse Obsolete Variables:** Source code contains variables pointing to old DOM IDs that no longer exist (e.g., legacy connections).

## Manually Reproduced Defects

- **Memory Peek Timers:** "Peek" timeouts overlap or throw errors if a user rapidly starts/exits the activity before timers fire.

## Suspected Risks (Not Yet Reproduced)

- **Large Image Capacity:** Directly loading many large data URLs into the DOM without resizing might crash mobile browsers or cause significant lag.
- **Lesson Import Overwrite:** Failing mid-import could leave the global state in an inconsistent format since parsing and state updates are intertwined.

## Accessibility Limitations

- **Keyboard Trapping/Focus:** Modals do not reliably trap focus or restore it to the triggering element upon closure.
- **Casino/Synapse Controls:** Essential flow controls rely entirely on pointer events (drag-and-drop, drawing paths) with no complete keyboard alternative.

## Performance Limitations

- **Fixed Canvas Loop:** Teams canvas updates are continuously called even when zero particles exist.
- **DOM Manipulations:** Heavy reliance on `.innerHTML` and style changes for rendering pairs.

## Browser or Environment Limitations

- **Responsive Layouts:** Casino dimensions are fixed, leading to overflow or cropped views on small viewports and zoomed displays.

## Expected Console Warnings

- **Pointer Events:** Warnings about passive event listeners may appear in Chromium browsers.
- **CSS Values:** Occasional warnings regarding vendor-prefixed CSS values (`-webkit-`).

## Current External Network Dependencies

- **Google Fonts:** Requests `https://fonts.googleapis.com/css2?family=Baloo+2...`.
