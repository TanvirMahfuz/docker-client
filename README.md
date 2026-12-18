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

## Install on macOS

**[Download the latest `.dmg` from Releases](https://github.com/TanvirMahfuz/docker-client/releases?q=mac-v&expanded=true)** (the releases named "PortOwl for macOS")

Your Mac needs:

- macOS 11 or newer, with an Apple Silicon or Intel processor (the app is universal: it runs natively on both)
- [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/), installed and running

Open the `.dmg` and drag **PortOwl** to Applications.

The app isn't signed with an Apple Developer certificate yet, so the first time you open it macOS may say:

> Apple could not verify "PortOwl" is free of malware that may harm your Mac or compromise your privacy.

(or that it is damaged or can't be opened). Either of these lets it open:

- In Terminal, run this, then open PortOwl again:

  ```sh
  xattr -dr com.apple.quarantine /Applications/PortOwl.app
  ```

- Or click **Done**, then go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway** next to PortOwl.

You only do this once per installed version. It applies to that copy of the app alone, and goes away when the app is deleted. A new version you download needs it again.

To uninstall, move PortOwl from Applications to the Bin.

## Development

Requires Node.js, [Rust](https://rustup.rs) and a running Docker engine. On macOS, also install Xcode's command line tools (`xcode-select --install`). On Ubuntu, also install the build libraries:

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

On a Mac, to build a universal `.dmg` (Apple Silicon and Intel in one app):

```sh
rustup target add aarch64-apple-darwin x86_64-apple-darwin   # once
npm run tauri build -- --target universal-apple-darwin --bundles dmg
```

It is written to `src-tauri/target/universal-apple-darwin/release/bundle/dmg/`.

## Publish a release

GitHub Actions builds the installers and attaches them to a GitHub release when a version tag is pushed. Installers aren't kept in the repository.

- **Linux:** set the new version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, commit, and push a matching tag:

  ```sh
  git tag v0.2.3 && git push origin v0.2.3
  ```

  The build stops if the tag doesn't match the version. This release becomes the "Latest" one ([release.yml](.github/workflows/release.yml)).

- **macOS:** the Mac version is numbered on its own and taken from the tag, so no files need changing:

  ```sh
  git tag mac-v0.0.2 && git push origin mac-v0.0.2
  ```

  Mac releases are never marked "Latest", so the Linux download link keeps working ([release-mac.yml](.github/workflows/release-mac.yml)).

Pushing to `main` or merging into it doesn't publish anything. To replace an installer by hand, e.g. one built locally: `gh release upload <tag> <file> --clobber`.

## Credits

Developed by [Claude](https://claude.com/claude-code), Anthropic's AI model.

## License

[MIT](LICENSE)

PortOwl is not affiliated with or endorsed by Docker, Inc. Docker and the Docker logo are trademarks or registered trademarks of Docker, Inc. in the United States and/or other countries.
