# Paseo Clipboard

Copy files in Finder with ⌘C, click in a [Paseo](https://github.com/getpaseo/paseo) draft, and press ⌘V. Each file gets its own attachment card. Whatever you've typed stays in place.

![A Paseo draft before and after pasting Budget.csv and Project notes.md. Both cards appear above the same sentence.](assets/demo.gif)

Paseo can start uploading a file to the connected daemon as soon as you paste it, before you send anything. Check which host you're using first. Removing a card from the draft doesn't guarantee that the daemon deletes its copy. Pasting never sends the message for you.

## Install on macOS

This release loads in Paseo desktop `0.21.3` and `0.21.4`. A later app update disables the plugin until a compatible release is available. I tested it on macOS 27.2 with a local Paseo 0.21.3 daemon. I haven't tried a paste on 0.21.4 yet. I allowed it because its paste and drop code is the same as in 0.21.3.

Run this on the machine that hosts your Paseo daemon. Plugins run with the host's privileges, so [review the code](index.client.tsx) before installing.

```sh
paseo plugin install github:cw991210/paseo-clipboard --ref v0.1.1
```

Try a small text file first. If you see the filename in the sentence, the file didn't attach. Wait for any uploads to finish, check `paseo plugin ls`, then try again or drag the file into the draft.

To uninstall, run `paseo plugin remove paseo-clipboard`.

## What gets attached

| What you paste | What happens |
| --- | --- |
| One or more documents | Paseo handles the upload and shows its usual attachment controls. |
| A document and an image | Both go through one drop, so the image isn't attached twice. |
| Text, a URL, or images alone | Paseo handles the original paste. |
| A selection that includes a folder, an incomplete selection, or a paste while uploads are busy | The plugin leaves the paste alone. Paseo may insert filenames. |

The plugin reads files from the paste event. It doesn't poll the clipboard, look up paths from text, or edit your originals. An agent with filesystem access keeps its existing permissions.

Paseo still applies its own upload limits and errors. A 51 MB test file got Paseo's "too large (max 50MB)" message, and no copy appeared in the daemon's uploads. Whether the agent can read a file depends on its format and provider.

## How it works

On my Mac, copying a file in Finder and pasting it into Paseo typed its name into the prompt. The paste event still contained a readable file. Paseo's [file paste handler](https://github.com/getpaseo/paseo/blob/v0.21.3/packages/app/src/composer/input/input.tsx#L553-L594) skips Electron, but its [drop handler](https://github.com/getpaseo/paseo/blob/v0.21.3/packages/app/src/components/file-drop/use-drop-listeners.ts#L209-L291) already knows how to attach files.

The [plugin](index.client.tsx) listens for a paste while the composer is mounted and its host is online. The [adapter](client/web.ts) checks that the focused editor belongs to the current host, then asks that same editor whether it will accept a drop.

Paseo cancels `dragover` even when it's busy, so the adapter looks at the value Paseo writes to `dropEffect` instead. In Electron, reading that property back on a new `DataTransfer` gave me `none` even after a write. The adapter records the write on that one transfer and only proceeds if Paseo chose `copy`. It checks the editor again before dispatching a single drop.

## How I checked the copies

I put different random strings in two files named `report.txt` and pasted them together. Both uploads matched their originals by SHA-256. I deleted the two test originals before sending the prompt, then asked Codex (GPT-6.3-Astra) to read the copies. It returned both strings exactly. Neither string appeared in the prompt.

I also checked filenames with spaces and Korean characters on the Mac. A mixed paste showed one image and three documents. I verified the document hashes, but didn't compare the image bytes.

## Contributing

Use Node.js 22.6 or later to run the checks from a clone.

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
```

The [tests](tests) simulate the editor and clipboard, including a focus change during a paste and a switch to another host. They don't run Finder or a remote daemon.

Commit subjects and pull request titles start with a [Conventional Commits](https://www.conventionalcommits.org/) type such as `feat:`, `fix:`, `docs:` or `ci:`. CI rejects anything else.

For a new Paseo version, try pasting with the plugin disabled first. If filenames still appear, set `requirements.app` in the local [manifest](paseo-plugin.json) to the version under test. Run `paseo plugin install "$PWD"` from the checkout on a test host. Compare paste with drag and drop using disposable files. Include the app and daemon versions in your pull request and describe what happened in the other draft when you switched focus.

[MIT license](LICENSE)
