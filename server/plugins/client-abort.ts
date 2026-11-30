import { definePlugin } from "nitro";
import { isClientAbort, settleRequestError } from "../../src/lib/http/client-abort.ts";

export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook("error", (error) => {
    if (!isClientAbort(error)) return;
    settleRequestError(error);
  });
});
