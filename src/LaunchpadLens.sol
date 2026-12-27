// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Launchpad} from "./Launchpad.sol";
import {CurveToken} from "./CurveToken.sol";

/// @title LaunchpadLens
/// @notice Read-only. Exists so the board page is one RPC call instead of one
///         per token. Holds no funds and has no privileged access to anything.
contract LaunchpadLens {
    Launchpad public immutable pad;

    struct TokenView {
        address token;
        string  name;
        string  symbol;
        string  metadataURI;
        address creator;
        uint256 raisedWei;      // real ETH sitting on the curve
        uint256 tokensSold;
        uint256 priceWei;       // current marginal price, wei per whole token
        uint256 marketCapWei;   // priceWei * total supply
        uint16  progressBps;    // 0..10000 toward the bell
        bool    graduated;
    }

    constructor(address _pad) {
        pad = Launchpad(payable(_pad));
    }

    function total() external view returns (uint256) {
        return pad.tokenCount();
    }

    /// @notice Newest first, which is the order the board wants.
    function page(uint256 offset, uint256 limit) external view returns (TokenView[] memory out) {
        uint256 n = pad.tokenCount();
        if (offset >= n) return new TokenView[](0);

        uint256 count = n - offset;
        if (count > limit) count = limit;
        out = new TokenView[](count);

        for (uint256 i = 0; i < count; i++) {
            out[i] = view_(pad.allTokens(n - 1 - offset - i));
        }
    }

    function view_(address token) public view returns (TokenView memory v) {
        (
            uint128 virtualEth,
            uint128 virtualTokens,
            uint128 realEth,
            uint128 tokensSold,
            address creator,
            ,
            bool graduated
        ) = pad.tokens(token);

        CurveToken t = CurveToken(token);

        uint256 price = (uint256(virtualEth) * 1e18) / uint256(virtualTokens);
        uint256 target = pad.GRADUATION_TARGET();
        uint256 bps = graduated ? 10_000 : (uint256(realEth) * 10_000) / target;

        v = TokenView({
            token:        token,
            name:         t.name(),
            symbol:       t.symbol(),
            metadataURI:  t.metadataURI(),
            creator:      creator,
            raisedWei:    uint256(realEth),
            tokensSold:   uint256(tokensSold),
            priceWei:     price,
            marketCapWei: (price * t.totalSupply()) / 1e18,
            progressBps:  uint16(bps > 10_000 ? 10_000 : bps),
            graduated:    graduated
        });
    }

    /// @notice The board's headline slot: whichever live token is closest to
    ///         ringing the bell.
    function closestToBell() external view returns (TokenView memory v, bool found) {
        uint256 n = pad.tokenCount();
        uint256 best;
        for (uint256 i = 0; i < n; i++) {
            TokenView memory candidate = view_(pad.allTokens(i));
            if (candidate.graduated) continue;
            if (!found || candidate.raisedWei > best) {
                best = candidate.raisedWei;
                v = candidate;
                found = true;
            }
        }
    }
}
