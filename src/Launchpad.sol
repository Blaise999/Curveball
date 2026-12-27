// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {CurveToken} from "./CurveToken.sol";

interface IGraduationRouter {
    /// @notice Receives LP token allocation + ETH, creates the pool, burns the
    ///         LP position. Called once per token, by the launchpad only.
    function graduate(address token, uint256 tokenAmount) external payable;
}

/// @title Launchpad
/// @notice Constant-product bonding curve launchpad with on-chain fee splitting.
///
/// ACCESS MODEL — read this before changing anything:
///   Every token is tradable by every address from the block it is created.
///   There is no allowlist, no pre-buy, no reserved allocation, no privileged
///   tier, and no admin function that can pause, delay, or front-run trading on
///   an individual token. Fee *recipients* are configurable; fee *access* is not.
///   Any change that lets one address transact on a token before another one
///   can turns this contract into the fact pattern in the pump.fun RICO suit.
///   Don't.
///
/// UNAUDITED. Reference implementation. Do not deploy to mainnet without a
/// third-party audit — see README.
contract Launchpad {
    // ─── Curve parameters (immutable, identical for every token) ────────────
    uint256 public constant TOTAL_SUPPLY   = 1_000_000_000e18;
    uint256 public constant CURVE_SUPPLY   =   800_000_000e18; // sold on the curve
    uint256 public constant LP_SUPPLY      =   200_000_000e18; // seeded into the pool

    uint256 public constant VIRTUAL_ETH_0    = 1.024 ether;
    uint256 public constant VIRTUAL_TOKENS_0 = 1_073_000_000e18;

    /// @notice Real ETH that must accumulate on a curve before it graduates.
    ///         Reached exactly when CURVE_SUPPLY is sold out.
    uint256 public constant GRADUATION_TARGET = 3 ether;

    /// @notice Flat fee taken from the curve's ETH at graduation.
    uint256 public constant GRADUATION_FEE = 0.05 ether;

    // ─── Fee schedule (basis points of trade size) ──────────────────────────
    uint16 public constant FEE_TOTAL_BPS    = 100; // 1.00%
    uint16 public constant FEE_PLATFORM_BPS =  50; // 0.50% -> protocol treasury
    uint16 public constant FEE_REFERRER_BPS =  30; // 0.30% -> referrer, or treasury if none
    uint16 public constant FEE_SECOND_REFERRER_BPS = 5; // paid from platform share
    uint16 public constant FEE_CREATOR_BPS  =  20; // 0.20% -> token creator

    // ─── Anti-snipe (applies to everyone equally, including the creator) ────
    uint256 public constant SNIPE_WINDOW_BLOCKS = 3;
    uint256 public constant SNIPE_MAX_BUY       = 0.1 ether;

    struct TokenState {
        uint128 virtualEth;
        uint128 virtualTokens;
        uint128 realEth;
        uint128 tokensSold;
        address creator;
        uint64  createdAtBlock;
        bool    graduated;
    }

    address public treasury;
    address public pendingTreasury;
    IGraduationRouter public immutable router;

    mapping(address => TokenState) public tokens;
    address[] public allTokens;

    /// @notice First referrer seen for an address is permanent. Anyone can be a
    ///         referrer — there is no registration, approval, or tier.
    mapping(address => address) public referrerOf;

    /// @notice Pull-payment balances. Nothing is pushed on trade.
    mapping(address => uint256) public claimable;
    mapping(address => uint256) public lifetimeVolume;
    mapping(address => uint256) public graduatedAt;
    mapping(address => uint256) public graduatedBlock;
    address public feeVault;
    address public immutable vaultConfigurer;
    uint16 public vaultShareBps;
    event VaultConfigured(address indexed vault, uint16 shareBps);
    function isToken(address token) external view returns (bool) { return tokens[token].creator != address(0); }
    function feeBpsFor(address user) public view returns (uint16) {
        uint256 v = lifetimeVolume[user];
        return v >= 50 ether ? 70 : v >= 10 ether ? 80 : v >= 1 ether ? 90 : 100;
    }
    // One-time immutable routing, configured before opening trading.
    function configureVault(address vault, uint16 shareBps) external {
        require(msg.sender == vaultConfigurer && feeVault == address(0), "not configurable");
        require(vault.code.length > 0 && shareBps > 0 && shareBps <= 10000, "invalid vault");
        feeVault = vault; vaultShareBps = shareBps; emit VaultConfigured(vault, shareBps);
    }

    event TokenCreated(address indexed token, address indexed creator, string name, string symbol);
    event Bought(address indexed token, address indexed buyer, uint256 ethIn, uint256 tokensOut, uint256 fee);
    event Sold(address indexed token, address indexed seller, uint256 tokensIn, uint256 ethOut, uint256 fee);
    event Graduated(address indexed token, uint256 ethToPool, uint256 tokensToPool);
    event ReferrerSet(address indexed user, address indexed referrer);
    event FeeAccrued(address indexed to, uint256 amount);
    event Claimed(address indexed to, uint256 amount);

    uint256 private _lock = 1;
    modifier nonReentrant() {
        require(_lock == 1, "reentrant");
        _lock = 2;
        _;
        _lock = 1;
    }

    modifier live(address token) {
        require(tokens[token].creator != address(0), "unknown token");
        require(!tokens[token].graduated, "graduated");
        _;
    }

    constructor(address _treasury, address _router) {
        require(_treasury != address(0) && _router != address(0), "zero addr");
        treasury = _treasury;
        vaultConfigurer = msg.sender;
        router = IGraduationRouter(_router);
    }

    // ─── Creation ───────────────────────────────────────────────────────────

    /// @notice Deploy a token and open its curve. Costs gas only.
    /// @dev The creator gets no allocation and no head start. If they want the
    ///      first buy they pay for it on the same curve as everyone else, under
    ///      the same anti-snipe cap.
    function create(
        string calldata name,
        string calldata symbol,
        string calldata metadataURI,
        address referrer
    ) external returns (address token) {
        _setReferrer(msg.sender, referrer);

        token = address(new CurveToken(name, symbol, metadataURI, TOTAL_SUPPLY, address(this)));

        tokens[token] = TokenState({
            virtualEth:     uint128(VIRTUAL_ETH_0),
            virtualTokens:  uint128(VIRTUAL_TOKENS_0),
            realEth:        0,
            tokensSold:     0,
            creator:        msg.sender,
            createdAtBlock: uint64(block.number),
            graduated:      false
        });
        allTokens.push(token);

        emit TokenCreated(token, msg.sender, name, symbol);
    }

    // ─── Trading ────────────────────────────────────────────────────────────

    /// @param minTokensOut slippage guard
    /// @param deadline     tx expiry
    function buy(
        address token,
        uint256 minTokensOut,
        uint256 deadline,
        address referrer
    ) external payable nonReentrant live(token) {
        require(block.timestamp <= deadline, "expired");
        require(msg.value > 0, "no eth");
        _setReferrer(msg.sender, referrer);

        TokenState storage s = tokens[token];

        if (block.number < s.createdAtBlock + SNIPE_WINDOW_BLOCKS) {
            require(msg.value <= SNIPE_MAX_BUY, "snipe cap");
        }

        uint16 rate = feeBpsFor(msg.sender);
        uint256 fee    = (msg.value * rate) / 10_000;
        uint256 ethNet = msg.value - fee;

        uint256 k         = uint256(s.virtualEth) * uint256(s.virtualTokens);
        uint256 remaining = CURVE_SUPPLY - s.tokensSold;

        uint256 tokensOut = ethNet * uint256(s.virtualTokens) / (uint256(s.virtualEth) + ethNet);

        uint256 refund;
        if (tokensOut >= remaining) {
            // Buy fills the curve. Charge only for what's left, refund the rest.
            tokensOut = remaining;
            uint256 denominator = uint256(s.virtualTokens) - remaining;
            uint256 ethExact = ((k + denominator - 1) / denominator) - uint256(s.virtualEth);
            uint256 feeExact = (ethExact * rate) / (10_000 - rate);
            refund  = msg.value - ethExact - feeExact;
            fee     = feeExact;
            ethNet  = ethExact;
        }

        require(tokensOut >= minTokensOut, "slippage");

        s.virtualEth    = uint128(uint256(s.virtualEth) + ethNet);
        s.virtualTokens = uint128(uint256(s.virtualTokens) - tokensOut);
        s.realEth       = uint128(uint256(s.realEth) + ethNet);
        s.tokensSold    = uint128(uint256(s.tokensSold) + tokensOut);

        _splitFee(fee, rate, s.creator, msg.sender);
        lifetimeVolume[msg.sender] += ethNet + fee;
        CurveToken(token).transfer(msg.sender, tokensOut);

        emit Bought(token, msg.sender, ethNet, tokensOut, fee);

        if (refund > 0) _send(msg.sender, refund);

        // Graduation is checked inline so the trade that fills the curve also
        // deploys the pool. No separate keeper, no window where the curve is
        // full but the pool doesn't exist yet.
        if (uint256(s.realEth) >= GRADUATION_TARGET) _graduate(token);
    }

    function sell(
        address token,
        uint256 tokensIn,
        uint256 minEthOut,
        uint256 deadline
    ) external nonReentrant live(token) {
        require(block.timestamp <= deadline, "expired");
        require(tokensIn > 0, "no tokens");

        TokenState storage s = tokens[token];

        uint256 k        = uint256(s.virtualEth) * uint256(s.virtualTokens);
        uint256 ethGross = tokensIn * uint256(s.virtualEth) / (uint256(s.virtualTokens) + tokensIn);

        uint16 rate = feeBpsFor(msg.sender);
        uint256 fee    = (ethGross * rate) / 10_000;
        uint256 ethOut = ethGross - fee;
        require(ethOut >= minEthOut, "slippage");
        require(uint256(s.realEth) >= ethGross, "curve reserves");

        s.virtualEth    = uint128(uint256(s.virtualEth) - ethGross);
        s.virtualTokens = uint128(uint256(s.virtualTokens) + tokensIn);
        s.realEth       = uint128(uint256(s.realEth) - ethGross);
        s.tokensSold    = uint128(uint256(s.tokensSold) - tokensIn);

        require(
            CurveToken(token).transferFrom(msg.sender, address(this), tokensIn),
            "transferFrom"
        );

        _splitFee(fee, rate, s.creator, msg.sender);
        lifetimeVolume[msg.sender] += ethGross;
        _send(msg.sender, ethOut);

        emit Sold(token, msg.sender, tokensIn, ethOut, fee);
    }

    // ─── Quotes (for the frontend) ──────────────────────────────────────────

    function quoteBuy(address token, uint256 ethIn) external view returns (uint256 tokensOut) {
        TokenState memory s = tokens[token];
        uint256 ethNet = ethIn - (ethIn * feeBpsFor(msg.sender)) / 10_000;
        uint256 k = uint256(s.virtualEth) * uint256(s.virtualTokens);
        tokensOut = ethNet * uint256(s.virtualTokens) / (uint256(s.virtualEth) + ethNet);
        uint256 remaining = CURVE_SUPPLY - s.tokensSold;
        if (tokensOut > remaining) tokensOut = remaining;
    }

    function quoteSell(address token, uint256 tokensIn) external view returns (uint256 ethOut) {
        TokenState memory s = tokens[token];
        uint256 k = uint256(s.virtualEth) * uint256(s.virtualTokens);
        uint256 gross = tokensIn * uint256(s.virtualEth) / (uint256(s.virtualTokens) + tokensIn);
        ethOut = gross - (gross * feeBpsFor(msg.sender)) / 10_000;
    }

    function tokenCount() external view returns (uint256) {
        return allTokens.length;
    }

    // ─── Fees ───────────────────────────────────────────────────────────────

    function _splitFee(uint256 fee, uint16 rate, address creator, address trader) internal {
        if (fee == 0) return;

        uint256 toCreator  = (fee * FEE_CREATOR_BPS)  / rate;
        uint256 toReferrer = (fee * FEE_REFERRER_BPS) / rate;

        address ref = referrerOf[trader];
        if (ref == address(0)) {
            // Unreferred volume: the referrer slice falls to the treasury.
            ref = treasury;
        }

        // One extra level only. Never pay a trader, their direct referrer,
        // or the treasury as an indirect referrer. Orphaned share stays in treasury.
        address indirect = ref == treasury ? address(0) : referrerOf[ref];
        if (indirect == trader || indirect == ref || indirect == treasury) indirect = address(0);
        uint256 toIndirect = indirect == address(0) ? 0 : (fee * FEE_SECOND_REFERRER_BPS) / rate;
        uint256 toPlatform = fee - toCreator - toReferrer - toIndirect;

        uint256 toVault = feeVault == address(0) ? 0 : toPlatform * vaultShareBps / 10000;
        toPlatform -= toVault;
        if (toVault > 0) { claimable[feeVault] += toVault; emit FeeAccrued(feeVault, toVault); }
        claimable[creator]  += toCreator;
        claimable[ref]      += toReferrer;
        claimable[treasury] += toPlatform;
        if (toIndirect > 0) claimable[indirect] += toIndirect;

        emit FeeAccrued(creator, toCreator);
        emit FeeAccrued(ref, toReferrer);
        emit FeeAccrued(treasury, toPlatform);
        if (toIndirect > 0) emit FeeAccrued(indirect, toIndirect);
    }

    /// @notice Anyone with accrued fees pulls them here. This is the whole of
    ///         the "whale earns on contract" mechanism: refer volume, accrue a
    ///         permanent 0.30% of it, claim whenever. Open to every address on
    ///         identical terms.
    function claim() external nonReentrant {
        uint256 amount = claimable[msg.sender];
        require(amount > 0, "nothing to claim");
        claimable[msg.sender] = 0;
        _send(msg.sender, amount);
        emit Claimed(msg.sender, amount);
    }

    function _setReferrer(address user, address referrer) internal {
        if (referrerOf[user] != address(0)) return;   // sticky, first one wins
        if (referrer == address(0) || referrer == user) return;
        referrerOf[user] = referrer;
        emit ReferrerSet(user, referrer);
    }

    // ─── Graduation ─────────────────────────────────────────────────────────

    function _graduate(address token) internal {
        TokenState storage s = tokens[token];
        s.graduated = true;
        graduatedAt[token] = block.timestamp;
        graduatedBlock[token] = block.number;

        uint256 ethRaised = uint256(s.realEth);
        uint256 gradFee   = ethRaised > GRADUATION_FEE ? GRADUATION_FEE : 0;
        uint256 ethToPool = ethRaised - gradFee;

        s.realEth = 0;

        if (gradFee > 0) {
            claimable[treasury] += gradFee;
            emit FeeAccrued(treasury, gradFee);
        }

        CurveToken(token).transfer(address(router), LP_SUPPLY);
        router.graduate{value: ethToPool}(token, LP_SUPPLY);

        emit Graduated(token, ethToPool, LP_SUPPLY);
    }

    // ─── Treasury (fee destination only — no trading powers) ────────────────

    function proposeTreasury(address next) external {
        require(msg.sender == treasury, "not treasury");
        pendingTreasury = next;
    }

    function acceptTreasury() external {
        require(msg.sender == pendingTreasury, "not pending");
        treasury = pendingTreasury;
        pendingTreasury = address(0);
    }

    function _send(address to, uint256 amount) internal {
        (bool ok, ) = payable(to).call{value: amount}("");
        require(ok, "eth send failed");
    }

    receive() external payable {
        revert("use buy()");
    }
}
