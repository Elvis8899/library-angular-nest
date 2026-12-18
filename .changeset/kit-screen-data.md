---
"@elvis8899/kit-angular": minor
---

`injectScreenData`, a screen's data as the apps copied it: undefined while it loads, null when it failed, then the value, loaded again as what it watches changes, on `reload()` and after a write that subscribes with `changed(message)`; with `params`, `keep`, `quiet` and `debounce`. With it `injectReloads`, `afterChange` and `loadedTogether`.

An app deletes its `screenData` and `loading` utilities, registers its change (`ApiRegister`'s `change`, the contracts' `ResourceChange`) and provides `{ provide: LiveChanges, useExisting: LiveUpdatesService }` and `{ provide: Notifier, useExisting: NotificationService }`, in its config and its specs' setup. A watch narrowed by one of the change's fields (`{ resource, key }`, `{ resource, section }`) stays as written. `CHANGE_SETTLE_MS` has its half second by itself: only the specs' setup provides it, 0.
