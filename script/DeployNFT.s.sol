// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {CurveballNFT} from "../src/CurveballNFT.sol";
import {CurveballMarket} from "../src/CurveballMarket.sol";

/**
 * Deploys the NFT mint contract and the resale market.
 *
 *   forge script script/DeployNFT.s.sol --rpc-url $RPC --broadcast --verify
 *
 * MINT_FEE and MARKET_FEE_BPS are your pricing — set them to whatever you want
 * to charge. MINT_FEE is in wei (e.g. 2000000000000000 = 0.002 ETH).
 * MARKET_FEE_BPS is basis points (250 = 2.5%), hard-capped at 1000 (10%) by the
 * contract.
 */
contract DeployNFT is Script {
    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address treasury = vm.envAddress("TREASURY");
        uint256 mintFee = vm.envUint("MINT_FEE");
        uint256 marketFeeBps = vm.envUint("MARKET_FEE_BPS");

        vm.startBroadcast(pk);

        CurveballNFT nft = new CurveballNFT(treasury, mintFee, "Curveball", "CURVE");
        CurveballMarket market = new CurveballMarket(treasury, uint16(marketFeeBps));

        vm.stopBroadcast();

        console2.log("CurveballNFT   ", address(nft));
        console2.log("CurveballMarket", address(market));
        console2.log("");
        console2.log("Put these in web/.env.local:");
        console2.log("  NEXT_PUBLIC_NFT=", address(nft));
        console2.log("  NEXT_PUBLIC_MARKET=", address(market));
    }
}
