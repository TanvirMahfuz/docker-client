# docker-client

A desktop client for Docker, built with Tauri 2 (Rust, [bollard](https://crates.io/crates/bollard)) and React 19.

## Features

- **Containers**: start, stop, restart and remove; open a shell or the process list in the bottom dock; inspect details in a side bar.
- **Images**: run a container from an image with a form in the side bar (ports, environment, volumes, network, restart policy).
- **Volumes** and **Networks**: sizes, the containers that use each one, details, and removal.
- A live dashboard with CPU and memory charts, top containers and disk usage.
- Every table sorts by its headers, can be filtered (`/` or ⌘F), and fits its columns to the window width.

## Development

Requires Node.js, Rust and a running Docker engine.

```sh
npm install
npm run tauri dev
```

Build a release bundle with `npm run tauri build`.
