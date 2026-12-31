# Activity log

The conversation shows what you and the agent say, along with the agent's thoughts and the images it looked at. The activity log holds everything else it did—shell commands, file edits, searches, and tool calls.

- **In the conversation**: Select **Read more** on a thought to read it in full, or an image to enlarge it. Images the agent opened one after the other share one picture; select **+** and its number to see them all. While the agent works, a typing bubble at the end says what it is doing right now, below any message it has yet to read.
- **What changed**: The last message of a turn that changed files lists how many, with the lines added and removed. Select it to see the files, or **View changes** to open the diff. On web and desktop, **Undo** takes back the latest turn, the same as [editing its prompt](./composer.md#edit-an-earlier-prompt).
- **New messages**: A line marks where the agent's new messages start when you come back to a chat. The round button takes you to the end and counts what you have not read.
- **Activity**: Open it from the thread header to follow every step, grouped by turn. Select a message there to jump to it in the chat. On web and desktop, commands that keep running show at the bottom, where you can stop them, and a dot on the button says there are some.
- **Library**: Find every image in the thread, newest first: the ones the agent viewed, your attachments, and shared visuals. To see an image in context, select the chat bubble on it. On web and desktop, the bubble shows when you point at the image.

## Inspect tool calls

- Expand a summary group on web and desktop to inspect commands, tool inputs, status, and exit codes.
- Expand an individual tool call to view its output. Running commands stream live, showing the most recent output for long logs.
- Select **Open diff** on a file change to review the edit.

## Hide tool calls

Configure **Settings → Chat → Tool calls in chat** (web and desktop) or **Settings → Appearance → Tool calls in chat** (mobile) to reduce noise in the conversation. This setting applies per device or browser.

| Mode                        | Behavior                                                                                                                                                  |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Right sidebar** (default) | Keeps messages, thoughts, and viewed images in the conversation, and tool calls in Activity.                                                              |
| **Show all**                | Shows all tool calls and summaries.                                                                                                                       |
| **Hide successful**         | Shows a call while it runs and keeps it only if it fails.                                                                                                 |
| **Hide all**                | Hides every tool call and shows **Thinking** while the agent works.                                                                                       |
| **Zen**                     | Also hides intermediate agent messages, showing only your prompt and the agent's final reply once the turn ends (plus any reply finished before a steer). |

Approvals, questions, and errors are always shown. On web and desktop, opening Find temporarily reveals hidden intermediate messages.

## Screen reader announcements

On web and desktop, configure **Settings → Chat → Screen reader announcements** to hear turn progress for the open thread (per device/browser):

- **Status only**: Announces when a turn starts, needs approval or input, and finishes.
- **Status and messages**: Also reads intermediate agent messages once complete (long messages are truncated). The final reply is not read automatically so you can read it yourself after hearing **Done**.
- **Everything**: Adds the current step (such as the command running); rapid steps may be skipped for newer ones.

Agent reasoning text is never read. Announcements follow actual agent activity regardless of **Tool calls in chat**.

### Screen reader window title

Turn on **Settings → Chat → Screen reader window title** to prefix the window title with the open thread's status (**Working**, **Needs approval**, or **Needs your input**), thread title, and project name. The status prefix clears when the turn ends.

> Note: This title is visible in your taskbar, window switcher, and shared screens, and time trackers that group by window title will count each status separately.
