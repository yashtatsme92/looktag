import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { getEchoLooks } from "@/server/services/echo";

export const getEchoPage = createServerFn({ method: "GET" })
  .validator((lookId: string) => lookId)
  .handler(async ({ data: lookId }) => getEchoLooks(await getSql(), lookId));
