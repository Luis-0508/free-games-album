# 0003. Local app for accounts and setup

- Status: Accepted
- Date: 2026-12-26

## Context
Setting up free-games-claimer needs a terminal, and nothing shows which accounts are linked or signed out. A page opened from disk cannot start programs.

## Decision
A small Node.js server on `127.0.0.1` serves the existing page, reports the state and starts the claimer. It runs only while its window is open; the daily run is a Windows task. The static page from decision 0001 stays and works without it.

## Alternatives considered
- Showing accounts on the static page only: no setup, no sign-in.
- Electron or Tauri: a real app package, but a large dependency for one more page.
- Another claimer with its own interface: needs Docker and a new setup.

## Consequences
Still no npm packages. The server needs protection against other websites, and sign-in checks depend on the pages of the stores.
