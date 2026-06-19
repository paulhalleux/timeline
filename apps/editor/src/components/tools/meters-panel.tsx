/** Audio level meters and playback summary. */
export const MetersPanel = () => (
  <div className="flex h-full items-end gap-3 p-4">
    {["L", "R"].map((channel, channelIndex) => (
      <div key={channel} className="flex flex-1 items-end gap-2">
        <div className="relative h-28 flex-1 overflow-hidden rounded-sm bg-muted">
          <div
            className="absolute inset-x-0 bottom-0 bg-linear-to-t from-emerald-500 via-lime-400 to-amber-400"
            style={{ height: channelIndex === 0 ? "72%" : "64%" }}
          />
        </div>
        <span className="text-[10px] text-muted-foreground">{channel}</span>
      </div>
    ))}
  </div>
);
