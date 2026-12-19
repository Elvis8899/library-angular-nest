---
"@elvis8899/kit-angular": minor
---

The messages at the bottom of the screen are the kit's: `NotificationService`, in an entry of its own, `@elvis8899/kit-angular/notifications`, and `provideNotifications()` in place of the two lines that gave the app's own as `Notifier` and `ErrorNotifier`. Material's snackbar loads by itself, outside the first bundle, and where it can't a plain bar shows the messages in its place; an error waits for the person's next touch, click or key and then 8 seconds; a persistent message comes back after the others.

An app that deletes its own service imports this one in its place: `success`, `error`, `errorMessage`, `persistent` and `ready` are as they were. A spec that reads the snackbar awaits `ready`.
