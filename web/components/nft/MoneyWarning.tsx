/**
 * The disclosure that actually protects you.
 *
 * Not legal boilerplate nobody reads — the specific facts a buyer could later
 * claim they weren't told: what they're paying, that it's final, and that the
 * thing can lose all its value. Shown before the button, every time, on both
 * mint and buy. This is the "add a warning" done in the way that heads off the
 * complaint rather than decorating around it.
 */
export function MoneyWarning({ kind }: { kind: "mint" | "buy" }) {
  return (
    <div className="warn" role="note">
      <strong>Before you sign.</strong>{" "}
      {kind === "mint" ? (
        <>
          Minting is a real on-chain transaction. The fee shown is charged in
          full and is <b>not refundable</b> once the mint confirms. You are
          creating a digital collectible — its resale value is whatever someone
          else will pay, which may be nothing.
        </>
      ) : (
        <>
          This is a real purchase settled on-chain. The price shown is the full
          amount you pay and the sale is <b>final</b>. A digital collectible can
          lose all of its value; only spend what you can afford to lose.
        </>
      )}
    </div>
  );
}
