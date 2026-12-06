export function TrustDeviceField({
  defaultChecked,
}: {
  defaultChecked: boolean;
}) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input
        type="checkbox"
        name="trust"
        defaultChecked={defaultChecked}
        className="accent-accent mt-0.5"
      />
      <span>
        This is my device
        <span className="text-fg-muted block">
          Keep the secret key in this browser. Do not tick this on a shared
          computer.
        </span>
      </span>
    </label>
  );
}
