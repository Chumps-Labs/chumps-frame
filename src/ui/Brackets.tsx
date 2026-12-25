/** Four corners that snap in when the parent `.brackets-host` is hovered or focused. */
export function Brackets({ on = false }: { on?: boolean }) {
  return (
    <span className="brackets" data-on={on} aria-hidden>
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
