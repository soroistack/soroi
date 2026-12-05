import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";
import { parkingNear } from "~/features/parking/server/near";

const point = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);

export const parkingNearFn = createServerFn()
  .validator((data: unknown) => point.parse(data))
  .handler(({ data }) => parkingNear(data));
