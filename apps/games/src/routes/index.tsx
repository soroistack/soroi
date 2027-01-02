import { createFileRoute } from "@tanstack/react-router";
import { HubPage } from "~/features/games/components/HubPage";

export const Route = createFileRoute("/")({ component: HubPage });
