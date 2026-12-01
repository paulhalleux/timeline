import type { ReactNode } from "react";

import type { CommandsApi, TimelineCore } from "@timeline/core";
import { useTimelineSelector } from "@timeline/react";

/**
 * A button running a command of a timeline, disabled while it cannot run.
 *
 * @param props - The timeline, the id of the command, and what the button shows; its label without it.
 * @returns The button; nothing when there is no such command.
 */
export const CommandButton = ({
  timeline,
  id,
  children,
}: {
  readonly timeline: TimelineCore & CommandsApi;
  readonly id: string;
  readonly children?: ReactNode;
}): ReactNode => {
  const command = useTimelineSelector(timeline, (current) =>
    current.getCommands().find((candidate) => candidate.id === id),
  );
  const enabled = useTimelineSelector(timeline, (current) => current.canExecuteCommand(id));
  if (command === undefined) return null;

  const keys = command.keys?.join(", ");

  return (
    <button
      type="button"
      disabled={!enabled}
      title={keys === undefined ? command.label : `${command.label} (${keys})`}
      onClick={() => timeline.executeCommand(id)}
    >
      {children ?? command.label}
    </button>
  );
};
