Copy files in Finder and press ⌘V in a Paseo draft to attach copies. The plugin passes the files to the editor's drop handler. Paseo handles plain text and image-only pastes as usual.

This release supports Paseo desktop 0.21.3 and 0.21.4 on macOS with daemon 0.21.3 or later. Other app versions won't load this release. It needs no settings or separate account.

Pasting can upload files to the connected daemon before you send a message. Removing a draft attachment may leave a copy on that host. The plugin reads the current paste event and never sends a message for you. It leaves the paste to Paseo when the selection includes a folder or the editor is busy.
