# 0001. Static page without dependencies

- Status: Accepted
- Date: 2026-12-25

## Context
The data changes once a day and belongs to one person. The page should open with a double click next to a scheduled claimer run.

## Decision
A Node.js script writes one HTML file with inlined code, styles and data. No framework, server or npm package.

## Alternatives considered
- A web app with a server: needs a running process and access control for private data.
- A framework with a bundler: adds dependencies to update for three small views.

## Consequences
Nothing to install or keep running. Browser code cannot use ES modules, and new data appears only after a build.
