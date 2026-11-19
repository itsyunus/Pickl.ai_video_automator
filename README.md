# Pickl.ai Video Automator

A Chrome Manifest V3 automation extension engineered for media playback progress synchronization on Pickl.ai course platforms. Coordinates video element manipulation, progress event triggers, and state tracking.

## Core Features

- HTML5 Media Controller: Accesses active video DOM nodes and regulates playback rates, progress thresholds, and completion triggers.
- State Persistence: Synchronizes completed module records using `chrome.storage.local`.
- Diagnostic Inspector: Built-in console evaluation tools to detect embedded video players across dynamic iframes.

## Installation

1. Load unpacked extension via `chrome://extensions/` with Developer Mode enabled.
2. Navigate to your target course portal.
3. Open the extension popup to start or stop automated tracking.
