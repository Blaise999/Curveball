"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import {
  useAccount,
  useReadContract,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { launchpadAbi, erc20Abi } from "@/lib/abi";
import { LAUNCHPAD, ZERO } from "@/lib/chain";
import { eth, tokens as fmtTokens, parseEth } from "@/lib/format";
import { quoteBuy, quoteSell, SNIPE_MAX_BUY, type Reserves } from "@/lib/curve";
import { useReferral } from "@/lib/referral";

const ETH_PRESETS = ["0.01", "0.05", "0.1", "0.5"];
const SELL_PRESETS = [25, 50, 75, 100];

export function TradePanel({
  token,
  reserves,
  graduated,
  inSnipeWindow,
  onDone,
}: {
  token: `0x${string}`;
  reserves: Reserves;
  graduated: boolean;
  inSnipeWindow: boolean;
  onDone: () => void;
}) {
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [amount, setAmount] = useState("");
  const [slippage, setSlippage] = useState(5); // percent

  const referrer = useReferral();
  const { address, isConnected } = useAccount();
  const { writeContract, data: hash, isPending, error, reset } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
    query: { enabled: !!hash },
  });

  const { data: rate, refetch: refetchRate } = useReadContract({address: LAUNCHPAD, abi: launchpadAbi, functionName: "feeBpsFor", args: [address || ZERO]});
  const feeBps = BigInt(rate ?? 100);
  const { data: balance, refetch: refetchBalance } = useReadContract({
    address: token,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address },
  });

  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address: token,
    abi: erc20Abi,
    functionName: "allowance",
    args: address ? [address, LAUNCHPAD] : undefined,
    query: { enabled: !!address && side === "sell" },
  });

  const held = (balance as bigint | undefined) ?? 0n;

  const buyIn = side === "buy" ? parseEth(amount) : 0n;
  const sellIn = useMemo(() => {
    if (side !== "sell" || !amount) return 0n;
    const pct = Number(amount);
    if (!Number.isFinite(pct)) return 0n;
    return (held * BigInt(Math.round(pct * 100))) / 10_000n;
  }, [side, amount, held]);

  const buyQuote = useMemo(() => quoteBuy(reserves, buyIn, feeBps), [reserves, buyIn, feeBps]);
  const sellQuote = useMemo(() => quoteSell(reserves, sellIn, feeBps), [reserves, sellIn, feeBps]);

  const needsApproval =
    side === "sell" && sellIn > 0n && ((allowance as bigint | undefined) ?? 0n) < sellIn;

  const overSnipeCap = side === "buy" && inSnipeWindow && buyIn > SNIPE_MAX_BUY;

  const deadline = () => BigInt(Math.floor(Date.now() / 1000) + 300);
  const withSlippage = (v: bigint) => (v * BigInt(100 - slippage)) / 100n;

  function submit() {
    reset();
    if (side === "buy") {
      writeContract({
        address: LAUNCHPAD,
        abi: launchpadAbi,
        functionName: "buy",
        args: [token, withSlippage(buyQuote.tokensOut), deadline(), referrer],
        value: buyIn,
      });
    } else if (needsApproval) {
      writeContract({
        address: token,
        abi: erc20Abi,
        functionName: "approve",
        args: [LAUNCHPAD, sellIn],
      });
    } else {
      writeContract({
        address: LAUNCHPAD,
        abi: launchpadAbi,
        functionName: "sell",
        args: [token, sellIn, withSlippage(sellQuote.ethOut), deadline()],
      });
    }
  }

  const handled = useRef<string | undefined>(undefined);
  useEffect(() => {
    if(isSuccess && hash && handled.current !== hash) {handled.current = hash; onDone(); refetchBalance(); refetchAllowance(); refetchRate();}
  }, [isSuccess, hash, onDone, refetchBalance, refetchAllowance, refetchRate]);

  if (graduated) {
    return (
      <div className="panel" data-lit="volt" style={{ padding: 20 }}>
        <h2 style={{ marginBottom: 8 }}>Bell rung</h2>
        <p className="small mute" style={{ margin: 0 }}>
          The curve is closed and liquidity is live on Uniswap. Trade it there
          from here on.
        </p>
      </div>
    );
  }

  const disabled =
    !isConnected ||
    isPending ||
    confirming ||
    overSnipeCap ||
    (side === "buy" ? buyIn === 0n : sellIn === 0n) ||
    (side === "sell" && sellIn > held);

  return (
    <div className="panel" style={{ padding: 16 }}>
      <div className="side">
        <button
          data-on={side === "buy"}
          onClick={() => {
            setSide("buy");
            setAmount("");
          }}
        >
          Buy
        </button>
        <button
          data-on={side === "sell"}
          onClick={() => {
            setSide("sell");
            setAmount("");
          }}
        >
          Sell
        </button>
      </div>

      <label className="label" htmlFor="amt">
        {side === "buy" ? "Amount in ETH" : "Percent of your balance"}
      </label>
      <input
        id="amt"
        className="field field-amount"
        inputMode="decimal"
        placeholder="0"
        value={amount}
        onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
      />

      <div className="chips">
        {(side === "buy" ? ETH_PRESETS : SELL_PRESETS.map(String)).map((v) => (
          <button key={v} className="chip" onClick={() => setAmount(v)}>
            {side === "buy" ? v : `${v}%`}
          </button>
        ))}
      </div>

      <div className="rows">
        {side === "buy" ? (
          <>
            <div className="row">
              <span className="mute">You receive</span>
              <b>{fmtTokens(buyQuote.tokensOut)}</b>
            </div>
            <div className="row">
              <span className="mute">Fee ({Number(feeBps) / 100}%)</span>
              <b>{eth(buyQuote.fee, 4)} ETH</b>
            </div>
            {buyQuote.fillsCurve && (
              <div className="row">
                <span className="mute">Fills the curve</span>
                <b style={{ color: "var(--volt)" }}>
                  rings the bell, {eth(buyQuote.refund, 4)} ETH back
                </b>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="row">
              <span className="mute">You hold</span>
              <b>{fmtTokens(held)}</b>
            </div>
            <div className="row">
              <span className="mute">You receive</span>
              <b>{eth(sellQuote.ethOut, 5)} ETH</b>
            </div>
            <div className="row">
              <span className="mute">Fee ({Number(feeBps) / 100}%)</span>
              <b>{eth(sellQuote.fee, 5)} ETH</b>
            </div>
          </>
        )}
        <div className="row">
          <span className="mute">Max slippage</span>
          <span style={{ display: "flex", gap: 6 }}>
            {[1, 5, 15].map((s) => (
              <button
                key={s}
                onClick={() => setSlippage(s)}
                className="chip"
                style={{
                  minHeight: 24,
                  padding: "0 8px",
                  flex: "none",
                  borderColor: slippage === s ? "var(--chalk-faint)" : undefined,
                }}
              >
                {s}%
              </button>
            ))}
          </span>
        </div>
      </div>

      {overSnipeCap && (
        <p className="err" style={{ marginBottom: 12 }}>
          First three blocks are capped at {eth(SNIPE_MAX_BUY, 1)} ETH per buy, so
          the opening isn&apos;t a bot lottery. Applies to everyone including the
          creator.
        </p>
      )}

      {error && (
        <p className="err" style={{ marginBottom: 12 }}>
          {error.message.split("\n")[0]}
        </p>
      )}

      <button
        className={`btn ${side === "buy" ? "btn-buy" : "btn-sell"}`}
        style={{ width: "100%" }}
        disabled={disabled}
        onClick={submit}
      >
        {confirming
          ? "Confirming"
          : isPending
            ? "Check your wallet"
            : needsApproval
              ? "Approve, then sell"
              : side === "buy"
                ? "Buy"
                : "Sell"}
      </button>

      <p className="note" style={{ marginTop: 14 }}>
        Price rises as people buy and falls as they sell. You can sell back into
        the curve at any time before it fills. Most tokens launched here will go
        to zero — size accordingly.
      </p>
    </div>
  );
}
