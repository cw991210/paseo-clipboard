# Paseo Clipboard

Copy files in Finder with ⌘C, click in a [Paseo](https://github.com/getpaseo/paseo) draft, and press ⌘V. Each file gets its own attachment card. Whatever you've typed stays in place.

![A Paseo draft before and after pasting Budget.csv and Project notes.md. Both cards appear above the same sentence.](assets/demo.gif)

## Install on macOS

Paseo Clipboard v0.1.1 supports Paseo desktop `0.21.3` and `0.21.4` with daemon `0.21.3` or later.

Run this on the machine that hosts your Paseo daemon.

```sh
paseo plugin install github:cw991210/paseo-clipboard --ref v0.1.1
```

To uninstall, run `paseo plugin remove paseo-clipboard`.

## What gets attached

| What you paste | What appears in the draft |
| --- | --- |
| One or more documents | One attachment card per file, even when files share a name. |
| Documents and images together | Each document and image appears once. |
| Text, a URL, or images alone | Paseo pastes them as usual. |

## How it works

Paseo's [file paste handler](https://github.com/getpaseo/paseo/blob/v0.21.3/packages/app/src/composer/input/input.tsx#L553-L594) skips Electron. The paste event still contains the files, so [Paseo Clipboard](index.client.tsx) passes them to Paseo's [drop handler](https://github.com/getpaseo/paseo/blob/v0.21.3/packages/app/src/components/file-drop/use-drop-listeners.ts#L209-L291). Paseo handles uploads and attachment cards just as it does when you drag files into a draft.

The [adapter](client/web.ts) checks that the focused editor belongs to the current host and accepts a copy (`dropEffect` set to `copy`). It checks focus again before sending all the files in a single `drop` event.
