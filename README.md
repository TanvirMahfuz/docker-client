<picture>
  <source srcset="public/brand/eyes-dark.svg" media="(prefers-color-scheme: dark)">
  <img src="public/brand/eyes-light.svg" alt="" width="160" height="160">
</picture>

# PortOwl

*An eye for your containers.*

A desktop app for managing Docker containers, built with Tauri 2 (Rust, [bollard](https://crates.io/crates/bollard)) and React 19.

## Features

- **Containers**: start, stop, restart and remove; open a shell or the process list in the bottom dock; inspect details in a side bar.
- **Images**: run a container from an image with a form in the side bar (ports, environment, volumes, network, restart policy).
- **Volumes** and **Networks**: sizes, the containers that use each one, details, and removal.
- A live dashboard with CPU and memory charts, top containers and disk usage.
- Every table sorts by its headers, can be filtered (`/` or ⌘F), and fits its columns to the window width.

## Install on Linux

**[Download the latest `.deb` from Releases](https://github.com/TanvirMahfuz/docker-client/releases/latest)**

Your computer needs:

- Ubuntu 24.04 or newer, or a similar Debian-based system (built on Ubuntu 24.04; not tested on others)
- A 64-bit Intel or AMD processor (`amd64`)
- [Docker](https://docs.docker.com/get-started/get-docker/), installed and running

In the folder you downloaded it to, run:

```sh
sudo apt install ./portowl_*_amd64.deb
```

`apt` also installs the libraries the app needs (WebKitGTK and GTK 3) if they are missing. Then open **PortOwl** from the app menu, or run `portowl`.

To uninstall:

```sh
sudo apt remove port-owl
```

### "You don't have permission to use Docker"

Add your user to the `docker` group, then log out and back in:

```sh
sudo usermod -aG docker $USER
```

Members of this group effectively have root access to the computer.

## Development

Requires Node.js, [Rust](https://rustup.rs) and a running Docker engine. On Ubuntu, also install the build libraries:

```sh
sudo apt install build-essential libwebkit2gtk-4.1-dev librsvg2-dev libssl-dev
```

Then start the app in development mode:

```sh
npm install
npm run tauri dev
```

## Build a release

```sh
npm run tauri build
```

This builds every package type for the system it runs on. To build only the `.deb`:

```sh
npm run tauri build -- --bundles deb
```

The packages are written to `src-tauri/target/release/bundle/`. The program itself, `src-tauri/target/release/portowl`, also runs without being installed.

To publish a release, set the new version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, commit, and push a matching tag (`git tag v0.2.3 && git push origin v0.2.3`). GitHub Actions then builds the `.deb` and attaches it to a new release (see `.github/workflows/release.yml`). Installers aren't kept in the repository.

## Credits

Developed by [Claude](https://claude.com/claude-code), Anthropic's AI model.

## License

[MIT](LICENSE)

PortOwl is not affiliated with or endorsed by Docker, Inc. Docker and the Docker logo are trademarks or registered trademarks of Docker, Inc. in the United States and/or other countries.
